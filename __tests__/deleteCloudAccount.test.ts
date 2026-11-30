/**
 * Pruebas de AuthContext.deleteCloudAccount (lado cliente).
 * Se ejercita a través del contexto con dependencias nativas simuladas.
 */
import React from 'react';

const mockInvoke = jest.fn();
const mockGetSession = jest.fn();

jest.mock('../src/services/supabase', () => ({
  supabase: {
    auth: {
      getSession: (...a: any[]) => mockGetSession(...a),
      signOut: jest.fn().mockResolvedValue({}),
      onAuthStateChange: jest.fn(() => ({ data: { subscription: { unsubscribe: jest.fn() } } })),
    },
    functions: { invoke: (...a: any[]) => mockInvoke(...a) },
  },
}));
jest.mock('../src/services/DatabaseFactory', () => ({ databaseService: {} }));
jest.mock('../src/services/googleSignIn', () => ({
  isNativeGoogleSignInAvailable: () => false,
  nativeGoogleSignIn: jest.fn(),
  nativeGoogleSignOut: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(), setItem: jest.fn(), removeItem: jest.fn() }));
jest.mock('expo-local-authentication', () => ({}));
jest.mock('expo-web-browser', () => ({ maybeCompleteAuthSession: jest.fn() }));
jest.mock('expo-linking', () => ({}));

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { AuthProvider, useAuth } = require('../src/context/AuthContext');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const TestRenderer = require('react-test-renderer');

async function getDeleteFn(): Promise<() => Promise<void>> {
  let fn: any;
  const Probe = () => {
    fn = useAuth().deleteCloudAccount;
    return null;
  };
  await TestRenderer.act(async () => {
    TestRenderer.create(React.createElement(AuthProvider, null, React.createElement(Probe)));
  });
  return fn;
}

beforeEach(() => {
  mockInvoke.mockReset();
  mockGetSession.mockReset();
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

test('cuenta solo local (sin sesión): no llama a la nube y no falla', async () => {
  mockGetSession.mockResolvedValue({ data: { session: null } });
  const del = await getDeleteFn();
  await expect(del()).resolves.toBeUndefined();
  expect(mockInvoke).not.toHaveBeenCalled();
});

test('con sesión: invoca la función delete-account por POST', async () => {
  mockGetSession.mockResolvedValue({ data: { session: { user: { id: 'u1' } } } });
  mockInvoke.mockResolvedValue({ data: { ok: true }, error: null });
  const del = await getDeleteFn();
  await expect(del()).resolves.toBeUndefined();
  expect(mockInvoke).toHaveBeenCalledWith('delete-account', { method: 'POST' });
});

test('error de red/función: lanza (la app NO debe borrar lo local)', async () => {
  mockGetSession.mockResolvedValue({ data: { session: { user: { id: 'u1' } } } });
  mockInvoke.mockResolvedValue({ data: null, error: { message: 'Failed to send a request' } });
  const del = await getDeleteFn();
  await expect(del()).rejects.toThrow('Failed to send a request');
});

test('la función responde 200 pero con {error}: también lanza', async () => {
  mockGetSession.mockResolvedValue({ data: { session: { user: { id: 'u1' } } } });
  mockInvoke.mockResolvedValue({ data: { error: 'delete_failed', detail: 'fk violation' }, error: null });
  const del = await getDeleteFn();
  await expect(del()).rejects.toThrow('fk violation');
});
