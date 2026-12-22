/** Cálculos del resumen de Inicio. Sin React ni base de datos, para poder probarlos. */
import { byName, compareNames } from '../../../utils/sortByName';
import { displayName, matchesPerson } from '../../../utils/displayName';

export interface SummaryEvent {
  id: string;
  name: string;
  currency: string;
  status: string;
  startDate?: string;
  isLocked?: boolean;
  isShared?: boolean;
  sharedRole?: string;
}

interface SummaryParticipant {
  id: string;
  name: string;
  phone?: string;
  alias_cbu?: string;
  parentParticipantId?: string | null;
}

export interface EventSnapshot {
  event: SummaryEvent;
  participants: SummaryParticipant[];
  expenses: { amount: number }[];
  settlements: { fromParticipantId: string; toParticipantId: string; fromParticipantName: string; toParticipantName: string; amount: number; isPaid: boolean }[];
  assignments: { debtorId: string; payerId: string }[];
  activities: { assignedParticipantIds?: string[] }[];
}

/** Una deuda sin pagar en la que participa el usuario. */
export interface Debt {
  eventId: string;
  eventName: string;
  eventDate?: string;
  currency: string;
  amount: number;
  /** La otra persona: quien me debe o a quien le debo */
  name: string;
  phone?: string;
  alias?: string;
}

/** Un pago sin saldar entre dos participantes cualesquiera de un evento bloqueado o cerrado */
export interface Payment {
  eventId: string;
  eventName: string;
  eventDate?: string;
  currency: string;
  amount: number;
  from: string;
  to: string;
  /** Para escribirle a quien paga y decirle dónde transferir */
  fromPhone?: string;
  toAlias?: string;
}

export interface PayerGroup {
  name: string;
  totals: Record<string, number>;
  payments: Payment[];
  phone?: string;
}

/** Junta los pagos de quien se llama igual, aunque venga de eventos distintos */
export function groupByPayer(payments: Payment[]): PayerGroup[] {
  const groups = new Map<string, PayerGroup>();
  for (const payment of payments) {
    const key = payment.from.trim().toLowerCase();
    const group = groups.get(key) ?? { name: payment.from, totals: {}, payments: [] };
    group.totals[payment.currency] = (group.totals[payment.currency] ?? 0) + payment.amount;
    group.payments.push(payment);
    group.phone = group.phone || payment.fromPhone;
    groups.set(key, group);
  }
  // Dentro de cada persona: por evento y después por quien cobra
  groups.forEach(group => group.payments.sort((a, b) =>
    compareNames(a.eventName, b.eventName) || String(b.eventDate).localeCompare(String(a.eventDate))
    || a.eventId.localeCompare(b.eventId) || compareNames(a.to, b.to)));
  return [...groups.values()].sort(byName);
}

export interface EventGroup {
  eventId: string;
  eventName: string;
  eventDate?: string;
  totals: Record<string, number>;
  payments: Payment[];
}

/** Por evento (no por nombre: puede haber varios iguales) */
export function groupByEvent(payments: Payment[]): EventGroup[] {
  const groups = new Map<string, EventGroup>();
  for (const payment of payments) {
    const { eventId, eventName, eventDate } = payment;
    const group = groups.get(eventId) ?? { eventId, eventName, eventDate, totals: {}, payments: [] };
    group.totals[payment.currency] = (group.totals[payment.currency] ?? 0) + payment.amount;
    group.payments.push(payment);
    groups.set(eventId, group);
  }
  return [...groups.values()].sort((a, b) => compareNames(a.eventName, b.eventName) || String(b.eventDate).localeCompare(String(a.eventDate)));
}

export interface EventTask {
  eventId: string;
  eventName: string;
  eventDate?: string;
  count: number;
}

export interface Summary {
  owedToMe: Record<string, number>;
  iOwe: Record<string, number>;
  debtsToMe: Debt[];
  myDebts: Debt[];
  withoutAmount: EventTask[];
  unassigned: EventTask[];
  payments: Payment[];
  /** Eventos con pagos pendientes en los que no se sabe qué participante es el usuario */
  unknownMe: number;
}

/** "12 dic"; con el año si no es el actual. Distingue eventos con el mismo nombre. */
export const eventDateLabel = (value: string | undefined, language: string, now: Date = new Date()): string => {
  const date = value ? new Date(value) : null;
  if (!date || isNaN(date.getTime())) return '';
  const locale = language === 'en' ? 'en-US' : language === 'pt' ? 'pt-BR' : 'es-AR';
  return date.toLocaleDateString(locale, { day: 'numeric', month: 'short', ...(date.getFullYear() === now.getFullYear() ? {} : { year: '2-digit' }) });
};

/** Mensaje con todo lo que debe una persona: un renglón por pago, con el evento y su fecha */
export const debtsMessage = (
  group: PayerGroup,
  texts: { intro: string; line: string; alias: string; total: string },
  money: (amount: number, currency: string) => string,
  language: string,
): string => {
  const lines = group.payments.map(p => {
    const date = eventDateLabel(p.eventDate, language);
    const line = texts.line
      .replace('{amount}', money(p.amount, p.currency))
      .replace('{to}', p.to)
      .replace('{event}', date ? `${p.eventName} (${date})` : p.eventName);
    return p.toAlias ? line + texts.alias.replace('{alias}', p.toAlias) : line;
  });
  const total = Object.entries(group.totals).map(([currency, amount]) => money(amount, currency)).join(' + ');
  return [texts.intro.replace('{name}', group.name), ...lines, texts.total.replace('{total}', total)].join('\n');
};

/** Mensaje con todos los pagos pendientes de un evento, para mandar al grupo */
export const eventMessage = (
  group: EventGroup,
  texts: { intro: string; line: string; alias: string; total: string },
  money: (amount: number, currency: string) => string,
  language: string,
): string => {
  const date = eventDateLabel(group.eventDate, language);
  const lines = group.payments.map(p => {
    const line = texts.line.replace('{from}', p.from).replace('{to}', p.to).replace('{amount}', money(p.amount, p.currency));
    return p.toAlias ? line + texts.alias.replace('{alias}', p.toAlias) : line;
  });
  const total = Object.entries(group.totals).map(([currency, amount]) => money(amount, currency)).join(' + ');
  const intro = texts.intro.replace('{event}', date ? `${group.eventName} (${date})` : group.eventName);
  return [intro, ...lines, texts.total.replace('{total}', total)].join('\n');
};

export const canEdit = (event: SummaryEvent): boolean =>
  event.status === 'active' && !event.isLocked && !(event.isShared && event.sharedRole !== 'editor');

export function buildSummary(snapshots: EventSnapshot[], isMe: (participant: SummaryParticipant) => boolean, myParticipantId?: string): Summary {
  const summary: Summary = { owedToMe: {}, iOwe: {}, debtsToMe: [], myDebts: [], withoutAmount: [], unassigned: [], payments: [], unknownMe: 0 };

  for (const { event, participants, expenses, settlements, assignments, activities } of snapshots) {
    const task = (count: number) => ({ eventId: event.id, eventName: event.name, eventDate: event.startDate, count });

    if (canEdit(event)) {
      const withoutAmount = expenses.filter(expense => !expense.amount).length;
      if (withoutAmount > 0) summary.withoutAmount.push(task(withoutAmount));
      const unassigned = activities.filter(activity => !activity.assignedParticipantIds?.length).length;
      if (unassigned > 0) summary.unassigned.push(task(unassigned));
    }

    // Sin gastos las liquidaciones guardadas quedaron huérfanas (mismo criterio que la tarjeta del evento)
    if (expenses.length === 0) continue;

    const payerOf: Record<string, string> = {};
    assignments.forEach(a => { payerOf[a.debtorId] = a.payerId; });
    const pending = settlements
      .filter(s => !s.isPaid)
      .map(s => ({ ...s, from: payerOf[s.fromParticipantId] || s.fromParticipantId }))
      .filter(s => s.from !== s.toParticipantId);
    if (pending.length === 0) continue;

    const find = (id: string) => participants.find(p => p.id === id);

    // En los abiertos los montos todavía pueden cambiar
    if (event.isLocked || event.status !== 'active') {
      for (const s of pending) {
        summary.payments.push({
          eventId: event.id,
          eventName: event.name,
          eventDate: event.startDate,
          currency: event.currency,
          amount: s.amount,
          from: (find(s.from) ? displayName(find(s.from)) : undefined) ?? s.fromParticipantName,
          to: (find(s.toParticipantId) ? displayName(find(s.toParticipantId)) : undefined) ?? s.toParticipantName,
          fromPhone: find(s.from)?.phone,
          toAlias: find(s.toParticipantId)?.alias_cbu,
        });
      }
    }

    // Manda el participante asociado al perfil; los demás datos sirven en eventos de otras personas
    const mine = participants.find(p => p.id === myParticipantId) ?? participants.find(isMe);
    if (!mine) {
      summary.unknownMe++;
      continue;
    }
    // Quien va incluido en otro participante paga y cobra a través de él
    const myId = mine.parentParticipantId || mine.id;
    for (const s of pending) {
      const owedToMe = s.toParticipantId === myId;
      if (!owedToMe && s.from !== myId) continue;

      const other = find(owedToMe ? s.from : s.toParticipantId);
      const debt: Debt = {
        eventId: event.id,
        eventName: event.name,
        eventDate: event.startDate,
        currency: event.currency,
        amount: s.amount,
        name: (other ? displayName(other) : undefined) ?? (owedToMe ? s.fromParticipantName : s.toParticipantName),
        phone: other?.phone,
        alias: other?.alias_cbu,
      };
      const totals = owedToMe ? summary.owedToMe : summary.iOwe;
      totals[event.currency] = (totals[event.currency] ?? 0) + s.amount;
      (owedToMe ? summary.debtsToMe : summary.myDebts).push(debt);
    }
  }

  summary.debtsToMe.sort((a, b) => b.amount - a.amount);
  summary.myDebts.sort((a, b) => b.amount - a.amount);
  summary.payments.sort((a, b) => compareNames(a.from, b.from) || compareNames(a.to, b.to));
  return summary;
}
