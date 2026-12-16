jest.mock('../src/utils/uuid', () => ({ generateId: () => 'x', deterministicId: (seed: string) => seed }));

import { suggestCategory } from '../src/utils/suggestCategory';

describe('suggestCategory', () => {
  it.each([
    ['Asado del sábado', 'comida'],
    ['Cerveza y fernet', 'comida'],
    ['Nafta', 'transporte'],
    ['Alquiler de auto', 'transporte'],
    ['Taxi al aeropuerto', 'transporte'],
    ['Hotel 2 noches', 'alojamiento'],
    ['Entradas al cine', 'entretenimiento'],
    ['Farmacia', 'salud'],
    ['Curso de inglés', 'educacion'],
    ['Varios', 'otros'],
    ['', 'otros'],
  ])('"%s" → %s', (title, category) => {
    expect(suggestCategory(title)).toBe(category);
  });
});
