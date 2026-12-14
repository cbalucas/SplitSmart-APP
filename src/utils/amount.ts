/**
 * Campos de montos: se guarda el número limpio ("1500.5") y se muestra con punto de miles
 * y coma decimal ("1.500,5"). Al escribir, tanto la coma como el punto son el decimal.
 */

export function formatAmount(raw: string): string {
  if (!raw) return '';
  const [integer, decimals] = raw.split('.');
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return decimals === undefined ? grouped : `${grouped},${decimals}`;
}

/** Número ya calculado, siempre con dos decimales: 1500 → "1.500,00" */
export const formatMoney = (value: number): string => formatAmount(value.toFixed(2));

/** Posición del carácter que sobra en `longer` respecto de `shorter`, o -1 si difieren en algo más */
const extraCharAt = (longer: string, shorter: string): number => {
  if (longer.length !== shorter.length + 1) return -1;
  let i = 0;
  while (i < shorter.length && longer[i] === shorter[i]) i++;
  return longer.slice(i + 1) === shorter.slice(i) ? i : -1;
};

/** Convierte lo que quedó en el campo al número limpio. `previous` es el valor limpio anterior. */
export function parseAmountInput(text: string, previous: string, maxDecimals = 2): string {
  const shown = formatAmount(previous);
  const typed = extraCharAt(text, shown);
  let next = text;

  if (typed >= 0) {
    // Se tipeó un carácter: si es un punto, es el decimal; los demás puntos son de miles
    if (next[typed] === '.') next = `${next.slice(0, typed)},${next.slice(typed + 1)}`;
    next = next.replace(/\./g, '');
  } else if (extraCharAt(shown, text) >= 0) {
    next = next.replace(/\./g, '');
  } else if (next.lastIndexOf('.') > next.lastIndexOf(',') && !/^\d{1,3}(\.\d{3})+$/.test(next)) {
    // Texto pegado con punto decimal ("1500.50" o "1,500.50")
    const dot = next.lastIndexOf('.');
    next = `${next.slice(0, dot).replace(/[.,]/g, '')},${next.slice(dot + 1)}`;
  } else {
    next = next.replace(/\./g, '');
  }

  const [first, ...rest] = next.replace(/[^\d,]/g, '').split(',');
  const integer = first.replace(/^0+(?=\d)/, '');
  return rest.length ? `${integer || '0'}.${rest.join('').slice(0, maxDecimals)}` : integer;
}

/** Props para un TextInput (o Input) de monto */
export const amountProps = (value: string, onChange: (raw: string) => void, maxDecimals = 2) => ({
  value: formatAmount(value),
  onChangeText: (text: string) => onChange(parseAmountInput(text, value, maxDecimals)),
  keyboardType: 'decimal-pad' as const,
});
