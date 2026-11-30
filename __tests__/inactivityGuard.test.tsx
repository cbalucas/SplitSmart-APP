/**
 * Cierre automático por inactividad (InactivityGuard).
 */
import React from 'react';
import { AppState } from 'react-native';

const mockLogout = jest.fn();
const mockShowAlert = jest.fn();
let mockAutoLogout: string = 'never';

jest.mock('../src/context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u1', autoLogout: mockAutoLogout }, logout: mockLogout }),
}));
jest.mock('../src/context/LanguageContext', () => ({
  useLanguage: () => ({ t: (k: string) => k }),
}));
jest.mock('../src/services/alertService', () => ({
  showAlert: (...a: any[]) => mockShowAlert(...a),
}));

// eslint-disable-next-line @typescript-eslint/no-var-requires
const InactivityGuard = require('../src/components/InactivityGuard').default;
// eslint-disable-next-line @typescript-eslint/no-var-requires
const TestRenderer = require('react-test-renderer');

const MIN = 60000;
let appStateHandler: ((s: string) => void) | undefined;
let renderer: any;

const mount = () => {
  TestRenderer.act(() => {
    renderer = TestRenderer.create(React.createElement(InactivityGuard, null, null));
  });
};
const findGuardView = () =>
  renderer.root.findAll((n: any) => typeof n.props.onStartShouldSetResponderCapture === 'function')[0];
const touch = () => {
  const view = findGuardView();
  view.props.onStartShouldSetResponderCapture();
};

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-12-01T10:00:00Z'));
  mockLogout.mockReset();
  mockShowAlert.mockReset();
  appStateHandler = undefined;
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, h: any) => {
    appStateHandler = h;
    return { remove: jest.fn() };
  }) as any);
});
afterEach(() => {
  TestRenderer.act(() => renderer?.unmount());
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test('"never": nunca cierra sesión', () => {
  mockAutoLogout = 'never';
  mount();
  TestRenderer.act(() => { jest.advanceTimersByTime(120 * MIN); });
  expect(mockLogout).not.toHaveBeenCalled();
});

test('5 min sin tocar: cierra sesión y avisa', () => {
  mockAutoLogout = '5min';
  mount();
  TestRenderer.act(() => { jest.advanceTimersByTime(4 * MIN); });
  expect(mockLogout).not.toHaveBeenCalled();
  TestRenderer.act(() => { jest.advanceTimersByTime(1.5 * MIN); });
  expect(mockLogout).toHaveBeenCalledTimes(1);
  expect(mockShowAlert).toHaveBeenCalledTimes(1);
});

test('un toque reinicia el contador', () => {
  mockAutoLogout = '5min';
  mount();
  TestRenderer.act(() => { jest.advanceTimersByTime(4 * MIN); });
  touch();
  TestRenderer.act(() => { jest.advanceTimersByTime(4 * MIN); });
  expect(mockLogout).not.toHaveBeenCalled();
  TestRenderer.act(() => { jest.advanceTimersByTime(2 * MIN); });
  expect(mockLogout).toHaveBeenCalledTimes(1);
});

test('el toque no se queda con el gesto (devuelve false)', () => {
  mockAutoLogout = '5min';
  mount();
  const view = findGuardView();
  expect(view.props.onStartShouldSetResponderCapture()).toBe(false);
});

test('al volver del segundo plano pasado el límite: cierra sesión', () => {
  mockAutoLogout = '15min';
  mount();
  jest.setSystemTime(new Date('2026-12-01T10:20:00Z')); // pasaron 20 min con la app dormida
  TestRenderer.act(() => { appStateHandler?.('active'); });
  expect(mockLogout).toHaveBeenCalledTimes(1);
});

test('al volver del segundo plano dentro del límite: sigue la sesión', () => {
  mockAutoLogout = '15min';
  mount();
  jest.setSystemTime(new Date('2026-12-01T10:10:00Z'));
  TestRenderer.act(() => { appStateHandler?.('active'); });
  expect(mockLogout).not.toHaveBeenCalled();
});
