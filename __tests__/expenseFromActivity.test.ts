jest.mock('../src/utils/uuid', () => ({ generateId: () => 'nuevo', deterministicId: (seed: string) => seed }));

import { expenseFromActivity, expenseIcon, isActivityLoaded } from '../src/utils/expenseFromActivity';

const participants = [{ id: 'a', name: 'Ana' }, { id: 'b', name: 'Beto', peopleCount: 3 }] as any[];
const activity = (title: string) => ({ id: '1', eventId: 'e', title, assignedParticipantIds: [] }) as any;

describe('expenseFromActivity', () => {
  it('toma título, pagador y categoría, sin monto y entre todos', () => {
    const { expense, splits } = expenseFromActivity(activity('Comprar carne'), ['b'], participants, 'e', 'ARS');
    expect(expense).toMatchObject({ description: 'Comprar carne', amount: 0, payerId: 'b', category: 'comida', payers: undefined });
    expect(splits.map(s => [s.participantId, s.percentage])).toEqual([['a', 25], ['b', 75]]);
  });

  it('con varios asignados carga varios pagadores', () => {
    const { expense } = expenseFromActivity(activity('Sonido'), ['a', 'b'], participants, 'e', 'ARS');
    expect(expense.payers?.map(p => p.participantName)).toEqual(['Ana', 'Beto']);
  });

  it('usa el ícono de la actividad solo si es de la misma categoría', () => {
    const beer = [activity('Cerveza')];
    expect(expenseIcon({ description: 'cerveza', category: 'comida' }, beer)).toBe('beer');
    expect(expenseIcon({ description: 'Cerveza', category: 'compras' }, beer)).toBe('beer');
    expect(expenseIcon({ description: 'Otra cosa', category: 'comida' }, beer)).toBe('food');
    expect(expenseIcon({ description: 'Postre', category: 'comida' }, [])).toBe('cake-variant');
    expect(expenseIcon({ description: 'Carne', category: 'comida' }, [])).toBe('food-steak');
    expect(expenseIcon({ description: 'bebida y carbón', category: 'comida' }, [])).toBe('bottle-soda');
    expect(expenseIcon({ description: 'Carbón y bebida', category: 'comida' }, [])).toBe('fire');
  });

  it('reconoce la actividad que ya tiene un gasto con su nombre', () => {
    expect(isActivityLoaded(activity('Hielo'), [{ description: ' hielo ' } as any])).toBe(true);
    expect(isActivityLoaded(activity('Hielo'), [])).toBe(false);
  });
});
