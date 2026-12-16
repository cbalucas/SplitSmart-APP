/** Categoría sugerida para un gasto según su título. El usuario siempre puede cambiarla. */
import { CategoryKey } from '../screens/CreateExpense/types';
import { activityCategory } from './expenseFromActivity';
import { autoIconPosition, keywordPosition } from '../constants/activityIcons';

/**
 * Palabras propias de gastos (es, en, pt; sin acentos); el resto sale del diccionario de actividades.
 * Se buscan al comienzo de cada palabra; las que terminan en "." tienen que coincidir enteras.
 */
const EXTRA: [CategoryKey, string[]][] = [
  ['salud', ['farmacia', 'remedio', 'medic', 'doctor', 'dentista', 'hospital', 'pharmacy', 'medicine', 'saude']],
  ['educacion', ['curso', 'libro', 'colegio', 'escuela', 'universidad', 'clase.', 'cuota escolar', 'school', 'book', 'course', 'escola', 'livro', 'faculdade']],
  ['transporte', ['taxi', 'uber', 'cabify', 'colectivo', 'micro.', 'tren.', 'avion', 'vuelo', 'pasaje', 'combustible', 'estacionamiento', 'cochera', 'bus.', 'flight', 'train.', 'parking', 'onibus', 'passagem', 'estacionamento']],
  ['entretenimiento', ['cine', 'teatro', 'entrada', 'recital', 'boliche', 'museo', 'excursion', 'movie', 'ticket', 'concert', 'ingresso', 'passeio']],
  ['comida', ['restaurant', 'resto.', 'bar.', 'hamburguesa', 'lomito', 'sushi', 'burger', 'lanche']],
  ['compras', ['ropa', 'zapatilla', 'remera', 'clothes', 'roupa']],
];

/** Gana la palabra que aparece primero en el título, sea de la lista de arriba o de las actividades */
export const suggestCategory = (title: string): CategoryKey => {
  let category: CategoryKey | undefined;
  let position = Infinity;
  for (const [key, words] of EXTRA) {
    const found = keywordPosition(title, words);
    if (found < position) { category = key; position = found; }
  }
  if (category && position <= autoIconPosition(title)) return category;
  return activityCategory({ title } as Parameters<typeof activityCategory>[0]) as CategoryKey;
};
