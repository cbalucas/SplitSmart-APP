// Solo enlaces de Google Maps: no se abre cualquier URL que venga escrita en la ubicación
const MAPS_LINK = /https?:\/\/(?:maps\.app\.goo\.gl\/|goo\.gl\/maps\/|share\.google\/|maps\.google\.com(?:\.[a-z]{2})?[/?]|(?:www\.)?google\.com(?:\.[a-z]{2})?\/maps)[^\s]*/i;

/** La dirección escrita es un enlace (solo, o el texto que comparte Maps con el enlace) */
export const isLink = (address: string): boolean => /https?:\/\//i.test(address);

export interface LocationParts {
  address: string;
  city: string;
  country: string;
}

/**
 * Dirección, ciudad y país viajan en el mismo campo `location`, una por línea: así no cambia
 * la base ni la sincronización, y lo cargado antes queda como dirección.
 */
export function splitLocation(location?: string | null): LocationParts {
  const [address = '', city = '', country = ''] = (location ?? '').split('\n');
  return { address, city, country };
}

/** Con calle y número hacen falta ciudad y país, para que Maps encuentre el lugar correcto */
export const needsPlace = ({ address, city, country }: LocationParts): { city: boolean; country: boolean } => {
  const required = !!address.trim() && !isLink(address);
  return { city: required && !city.trim(), country: required && !country.trim() };
};

export const joinLocation = ({ address, city, country }: LocationParts): string =>
  // Un enlace ya señala el lugar: la ciudad y el país sobran
  (isLink(address) ? [address] : [address, city, country]).map(part => part.replace(/\s+/g, ' ').trim()).join('\n').replace(/\n+$/, '');

/** Lo que se abre al tocar la ubicación: el enlace pegado, o una búsqueda del texto. */
export function mapsUrl(location: string): string {
  const link = location.match(MAPS_LINK)?.[0];
  return link ?? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location.split('\n').map(part => part.trim()).filter(Boolean).join(', '))}`;
}

const MAX_LABEL = 30;

/**
 * Lo que se muestra: solo la dirección (o la ciudad, si no hay), sin enlaces y recortada.
 * Si solo hay un enlace, el texto alternativo.
 */
export function locationLabel(location: string, linkOnly: string, max = MAX_LABEL): string {
  const text = location
    .split('\n')
    .map(part => part.replace(/https?:\/\/\S+/gi, '').replace(/\s+/g, ' ').trim())
    .find(Boolean) || linkOnly;
  return text.length > max ? `${text.slice(0, max).trimEnd()}…` : text;
}
