/**
 * v2.0.1: "Cierre automático" se reinicia una vez a "Nunca" por usuario, y el login
 * incluye la opción guardada en el usuario.
 */
import React from 'react';

const mockStore: Record<string, string> = {};
const mockDb: Record<string, jest.Mock> = {};
let mockDbUser: any;

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (k: string) => mockStore[k] ?? null),
  setItem: jest.fn(async (k: string, v: string) => { mockStore[k] = v; }),
  removeItem: jest.fn(async (k: string) => { delete mockStore[k]; }),
}));
jest.mock('../src/services/supabase', () => ({
  supabase: {
    auth: {
      getSession: jest.fn().mockResolvedValue({ data: { session: null } }),
      signOut: jest.fn().mockResolvedValue({}),
      onAuthStateChange: jest.fn(() => ({ data: { subscription: { unsubscribe: jest.fn() } } })),
    },
  },
}));
// Cualquier método de la base devuelve null salvo los que el test define.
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
  getLockRemainingSeconds: jest.fn().mockResolvedValue(0),
  registerFailedAttempt: jest.fn(),
  clearFailedAttempts: jest.fn(),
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

const mountAndLogin = async () => {
  await TestRenderer.act(async () => {
    TestRenderer.create(React.createElement(AuthProvider, null, React.createElement(Probe)));
  });
  await TestRenderer.act(async () => { await auth.login('lucas', ''); });
  // deja correr los efectos asíncronos
  await TestRenderer.act(async () => { await new Promise((r) => setTimeout(r, 0)); });
};

beforeEach(() => {
  Object.keys(mockStore).forEach((k) => delete mockStore[k]);
  Object.keys(mockDb).forEach((k) => delete mockDb[k]);
  mockDbUser = { id: 'u1', name: 'Lucas', username: 'lucas', skip_password: 1, auto_logout: '15min', created_at: 'x', updated_at: 'x' };
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

const setupDb = () => {
  const dbState = { ...mockDbUser };
  mockDb.getUserByCredential = jest.fn().mockResolvedValue(dbState);
  mockDb.getUserProfile = jest.fn().mockImplementation(async () => ({ ...dbState }));
  mockDb.updateUserProfile = jest.fn().mockImplementation(async (_id: string, u: any) => {
    if (u.auto_logout) dbState.auto_logout = u.auto_logout;
  });
  mockDb.updateLastLogin = jest.fn().mockResolvedValue(undefined);
};

test('usuario con valor viejo (15 min) y sin marca: se reinicia a "nunca" una sola vez', async () => {
  setupDb();
  await mountAndLogin();
  expect(mockDb.updateUserProfile).toHaveBeenCalledWith('u1', { auto_logout: 'never' });
  expect(auth.user.autoLogout).toBe('never');
  expect(mockStore['@splitsmart/auto_logout_reset_v201_u1']).toBe('1');
});

test('con la marca ya puesta: respeta lo que el usuario eligió después (15 min)', async () => {
  mockStore['@splitsmart/auto_logout_reset_v201_u1'] = '1';
  setupDb();
  await mountAndLogin();
  expect(mockDb.updateUserProfile).not.toHaveBeenCalled();
  expect(auth.user.autoLogout).toBe('15min'); // el login ya trae la opción guardada
});

test('usuario ya en "nunca": no escribe nada, solo deja la marca', async () => {
  mockDbUser.auto_logout = 'never';
  setupDb();
  await mountAndLogin();
  expect(mockDb.updateUserProfile).not.toHaveBeenCalled();
  expect(auth.user.autoLogout).toBe('never');
  expect(mockStore['@splitsmart/auto_logout_reset_v201_u1']).toBe('1');
});

test('valor vacío o desconocido en la base equivale a "nunca"', async () => {
  mockDbUser.auto_logout = null;
  setupDb();
  await mountAndLogin();
  expect(auth.user.autoLogout).toBe('never');
});
