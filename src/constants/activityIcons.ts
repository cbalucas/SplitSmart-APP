/**
 * Íconos de las actividades (Organización). Son de MaterialCommunityIcons, ya incluido en la app.
 * Sin ícono elegido, se deduce del título; si no se reconoce ninguna palabra, va el genérico.
 */
import { MaterialCommunityIcons } from '@expo/vector-icons';

export type ActivityIconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

export const DEFAULT_ACTIVITY_ICON: ActivityIconName = 'clipboard-check-outline';

/**
 * Las palabras (es, en, pt; sin acentos) se buscan al comienzo de cada palabra del título.
 * Las que terminan en "." tienen que coincidir enteras ("pan." no toma "pantalla").
 * Gana la palabra que aparece primero en el título ("bebida y carbón" es bebida). Las
 * preposiciones no están en el catálogo, así que no cuentan.
 */
const CATALOG: { icon: ActivityIconName; keywords: string[] }[] = [
  { icon: 'ice-cream', keywords: ['helad', 'ice cream', 'sorvete'] },
  { icon: 'cube-outline', keywords: ['hielo', 'ice.', 'gelo.'] },
  { icon: 'fire', keywords: ['carbon', 'lena.', 'fuego', 'charcoal', 'firewood', 'carvao', 'lenha', 'fogo.'] },
  { icon: 'grill', keywords: ['asad', 'parrilla', 'grill', 'bbq', 'barbecue', 'churras'] },
  { icon: 'food-steak', keywords: ['carne', 'chori', 'achura', 'pollo', 'meat', 'chicken', 'frango'] },
  { icon: 'pizza', keywords: ['pizza', 'empanada'] },
  { icon: 'leaf', keywords: ['ensalada', 'verdura', 'salad', 'salada'] },
  { icon: 'bread-slice', keywords: ['pan.', 'panes.', 'panader', 'bread', 'pao.', 'paes.', 'factura'] },
  { icon: 'cake-variant', keywords: ['torta', 'postre', 'cumple', 'cake', 'dessert', 'birthday', 'bolo.', 'sobremesa', 'aniversario'] },
  { icon: 'food-apple', keywords: ['fruta', 'fruit'] },
  { icon: 'beer', keywords: ['cerveza', 'birra', 'fernet', 'beer', 'cerveja'] },
  { icon: 'glass-wine', keywords: ['vino', 'champ', 'sidra', 'trago', 'wine', 'drinks', 'vinho'] },
  { icon: 'bottle-soda', keywords: ['bebida', 'gaseosa', 'agua.', 'jugo', 'beverage', 'soda', 'water', 'refrigerante', 'suco'] },
  { icon: 'coffee', keywords: ['cafe', 'mate.', 'yerba', 'desayuno', 'merienda', 'coffee', 'breakfast'] },
  { icon: 'silverware-fork-knife', keywords: ['vajilla', 'cubierto', 'plato', 'vaso', 'servilleta', 'descartable', 'cutlery', 'plates', 'talher', 'prato', 'copo'] },
  { icon: 'food', keywords: ['comida', 'picada', 'almuerzo', 'cena.', 'cocina', 'cocinar', 'food', 'snack', 'lunch', 'dinner', 'cook', 'almoco', 'jantar', 'cozinha'] },
  { icon: 'cart', keywords: ['compra', 'super', 'mercado', 'shopping', 'grocer'] },
  { icon: 'music', keywords: ['musica', 'music', 'parlante', 'playlist', 'guitarra', 'speaker', 'som.'] },
  { icon: 'soccer', keywords: ['futbol', 'pelota', 'partido', 'cancha', 'soccer', 'football', 'futebol', 'bola.'] },
  { icon: 'cards-playing-outline', keywords: ['cartas', 'juego', 'truco', 'games', 'cards', 'jogo', 'baralho'] },
  { icon: 'car', keywords: ['auto.', 'autos.', 'nafta', 'viaje', 'traslado', 'peaje', 'car.', 'fuel', 'gasoline', 'trip', 'carro', 'gasolina', 'viagem'] },
  { icon: 'gift-outline', keywords: ['regalo', 'gift', 'presente'] },
  { icon: 'broom', keywords: ['limpi', 'basura', 'lavar', 'orden', 'clean', 'trash', 'limpeza', 'lixo'] },
  { icon: 'bed', keywords: ['aloja', 'hotel', 'cabana', 'quincho', 'dormi', 'alquiler', 'lodging', 'hospedagem', 'aluguel'] },
  { icon: 'cash', keywords: ['plata.', 'pago', 'pagar', 'cobrar', 'reserva', 'money', 'payment', 'dinheiro'] },
  { icon: 'camera', keywords: ['foto', 'photo', 'camara', 'camera'] },
];

/** Íconos que se ofrecen para elegir a mano */
export const ACTIVITY_ICONS: ActivityIconName[] = [DEFAULT_ACTIVITY_ICON, ...CATALOG.map(item => item.icon)];

const normalize = (text: string) =>
  ` ${text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()} `;

/** Palabras de acción ("comprar carne", "alquiler de auto"): solo cuentan si no hay otra */
const GENERIC = ['compra', 'alquiler', 'aluguel', 'pago', 'pagar', 'cobrar', 'reserva'];

/** Posición en el título de la primera palabra que coincide (Infinity si ninguna) */
export function keywordPosition(title: string, keywords: string[]): number {
  const text = normalize(title);
  return Math.min(Infinity, ...keywords
    .map(word => {
      const position = text.indexOf(word.endsWith('.') ? ` ${word.slice(0, -1)} ` : ` ${word}`);
      if (position < 0) return Infinity;
      return GENERIC.includes(word) ? position + 10000 : position;
    }));
}

function firstMatch(title: string) {
  let best = { icon: DEFAULT_ACTIVITY_ICON, position: Infinity };
  for (const item of CATALOG) {
    const position = keywordPosition(title, item.keywords);
    if (position < best.position) best = { icon: item.icon, position };
  }
  return best;
}

export const autoActivityIcon = (title: string): ActivityIconName => firstMatch(title).icon;

/** Posición de la palabra que decidió el ícono automático */
export const autoIconPosition = (title: string): number => firstMatch(title).position;

/** El ícono elegido por el usuario o, si no eligió, el que corresponde al título */
export const activityIcon = (activity: { icon?: string | null; title: string }): ActivityIconName =>
  (activity.icon && (ACTIVITY_ICONS as string[]).includes(activity.icon)
    ? (activity.icon as ActivityIconName)
    : autoActivityIcon(activity.title));
