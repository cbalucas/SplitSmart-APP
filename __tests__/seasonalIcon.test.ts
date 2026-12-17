import { seasonalIconFor } from '../src/utils/seasonalIcon';

describe('seasonalIconFor', () => {
  it.each([
    [new Date(2026, 10, 30, 23, 59), 'Default'],
    [new Date(2026, 11, 1), 'Xmas'],
    [new Date(2026, 11, 25, 23, 59), 'Xmas'],
    [new Date(2026, 11, 26), 'NewYear'],
    [new Date(2027, 0, 1, 23, 59), 'NewYear'],
    [new Date(2027, 0, 2), 'Default'],
    [new Date(2027, 11, 1), 'Xmas'],
  ])('%s → %s', (date, expected) => {
    expect(seasonalIconFor(date)).toBe(expected);
  });
});
