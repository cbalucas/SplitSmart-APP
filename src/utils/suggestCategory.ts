/** Categoría sugerida para un gasto según su título. El usuario siempre puede cambiarla. */
import { CategoryKey } from '../screens/CreateExpense/types';
import { activityCategory } from './expenseFromActivity';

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

const normalize = (text: string) =>
  ` ${text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()} `;

export const suggestCategory = (title: string): CategoryKey => {
  const text = normalize(title);
  const found = EXTRA.find(([, words]) =>
    words.some(word => text.includes(word.endsWith('.') ? ` ${word.slice(0, -1)} ` : ` ${word}`)));
  return found ? found[0] : activityCategory({ title } as Parameters<typeof activityCategory>[0]) as CategoryKey;
};
