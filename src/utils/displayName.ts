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

export type SimilarKind = 'sameName' | 'sameNickname' | 'nameIsNickname' | 'nicknameIsName';
export interface SimilarHit<T> { person: T; kind: SimilarKind }

/**
 * Personas que se parecen a la que se está cargando, sin ser la misma (esa es un duplicado y se bloquea):
 * mismo nombre y distinto apodo, mismo apodo y distinto nombre, o un nombre que es el apodo de otra
 * persona (y al revés), por si una se cargó con el nombre y la otra con apodo y nombre.
 */
export function findSimilar<T extends Nameable & { id: string }>(
  candidate: { name: string; nickname?: string | null },
  others: T[],
  ignoreId?: string,
): SimilarHit<T>[] {
  const name = norm(candidate.name);
  const nick = norm(candidate.nickname || '');
  const hits: SimilarHit<T>[] = [];
  for (const o of others) {
    if (o.id === ignoreId || sameIdentity(o, candidate.name, candidate.nickname)) continue;
    const oName = norm(o.name);
    const oNick = norm(o.nickname || '');
    let kind: SimilarKind | null = null;
    if (name && name === oName) kind = 'sameName';
    else if (nick && nick === oNick) kind = 'sameNickname';
    else if (name && oNick && name === oNick) kind = 'nameIsNickname';
    else if (nick && nick === oName) kind = 'nicknameIsName';
    if (kind) hits.push({ person: o, kind });
  }
  return hits;
}
