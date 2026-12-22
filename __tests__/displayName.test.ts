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

import { findSimilar } from '../src/utils/displayName';

describe('findSimilar', () => {
  const others = [
    { id: '1', name: 'Juan', nickname: 'Juancho' },
    { id: '2', name: 'Ignacio Nardin', nickname: 'Nacho' },
    { id: '3', name: 'Beto' },
  ];
  const kinds = (c: { name: string; nickname?: string }, ignore?: string) =>
    findSimilar(c, others, ignore).map(h => `${h.person.id}:${h.kind}`);

  it('mismo nombre y distinto apodo', () => expect(kinds({ name: 'Juan', nickname: 'Juani' })).toEqual(['1:sameName']));
  it('mismo apodo y distinto nombre', () => expect(kinds({ name: 'Ignacio Pérez', nickname: 'Nacho' })).toEqual(['2:sameNickname']));
  it('un nombre que es el apodo de otra persona (cargada de otra forma)', () => {
    expect(kinds({ name: 'Nacho' })).toEqual(['2:nameIsNickname']);
  });
  it('un apodo que es el nombre de otra persona', () => {
    expect(kinds({ name: 'Roberto', nickname: 'Beto' })).toEqual(['3:nicknameIsName']);
  });
  it('la misma persona exacta no se avisa (eso es duplicado) ni la que se está editando', () => {
    expect(kinds({ name: 'Juan', nickname: 'Juancho' })).toEqual([]);
    expect(kinds({ name: 'Juan', nickname: 'Juani' }, '1')).toEqual([]);
  });
  it('sin parecidos no avisa', () => expect(kinds({ name: 'Carlos', nickname: 'Carli' })).toEqual([]));
});
