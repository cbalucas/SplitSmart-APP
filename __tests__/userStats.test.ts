import { buildUserStats } from '../src/utils/userStats';

const ev = (id: string, currency: string, startDate: string) => ({ id, name: id, currency, startDate });

describe('buildUserStats', () => {
  const now = new Date(2026, 11, 15);
  const events = [ev('a', 'ARS', '2026-12-10'), ev('b', 'ARS', '2026-11-12'), ev('c', 'USD', '2026-11-18'), ev('d', 'ARS', '2026-12-12')];
  const expenses = [
    { eventId: 'a', amount: 100 }, { eventId: 'a', amount: 200 },
    { eventId: 'b', amount: 300 },
    { eventId: 'c', amount: 50 },
    { eventId: 'a', amount: 999, isActive: false },
  ];
  const counts = { a: 3, b: 2, c: 5 }; // d sin participantes

  it('promedia participantes sin contar eventos vacíos', () => {
    expect(buildUserStats(events, expenses, counts, now).avgParticipants).toBeCloseTo(10 / 3);
  });

  it('promedia por moneda sin mezclar y sin gastos inactivos', () => {
    const ars = buildUserStats(events, expenses, counts, now).byCurrency.find(c => c.currency === 'ARS')!;
    expect(ars.events).toBe(2);
    expect(ars.avgTotal).toBe(300); // (300 + 300) / 2
    expect(ars.avgPerPerson).toBe(125); // (100 + 150) / 2
    expect(buildUserStats(events, expenses, counts, now).byCurrency.map(c => c.currency)).toEqual(['ARS', 'USD']);
  });

  it('cuenta eventos por mes en los últimos 6 meses', () => {
    const m = buildUserStats(events, expenses, counts, now).perMonth;
    expect(m).toHaveLength(6);
    expect(m[5].count).toBe(2);
    expect(m[4].count).toBe(2);
  });

  it('sin datos devuelve ceros', () => {
    const s = buildUserStats([], [], {}, now);
    expect(s.avgParticipants).toBe(0);
    expect(s.byCurrency).toEqual([]);
    expect(s.recent).toEqual([]);
  });
});

import { topFriends } from '../src/utils/userStats';

describe('topFriends', () => {
  const members = {
    e1: [{ id: 'me', name: 'Yo', userId: 'u1' }, { id: 'a', name: 'Ana' }, { id: 'b', name: 'Beto' }],
    e2: [{ id: 'me', name: 'Yo', userId: 'u1' }, { id: 'a', name: 'Ana' }, { id: 'a', name: 'Ana' }],
    e3: [{ id: 'b', name: 'Beto' }, { id: 'c', name: 'Caro' }],
  };
  it('ordena por eventos, sin contarte y sin repetir dentro de un evento', () => {
    const top = topFriends(members, ['u1']);
    expect(top.map(t => [t.name, t.events])).toEqual([['Ana', 2], ['Beto', 2], ['Caro', 1]]);
  });
  it('limita a 10', () => {
    const many = { e: Array.from({ length: 15 }, (_, i) => ({ id: `p${i}`, name: `P${i}` })) };
    expect(topFriends(many)).toHaveLength(10);
  });
});

import { buildDataStats, categoryTotals } from '../src/utils/userStats';

describe('buildDataStats', () => {
  const evs = [
    { id: 'a', name: 'A', currency: 'ARS', startDate: '2026-12-10', status: 'active' },
    { id: 'b', name: 'B', currency: 'ARS', startDate: '2026-11-12', status: 'active', isLocked: true },
    { id: 'c', name: 'C', currency: 'USD', startDate: '2026-11-18', status: 'closed' },
    { id: 'd', name: 'D', currency: 'ARS', startDate: '2026-12-12', status: 'completed' },
  ];
  const exps = [
    { eventId: 'a', amount: 100, description: 'x', category: 'comida', date: '2026-12-10T15:00:00' },
    { eventId: 'a', amount: 200, description: 'y', category: 'comida', date: '2026-12-10T15:00:00' },
    { eventId: 'b', amount: 400, category: 'transporte' },
    { eventId: 'c', amount: 50 },
    { eventId: 'a', amount: 999, isActive: false },
  ];
  const d = buildDataStats(evs, exps, { a: 3, b: 2, c: 5 }, 7, new Date(2026, 11, 15));
  it('cuenta estados y todos los eventos', () => {
    expect([d.events, d.active, d.locked, d.closed]).toEqual([4, 1, 1, 2]);
  });
  it('totales por moneda y récords', () => {
    expect(d.expenses).toBe(4);
    expect(d.totals).toEqual([{ currency: 'ARS', total: 700 }, { currency: 'USD', total: 50 }]);
    expect(d.biggestExpense?.amount).toBe(400);
    expect(d.priciestEvent?.name).toBe('B');
    expect(d.biggestEvent).toEqual({ name: 'C', participants: 5 });
    expect(d.eventsWithoutExpenses).toBe(1);
    expect(d.monthsActive).toBe(2);
  });
  it('categorías por moneda', () => {
    expect(categoryTotals(evs, exps, 'ARS')).toEqual([
      { category: 'transporte', total: 400, count: 1 },
      { category: 'comida', total: 300, count: 2 },
    ]);
  });
});

describe('promedio de gasto por evento', () => {
  it('cuenta también los eventos sin participantes cargados', () => {
    const evs = [ev('a', 'ARS', '2026-12-10'), ev('b', 'ARS', '2026-12-11')];
    const exps = [{ eventId: 'a', amount: 100 }, { eventId: 'b', amount: 300 }];
    const ars = buildUserStats(evs, exps, { a: 2 }, new Date(2026, 11, 15)).byCurrency[0];
    expect(ars.avgTotal).toBe(200);
    expect(ars.avgPerPerson).toBe(50);
  });
});
