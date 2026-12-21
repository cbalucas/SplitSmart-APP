/** Teléfonos en un solo texto: "+<código de país><número>", listo para WhatsApp */

export interface Country {
  iso: string;
  dial: string;
  es: string;
  en: string;
  pt: string;
}

const c = (iso: string, dial: string, es: string, en: string, pt: string): Country => ({ iso, dial, es, en, pt });

/** Argentina va primero (país por defecto). El 9 de sus celulares no se muestra: ver `whatsappNumber`. */
export const COUNTRIES: Country[] = [
  c('AR', '54', 'Argentina', 'Argentina', 'Argentina'),
  c('UY', '598', 'Uruguay', 'Uruguay', 'Uruguai'),
  c('BR', '55', 'Brasil', 'Brazil', 'Brasil'),
  c('CL', '56', 'Chile', 'Chile', 'Chile'),
  c('PY', '595', 'Paraguay', 'Paraguay', 'Paraguai'),
  c('BO', '591', 'Bolivia', 'Bolivia', 'Bolívia'),
  c('PE', '51', 'Perú', 'Peru', 'Peru'),
  c('CO', '57', 'Colombia', 'Colombia', 'Colômbia'),
  c('EC', '593', 'Ecuador', 'Ecuador', 'Equador'),
  c('VE', '58', 'Venezuela', 'Venezuela', 'Venezuela'),
  c('MX', '52', 'México', 'Mexico', 'México'),
  c('GT', '502', 'Guatemala', 'Guatemala', 'Guatemala'),
  c('SV', '503', 'El Salvador', 'El Salvador', 'El Salvador'),
  c('HN', '504', 'Honduras', 'Honduras', 'Honduras'),
  c('NI', '505', 'Nicaragua', 'Nicaragua', 'Nicarágua'),
  c('CR', '506', 'Costa Rica', 'Costa Rica', 'Costa Rica'),
  c('PA', '507', 'Panamá', 'Panama', 'Panamá'),
  c('CU', '53', 'Cuba', 'Cuba', 'Cuba'),
  c('DO', '1', 'República Dominicana', 'Dominican Republic', 'República Dominicana'),
  c('US', '1', 'Estados Unidos', 'United States', 'Estados Unidos'),
  c('CA', '1', 'Canadá', 'Canada', 'Canadá'),
  c('ES', '34', 'España', 'Spain', 'Espanha'),
  c('PT', '351', 'Portugal', 'Portugal', 'Portugal'),
  c('IT', '39', 'Italia', 'Italy', 'Itália'),
  c('FR', '33', 'Francia', 'France', 'França'),
  c('DE', '49', 'Alemania', 'Germany', 'Alemanha'),
  c('GB', '44', 'Reino Unido', 'United Kingdom', 'Reino Unido'),
  c('IE', '353', 'Irlanda', 'Ireland', 'Irlanda'),
  c('NL', '31', 'Países Bajos', 'Netherlands', 'Países Baixos'),
  c('BE', '32', 'Bélgica', 'Belgium', 'Bélgica'),
  c('CH', '41', 'Suiza', 'Switzerland', 'Suíça'),
  c('AT', '43', 'Austria', 'Austria', 'Áustria'),
  c('SE', '46', 'Suecia', 'Sweden', 'Suécia'),
  c('NO', '47', 'Noruega', 'Norway', 'Noruega'),
  c('DK', '45', 'Dinamarca', 'Denmark', 'Dinamarca'),
  c('PL', '48', 'Polonia', 'Poland', 'Polônia'),
  c('IL', '972', 'Israel', 'Israel', 'Israel'),
  c('AU', '61', 'Australia', 'Australia', 'Austrália'),
  c('NZ', '64', 'Nueva Zelanda', 'New Zealand', 'Nova Zelândia'),
  c('CN', '86', 'China', 'China', 'China'),
  c('JP', '81', 'Japón', 'Japan', 'Japão'),
  c('KR', '82', 'Corea del Sur', 'South Korea', 'Coreia do Sul'),
  c('IN', '91', 'India', 'India', 'Índia'),
  c('ZA', '27', 'Sudáfrica', 'South Africa', 'África do Sul'),
];

export const DEFAULT_COUNTRY = COUNTRIES[0];

const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();

/** País por su nombre en cualquiera de los idiomas, sin importar acentos ni mayúsculas */
export const findCountry = (name: string): Country | undefined =>
  name.trim() ? COUNTRIES.find(item => [item.es, item.en, item.pt].some(value => plain(value) === plain(name))) : undefined;

export const searchCountries = (query: string, nameOf: (country: Country) => string): Country[] =>
  COUNTRIES.filter(item => plain(nameOf(item)).includes(plain(query)));
const MAX_DIGITS = 16;

export const flag = (iso: string): string =>
  String.fromCodePoint(...iso.split('').map(letter => 0x1f1e6 + letter.charCodeAt(0) - 65));

/** Número para wa.me: WhatsApp exige un 9 entre el 54 y la característica de los celulares argentinos */
export const whatsappNumber = (phone: string): string => {
  const digits = phone.replace(/\D/g, '');
  return phone.trim().startsWith('+54') && !digits.startsWith('549') ? '549' + digits.slice(2) : digits;
};

/** Un número guardado como +549... se muestra sin el 9 */
const localPart = (country: Country, digits: string): string => {
  const local = digits.slice(country.dial.length);
  return country.iso === 'AR' && local.length === 11 && local.startsWith('9') ? local.slice(1) : local;
};

/**
 * Separa país y número. Un número sin "+", o con un código que no está en la lista,
 * queda entero y sin país. `preferred` desempata los países que comparten código.
 */
export const parsePhone = (value: string, preferred?: Country): { country: Country | null; local: string } => {
  if (!value.startsWith('+')) return { country: null, local: value };
  const digits = value.slice(1);
  if (preferred && digits.startsWith(preferred.dial)) return { country: preferred, local: localPart(preferred, digits) };
  const country = COUNTRIES
    .filter(item => digits.startsWith(item.dial))
    .sort((a, b) => b.dial.length - a.dial.length)[0] ?? null;
  return country ? { country, local: localPart(country, digits) } : { country: null, local: value };
};

/** Solo para mostrar: "(+54) 3516175809". Para enviar o guardar va el valor sin formato */
export const formatPhone = (value: string): string => {
  const { country, local } = parsePhone(value);
  return country ? `(+${country.dial}) ${local}` : value;
};

export const buildPhone = (country: Country, local: string): string => {
  const digits = local.replace(/\D/g, '');
  return digits ? `+${country.dial}${digits}`.slice(0, MAX_DIGITS + 1) : '';
};

/** Cambia el país de un número ya escrito, sin repetir el código que pudiera traer */
export const changeCountry = (value: string, country: Country): string => {
  return buildPhone(country, parsePhone(value).local);
};

/** Mismo teléfono aunque uno tenga el código de país y el otro no */
export const samePhone = (a?: string | null, b?: string | null): boolean => {
  const [short, long] = [a, b].map(v => whatsappNumber(v ?? '')).sort((x, y) => x.length - y.length);
  return short.length >= 8 && long.endsWith(short);
};

interface Person { id?: string; userId?: string; email?: string | null; phone?: string | null }

/** ¿El participante es el mismo usuario que está usando la app? */
export const isCurrentUser = (participant: Person, userId: string, profile?: Person | null): boolean =>
  participant.userId === userId
  || (!!participant.email && participant.email.trim().toLowerCase() === profile?.email?.trim().toLowerCase())
  || samePhone(participant.phone, profile?.phone);
