import { memberStatuses } from '../src/utils/eventMembers';
import { joinLocation, splitLocation, locationLabel, mapsUrl, needsPlace } from '../src/utils/mapsLink';
import { findCountry, searchCountries } from '../src/utils/phone';

it('reconoce por cuenta, email o teléfono, y no por nombre', () => {
  const rows = memberStatuses(
    [
      { id: '1', name: 'Ana', email: 'ANA@x.com' },
      { id: '2', name: 'Leo', phone: '+5493515550000' },
      { id: '3', name: 'Juan' },
    ],
    [
      { userId: 'a', name: 'Ana G', email: 'ana@x.com', role: 'viewer' },
      { userId: 'l', name: 'Leonardo', phone: '+543515550000', role: 'editor' },
      { userId: 'j', name: 'Juan', email: 'otro@x.com', role: 'viewer' },
    ],
  );
  expect(rows.map(r => [r.name, r.role, !!r.extra])).toEqual([
    ['Ana', 'viewer', false], ['Leo', 'editor', false], ['Juan', 'viewer', true], ['Juan', null, false],
  ]);
});

it('separa la dirección de la ciudad y el país, y muestra solo la dirección', () => {
  const location = joinLocation({ address: 'Av. Colón 100', city: 'Córdoba', country: 'Argentina' });
  expect(splitLocation(location)).toEqual({ address: 'Av. Colón 100', city: 'Córdoba', country: 'Argentina' });
  expect(locationLabel(location, 'mapa')).toBe('Av. Colón 100');
  expect(mapsUrl(location)).toContain(encodeURIComponent('Av. Colón 100, Córdoba, Argentina'));
  expect(splitLocation('Bariloche, Argentina').address).toBe('Bariloche, Argentina');
  expect(joinLocation({ address: 'Casa', city: '', country: '' })).toBe('Casa');
  expect(locationLabel(joinLocation({ address: '', city: 'Salta', country: '' }), 'mapa')).toBe('Salta');
});

it('encuentra el país sin importar idioma ni acentos', () => {
  expect(findCountry('peru')?.iso).toBe('PE');
  expect(findCountry('Brazil')?.iso).toBe('BR');
  expect(findCountry('')).toBeUndefined();
  expect(searchCountries('para', c => c.es).map(c => c.iso)).toEqual(['PY']);
});

it('con un enlace no guarda ciudad ni país', () => {
  const link = 'https://maps.app.goo.gl/abc123';
  expect(joinLocation({ address: link, city: 'Córdoba', country: 'Argentina' })).toBe(link);
});

it('pide ciudad y país solo al cargar calle y número', () => {
  expect(needsPlace({ address: 'Colón 100', city: '', country: '' })).toEqual({ city: true, country: true });
  expect(needsPlace({ address: 'Colón 100', city: 'Córdoba', country: 'Argentina' })).toEqual({ city: false, country: false });
  expect(needsPlace({ address: '', city: '', country: '' })).toEqual({ city: false, country: false });
  expect(needsPlace({ address: 'https://maps.app.goo.gl/a', city: '', country: '' })).toEqual({ city: false, country: false });
});
