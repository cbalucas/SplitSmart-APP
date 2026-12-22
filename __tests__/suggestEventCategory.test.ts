import { suggestEventCategory } from '../src/utils/suggestEventCategory';

describe('suggestEventCategory', () => {
  it.each([
    ['Viaje a Bariloche', 'viaje'], ['Vacaciones 2026', 'viaje'], ['Beach trip', 'viaje'],
    ['Alquiler del depto', 'casa'], ['Expensas', 'casa'],
    ['Asado del domingo', 'cena'], ['Cumple de Ana', 'cena'], ['Almoço em família', 'cena'],
    ['Reunión de equipo', 'trabajo'], ['Proyecto web', 'trabajo'],
    ['Juntada', 'evento'], ['', 'evento'],
  ])('%s → %s', (name, expected) => {
    expect(suggestEventCategory(name)).toBe(expected);
  });
});
