jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: async () => null, setItem: async () => {} }));
jest.mock('../src/context/AuthContext', () => ({ useAuth: () => ({ user: null }) }));

import { flagValue, isDeveloper } from '../src/design/featureFlags';

const flag = { key: 'x', title: 'X', description: '', defaultValue: false, visible: true, available: true };

describe('featureFlags', () => {
  it('reconoce solo al usuario de desarrollo', () => {
    expect(isDeveloper(' CBalucas@gmail.com ')).toBe(true);
    expect(isDeveloper('otra@gmail.com')).toBe(false);
    expect(isDeveloper(undefined)).toBe(false);
  });

  it('aplica lo elegido solo al desarrollador y mientras la flag esté visible', () => {
    expect(flagValue(flag, { x: true }, true)).toBe(true);
    expect(flagValue(flag, { x: true }, false)).toBe(false);
    expect(flagValue({ ...flag, visible: false }, { x: true }, true)).toBe(false);
    expect(flagValue({ ...flag, available: false }, { x: true }, true)).toBe(false);
    expect(flagValue(undefined, {}, true)).toBe(false);
  });
});
