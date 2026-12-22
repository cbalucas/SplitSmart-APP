/** Tipo de evento sugerido según su nombre. El usuario siempre puede cambiarlo. */
import { keywordPosition } from '../constants/activityIcons';

export type EventCategoryKey = 'viaje' | 'casa' | 'cena' | 'trabajo' | 'evento' | 'otro';

/** Palabras al comienzo de cada término (es, en, pt; sin acentos). Las que terminan en "." deben coincidir enteras. */
const WORDS: [EventCategoryKey, string[]][] = [
  ['viaje', ['viaje', 'vacacion', 'escapada', 'playa', 'hotel', 'crucero', 'camping', 'excursion', 'turismo', 'finde largo', 'trip', 'travel', 'vacation', 'holiday', 'beach', 'cruise', 'viagem', 'ferias', 'praia', 'road trip', 'mochila']],
  ['casa', ['casa', 'depto', 'departamento', 'alquiler', 'expensas', 'hogar', 'mudanza', 'compania', 'luz.', 'gas.', 'internet', 'home', 'house', 'apartment', 'rent', 'flat', 'aluguel', 'condominio', 'lar.']],
  ['cena', ['cena', 'asado', 'almuerzo', 'comida', 'brunch', 'parrilla', 'pizza', 'cumple', 'restaurant', 'resto.', 'merienda', 'desayuno', 'dinner', 'lunch', 'birthday', 'bbq', 'jantar', 'almoco', 'churrasco', 'aniversario', 'cafe.', 'bar.', 'birra', 'cervezas']],
  ['trabajo', ['trabajo', 'oficina', 'reunion', 'laburo', 'cliente', 'proyecto', 'empresa', 'congreso', 'work', 'office', 'meeting', 'client', 'project', 'company', 'trabalho', 'escritorio', 'equipo', 'team']],
];

export const suggestEventCategory = (name: string): EventCategoryKey => {
  let best: EventCategoryKey = 'evento';
  let position = Infinity;
  for (const [key, words] of WORDS) {
    const found = keywordPosition(name, words);
    if (found < position) { best = key; position = found; }
  }
  return best;
};
