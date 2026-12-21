import { FREE_LIMITS } from '../constants/plans';
import { showAlert } from '../services/alertService';

/** Estado en el que cuenta un evento para los topes del plan gratis */
export type EventBucket = 'active' | 'blocked' | 'closed';

export interface LimitedEvent {
  status?: string;
  isLocked?: boolean;
  isShared?: boolean;
}

const LIMITS: Record<EventBucket, number> = {
  active: FREE_LIMITS.activeEvents,
  blocked: FREE_LIMITS.blockedEvents,
  closed: FREE_LIMITS.closedEvents,
};

export const eventBucket = (event: LimitedEvent): EventBucket =>
  event.status && event.status !== 'active' ? 'closed' : event.isLocked ? 'blocked' : 'active';

/** true si no entra otro evento propio en ese estado. Los de otras personas (isShared) no cuentan. */
export const limitReached = (events: LimitedEvent[], bucket: EventBucket): boolean =>
  events.filter(event => !event.isShared && eventBucket(event) === bucket).length >= LIMITS[bucket];

const STRINGS = {
  es: {
    title: 'Llegaste al límite del plan gratis',
    active: 'Ya tenés {n} eventos activos, el máximo de la versión gratis.\n\nPara seguir gratis: cerrá o bloqueá uno de tus eventos activos.',
    blocked: 'Ya tenés {n} eventos bloqueados, el máximo de la versión gratis.\n\nPara seguir gratis: desbloqueá o cerrá uno de tus eventos bloqueados.',
    closed: 'Ya tenés {n} eventos cerrados, el máximo de la versión gratis.\n\nPara seguir gratis: reactivá uno de tus eventos cerrados, o dejá este sin cerrar.',
    ok: 'Entendido',
    subscribe: 'Ver suscripción',
    soonTitle: 'Suscripción',
    soon: 'Con la suscripción vas a tener eventos sin límite. Todavía no está disponible.',
  },
  en: {
    title: 'You reached the free plan limit',
    active: 'You already have {n} active events, the most the free version allows.\n\nTo stay on free: close or lock one of your active events.',
    blocked: 'You already have {n} locked events, the most the free version allows.\n\nTo stay on free: unlock or close one of your locked events.',
    closed: 'You already have {n} closed events, the most the free version allows.\n\nTo stay on free: reactivate one of your closed events, or leave this one open.',
    ok: 'Got it',
    subscribe: 'See subscription',
    soonTitle: 'Subscription',
    soon: 'With the subscription you get unlimited events. It is not available yet.',
  },
  pt: {
    title: 'Você atingiu o limite do plano grátis',
    active: 'Você já tem {n} eventos ativos, o máximo da versão grátis.\n\nPara continuar grátis: feche ou bloqueie um dos seus eventos ativos.',
    blocked: 'Você já tem {n} eventos bloqueados, o máximo da versão grátis.\n\nPara continuar grátis: desbloqueie ou feche um dos seus eventos bloqueados.',
    closed: 'Você já tem {n} eventos fechados, o máximo da versão grátis.\n\nPara continuar grátis: reative um dos seus eventos fechados, ou deixe este aberto.',
    ok: 'Entendi',
    subscribe: 'Ver assinatura',
    soonTitle: 'Assinatura',
    soon: 'Com a assinatura você terá eventos sem limite. Ainda não está disponível.',
  },
};

export const showLimitAlert = (bucket: EventBucket, language: string): void => {
  const s = STRINGS[language as keyof typeof STRINGS] ?? STRINGS.es;
  showAlert({
    type: 'warning',
    title: s.title,
    message: s[bucket].replace('{n}', String(LIMITS[bucket])),
    buttons: [
      { text: s.ok, style: 'cancel' },
      { text: s.subscribe, onPress: () => showAlert({ type: 'info', title: s.soonTitle, message: s.soon }) },
    ],
  });
};
