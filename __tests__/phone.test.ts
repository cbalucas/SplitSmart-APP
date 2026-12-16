import { COUNTRIES, buildPhone, changeCountry, isCurrentUser, parsePhone, samePhone, whatsappNumber } from '../src/utils/phone';

const country = (iso: string) => COUNTRIES.find(c => c.iso === iso)!;

describe('phone', () => {
  it('separa país y número, y respeta el país elegido cuando comparten código', () => {
    expect(parsePhone('+543511234567')).toEqual({ country: country('AR'), local: '3511234567' });
    expect(parsePhone('+5493511234567').local).toBe('3511234567');
    expect(parsePhone('+59899123456').country?.iso).toBe('UY');
    expect(parsePhone('+13055551234', country('CA')).country?.iso).toBe('CA');
    expect(parsePhone('3511234567')).toEqual({ country: null, local: '3511234567' });
  });

  it('arma el número y cambia de país sin repetir el código', () => {
    expect(buildPhone(country('AR'), '351 123-4567')).toBe('+543511234567');
    expect(buildPhone(country('AR'), '')).toBe('');
    expect(changeCountry('3511234567', country('AR'))).toBe('+543511234567');
    expect(changeCountry('+5493511234567', country('AR'))).toBe('+543511234567');
    expect(changeCountry('+5493511234567', country('UY'))).toBe('+5983511234567');
  });

  it('agrega el 9 argentino solo para WhatsApp', () => {
    expect(whatsappNumber('+543511234567')).toBe('5493511234567');
    expect(whatsappNumber('+5493511234567')).toBe('5493511234567');
    expect(whatsappNumber('+59899123456')).toBe('59899123456');
    expect(whatsappNumber('3511234567')).toBe('3511234567');
  });

  it('reconoce al usuario actual', () => {
    expect(samePhone('+543511234567', '+5493511234567')).toBe(true);
    expect(samePhone('+5493511234567', '3511234567')).toBe(true);
    expect(samePhone('', '')).toBe(false);
    expect(isCurrentUser({ userId: 'u1' }, 'u1')).toBe(true);
    expect(isCurrentUser({ email: 'Ana@x.com' }, 'u1', { email: 'ana@x.com' })).toBe(true);
    expect(isCurrentUser({ phone: '+5493511234567' }, 'u1', { phone: '3511234567' })).toBe(true);
    expect(isCurrentUser({ phone: '+5493519999999' }, 'u1', { phone: '3511234567', email: 'a@x.com' })).toBe(false);
  });
});

describe('formatPhone', () => {
  it('muestra el código de país entre paréntesis, sin el 9 argentino', () => {
    const { formatPhone } = require('../src/utils/phone');
    expect(formatPhone('+543516175809')).toBe('(+54) 3516175809');
    expect(formatPhone('+5493516175809')).toBe('(+54) 3516175809');
    expect(formatPhone('3516175809')).toBe('3516175809');
  });
});
