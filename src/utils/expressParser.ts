/**
 * Entiende frases libres del chat avanzado ("Cena 15.000 pagó Ana sin Beto ayer") sin IA: solo reglas.
 * Todo es puro y devuelve lo que reconoció; el chat pregunta únicamente lo que falta.
 */

export interface ParsePerson { id: string; name: string; nickname?: string | null }

export interface ParsedExpense {
  title?: string;
  amount?: number;
  /** AAAA-MM-DD */
  date?: string;
  /** Quién pagó, si se nombró a alguien conocido */
  payerId?: string;
  /** "pagué yo" */
  selfPaid?: boolean;
  /** Excluidos del gasto ("sin Beto") */
  excludedIds: string[];
  /** Todos los conocidos que se nombraron */
  mentionedIds: string[];
  /** División en partes iguales dicha en palabras ("a partes iguales") */
  equalSplit?: boolean;
}

export interface ParsedEvent {
  name?: string;
  date?: string;
  /** Conocidos nombrados */
  participantIds: string[];
  /** Nombres que no están en la lista (se pueden crear como temporales) */
  newNames: string[];
}

const FROM = 'áàäâãéèëêíìïîóòöôõúùüûñç';
const TO = 'aaaaaeeeeiiiiooooouuuunc';

/** Minúsculas y sin tildes, pero con el mismo largo: las posiciones sirven en el texto original */
export const fold = (text: string): string =>
  text.toLowerCase().split('').map(ch => {
    const i = FROM.indexOf(ch);
    return i >= 0 ? TO[i] : ch;
  }).join('');

const pad = (n: number) => String(n).padStart(2, '0');
export const toDateString = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

interface Range { start: number; end: number }

/* ───────────────────────────── Fechas ───────────────────────────── */

const WEEKDAYS: [string, number][] = [
  ['domingo', 0], ['lunes', 1], ['martes', 2], ['miercoles', 3], ['jueves', 4], ['viernes', 5], ['sabado', 6],
  ['sunday', 0], ['monday', 1], ['tuesday', 2], ['wednesday', 3], ['thursday', 4], ['friday', 5], ['saturday', 6],
  ['segunda', 1], ['terca', 2], ['quarta', 3], ['quinta', 4], ['sexta', 5],
];

/** Texto que se saca antes de la fecha: "el", "del", "para el", "este"… */
const DATE_LEAD = /(?:\b(?:para|desde|el|del|este|esta|proximo|proxima|pasado|pasada|on|this|next|last|no|na|o|a)\s+)+$/;

interface DateHit extends Range { date: string }

/** Primera fecha que se reconoce. `future`: los días de la semana son el próximo (eventos); si no, el más reciente (gastos). */
function findDate(folded: string, now: Date, future: boolean): DateHit | null {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const hit = (m: RegExpExecArray, d: Date): DateHit => {
    let start = m.index;
    const lead = DATE_LEAD.exec(folded.slice(0, start));
    if (lead) start -= lead[0].length;
    return { start, end: m.index + m[0].length, date: toDateString(d) };
  };

  let m: RegExpExecArray | null;
  if ((m = /\b(anteayer|antes de ayer|anteontem)\b/.exec(folded))) return hit(m, addDays(today, -2));
  if ((m = /\b(ayer|yesterday|ontem)\b/.exec(folded))) return hit(m, addDays(today, -1));
  if ((m = /\b(hoy|today|hoje)\b/.exec(folded))) return hit(m, today);
  if ((m = /\b(manana|tomorrow|amanha)\b/.exec(folded))) return hit(m, addDays(today, 1));

  // 15/12, 15-12, 15/12/2026, 15/12/26
  if ((m = /\b(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{2,4}))?\b/.exec(folded))) {
    const day = Number(m[1]), month = Number(m[2]);
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      let year = m[3] ? Number(m[3]) : today.getFullYear();
      if (year < 100) year += 2000;
      const d = new Date(year, month - 1, day);
      if (d.getMonth() === month - 1) {
        // Sin año: si cae lejos en el futuro, fue el año pasado (gastos) o es del año que viene (eventos)
        if (!m[3]) {
          if (!future && d.getTime() - today.getTime() > 7 * 86400000) d.setFullYear(year - 1);
          if (future && today.getTime() - d.getTime() > 7 * 86400000) d.setFullYear(year + 1);
        }
        return hit(m, d);
      }
    }
  }

  for (const [word, dow] of WEEKDAYS) {
    if ((m = new RegExp(`\\b${word}\\b`).exec(folded))) {
      let diff = dow - today.getDay();
      if (future) { if (diff < 0) diff += 7; } else { if (diff > 0) diff -= 7; }
      return hit(m, addDays(today, diff));
    }
  }
  return null;
}

/* ───────────────────────────── Monto ───────────────────────────── */

/** "15.000" → 15000, "1.250,50" → 1250.5, "15,5" → 15.5, "1,500" → 1500 */
export function parseNumber(raw: string): number | undefined {
  const text = raw.trim();
  if (!/^\d[\d.,]*$/.test(text)) return undefined;
  const lastDot = text.lastIndexOf('.');
  const lastComma = text.lastIndexOf(',');
  let normalized: string;
  if (lastDot >= 0 && lastComma >= 0) {
    const decimal = lastDot > lastComma ? '.' : ',';
    normalized = decimal === '.' ? text.replace(/,/g, '') : text.replace(/\./g, '').replace(',', '.');
  } else if (lastDot >= 0 || lastComma >= 0) {
    const sep = lastDot >= 0 ? '.' : ',';
    const parts = text.split(sep);
    const last = parts[parts.length - 1];
    // Un solo separador con 3 dígitos detrás (o varios separadores) es de miles
    normalized = parts.length > 2 || last.length === 3 ? parts.join('') : `${parts[0]}.${last}`;
  } else {
    normalized = text;
  }
  const n = Number(normalized);
  return isFinite(n) ? n : undefined;
}

interface AmountHit extends Range { amount: number }

function findAmount(folded: string, blocked: Range[]): AmountHit | null {
  const re = /(\$|usd|u\$s|ars|eur|brl|r\$)?\s*(\d[\d.,]*)\s*(k\b|mil\b|lucas?\b|palos?\b)?/g;
  const candidates: (AmountHit & { score: number })[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(folded))) {
    const start = m.index + (m[0].length - m[0].trimStart().length);
    const end = m.index + m[0].length;
    if (blocked.some(r => start < r.end && end > r.start)) continue;
    // Pegado a una letra ("3er", "2do"): no es un monto
    if (/[a-z]/.test(folded[start - 1] ?? '') && !m[1]) continue;
    let value = parseNumber(m[2]);
    if (value === undefined || value <= 0) continue;
    const unit = m[3];
    if (unit) value *= unit.startsWith('k') || unit.startsWith('mil') || unit.startsWith('luca') || unit.startsWith('palo') ? 1000 : 1;
    candidates.push({ start, end, amount: Math.round(value * 100) / 100, score: (m[1] ? 2 : 0) + (unit ? 1 : 0) });
  }
  if (candidates.length === 0) return null;
  // Con símbolo o unidad gana; si no, el más grande
  candidates.sort((a, b) => b.score - a.score || b.amount - a.amount);
  return candidates[0];
}

/* ───────────────────────────── Personas ───────────────────────────── */

interface Mention extends Range { id: string }

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Conocidos nombrados: apodo o nombre completo; el primer nombre solo si no hay otro igual */
function findPeople(folded: string, people: ParsePerson[]): Mention[] {
  const first = (p: ParsePerson) => fold(p.name).trim().split(/\s+/)[0];
  const firstCount = new Map<string, number>();
  for (const p of people) firstCount.set(first(p), (firstCount.get(first(p)) || 0) + 1);

  const keys: { id: string; key: string }[] = [];
  for (const p of people) {
    if (p.nickname?.trim()) keys.push({ id: p.id, key: fold(p.nickname).trim() });
    keys.push({ id: p.id, key: fold(p.name).trim() });
    if (first(p).length >= 3 && firstCount.get(first(p)) === 1) keys.push({ id: p.id, key: first(p) });
  }
  keys.sort((a, b) => b.key.length - a.key.length);

  const taken: Range[] = [];
  const found: Mention[] = [];
  for (const { id, key } of keys) {
    if (!key) continue;
    const re = new RegExp(`(?<![a-z0-9])${escapeRe(key)}(?![a-z0-9])`, 'g');
    let m: RegExpExecArray | null;
    while ((m = re.exec(folded))) {
      const r = { start: m.index, end: m.index + key.length };
      if (taken.some(t => r.start < t.end && r.end > t.start)) continue;
      taken.push(r);
      found.push({ ...r, id });
    }
  }
  return found.sort((a, b) => a.start - b.start);
}

/* ───────────────────────────── Palabras clave ───────────────────────────── */

type Trigger = 'payer' | 'exclude' | 'with';

const TRIGGERS: { re: RegExp; kind: Trigger }[] = [
  { re: /\b(?:lo\s+)?(?:pago|paga|pagan|pagaron|puso|pusieron|puse|adelanto|adelanto|invito|invita|pagado\s+por|pagou|paid\s+by|paid)\b/g, kind: 'payer' },
  { re: /\b(?:sin|menos|excepto|salvo|excluyendo|excluye|exceto|except|without|excluding|no\s+entra|no\s+entran|no\s+participa|no\s+participan)\b/g, kind: 'exclude' },
  { re: /\b(?:con|entre|junto\s+con|with|between|for)\b/g, kind: 'with' },
];
const SELF_PAID = /\b(?:pague yo|yo pague|pago yo|yo pago|puse yo|yo puse|lo pague|pague|i paid|eu paguei|paguei)\b/;

interface TriggerHit extends Range { kind: Trigger }

function findTriggers(folded: string): TriggerHit[] {
  const hits: TriggerHit[] = [];
  for (const { re, kind } of TRIGGERS) {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(folded))) hits.push({ start: m.index, end: m.index + m[0].length, kind });
  }
  return hits.sort((a, b) => a.start - b.start);
}

/** Cada conocido queda clasificado por el último verbo que lo precede ("sin Ana y Beto": ambos excluidos) */
function classify(mentions: Mention[], triggers: TriggerHit[]): Map<string, Trigger | undefined> {
  const out = new Map<string, Trigger | undefined>();
  for (const m of mentions) {
    const prev = [...triggers].reverse().find(t => t.end <= m.start);
    if (!prev) { if (!out.has(m.id)) out.set(m.id, undefined); continue; }
    // Una coma, un punto o un monto entre medio corta la influencia de "sin"/"pagó"
    out.set(m.id, prev.kind);
  }
  return out;
}

/* ───────────────────────────── Texto sobrante ───────────────────────────── */

function stripRanges(text: string, ranges: Range[]): string {
  const sorted = [...ranges].sort((a, b) => a.start - b.start);
  let out = '';
  let pos = 0;
  for (const r of sorted) {
    if (r.start > pos) out += text.slice(pos, r.start);
    pos = Math.max(pos, r.end);
  }
  return out + text.slice(pos);
}

const tidy = (s: string) =>
  s.replace(/[,;:]+/g, ' ')
    .replace(/\b(?:de|del|en|por|a|el|la|los|las|y|e|con|que|gasto|and|of|the)\s*$/gi, '')
    .replace(/^\s*(?:gasto\s+de|gasto|de|del|el|la|un|una)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();

const capitalize = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

/* ───────────────────────────── Gasto ───────────────────────────── */

export function parseExpenseText(text: string, people: ParsePerson[], now: Date = new Date()): ParsedExpense {
  const folded = fold(text);
  const remove: Range[] = [];

  const date = findDate(folded, now, false);
  if (date) remove.push(date);

  const amount = findAmount(folded, date ? [date] : []);
  if (amount) remove.push(amount);

  const mentions = findPeople(folded, people);
  const triggers = findTriggers(folded);
  const roles = classify(mentions, triggers);

  const payer = [...roles.entries()].find(([, kind]) => kind === 'payer')?.[0];
  const excludedIds = [...roles.entries()].filter(([, kind]) => kind === 'exclude').map(([id]) => id);
  const selfPaid = !payer && SELF_PAID.test(folded);

  // Se sacan del título: los verbos y los nombres que dependen de ellos, y "pagué yo"
  for (const t of triggers) remove.push(t);
  for (const m of mentions) if (roles.get(m.id)) remove.push(m);
  const selfMatch = selfPaid ? SELF_PAID.exec(folded) : null;
  if (selfMatch) remove.push({ start: selfMatch.index, end: selfMatch.index + selfMatch[0].length });
  const equal = /\b(?:partes iguales|en partes iguales|equitativ[oa]mente|dividido en partes|split equally)\b/.exec(folded);
  if (equal) remove.push({ start: equal.index, end: equal.index + equal[0].length });
  // Símbolos de moneda sueltos
  const currency = /(?:\$|usd|u\$s|r\$|ars)/g;
  let cm: RegExpExecArray | null;
  while ((cm = currency.exec(folded))) remove.push({ start: cm.index, end: cm.index + cm[0].length });

  const title = capitalize(tidy(stripRanges(text, remove)));

  return {
    title: title || undefined,
    amount: amount?.amount,
    date: date?.date,
    payerId: payer,
    selfPaid: selfPaid || undefined,
    excludedIds,
    mentionedIds: [...new Set(mentions.map(m => m.id))],
    equalSplit: equal ? true : undefined,
  };
}

/* ───────────────────────────── Evento ───────────────────────────── */

export function parseEventText(text: string, people: ParsePerson[], now: Date = new Date()): ParsedEvent {
  const folded = fold(text);
  const remove: Range[] = [];

  const date = findDate(folded, now, true);
  if (date) remove.push(date);

  // "con Ana, Beto y Caro": todo lo que sigue es la lista de participantes
  const withMatch = /\b(?:con|entre|junto\s+con|with|between)\b/.exec(folded);
  const participantIds: string[] = [];
  const newNames: string[] = [];

  if (withMatch) {
    const listStart = withMatch.index + withMatch[0].length;
    const nameStart = withMatch.index;
    // La fecha puede estar después de la lista ("con Ana y Beto el sábado"): se la deja afuera
    const listEnd = date && date.start > listStart ? date.start : text.length;
    const listText = text.slice(listStart, listEnd);
    const listFolded = folded.slice(listStart, listEnd);

    const mentions = findPeople(listFolded, people);
    for (const m of mentions) if (!participantIds.includes(m.id)) participantIds.push(m.id);

    // Lo que no se reconoce entre comas / "y" son nombres nuevos
    const covered = mentions.map(m => ({ start: m.start, end: m.end }));
    const rest = stripRanges(listText, covered);
    for (const piece of rest.split(/,|;|\s+y\s+|\s+e\s+|\s+and\s+/i)) {
      const clean = piece.replace(/\b(?:el|la|los|las|con|y|e)\b/gi, ' ').replace(/\s+/g, ' ').trim();
      if (/^[A-Za-zÀ-ÿ][\wÀ-ÿ' .-]{0,30}$/.test(clean) && clean.split(' ').length <= 3) newNames.push(capitalize(clean));
    }
    remove.push({ start: nameStart, end: listEnd });
  }

  const name = capitalize(tidy(stripRanges(text, remove)));
  return { name: name || undefined, date: date?.date, participantIds, newNames: [...new Set(newNames)] };
}
