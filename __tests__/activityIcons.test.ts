jest.mock('@expo/vector-icons', () => ({ MaterialCommunityIcons: () => null }));
import { activityIcon, autoActivityIcon, DEFAULT_ACTIVITY_ICON } from '../src/constants/activityIcons';

test.each([
  ['Carne', 'food-steak'], ['Comprar CARBÓN', 'fire'], ['Hielo', 'cube-outline'], ['Helado', 'ice-cream'],
  ['Cervezas y fernet', 'beer'], ['Bebidas', 'bottle-soda'], ['El pan', 'bread-slice'], ['Música', 'music'],
  ['Torta de cumple', 'cake-variant'], ['Limpieza', 'broom'], ['Drinks', 'glass-wine'],
])('ícono automático de "%s"', (title, icon) => {
  expect(autoActivityIcon(title)).toBe(icon);
});

test('no toma palabras que solo se parecen', () => {
  for (const title of ['Pantalla', 'Autorización', 'Algo raro', '']) {
    expect(autoActivityIcon(title)).toBe(DEFAULT_ACTIVITY_ICON);
  }
});

test('el ícono elegido gana; uno desconocido se ignora', () => {
  expect(activityIcon({ title: 'Carne', icon: 'car' })).toBe('car');
  expect(activityIcon({ title: 'Carne', icon: '' })).toBe('food-steak');
  expect(activityIcon({ title: 'Carne', icon: 'no-existe' })).toBe('food-steak');
});
