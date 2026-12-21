/** Orden de las listas de personas: A-Z sin distinguir acentos ni mayúsculas, y al final los que empiezan con número. */
export const compareNames = (a?: string | null, b?: string | null): number => {
  const x = (a ?? '').trim();
  const y = (b ?? '').trim();
  return Number(/^\d/.test(x)) - Number(/^\d/.test(y)) || x.localeCompare(y, 'es', { sensitivity: 'base', numeric: true });
};

export const byName = (a: { name?: string }, b: { name?: string }): number => compareNames(a.name, b.name);
