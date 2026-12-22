import { displayName, shortName, matchesPerson } from '../src/utils/displayName';

describe('displayName', () => {
  it('con apodo: "Apodo (Nombre)"', () => {
    expect(displayName({ name: 'Ignacio Nardin', nickname: 'Nacho' })).toBe('Nacho (Ignacio Nardin)');
  });
  it('sin apodo (o vacío): solo el nombre', () => {
    expect(displayName({ name: 'Ana' })).toBe('Ana');
    expect(displayName({ name: 'Ana', nickname: '  ' })).toBe('Ana');
    expect(displayName(null)).toBe('');
  });
});

describe('shortName', () => {
  it('apodo si tiene, si no el nombre', () => {
    expect(shortName({ name: 'Ignacio Nardin', nickname: 'Nacho' })).toBe('Nacho');
    expect(shortName({ name: 'Ana' })).toBe('Ana');
  });
});

describe('matchesPerson', () => {
  const p = { name: 'Ignacio Nardin', nickname: 'Nacho' };
  it('busca por nombre o por apodo, sin tildes ni mayúsculas', () => {
    expect(matchesPerson(p, 'nach')).toBe(true);
    expect(matchesPerson(p, 'NARD')).toBe(true);
    expect(matchesPerson({ name: 'José' }, 'jose')).toBe(true);
    expect(matchesPerson(p, 'pepe')).toBe(false);
    expect(matchesPerson(p, '')).toBe(true);
  });
});

import { personKey, sameIdentity, resolveIdentity } from '../src/utils/displayName';

describe('identidad = nombre + apodo', () => {
  it('misma persona solo si coinciden nombre y apodo', () => {
    const juan = { name: 'Juan', nickname: 'Juancho' };
    expect(sameIdentity(juan, 'juan', 'JUANCHO')).toBe(true);
    expect(sameIdentity(juan, 'Juan', 'Juani')).toBe(false);
    expect(sameIdentity(juan, 'Juan')).toBe(false);
    expect(personKey({ name: 'José' })).toBe(personKey({ name: 'jose', nickname: '' }));
  });
  it('alcanza con el nombre o con el apodo', () => {
    expect(resolveIdentity('Ana', '')).toEqual({ name: 'Ana' });
    expect(resolveIdentity('', 'Nacho')).toEqual({ name: 'Nacho' });
    expect(resolveIdentity(' Ignacio ', ' Nacho ')).toEqual({ name: 'Ignacio', nickname: 'Nacho' });
    expect(resolveIdentity('  ', ' ')).toBeNull();
  });
});
