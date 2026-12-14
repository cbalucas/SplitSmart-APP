import { formatAmount, formatMoney, parseAmountInput } from '../src/utils/amount';

/** Simula escribir tecla por tecla sobre lo que muestra el campo */
const type = (keys: string, start = '') =>
  [...keys].reduce((raw, key) => parseAmountInput(formatAmount(raw) + key, raw), start);

describe('campos de montos', () => {
  it('la coma y el punto son el decimal', () => {
    expect(type('12,5')).toBe('12.5');
    expect(type('12.5')).toBe('12.5');
    expect(type(',5')).toBe('0.5');
  });

  it('muestra los miles mientras se escribe, sin confundirlos con el decimal', () => {
    expect(type('1500000')).toBe('1500000');
    expect(formatAmount(type('1500000'))).toBe('1.500.000');
    expect(formatAmount(type('1500.75'))).toBe('1.500,75');
    expect(formatAmount(type('1500,75'))).toBe('1.500,75');
  });

  it('al borrar no toma el punto de miles como decimal', () => {
    expect(parseAmountInput('1.50', '1500')).toBe('150');
  });

  it('limita los decimales e ignora un segundo separador', () => {
    expect(type('12,345')).toBe('12.34');
    expect(type('12,5.7')).toBe('12.57');
    expect(parseAmountInput('0,0011', '0.001', 6)).toBe('0.0011');
  });

  it('entiende montos pegados', () => {
    expect(parseAmountInput('1500.50', '')).toBe('1500.50');
    expect(parseAmountInput('1.500', '')).toBe('1500');
    expect(parseAmountInput('1.500,50', '')).toBe('1500.50');
  });

  it('formatea montos calculados', () => {
    expect(formatMoney(1500)).toBe('1.500,00');
  });
});
