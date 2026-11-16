/**
 * messages.ts
 *
 * Textos del verificador de integridad en los 3 idiomas de la app (es / en / pt).
 * Los problemas se guardan con `code` + `params`; el texto se arma acá según el
 * idioma activo, así las alertas siempre salen en el idioma de la app.
 */
import type { IntegrityIssue, IntegrityReport } from './checkIntegrity';

export type IntegrityLang = 'es' | 'en' | 'pt';

type Dict = Record<string, string>;

/** Dónde se encontró la referencia rota (parámetro {where} de MISSING_PARTICIPANT). */
const WHERE: Record<IntegrityLang, Dict> = {
  es: {
    eventLink: 'Un vínculo del evento', expensePayer: 'El gasto "{desc}" (pagador)', split: 'Un reparto de "{desc}"',
    payer: 'Un pagador de "{desc}"', settlementFrom: 'Una liquidación (origen)', settlementTo: 'Una liquidación (destino)',
    consolidationPayer: 'Una consolidación (pagador)', consolidationDebtor: 'Una consolidación (deudor)', activity: 'La actividad "{desc}"',
  },
  en: {
    eventLink: 'An event link', expensePayer: 'Expense "{desc}" (payer)', split: 'A split of "{desc}"',
    payer: 'A payer of "{desc}"', settlementFrom: 'A settlement (from)', settlementTo: 'A settlement (to)',
    consolidationPayer: 'A consolidation (payer)', consolidationDebtor: 'A consolidation (debtor)', activity: 'Activity "{desc}"',
  },
  pt: {
    eventLink: 'Um vínculo do evento', expensePayer: 'A despesa "{desc}" (pagador)', split: 'Uma divisão de "{desc}"',
    payer: 'Um pagador de "{desc}"', settlementFrom: 'Uma liquidação (origem)', settlementTo: 'Uma liquidação (destino)',
    consolidationPayer: 'Uma consolidação (pagador)', consolidationDebtor: 'Uma consolidação (devedor)', activity: 'A atividade "{desc}"',
  },
};

const MESSAGES: Record<IntegrityLang, Dict> = {
  es: {
    MISSING_PARTICIPANT: '{where} referencia a un participante inexistente ({id}…)',
    ORPHAN_EXPENSE: 'Gasto "{desc}" sin evento',
    ORPHAN_SPLIT: 'Reparto sin gasto',
    ORPHAN_PAYER: 'Pagador sin gasto',
    ORPHAN_EVENT_PARTICIPANT: 'Vínculo participante-evento sin evento',
    ORPHAN_SETTLEMENT: 'Liquidación sin evento',
    ORPHAN_CONSOLIDATION: 'Consolidación sin evento',
    ORPHAN_ACTIVITY: 'Actividad "{desc}" sin evento',
    ORPHAN_ACTIVITY_PARTICIPANT: 'Participante de actividad sin actividad',
    EVENT_NO_PARTICIPANTS: 'El evento no tiene participantes',
    DUPLICATE_EVENT_PARTICIPANT: 'Participante duplicado en el evento',
    PARENT_NOT_IN_EVENT: 'Un participante secundario apunta a un principal que no está en el evento',
    PAYER_NOT_IN_EVENT: 'El pagador del gasto "{desc}" no pertenece al evento',
    EXPENSE_NO_SPLITS: 'El gasto "{desc}" no tiene repartos',
    SPLIT_SUM_MISMATCH: 'El gasto "{desc}" suma {amount} pero sus repartos suman {sum}',
    SPLIT_NOT_IN_EVENT: 'Un reparto de "{desc}" es de alguien que no está en el evento',
    PAYERS_SUM_MISMATCH: 'Los pagadores de "{desc}" suman {sum} y el gasto es {amount}',
    SHARED_NO_SHARE_ID: 'Evento marcado como compartido pero sin identificador de share',
    CHECK_FAILED: 'No se pudo verificar: {error}',
  },
  en: {
    MISSING_PARTICIPANT: '{where} references a missing participant ({id}…)',
    ORPHAN_EXPENSE: 'Expense "{desc}" has no event',
    ORPHAN_SPLIT: 'Split without expense',
    ORPHAN_PAYER: 'Payer without expense',
    ORPHAN_EVENT_PARTICIPANT: 'Participant-event link without event',
    ORPHAN_SETTLEMENT: 'Settlement without event',
    ORPHAN_CONSOLIDATION: 'Consolidation without event',
    ORPHAN_ACTIVITY: 'Activity "{desc}" has no event',
    ORPHAN_ACTIVITY_PARTICIPANT: 'Activity participant without activity',
    EVENT_NO_PARTICIPANTS: 'The event has no participants',
    DUPLICATE_EVENT_PARTICIPANT: 'Duplicated participant in the event',
    PARENT_NOT_IN_EVENT: 'A secondary participant points to a main one that is not in the event',
    PAYER_NOT_IN_EVENT: 'The payer of expense "{desc}" is not in the event',
    EXPENSE_NO_SPLITS: 'Expense "{desc}" has no splits',
    SPLIT_SUM_MISMATCH: 'Expense "{desc}" totals {amount} but its splits total {sum}',
    SPLIT_NOT_IN_EVENT: 'A split of "{desc}" belongs to someone who is not in the event',
    PAYERS_SUM_MISMATCH: 'The payers of "{desc}" total {sum} and the expense is {amount}',
    SHARED_NO_SHARE_ID: 'Event marked as shared but has no share identifier',
    CHECK_FAILED: 'Could not verify: {error}',
  },
  pt: {
    MISSING_PARTICIPANT: '{where} referencia um participante inexistente ({id}…)',
    ORPHAN_EXPENSE: 'Despesa "{desc}" sem evento',
    ORPHAN_SPLIT: 'Divisão sem despesa',
    ORPHAN_PAYER: 'Pagador sem despesa',
    ORPHAN_EVENT_PARTICIPANT: 'Vínculo participante-evento sem evento',
    ORPHAN_SETTLEMENT: 'Liquidação sem evento',
    ORPHAN_CONSOLIDATION: 'Consolidação sem evento',
    ORPHAN_ACTIVITY: 'Atividade "{desc}" sem evento',
    ORPHAN_ACTIVITY_PARTICIPANT: 'Participante de atividade sem atividade',
    EVENT_NO_PARTICIPANTS: 'O evento não tem participantes',
    DUPLICATE_EVENT_PARTICIPANT: 'Participante duplicado no evento',
    PARENT_NOT_IN_EVENT: 'Um participante secundário aponta para um principal que não está no evento',
    PAYER_NOT_IN_EVENT: 'O pagador da despesa "{desc}" não pertence ao evento',
    EXPENSE_NO_SPLITS: 'A despesa "{desc}" não tem divisões',
    SPLIT_SUM_MISMATCH: 'A despesa "{desc}" soma {amount} mas suas divisões somam {sum}',
    SPLIT_NOT_IN_EVENT: 'Uma divisão de "{desc}" é de alguém que não está no evento',
    PAYERS_SUM_MISMATCH: 'Os pagadores de "{desc}" somam {sum} e a despesa é {amount}',
    SHARED_NO_SHARE_ID: 'Evento marcado como compartilhado mas sem identificador de share',
    CHECK_FAILED: 'Não foi possível verificar: {error}',
  },
};

const MORE: Record<IntegrityLang, string> = { es: '… y {n} más', en: '… and {n} more', pt: '… e mais {n}' };

const fill = (tpl: string, params: Record<string, any> = {}) =>
  tpl.replace(/\{(\w+)\}/g, (_, k) => (params[k] !== undefined && params[k] !== null ? String(params[k]) : ''));

export function normalizeLang(lang?: string): IntegrityLang {
  return lang === 'en' || lang === 'pt' ? lang : 'es';
}

/** Texto de un problema en el idioma indicado. */
export function formatIssue(issue: IntegrityIssue, lang?: string): string {
  const l = normalizeLang(lang);
  const params: Record<string, any> = { ...(issue.params || {}) };
  if (params.where) params.where = fill(WHERE[l][params.where] || params.where, params);
  const tpl = MESSAGES[l][issue.code];
  return tpl ? fill(tpl, params) : issue.code;
}

/** Resumen (varias líneas) de un reporte en el idioma indicado. */
export function summarizeReport(report: IntegrityReport, lang?: string, maxLines = 10): string {
  if (report.issues.length === 0) return '';
  const l = normalizeLang(lang);
  const lines = report.issues.slice(0, maxLines).map(i =>
    `${i.severity === 'error' ? '✖' : '⚠'} ${i.eventName ? `[${i.eventName}] ` : ''}${formatIssue(i, l)}`
  );
  const rest = report.issues.length - lines.length;
  if (rest > 0) lines.push(fill(MORE[l], { n: rest }));
  return lines.join('\n');
}
