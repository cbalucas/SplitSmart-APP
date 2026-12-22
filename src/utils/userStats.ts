/** Estadísticas del usuario: promedios y series para los gráficos de Perfil. Solo cálculo. */

export interface StatEvent { id: string; name: string; currency: string; createdAt?: string; startDate?: string; status?: string; isLocked?: boolean }
export interface StatExpense { eventId: string; amount: number; isActive?: boolean; description?: string; category?: string; date?: string }

export interface EventStat {
  id: string;
  name: string;
  currency: string;
  date: number;
  participants: number;
  total: number;
  perPerson: number;
}

export interface CurrencyAverage {
  currency: string;
  /** Promedio del gasto total de un evento */
  avgTotal: number;
  /** Promedio de lo que le toca a cada participante en un evento */
  avgPerPerson: number;
  events: number;
}

export interface UserStats {
  /** Promedio de participantes por evento (solo eventos con participantes) */
  avgParticipants: number;
  /** Promedio por moneda, la más usada primero */
  byCurrency: CurrencyAverage[];
  /** Eventos de los últimos meses, del más viejo al más nuevo */
  perMonth: { key: string; month: number; count: number }[];
  /** Últimos eventos, del más viejo al más nuevo */
  recent: EventStat[];
}

const eventDate = (e: StatEvent): number => {
  const ms = new Date(e.startDate || e.createdAt || Date.now()).getTime();
  return isNaN(ms) ? Date.now() : ms;
};

export function buildUserStats(
  events: StatEvent[],
  expenses: StatExpense[],
  participantCounts: Record<string, number>,
  now: Date = new Date(),
  months = 6,
  recentCount = 6,
): UserStats {
  const totals = new Map<string, number>();
  for (const x of expenses) {
    if (x.isActive === false) continue;
    totals.set(x.eventId, (totals.get(x.eventId) || 0) + (Number(x.amount) || 0));
  }

  const stats: EventStat[] = events
    .map(e => {
      const participants = participantCounts[e.id] || 0;
      const total = totals.get(e.id) || 0;
      return {
        id: e.id,
        name: e.name,
        currency: e.currency,
        date: eventDate(e),
        participants,
        total,
        perPerson: participants > 0 ? total / participants : 0,
      };
    })
    .sort((a, b) => a.date - b.date);

  const withPeople = stats.filter(s => s.participants > 0);
  const avgParticipants = withPeople.length
    ? withPeople.reduce((sum, s) => sum + s.participants, 0) / withPeople.length
    : 0;

  // Las monedas no se mezclan: un promedio por cada una.
  // El gasto por evento cuenta todos los eventos con gastos; el pago por persona, los que tienen participantes.
  const spent = stats.filter(s => s.total > 0);
  const currencies = [...new Set(spent.map(s => s.currency))];
  const byCurrency: CurrencyAverage[] = currencies
    .map(currency => {
      const all = spent.filter(s => s.currency === currency);
      const people = all.filter(s => s.participants > 0);
      return {
        currency,
        events: all.length,
        avgTotal: all.reduce((sum, s) => sum + s.total, 0) / all.length,
        avgPerPerson: people.length ? people.reduce((sum, s) => sum + s.perPerson, 0) / people.length : 0,
      };
    })
    .sort((a, b) => b.events - a.events);

  const perMonth: UserStats['perMonth'] = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    perMonth.push({ key: `${d.getFullYear()}-${d.getMonth()}`, month: d.getMonth(), count: 0 });
  }
  for (const s of stats) {
    const d = new Date(s.date);
    const slot = perMonth.find(m => m.key === `${d.getFullYear()}-${d.getMonth()}`);
    if (slot) slot.count += 1;
  }

  return { avgParticipants, byCurrency, perMonth, recent: stats.slice(-recentCount) };
}

export interface TopFriend { id: string; name: string; events: number }

/** Top de participantes que más se repiten en tus eventos (sin contarte a vos). Empates: por nombre. */
export function topFriends(
  members: Record<string, { id: string; name: string; userId?: string }[]>,
  myUserIds: (string | undefined)[] = [],
  limit = 10,
): TopFriend[] {
  const mine = new Set(myUserIds.filter(Boolean) as string[]);
  const count = new Map<string, TopFriend>();
  for (const list of Object.values(members)) {
    const seen = new Set<string>();
    for (const m of list) {
      if (seen.has(m.id) || (m.userId && mine.has(m.userId))) continue;
      seen.add(m.id);
      const cur = count.get(m.id);
      if (cur) cur.events += 1;
      else count.set(m.id, { id: m.id, name: m.name, events: 1 });
    }
  }
  return [...count.values()]
    .sort((a, b) => b.events - a.events || a.name.localeCompare(b.name))
    .slice(0, limit);
}

export interface DataStats {
  events: number;
  /** Eventos por estado: abiertos, bloqueados y cerrados (completados o archivados) */
  active: number; locked: number; closed: number;
  expenses: number;
  /** Personas distintas con las que compartiste algún evento (sin contarte) */
  /** Cuentas que ingresaron con un código a tus eventos (null: sin conexión) */
  people: number | null;
  avgExpensesPerEvent: number;
  eventsWithoutExpenses: number;
  /** Primer evento y meses de uso */
  firstEvent?: number;
  monthsActive: number;
  /** Total gastado por moneda, la más usada primero */
  totals: { currency: string; total: number }[];
  biggestExpense?: { description: string; amount: number; currency: string; event: string };
  priciestEvent?: { name: string; total: number; currency: string };
  biggestEvent?: { name: string; participants: number };
  /** Mes (0-11) con más eventos */
  busiestMonth?: { month: number; count: number };
}

export function buildDataStats(
  events: StatEvent[],
  expenses: StatExpense[],
  participantCounts: Record<string, number>,
  people: number | null,
  now: Date = new Date(),
): DataStats {
  const byId = new Map(events.map(e => [e.id, e]));
  const live = expenses.filter(x => x.isActive !== false && byId.has(x.eventId));
  const totals = new Map<string, number>();
  const perEvent = new Map<string, number>();
  const monthCount: number[] = Array(12).fill(0);
  let biggest: DataStats['biggestExpense'];

  for (const x of live) {
    const ev = byId.get(x.eventId)!;
    const amount = Number(x.amount) || 0;
    totals.set(ev.currency, (totals.get(ev.currency) || 0) + amount);
    perEvent.set(ev.id, (perEvent.get(ev.id) || 0) + amount);
    if (!biggest || amount > biggest.amount) biggest = { description: x.description || '', amount, currency: ev.currency, event: ev.name };
  }

  let active = 0, locked = 0, closed = 0;
  for (const e of events) {
    if (e.status && e.status !== 'active') closed += 1;
    else if (e.isLocked) locked += 1;
    else active += 1;
    monthCount[new Date(eventDate(e)).getMonth()] += 1;
  }

  const dates = events.map(eventDate);
  const first = dates.length ? Math.min(...dates) : undefined;
  const f = first !== undefined ? new Date(first) : undefined;
  const monthsActive = f ? Math.max(1, (now.getFullYear() - f.getFullYear()) * 12 + (now.getMonth() - f.getMonth()) + 1) : 0;

  const peak = (arr: number[]) => {
    const max = Math.max(...arr);
    return max > 0 ? { index: arr.indexOf(max), count: max } : undefined;
  };
  const m = peak(monthCount);

  let priciest: DataStats['priciestEvent'];
  for (const [id, total] of perEvent) {
    if (!priciest || total > priciest.total) priciest = { name: byId.get(id)!.name, total, currency: byId.get(id)!.currency };
  }
  let crowd: DataStats['biggestEvent'];
  for (const e of events) {
    const n = participantCounts[e.id] || 0;
    if (n > 0 && (!crowd || n > crowd.participants)) crowd = { name: e.name, participants: n };
  }

  return {
    events: events.length, active, locked, closed,
    expenses: live.length,
    people,
    avgExpensesPerEvent: events.length ? live.length / events.length : 0,
    eventsWithoutExpenses: events.filter(e => !perEvent.has(e.id)).length,
    firstEvent: first, monthsActive,
    totals: [...totals.entries()].map(([currency, total]) => ({ currency, total })).sort((a, b) => b.total - a.total),
    biggestExpense: biggest, priciestEvent: priciest, biggestEvent: crowd,
    busiestMonth: m ? { month: m.index, count: m.count } : undefined,
  };
}

export interface CategoryTotal { category: string; total: number; count: number }

/** Gasto por categoría en una moneda (las monedas no se mezclan), de mayor a menor */
export function categoryTotals(
  events: StatEvent[],
  expenses: StatExpense[],
  currency: string,
  limit = 6,
  /** Para gastos sin categoría (o en "otros"): la que sugiere su descripción */
  guess?: (description: string) => string,
): CategoryTotal[] {
  const ids = new Set(events.filter(e => e.currency === currency).map(e => e.id));
  const map = new Map<string, CategoryTotal>();
  for (const x of expenses) {
    if (x.isActive === false || !ids.has(x.eventId)) continue;
    let key = x.category || 'otros';
    if (key === 'otros' && guess && x.description) key = guess(x.description);
    const cur = map.get(key) || { category: key, total: 0, count: 0 };
    cur.total += Number(x.amount) || 0;
    cur.count += 1;
    map.set(key, cur);
  }
  return [...map.values()].sort((a, b) => b.total - a.total).slice(0, limit);
}
