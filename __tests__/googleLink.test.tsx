/**
 * Login con Google: si no hay cuenta local equivalente, se ofrece vincular con una local
 * (pidiendo su contraseña) y se unifican los datos.
 */
import React from 'react';

const mockStore: Record<string, string> = {};
const mockDb: Record<string, jest.Mock> = {};
let mockAuthCallback: ((event: string, session: any) => Promise<void>) | undefined;
const mockSignOut = jest.fn().mockResolvedValue({});
const mockGetLock = jest.fn();
const mockRegisterFail = jest.fn();
const mockClearFail = jest.fn();

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (k: string) => mockStore[k] ?? null),
  setItem: jest.fn(async (k: string, v: string) => { mockStore[k] = v; }),
  removeItem: jest.fn(async (k: string) => { delete mockStore[k]; }),
}));
jest.mock('../src/services/supabase', () => ({
  supabase: {
    auth: {
      getSession: jest.fn().mockResolvedValue({ data: { session: null } }),
      signOut: (...a: any[]) => mockSignOut(...a),
      onAuthStateChange: jest.fn((cb: any) => {
        mockAuthCallback = cb;
        return { data: { subscription: { unsubscribe: jest.fn() } } };
      }),
    },
  },
}));
jest.mock('../src/services/DatabaseFactory', () => ({
  databaseService: new Proxy({}, {
    get: (_t, name: string) => {
      if (!mockDb[name]) mockDb[name] = jest.fn().mockResolvedValue(null);
      return mockDb[name];
    },
  }),
}));
jest.mock('../src/services/googleSignIn', () => ({
  isNativeGoogleSignInAvailable: () => false,
  nativeGoogleSignIn: jest.fn(),
  nativeGoogleSignOut: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../src/utils/loginThrottle', () => ({
  getLockRemainingSeconds: (...a: any[]) => mockGetLock(...a),
  registerFailedAttempt: (...a: any[]) => mockRegisterFail(...a),
  clearFailedAttempts: (...a: any[]) => mockClearFail(...a),
}));
jest.mock('expo-local-authentication', () => ({}));
jest.mock('expo-web-browser', () => ({ maybeCompleteAuthSession: jest.fn() }));
jest.mock('expo-linking', () => ({}));

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { AuthProvider, useAuth } = require('../src/context/AuthContext');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const TestRenderer = require('react-test-renderer');

let auth: any;
const Probe = () => { auth = useAuth(); return null; };

const SUPA = {
  id: '11111111-2222-3333-4444-555555555555',
  email: 'lucas@gmail.com',
  app_metadata: { provider: 'google' },
  user_metadata: { full_name: 'Lucas G', avatar_url: 'http://a/b.png' },
};

const localUser = (over: any = {}) => ({
  id: 'user_123', name: 'Lucas', username: 'lucas', email: 'otro@mail.com', password: 'hash',
  skip_password: 0, auto_login: 0, created_at: 'x', updated_at: 'x', supabase_user_id: null, ...over,
});

let rows: Record<string, any>;

/** Base simulada: rows = cuentas locales por id. */
const setupDb = () => {
  mockDb.init = jest.fn().mockResolvedValue(undefined);
  mockDb.getAllUsersWithLoginInfo = jest.fn().mockImplementation(async () => Object.values(rows).map((r: any) => ({ id: r.id })));
  mockDb.getUserById = jest.fn().mockImplementation(async (id: string) => (rows[id] ? { ...rows[id] } : null));
  mockDb.getUserByCredential = jest.fn().mockImplementation(async (c: string) =>
    Object.values(rows).find((r: any) => r.username === c || r.email === c) || null);
  mockDb.updateUserProfile = jest.fn().mockImplementation(async (id: string, u: any) => {
    if (u.email) rows[id].email = u.email;
    if (u.avatar) rows[id].avatar = u.avatar;
  });
  mockDb.linkUserToSupabase = jest.fn().mockImplementation(async (id: string, sid: string) => { rows[id].supabase_user_id = sid; });
  mockDb.createUser = jest.fn().mockImplementation(async (u: any) => {
    rows[u.id] = localUser({ id: u.id, username: u.username, email: u.email, name: u.name, password: '', skip_password: 1 });
  });
  mockDb.verifyUserPassword = jest.fn().mockImplementation(async (_id: string, pw: string) => pw === 'secreta');
  mockDb.updateLastLogin = jest.fn().mockResolvedValue(undefined);
};

const mount = async () => {
  await TestRenderer.act(async () => {
    TestRenderer.create(React.createElement(AuthProvider, null, React.createElement(Probe)));
  });
};
const googleSignIn = async () => {
  await TestRenderer.act(async () => { await mockAuthCallback!('SIGNED_IN', { user: SUPA }); });
};

beforeEach(() => {
  Object.keys(mockStore).forEach((k) => delete mockStore[k]);
  Object.keys(mockDb).forEach((k) => delete mockDb[k]);
  mockSignOut.mockClear();
  mockGetLock.mockReset().mockResolvedValue(0);
  mockRegisterFail.mockReset();
  mockClearFail.mockReset();
  mockAuthCallback = undefined;
  rows = { user_123: localUser() };
  setupDb();
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

test('Google sin cuenta local equivalente y con cuentas locales: pregunta y NO crea nada todavía', async () => {
  await mount();
  await googleSignIn();
  expect(auth.pendingGoogleLink).not.toBeNull();
  expect(auth.pendingGoogleLink.email).toBe('lucas@gmail.com');
  expect(auth.pendingGoogleLink.candidates).toEqual([
    { id: 'user_123', name: 'Lucas', username: 'lucas', hasPassword: true },
  ]);
  expect(auth.user).toBeNull();
  expect(mockDb.createUser).not.toHaveBeenCalled();
});

test('contraseña correcta: vincula (email + id de Supabase) y entra con la cuenta local', async () => {
  await mount();
  await googleSignIn();
  let result: any;
  await TestRenderer.act(async () => { result = await auth.confirmGoogleLink('user_123', 'secreta'); });
  expect(result).toBe('ok');
  expect(mockDb.updateUserProfile).toHaveBeenCalledWith('user_123', { email: 'lucas@gmail.com' });
  expect(mockDb.linkUserToSupabase).toHaveBeenCalledWith('user_123', SUPA.id);
  expect(auth.user.id).toBe('user_123');        // conserva todos sus datos
  expect(auth.user.supabaseUserId).toBe(SUPA.id); // sincroniza con la nube bajo el id de Supabase
  expect(auth.isOnlineUser).toBe(true);
  expect(auth.pendingGoogleLink).toBeNull();
  expect(mockClearFail).toHaveBeenCalledWith('user_123');
  expect(mockDb.createUser).not.toHaveBeenCalled();
});

test('contraseña incorrecta: no vincula y sigue preguntando', async () => {
  await mount();
  await googleSignIn();
  let result: any;
  await TestRenderer.act(async () => { result = await auth.confirmGoogleLink('user_123', 'mala'); });
  expect(result).toBe('bad_password');
  expect(mockRegisterFail).toHaveBeenCalledWith('user_123');
  expect(mockDb.linkUserToSupabase).not.toHaveBeenCalled();
  expect(auth.user).toBeNull();
  expect(auth.pendingGoogleLink).not.toBeNull();
});

test('cuenta bloqueada por intentos: responde "locked" sin comprobar la contraseña', async () => {
  mockGetLock.mockResolvedValue(20);
  await mount();
  await googleSignIn();
  let result: any;
  await TestRenderer.act(async () => { result = await auth.confirmGoogleLink('user_123', 'secreta'); });
  expect(result).toBe('locked');
  expect(mockDb.verifyUserPassword).not.toHaveBeenCalled();
  expect(mockDb.linkUserToSupabase).not.toHaveBeenCalled();
});

test('cuenta local sin contraseña: se vincula sin pedirla', async () => {
  rows.user_123.password = '';
  await mount();
  await googleSignIn();
  expect(auth.pendingGoogleLink.candidates[0].hasPassword).toBe(false);
  let result: any;
  await TestRenderer.act(async () => { result = await auth.confirmGoogleLink('user_123', ''); });
  expect(result).toBe('ok');
  expect(mockDb.verifyUserPassword).not.toHaveBeenCalled();
  expect(auth.user.id).toBe('user_123');
});

test('"No vincular": se crea una cuenta nueva con el id de Google', async () => {
  await mount();
  await googleSignIn();
  await TestRenderer.act(async () => { await auth.skipGoogleLink(); });
  expect(mockDb.createUser).toHaveBeenCalledTimes(1);
  expect(mockDb.createUser.mock.calls[0][0].id).toBe(SUPA.id);
  expect(mockDb.linkUserToSupabase).not.toHaveBeenCalled();
  expect(auth.user.id).toBe(SUPA.id);
  expect(auth.pendingGoogleLink).toBeNull();
});

test('"Cancelar": cierra la sesión de Google y no crea nada', async () => {
  await mount();
  await googleSignIn();
  await TestRenderer.act(async () => { await auth.cancelGoogleLink(); });
  expect(mockSignOut).toHaveBeenCalled();
  expect(mockDb.createUser).not.toHaveBeenCalled();
  expect(auth.pendingGoogleLink).toBeNull();
  expect(auth.user).toBeNull();
});

test('ya existe una cuenta local con el mismo email: entra sin preguntar y la enlaza', async () => {
  rows.user_123.email = 'lucas@gmail.com';
  await mount();
  await googleSignIn();
  expect(auth.pendingGoogleLink).toBeNull();
  expect(mockDb.linkUserToSupabase).toHaveBeenCalledWith('user_123', SUPA.id);
  expect(auth.user.id).toBe('user_123');
  expect(auth.user.supabaseUserId).toBe(SUPA.id);
});

test('ya vinculada antes pero con otro email: reingresa sin preguntar ni tocar el email', async () => {
  rows.user_123.supabase_user_id = SUPA.id;
  await mount();
  await googleSignIn();
  expect(auth.pendingGoogleLink).toBeNull();
  expect(mockDb.updateUserProfile).not.toHaveBeenCalledWith('user_123', { email: expect.anything() });
  expect(auth.user.id).toBe('user_123');
});

test('sin cuentas locales para vincular (solo demo / Google): crea la cuenta sin preguntar', async () => {
  rows = { 'demo-user': localUser({ id: 'demo-user', username: 'demo', email: 'demo@splitsmart.com' }) };
  await mount();
  await googleSignIn();
  expect(auth.pendingGoogleLink).toBeNull();
  expect(mockDb.createUser).toHaveBeenCalledTimes(1);
  expect(auth.user.id).toBe(SUPA.id);
});

test('un segundo SIGNED_IN mientras se pregunta no abre otra consulta', async () => {
  await mount();
  await googleSignIn();
  const first = auth.pendingGoogleLink;
  await googleSignIn();
  expect(auth.pendingGoogleLink).toEqual(first);
  expect(mockDb.createUser).not.toHaveBeenCalled();
});
