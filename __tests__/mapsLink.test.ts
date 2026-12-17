import { locationLabel, mapsUrl } from '../src/utils/mapsLink';

describe('mapsUrl', () => {
  it('busca el texto completo', () => {
    expect(mapsUrl(' Murcia 1856, Córdoba, Argentina ')).toBe(
      'https://www.google.com/maps/search/?api=1&query=Murcia%201856%2C%20C%C3%B3rdoba%2C%20Argentina',
    );
  });

  it('abre el enlace de Maps pegado, con o sin texto alrededor', () => {
    expect(mapsUrl('https://maps.app.goo.gl/AbC123')).toBe('https://maps.app.goo.gl/AbC123');
    expect(mapsUrl('Quinta Los Olivos https://www.google.com.ar/maps/place/x')).toBe('https://www.google.com.ar/maps/place/x');
  });

  it('no abre enlaces de otros sitios', () => {
    expect(mapsUrl('https://google.evil.com/maps')).toContain('/maps/search/?api=1&query=');
  });
});

describe('locationLabel', () => {
  it('oculta el enlace y usa el texto alternativo si no queda nada', () => {
    expect(locationLabel('Quinta Los Olivos https://maps.app.goo.gl/AbC', 'Mapa')).toBe('Quinta Los Olivos');
    expect(locationLabel('https://maps.app.goo.gl/AbC', 'Mapa')).toBe('Mapa');
    expect(locationLabel('Bariloche', 'Mapa')).toBe('Bariloche');
    expect(locationLabel('https://otro.sitio.com/una/ruta/muy/larga', 'Mapa')).toBe('Mapa');
  });

  it('recorta los textos largos', () => {
    expect(locationLabel('Avenida Hipólito Yrigoyen 1234, Córdoba, Argentina', 'Mapa')).toBe('Avenida Hipólito Yrigoyen 1234…');
  });
});
