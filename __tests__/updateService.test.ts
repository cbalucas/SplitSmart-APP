/**
 * Aviso de nueva versión: se usa la versión más nueva entre Play Store y GitHub.
 */
jest.mock('react-native', () => ({ Platform: { OS: 'android' }, Linking: { openURL: jest.fn() } }));
jest.mock('../src/services/alertService', () => ({ showAlert: jest.fn() }));

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { fetchVersionInfo, checkForUpdate } = require('../src/services/UpdateService');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { showAlert } = require('../src/services/alertService');

const playHtml = (v: string) => ({ ok: true, text: async () => `<span itemprop="softwareVersion">${v}</span>` });
const githubJson = (v: string) => ({ ok: true, json: async () => ({ version: v, playStoreUrl: 'u', forceUpdate: false }) });

const mockFetch = (play: any, github: any) => {
  (globalThis as any).fetch = jest.fn(async (url: string) => (String(url).includes('play.google.com') ? play : github));
};

beforeEach(() => (showAlert as jest.Mock).mockReset());

test('Play devuelve una versión vieja y GitHub la nueva: gana la nueva', async () => {
  mockFetch(playHtml('2.0.0'), githubJson('2.0.1'));
  expect((await fetchVersionInfo()).version).toBe('2.0.1');
});

test('Play más nueva que GitHub: gana Play', async () => {
  mockFetch(playHtml('2.0.2'), githubJson('2.0.1'));
  expect((await fetchVersionInfo()).version).toBe('2.0.2');
});

test('Play falla: usa GitHub', async () => {
  mockFetch({ ok: false }, githubJson('2.0.1'));
  expect((await fetchVersionInfo()).version).toBe('2.0.1');
});

test('GitHub falla: usa Play', async () => {
  mockFetch(playHtml('2.0.1'), { ok: false });
  expect((await fetchVersionInfo()).version).toBe('2.0.1');
});

test('ambas fallan: null y no avisa', async () => {
  mockFetch({ ok: false }, { ok: false });
  expect(await fetchVersionInfo()).toBeNull();
  await checkForUpdate('2.0.0');
  expect(showAlert).not.toHaveBeenCalled();
});

test('instalada 2.0.0 con 2.0.1 disponible: muestra el aviso; con 2.0.1 instalada, no', async () => {
  mockFetch(playHtml('2.0.0'), githubJson('2.0.1'));
  await checkForUpdate('2.0.0');
  expect(showAlert).toHaveBeenCalledTimes(1);
  (showAlert as jest.Mock).mockReset();
  await checkForUpdate('2.0.1');
  expect(showAlert).not.toHaveBeenCalled();
});
