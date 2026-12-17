export type SeasonalIconName = 'Default' | 'Xmas' | 'NewYear';

/**
 * Ícono que corresponde a una fecha (hora local del teléfono), todos los años:
 *  - Navidad:   del 01/12 al 25/12
 *  - Año Nuevo: del 26/12 al 01/01
 * El 02/01 vuelve el ícono de siempre.
 */
export function seasonalIconFor(date: Date): SeasonalIconName {
  const month = date.getMonth() + 1;
  const day = date.getDate();
  if (month === 12) return day < 26 ? 'Xmas' : 'NewYear';
  if (month === 1 && day < 2) return 'NewYear';
  return 'Default';
}
