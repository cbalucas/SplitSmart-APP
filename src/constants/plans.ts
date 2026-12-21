/**
 * Qué incluye cada plan. Es el único lugar que lo define; la explicación está en
 * "documentos varios/PLANES.md".
 *
 * Todavía no se cobra: con PLANS_ENFORCED en false todo está disponible para todos.
 * Al agregar una función, sumarla acá y preguntar con canUse() en su punto de entrada.
 */
export type Plan = 'free' | 'premium';

export const PLANS_ENFORCED = false;

/** Topes del plan gratis para los eventos propios (unirse al de otra persona no cuenta). */
export const FREE_LIMITS = { activeEvents: 3, blockedEvents: 2, closedEvents: 30 } as const;

export const FEATURES = {
  'events.create': 'free',
  'events.unlimited': 'premium',
  'events.express': 'free',
  'events.location': 'free',
  'participants.manage': 'free',
  'expenses.manage': 'free',
  'expenses.multiPayer': 'free',
  'expenses.splitCustom': 'premium',
  'expenses.calculator': 'premium',
  'expenses.otherCurrency': 'premium',
  'expenses.receipts': 'premium',
  'settle.calculate': 'free',
  'settle.consolidate': 'premium',
  'settle.receipts': 'premium',
  'organization.activities': 'free',
  'organization.templates': 'free',
  'organization.createTemplates': 'premium',
  'organization.toExpenses': 'free',
  'share.summary': 'free',
  'share.detail': 'premium',
  'share.organization': 'premium',
  'share.view': 'premium',
  'share.edit': 'premium',
  'share.members': 'premium',
  'cloud.sync': 'free',
  'cloud.backup': 'premium',
  'security.biometric': 'free',
  'home.dashboard': 'free',
} satisfies Record<string, Plan>;

export type FeatureKey = keyof typeof FEATURES;

export const canUse = (feature: FeatureKey, plan: Plan = 'free', enforced: boolean = PLANS_ENFORCED): boolean =>
  !enforced || plan === 'premium' || FEATURES[feature] === 'free';
