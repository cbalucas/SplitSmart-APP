import { buildSummary, debtsMessage, eventMessage, groupByEvent, groupByPayer, EventSnapshot } from '../src/screens/Home/dashboard/summary';

const participants = [
  { id: 'me', name: 'Yo' }, { id: 'ana', name: 'Ana' }, { id: 'leo', name: 'Leo' },
  { id: 'kid', name: 'Hijo', parentParticipantId: 'me' },
];

const settlement = (from: string, to: string, amount: number, isPaid = false) =>
  ({ fromParticipantId: from, toParticipantId: to, fromParticipantName: from, toParticipantName: to, amount, isPaid });

const snapshot = (extra: Partial<EventSnapshot> = {}): EventSnapshot => ({
  event: { id: 'ev', name: 'Asado', currency: 'ARS', status: 'active' },
  participants,
  expenses: [{ amount: 100 }],
  settlements: [],
  assignments: [],
  activities: [],
  ...extra,
});

const isMe = (p: { id: string }) => p.id === 'me';

describe('buildSummary', () => {
  it('suma lo que me deben y lo que debo, sin contar lo pagado ni lo ajeno', () => {
    const result = buildSummary([snapshot({
      settlements: [settlement('ana', 'me', 40), settlement('me', 'leo', 15), settlement('ana', 'leo', 99), settlement('leo', 'me', 7, true)],
    })], isMe);
    expect(result.owedToMe).toEqual({ ARS: 40 });
    expect(result.iOwe).toEqual({ ARS: 15 });
    expect(result.debtsToMe.map(d => d.name)).toEqual(['Ana']);
    expect(result.myDebts.map(d => d.name)).toEqual(['Leo']);
  });

  it('con consolidación cobra de quien paga, e ignora los pagos a sí mismo', () => {
    const result = buildSummary([snapshot({
      settlements: [settlement('ana', 'me', 40), settlement('leo', 'me', 10)],
      assignments: [{ debtorId: 'ana', payerId: 'leo' }, { debtorId: 'leo', payerId: 'me' }],
    })], isMe);
    expect(result.debtsToMe.map(d => [d.name, d.amount])).toEqual([['Leo', 40]]);
  });

  it('avisa los eventos en los que no sabe quién soy', () => {
    const result = buildSummary([snapshot({ settlements: [settlement('ana', 'leo', 5)] })], () => false);
    expect(result.unknownMe).toBe(1);
    expect(result.owedToMe).toEqual({});
  });

  it('ignora las liquidaciones de un evento sin gastos', () => {
    const result = buildSummary([snapshot({ expenses: [], settlements: [settlement('ana', 'me', 40)] })], isMe);
    expect(result.owedToMe).toEqual({});
  });

  it('lista pendientes solo de eventos editables', () => {
    const tasks = { expenses: [{ amount: 0 }], activities: [{ assignedParticipantIds: [] }, { assignedParticipantIds: ['ana'] }] };
    const open = buildSummary([snapshot(tasks)], isMe);
    expect(open.withoutAmount[0].count).toBe(1);
    expect(open.unassigned[0].count).toBe(1);
    const locked = buildSummary([snapshot({ ...tasks, event: { id: 'ev', name: 'Asado', currency: 'ARS', status: 'active', isLocked: true } })], isMe);
    expect(locked.withoutAmount).toEqual([]);
    expect(locked.unassigned).toEqual([]);
  });
});

describe('pagos pendientes de todos', () => {
  it('lista solo los de eventos bloqueados o cerrados, y los agrupa por quien paga', () => {
    const settlements = [settlement('ana', 'leo', 30), settlement('ana', 'me', 10)];
    const result = buildSummary([
      snapshot({ settlements }),
      snapshot({ event: { id: 'b', name: 'Viaje', currency: 'ARS', status: 'active', isLocked: true }, settlements: [settlement('ana', 'leo', 5)] }),
      snapshot({ event: { id: 'c', name: 'Viejo', currency: 'ARS', status: 'archived' }, settlements }),
    ], isMe);
    // El primer evento está abierto: no entra
    expect(result.payments).toHaveLength(3);
    expect(result.payments.map(p => p.eventName)).not.toContain('Asado');
    const [ana] = groupByPayer(result.payments);
    expect(ana).toMatchObject({ name: 'Ana', totals: { ARS: 45 } });
    expect(ana.payments.map(p => p.eventName)).toEqual(expect.arrayContaining(['Viaje', 'Viejo']));
  });
});

describe('mensaje de todo lo que debe', () => {
  it('detalla cada pago con el evento, su fecha y el alias, y suma el total', () => {
    const [group] = groupByPayer([
      { eventId: 'a', eventName: 'Asado', eventDate: '2020-12-12T12:00:00', currency: 'ARS', amount: 30, from: 'Ana', to: 'Leo', toAlias: 'leo.mp' },
      { eventId: 'b', eventName: 'Viaje', currency: 'ARS', amount: 5, from: 'Ana', to: 'Yo', fromPhone: '+5491100000000' },
    ]);
    expect(group.phone).toBe('+5491100000000');
    const text = debtsMessage(group, { intro: 'Hola {name}', line: '{amount} a {to} — {event}', alias: ' ({alias})', total: 'Total: {total}' }, amount => `$${amount}`, 'es');
    const lines = text.split('\n');
    expect(lines[0]).toBe('Hola Ana');
    expect(lines[1]).toMatch(/^\$30 a Leo — Asado \(12.*20\) \(leo\.mp\)$/);
    expect(lines[2]).toBe('$5 a Yo — Viaje');
    expect(lines[3]).toBe('Total: $35');
  });
});

describe('agrupado por evento', () => {
  it('separa eventos con el mismo nombre y arma el mensaje de cada uno', () => {
    const payment = { eventName: 'Asado', currency: 'ARS', amount: 30, from: 'Ana', to: 'Leo' };
    const groups = groupByEvent([
      { ...payment, eventId: 'a', eventDate: '2020-01-10T12:00:00' },
      { ...payment, eventId: 'b', eventDate: '2020-03-10T12:00:00', toAlias: 'leo.mp' },
    ]);
    expect(groups.map(g => g.eventId)).toEqual(['b', 'a']);
    const text = eventMessage(groups[0], { intro: '{event}', line: '{from}>{to} {amount}', alias: ' ({alias})', total: 'Total {total}' }, amount => `$${amount}`, 'es');
    const lines = text.split('\n');
    expect(lines[0]).toMatch(/^Asado \(10.*20\)$/);
    expect(lines.slice(1)).toEqual(['Ana>Leo $30 (leo.mp)', 'Total $30']);
  });
});
