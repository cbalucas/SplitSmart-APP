// Solo enlaces de Google Maps: no se abre cualquier URL que venga escrita en la ubicación
const MAPS_LINK = /https?:\/\/(?:maps\.app\.goo\.gl\/|goo\.gl\/maps\/|share\.google\/|maps\.google\.com(?:\.[a-z]{2})?[/?]|(?:www\.)?google\.com(?:\.[a-z]{2})?\/maps)[^\s]*/i;

/** Lo que se abre al tocar la ubicación: el enlace pegado, o una búsqueda del texto. */
export function mapsUrl(location: string): string {
  const link = location.match(MAPS_LINK)?.[0];
  return link ?? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location.trim())}`;
}

const MAX_LABEL = 30;

/**
 * Lo que se muestra: el texto sin enlaces y recortado, para que no desarme la tarjeta.
 * Si solo hay un enlace, el texto alternativo.
 */
export function locationLabel(location: string, linkOnly: string, max = MAX_LABEL): string {
  const text = location.replace(/https?:\/\/\S+/gi, '').replace(/\s+/g, ' ').trim() || linkOnly;
  return text.length > max ? `${text.slice(0, max).trimEnd()}…` : text;
}
