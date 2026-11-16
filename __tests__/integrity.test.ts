import { checkIntegrity, collectFixes, emptyDataset } from '../src/services/integrity/checkIntegrity';

const base = () => {
  const ds = emptyDataset();
  ds.events = [{ id: 'ev1', name: 'Asado', is_shared: 0 }];
  ds.participants = [{ id: 'a', name: 'Ana' }, { id: 'b', name: 'Beto' }];
  ds.event_participants = [
    { id: 'ep1', event_id: 'ev1', participant_id: 'a' },
    { id: 'ep2', event_id: 'ev1', participant_id: 'b' },
  ];
  ds.expenses = [{ id: 'x1', event_id: 'ev1', description: 'Carne', amount: 100, payer_id: 'a', payer_name: 'Ana', is_active: 1 }];
  ds.splits = [
    { id: 's1', expense_id: 'x1', participant_id: 'a', amount: 50 },
    { id: 's2', expense_id: 'x1', participant_id: 'b', amount: 50 },
  ];
  return ds;
};

describe('checkIntegrity', () => {
  it('un evento sano no tiene problemas', () => {
    const r = checkIntegrity(base());
    expect(r.issues).toEqual([]);
    expect(r.checkedEvents).toBe(1);
  });

  it('detecta pagador inexistente y ofrece crear reemplazo', () => {
    const ds = base();
    ds.expenses[0].payer_id = 'zzz';
    const r = checkIntegrity(ds);
    const issue = r.issues.find(i => i.code === 'MISSING_PARTICIPANT');
    expect(issue).toBeDefined();
    expect(issue!.fixes).toEqual([{ op: 'createParticipant', id: 'zzz', name: 'Ana' }]);
  });

  it('detecta repartos que no suman el gasto', () => {
    const ds = base();
    ds.splits[1].amount = 10;
    const r = checkIntegrity(ds);
    expect(r.issues.some(i => i.code === 'SPLIT_SUM_MISMATCH')).toBe(true);
  });

  it('detecta gasto sin repartos y evento sin participantes', () => {
    const ds = base();
    ds.splits = [];
    ds.event_participants = [];
    const codes = checkIntegrity(ds).issues.map(i => i.code);
    expect(codes).toContain('EXPENSE_NO_SPLITS');
    expect(codes).toContain('EVENT_NO_PARTICIPANTS');
  });

  it('detecta huérfanos (import cortado) y los borra en cascada', () => {
    const ds = base();
    ds.expenses.push({ id: 'x2', event_id: 'gone', description: 'Huérfano', amount: 10, payer_id: 'a', is_active: 1 });
    ds.splits.push({ id: 's3', expense_id: 'x2', participant_id: 'a', amount: 10 });
    ds.splits.push({ id: 's4', expense_id: 'nope', participant_id: 'a', amount: 5 });
    const r = checkIntegrity(ds);
    const fixes = collectFixes(r.issues);
    expect(fixes).toEqual(expect.arrayContaining([
      { op: 'delete', table: 'expenses', key: 'x2' },
      { op: 'delete', table: 'splits', key: 's3' },
      { op: 'delete', table: 'splits', key: 's4' },
    ]));
  });

  it('detecta participante duplicado en el evento', () => {
    const ds = base();
    ds.event_participants.push({ id: 'ep3', event_id: 'ev1', participant_id: 'a' });
    const r = checkIntegrity(ds);
    expect(r.issues.find(i => i.code === 'DUPLICATE_EVENT_PARTICIPANT')!.fixes).toEqual([{ op: 'delete', table: 'event_participants', key: 'ep3' }]);
  });

  it('el alcance por evento ignora otros eventos y huérfanos globales', () => {
    const ds = base();
    ds.events.push({ id: 'ev2', name: 'Otro' });
    ds.splits.push({ id: 's9', expense_id: 'nope', participant_id: 'a', amount: 1 });
    const r = checkIntegrity(ds, ['ev1']);
    expect(r.checkedEvents).toBe(1);
    expect(r.issues.some(i => i.eventId === 'ev2')).toBe(false);
    expect(r.issues.some(i => i.code === 'ORPHAN_SPLIT')).toBe(false);
  });

  it('collectFixes crea reemplazos antes de borrar y deduplica', () => {
    const fixes = collectFixes([
      { severity: 'error', code: 'A', message: '', fixes: [{ op: 'delete', table: 'splits', key: 's1' }, { op: 'createParticipant', id: 'p', name: 'P' }] },
      { severity: 'error', code: 'B', message: '', fixes: [{ op: 'createParticipant', id: 'p', name: 'P' }, { op: 'delete', table: 'splits', key: 's1' }] },
    ]);
    expect(fixes).toEqual([{ op: 'createParticipant', id: 'p', name: 'P' }, { op: 'delete', table: 'splits', key: 's1' }]);
  });
});
