/**
 * Arma un gasto base a partir de una actividad de Organización: título, quién pagó y categoría,
 * dividido en partes iguales entre todos. El monto queda en 0 para completarlo después,
 * así no altera los saldos mientras tanto.
 */
import { Activity, Expense, Participant, Split } from '../types';
import { activityIcon, ActivityIconName, DEFAULT_ACTIVITY_ICON } from '../constants/activityIcons';
import { categoryIcon } from '../screens/CreateExpense/types';
import { generateId, deterministicId } from './uuid';

const CATEGORY_BY_ICON: Partial<Record<ActivityIconName, string>> = {
  'ice-cream': 'comida', 'cube-outline': 'comida', grill: 'comida', 'food-steak': 'comida', pizza: 'comida',
  leaf: 'comida', 'bread-slice': 'comida', 'cake-variant': 'comida', 'food-apple': 'comida', beer: 'comida',
  'glass-wine': 'comida', 'bottle-soda': 'comida', coffee: 'comida', 'silverware-fork-knife': 'comida', food: 'comida',
  cart: 'compras', 'gift-outline': 'compras', fire: 'compras',
  car: 'transporte',
  bed: 'alojamiento',
  music: 'entretenimiento', soccer: 'entretenimiento', 'cards-playing-outline': 'entretenimiento', camera: 'entretenimiento',
};

export const activityCategory = (activity: Activity): string => CATEGORY_BY_ICON[activityIcon(activity)] || 'otros';

const sameTitle = (value: string) => value.trim().toLowerCase();

/** Ya hay un gasto con el mismo nombre que la actividad */
export const isActivityLoaded = (activity: Activity, expenses: Expense[]) =>
  expenses.some(expense => sameTitle(expense.description) === sameTitle(activity.title));

/**
 * Ícono de un gasto: el de la actividad con su mismo nombre, si es de la misma categoría
 * (un chopp en vez de la hamburguesa de Comida). Si no, el de la categoría.
 */
export function expenseIcon(expense: Pick<Expense, 'description' | 'category'>, activities: Activity[]): ActivityIconName {
  const activity = activities.find(item => sameTitle(item.title) === sameTitle(expense.description));
  if (activity && activityCategory(activity) === (expense.category || 'otros')) {
    const icon = activityIcon(activity);
    if (icon !== DEFAULT_ACTIVITY_ICON) return icon;
  }
  return categoryIcon(expense.category);
}

export function expenseFromActivity(
  activity: Activity,
  payerIds: string[],
  participants: Participant[],
  eventId: string,
  currency: string,
): { expense: Expense; splits: Split[] } {
  const now = new Date().toISOString();
  const id = generateId();
  const nameOf = (participantId: string) => participants.find(p => p.id === participantId)?.name;

  const expense: Expense = {
    id,
    eventId,
    description: activity.title.trim(),
    amount: 0,
    currency,
    conversionRate: 1,
    date: now,
    category: activityCategory(activity),
    payerId: payerIds[0],
    payers: payerIds.length > 1
      ? payerIds.map(participantId => ({ participantId, participantName: nameOf(participantId), amount: 0 }))
      : undefined,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };

  // Misma ponderación que la división en partes iguales del formulario
  const weight = (p: Participant) => (p as any).peopleCount || 1;
  const units = participants.reduce((sum, p) => sum + weight(p), 0);
  const splits: Split[] = participants.map(p => ({
    id: deterministicId(`${id}_${p.id}`),
    expenseId: id,
    participantId: p.id,
    amount: 0,
    percentage: (weight(p) / units) * 100,
    type: 'equal',
    isPaid: p.id === payerIds[0],
    createdAt: now,
    updatedAt: now,
  }));

  return { expense, splits };
}
