/**
 * checkIntegrity.ts
 *
 * Verificador de integridad de eventos. Lógica PURA (sin acceso a BD) para que la
 * compartan la app móvil (SQLite) y la web (IndexedDB) y sea testeable.
 *
 * Recibe filas crudas (snake_case, tal como están en las tablas) y devuelve la
 * lista de problemas, cada uno con (si es seguro) una reparación NO destructiva:
 *   - createParticipant: crea un participante reemplazo para una referencia rota.
 *   - delete: elimina filas huérfanas (cuyo padre ya no existe) o duplicadas.
 * Los descuadres de montos NO se reparan automáticamente (requieren criterio humano).
 */

export interface IntegrityDataset {
  events: any[];
  participants: any[];
  event_participants: any[];
  expenses: any[];
  splits: any[];
  expense_payers: any[];
  settlements: any[];
  activities: any[];
  activity_participants: any[];
  consolidation_assignments: any[];
}

export type IntegrityTable = Exclude<keyof IntegrityDataset, 'events' | 'participants'> | 'participants' | 'events';

export type IntegrityFix =
  | { op: 'createParticipant'; id: string; name: string }
  | { op: 'delete'; table: IntegrityTable; key: string | number };

export type IntegritySeverity = 'error' | 'warning';

export interface IntegrityIssue {
  severity: IntegritySeverity;
  code: string;
  eventId?: string;
  eventName?: string;
  /** Texto por defecto (es); la UI usa formatIssue(issue, idioma) con `code` + `params`. */
  message: string;
  params?: Record<string, string | number>;
  fixes?: IntegrityFix[];
}

export interface IntegrityReport {
  checkedEvents: number;
  issues: IntegrityIssue[];
  errors: number;
  warnings: number;
  fixable: number;
}

import { formatIssue, summarizeReport as summarizeLocalized } from './messages';

const AMOUNT_TOLERANCE = 0.05;

export function emptyDataset(): IntegrityDataset {
  return {
    events: [], participants: [], event_participants: [], expenses: [], splits: [],
    expense_payers: [], settlements: [], activities: [], activity_participants: [],
    consolidation_assignments: [],
  };
}

const isActive = (e: any) => e.is_active === undefined || e.is_active === null || e.is_active === 1 || e.is_active === true;

/**
 * @param ds       datos crudos
 * @param scopeEventIds si se indica, solo se reportan problemas de esos eventos
 */
export function checkIntegrity(ds: IntegrityDataset, scopeEventIds?: string[]): IntegrityReport {
  const issues: IntegrityIssue[] = [];
  const scope = scopeEventIds ? new Set(scopeEventIds) : null;
  const inScope = (eventId?: string) => !scope || (eventId !== undefined && scope.has(eventId));

  const eventById = new Map<string, any>(ds.events.map(e => [e.id, e]));
  const participantIds = new Set<string>(ds.participants.map(p => p.id));
  const expenseById = new Map<string, any>(ds.expenses.map(e => [e.id, e]));
  const activityById = new Map<string, any>(ds.activities.map(a => [a.id, a]));

  const epByEvent = new Map<string, any[]>();
  for (const ep of ds.event_participants) {
    const list = epByEvent.get(ep.event_id) || [];
    list.push(ep);
    epByEvent.set(ep.event_id, list);
  }
  const splitsByExpense = new Map<string, any[]>();
  for (const sp of ds.splits) {
    const list = splitsByExpense.get(sp.expense_id) || [];
    list.push(sp);
    splitsByExpense.set(sp.expense_id, list);
  }
  const payersByExpense = new Map<string, any[]>();
  for (const py of ds.expense_payers) {
    const list = payersByExpense.get(py.expense_id) || [];
    list.push(py);
    payersByExpense.set(py.expense_id, list);
  }

  const evName = (id?: string) => (id ? eventById.get(id)?.name : undefined);
  const add = (issue: IntegrityIssue) => {
    if (issue.eventId !== undefined && !inScope(issue.eventId)) return;
    if (issue.eventId === undefined && scope) return;
    issue.eventName = issue.eventName ?? evName(issue.eventId);
    issues.push(issue);
  };

  // ── Referencias rotas a participantes → se crea un reemplazo (no destructivo) ──
  const missingParticipants = new Map<string, { name: string; eventId?: string }>();
  const needParticipant = (id: string | null | undefined, nameHint: string | undefined, eventId?: string) => {
    if (!id || participantIds.has(id)) return false;
    if (!missingParticipants.has(id)) missingParticipants.set(id, { name: nameHint || '?', eventId });
    return true;
  };
  const brokenParticipantIssue = (id: string, where: string, eventId?: string, desc?: string) => {
    add({
      severity: 'error', code: 'MISSING_PARTICIPANT', eventId, message: '',
      params: { where, desc: desc || '', id: id.slice(0, 8) },
      fixes: [{ op: 'createParticipant', id, name: missingParticipants.get(id)?.name || '?' }],
    });
  };

  // ── Huérfanos: filas cuyo padre ya no existe → se eliminan ─────────────────────
  for (const ex of ds.expenses) {
    if (!eventById.has(ex.event_id)) {
      if (scope) continue;
      const fixes: IntegrityFix[] = [
        ...(splitsByExpense.get(ex.id) || []).map(s => ({ op: 'delete', table: 'splits', key: s.id } as IntegrityFix)),
        ...(payersByExpense.get(ex.id) || []).map(s => ({ op: 'delete', table: 'expense_payers', key: s.id } as IntegrityFix)),
        { op: 'delete', table: 'expenses', key: ex.id },
      ];
      add({ severity: 'error', code: 'ORPHAN_EXPENSE', message: '', params: { desc: ex.description }, fixes });
    }
  }
  for (const sp of ds.splits) {
    if (!expenseById.has(sp.expense_id) && !scope) {
      add({ severity: 'error', code: 'ORPHAN_SPLIT', message: '', fixes: [{ op: 'delete', table: 'splits', key: sp.id }] });
    }
  }
  for (const py of ds.expense_payers) {
    if (!expenseById.has(py.expense_id) && !scope) {
      add({ severity: 'error', code: 'ORPHAN_PAYER', message: '', fixes: [{ op: 'delete', table: 'expense_payers', key: py.id }] });
    }
  }
  for (const ep of ds.event_participants) {
    if (!eventById.has(ep.event_id) && !scope) {
      add({ severity: 'error', code: 'ORPHAN_EVENT_PARTICIPANT', message: '', fixes: [{ op: 'delete', table: 'event_participants', key: ep.id }] });
    }
  }
  for (const st of ds.settlements) {
    if (!eventById.has(st.event_id) && !scope) {
      add({ severity: 'error', code: 'ORPHAN_SETTLEMENT', message: '', fixes: [{ op: 'delete', table: 'settlements', key: st.id }] });
    }
  }
  for (const ca of ds.consolidation_assignments) {
    if (!eventById.has(ca.event_id) && !scope) {
      add({ severity: 'error', code: 'ORPHAN_CONSOLIDATION', message: '', fixes: [{ op: 'delete', table: 'consolidation_assignments', key: ca.id }] });
    }
  }
  for (const ac of ds.activities) {
    if (!eventById.has(ac.event_id) && !scope) {
      const fixes: IntegrityFix[] = [
        ...ds.activity_participants.filter(x => x.activity_id === ac.id).map(x => ({ op: 'delete', table: 'activity_participants', key: x.id } as IntegrityFix)),
        { op: 'delete', table: 'activities', key: ac.id },
      ];
      add({ severity: 'error', code: 'ORPHAN_ACTIVITY', message: '', params: { desc: ac.title }, fixes });
    }
  }
  for (const ap of ds.activity_participants) {
    if (!activityById.has(ap.activity_id) && !scope) {
      add({ severity: 'error', code: 'ORPHAN_ACTIVITY_PARTICIPANT', message: '', fixes: [{ op: 'delete', table: 'activity_participants', key: ap.id }] });
    }
  }

  // ── Chequeos por evento ────────────────────────────────────────────────────────
  for (const ev of ds.events) {
    if (!inScope(ev.id)) continue;
    const eps = epByEvent.get(ev.id) || [];
    const memberIds = new Set<string>(eps.map(e => e.participant_id));

    if (eps.length === 0) {
      add({ severity: 'warning', code: 'EVENT_NO_PARTICIPANTS', eventId: ev.id, message: '' });
    }

    // vínculos duplicados (la web no tiene UNIQUE)
    const seenLinks = new Map<string, any>();
    for (const ep of eps) {
      const prev = seenLinks.get(ep.participant_id);
      if (prev) {
        add({ severity: 'error', code: 'DUPLICATE_EVENT_PARTICIPANT', eventId: ev.id,
          message: '', fixes: [{ op: 'delete', table: 'event_participants', key: ep.id }] });
      } else seenLinks.set(ep.participant_id, ep);

      if (needParticipant(ep.participant_id, undefined, ev.id)) brokenParticipantIssue(ep.participant_id, 'eventLink', ev.id);
      if (ep.parent_participant_id && !memberIds.has(ep.parent_participant_id)) {
        add({ severity: 'warning', code: 'PARENT_NOT_IN_EVENT', eventId: ev.id, message: '' });
      }
    }

    // gastos
    for (const ex of ds.expenses.filter(x => x.event_id === ev.id)) {
      if (!isActive(ex)) continue;
      if (needParticipant(ex.payer_id, ex.payer_name, ev.id)) brokenParticipantIssue(ex.payer_id, 'expensePayer', ev.id, ex.description);
      else if (ex.payer_id && !memberIds.has(ex.payer_id)) {
        add({ severity: 'warning', code: 'PAYER_NOT_IN_EVENT', eventId: ev.id, message: '', params: { desc: ex.description } });
      }

      const splits = splitsByExpense.get(ex.id) || [];
      if (splits.length === 0) {
        add({ severity: 'warning', code: 'EXPENSE_NO_SPLITS', eventId: ev.id, message: '', params: { desc: ex.description } });
      } else {
        const sum = splits.reduce((acc, s) => acc + (Number(s.amount) || 0), 0);
        if (Math.abs(sum - Number(ex.amount)) > AMOUNT_TOLERANCE) {
          add({ severity: 'warning', code: 'SPLIT_SUM_MISMATCH', eventId: ev.id, message: '',
            params: { desc: ex.description, amount: Number(ex.amount).toFixed(2), sum: sum.toFixed(2) } });
        }
        for (const sp of splits) {
          if (needParticipant(sp.participant_id, undefined, ev.id)) brokenParticipantIssue(sp.participant_id, 'split', ev.id, ex.description);
          else if (!memberIds.has(sp.participant_id)) {
            add({ severity: 'warning', code: 'SPLIT_NOT_IN_EVENT', eventId: ev.id, message: '', params: { desc: ex.description } });
          }
        }
      }

      const payers = payersByExpense.get(ex.id) || [];
      if (payers.length > 0) {
        const psum = payers.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
        if (Math.abs(psum - Number(ex.amount)) > AMOUNT_TOLERANCE) {
          add({ severity: 'warning', code: 'PAYERS_SUM_MISMATCH', eventId: ev.id, message: '',
            params: { desc: ex.description, sum: psum.toFixed(2), amount: Number(ex.amount).toFixed(2) } });
        }
        for (const py of payers) {
          if (needParticipant(py.participant_id, undefined, ev.id)) brokenParticipantIssue(py.participant_id, 'payer', ev.id, ex.description);
        }
      }
    }

    // liquidaciones
    for (const st of ds.settlements.filter(x => x.event_id === ev.id)) {
      if (needParticipant(st.from_participant_id, st.from_participant_name, ev.id)) brokenParticipantIssue(st.from_participant_id, 'settlementFrom', ev.id);
      if (needParticipant(st.to_participant_id, st.to_participant_name, ev.id)) brokenParticipantIssue(st.to_participant_id, 'settlementTo', ev.id);
    }
    // consolidación
    for (const ca of ds.consolidation_assignments.filter(x => x.event_id === ev.id)) {
      if (needParticipant(ca.payer_id, ca.payer_name, ev.id)) brokenParticipantIssue(ca.payer_id, 'consolidationPayer', ev.id);
      if (needParticipant(ca.debtor_id, ca.debtor_name, ev.id)) brokenParticipantIssue(ca.debtor_id, 'consolidationDebtor', ev.id);
    }
    // actividades
    for (const ac of ds.activities.filter(x => x.event_id === ev.id)) {
      for (const ap of ds.activity_participants.filter(x => x.activity_id === ac.id)) {
        if (needParticipant(ap.participant_id, undefined, ev.id)) brokenParticipantIssue(ap.participant_id, 'activity', ev.id, ac.title);
      }
    }

    // evento compartido incompleto
    if ((ev.is_shared === 1 || ev.is_shared === true) && !ev.share_id) {
      add({ severity: 'warning', code: 'SHARED_NO_SHARE_ID', eventId: ev.id, message: '' });
    }
  }

  // Una misma referencia rota genera 1 issue por uso; deduplicar por (código+mensaje+evento)
  const seen = new Set<string>();
  const unique = issues.filter(i => {
    const k = `${i.code}|${i.eventId || ''}|${JSON.stringify(i.params || {})}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });

  unique.forEach(i => { i.message = formatIssue(i, 'es'); });
  const checkedEvents = scope ? [...scope].filter(id => eventById.has(id)).length : ds.events.length;
  return {
    checkedEvents,
    issues: unique,
    errors: unique.filter(i => i.severity === 'error').length,
    warnings: unique.filter(i => i.severity === 'warning').length,
    fixable: unique.filter(i => i.fixes && i.fixes.length > 0).length,
  };
}

/** Une y deduplica las reparaciones de una lista de problemas (reemplazos primero, borrados después). */
export function collectFixes(issues: IntegrityIssue[]): IntegrityFix[] {
  const creates = new Map<string, IntegrityFix>();
  const deletes = new Map<string, IntegrityFix>();
  for (const i of issues) {
    for (const f of i.fixes || []) {
      if (f.op === 'createParticipant') creates.set(f.id, f);
      else deletes.set(`${f.table}:${f.key}`, f);
    }
  }
  return [...creates.values(), ...deletes.values()];
}

/** Resumen corto en texto para mostrar en un popup (idioma: es | en | pt). */
export function summarizeReport(report: IntegrityReport, maxLines = 10, lang?: string): string {
  return summarizeLocalized(report, lang, maxLines);
}
