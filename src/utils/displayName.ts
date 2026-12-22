/** Cómo se muestra una persona: "Apodo (Nombre)" si tiene apodo; si no, solo el nombre. */

export interface Nameable { name: string; nickname?: string | null }

export const displayName = (p: Nameable | null | undefined): string => {
  if (!p) return '';
  const nick = p.nickname?.trim();
  return nick ? `${nick} (${p.name})` : p.name;
};

/** Nombre corto para avatares e iniciales: el apodo si lo tiene; si no, el nombre. */
export const shortName = (p: Nameable | null | undefined): string => {
  if (!p) return '';
  return p.nickname?.trim() || p.name;
};

const norm = (text: string) =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** ¿Coincide la búsqueda con el nombre o con el apodo? (sin tildes ni mayúsculas) */
export const matchesPerson = (p: Nameable, query: string): boolean => {
  const q = norm(query);
  if (!q) return true;
  return norm(p.name).includes(q) || (!!p.nickname && norm(p.nickname).includes(q));
};

/** Clave de identidad: nombre + apodo (sin tildes ni mayúsculas). Dos personas son la misma solo si coinciden ambos. */
export const personKey = (p: Nameable): string => `${norm(p.name)}|${norm(p.nickname || '')}`;

/** ¿La persona tiene exactamente ese nombre y ese apodo? */
export const sameIdentity = (p: Nameable, name: string, nickname?: string | null): boolean =>
  personKey(p) === personKey({ name, nickname });

/**
 * Lo que se guarda según lo que se escribió: alcanza con el nombre o con el apodo.
 * Si solo hay apodo, ese apodo pasa a ser el nombre (y no hay apodo aparte).
 * Devuelve null si no se escribió ninguno de los dos.
 */
export const resolveIdentity = (name: string, nickname: string): { name: string; nickname?: string } | null => {
  const n = name.trim();
  const a = nickname.trim();
  if (!n && !a) return null;
  if (!n) return { name: a };
  return a ? { name: n, nickname: a } : { name: n };
};
