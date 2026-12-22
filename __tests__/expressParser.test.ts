import { parseExpenseText, parseEventText, parseNumber, fold } from '../src/utils/expressParser';

const people = [
  { id: 'a', name: 'Ana López' },
  { id: 'b', name: 'Beto Ruiz' },
  { id: 'n', name: 'Ignacio Nardin', nickname: 'Nacho' },
  { id: 'j1', name: 'Juan Pérez' },
  { id: 'j2', name: 'Juan Gómez' },
];
const now = new Date(2026, 11, 16); // miércoles 16/12/2026

describe('parseNumber', () => {
  it.each([
    ['15.000', 15000], ['15000', 15000], ['1.250,50', 1250.5], ['15,5', 15.5], ['1,500', 1500], ['12', 12], ['1,250.75', 1250.75],
  ])('%s → %s', (raw, expected) => expect(parseNumber(raw)).toBe(expected));
});

describe('fold', () => {
  it('mantiene el largo para poder usar las posiciones', () => {
    expect(fold('Ñandú Éxito')).toBe('nandu exito');
    expect(fold('Ñandú Éxito')).toHaveLength('Ñandú Éxito'.length);
  });
});

describe('parseExpenseText', () => {
  it('título, monto y pagador', () => {
    const r = parseExpenseText('Cena 15.000 pagó Ana', people, now);
    expect(r.title).toBe('Cena');
    expect(r.amount).toBe(15000);
    expect(r.payerId).toBe('a');
    expect(r.excludedIds).toEqual([]);
  });
  it('reconoce el apodo y los excluidos', () => {
    const r = parseExpenseText('Asado $24000 sin Nacho y Beto', people, now);
    expect(r.title).toBe('Asado');
    expect(r.amount).toBe(24000);
    expect(r.excludedIds.sort()).toEqual(['b', 'n']);
  });
  it('pagué yo', () => {
    const r = parseExpenseText('Nafta 8k pagué yo', people, now);
    expect(r.amount).toBe(8000);
    expect(r.selfPaid).toBe(true);
    expect(r.title).toBe('Nafta');
  });
  it('fechas relativas y de la semana', () => {
    expect(parseExpenseText('Taxi 3000 ayer', people, now).date).toBe('2026-12-15');
    expect(parseExpenseText('Taxi 3000 hoy', people, now).date).toBe('2026-12-16');
    expect(parseExpenseText('Taxi 3000 el sábado', people, now).date).toBe('2026-12-12');
    expect(parseExpenseText('Taxi 3000 el 10/12', people, now).date).toBe('2026-12-10');
  });
  it('la fecha no se confunde con el monto', () => {
    const r = parseExpenseText('Cine 12/12 4500', people, now);
    expect(r.amount).toBe(4500);
    expect(r.date).toBe('2026-12-12');
    expect(r.title).toBe('Cine');
  });
  it('"mil" y "lucas"', () => {
    expect(parseExpenseText('Super 15 mil', people, now).amount).toBe(15000);
    expect(parseExpenseText('Super 2 lucas', people, now).amount).toBe(2000);
  });
  it('nombres repetidos no se adivinan por el primer nombre', () => {
    const r = parseExpenseText('Pizza 5000 pagó Juan', people, now);
    expect(r.payerId).toBeUndefined();
    expect(parseExpenseText('Pizza 5000 pagó Juan Gómez', people, now).payerId).toBe('j2');
  });
  it('sin datos reconocibles devuelve solo el título', () => {
    const r = parseExpenseText('Compras del súper', people, now);
    expect(r.amount).toBeUndefined();
    expect(r.title).toBe('Compras del súper');
  });
  it('partes iguales', () => {
    expect(parseExpenseText('Cena 9000 en partes iguales', people, now).equalSplit).toBe(true);
  });
});

describe('parseEventText', () => {
  it('nombre, fecha y participantes', () => {
    const r = parseEventText('Asado el sábado con Ana, Nacho y Carlos', people, now);
    expect(r.name).toBe('Asado');
    expect(r.date).toBe('2026-12-19');
    expect(r.participantIds.sort()).toEqual(['a', 'n']);
    expect(r.newNames).toEqual(['Carlos']);
  });
  it('sin "con" solo toma el nombre', () => {
    const r = parseEventText('Viaje a Bariloche', people, now);
    expect(r.name).toBe('Viaje a Bariloche');
    expect(r.participantIds).toEqual([]);
  });
});
