import { byName } from '../src/utils/sortByName';

describe('orden de participantes', () => {
  it('A-Z sin distinguir acentos ni mayúsculas, y los números al final', () => {
    const names = ['zoe', '10 Juan', 'Álvaro', 'beto', '2 Ana', 'Ana'].map(name => ({ name }));
    expect(names.sort(byName).map(p => p.name)).toEqual(['Álvaro', 'Ana', 'beto', 'zoe', '2 Ana', '10 Juan']);
  });
});
