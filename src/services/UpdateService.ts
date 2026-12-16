import { Linking, Platform } from 'react-native';
import { showAlert } from './alertService';

const PACKAGE_ID = 'com.cbalucas.splitsmart';
export const PLAY_STORE_URL = `https://play.google.com/store/apps/details?id=${PACKAGE_ID}`;
const FALLBACK_VERSION_URL =
  'https://raw.githubusercontent.com/cbalucas/SplitSmart-APP/main/latest-version.json';

/**
 * Compara dos strings de versión semántica (e.g. "1.7.0" vs "1.8.0").
 * Retorna true si remota > local.
 */
export function isNewerVersion(local: string, remote: string): boolean {
  const toNumbers = (v: string) => v.split('.').map(n => parseInt(n, 10) || 0);
  const [la, lb, lc] = toNumbers(local);
  const [ra, rb, rc] = toNumbers(remote);
  if (ra !== la) return ra > la;
  if (rb !== lb) return rb > lb;
  return rc > lc;
}

export interface RemoteVersionInfo {
  version: string;
  playStoreUrl: string;
  forceUpdate?: boolean;
}

const FETCH_TIMEOUT_MS = 5000;

/**
 * Wrapper de fetch con timeout usando AbortController.
 */
async function fetchWithTimeout(url: string, options: RequestInit = {}): Promise<Response> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(id);
  }
}

/**
 * Intenta obtener la versión directamente de la página del Play Store.
 * Solo funciona en nativo (en web hay CORS).
 * No es una API oficial, por lo que puede fallar si Google cambia el HTML.
 */
async function fetchVersionFromPlayStore(): Promise<string | null> {
  try {
    const response = await fetchWithTimeout(
      `${PLAY_STORE_URL}&hl=en_US`,
      {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Linux; Android 10; Mobile) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36',
        },
        cache: 'no-store',
      }
    );
    if (!response.ok) return null;
    const html = await response.text();

    // Patrón 1: itemprop="softwareVersion" (más estable)
    let match = html.match(/itemprop="softwareVersion"[^>]*>\s*([0-9]+\.[0-9]+(?:\.[0-9]+)?)\s*</);
    if (match?.[1]) return match[1].trim();

    // Patrón 2: JSON embebido en el HTML (frecuente en Play Store moderno)
    match = html.match(/\[\[\["([0-9]+\.[0-9]+(?:\.[0-9]+)?)"\]\]/);
    if (match?.[1]) return match[1].trim();

    // Patrón 3: Current Version en texto plano
    match = html.match(/Current Version[\s\S]{0,200}?([0-9]+\.[0-9]+(?:\.[0-9]+)?)/);
    if (match?.[1]) return match[1].trim();

    return null;
  } catch {
    return null;
  }
}

async function fetchVersionFromGithub(): Promise<RemoteVersionInfo | null> {
  try {
    const response = await fetchWithTimeout(FALLBACK_VERSION_URL, { cache: 'no-store' });
    if (!response.ok) return null;
    const data = await response.json();
    return data?.version ? data : null;
  } catch {
    return null;
  }
}

/**
 * Consulta las dos fuentes (Play Store y latest-version.json de GitHub) y se queda con
 * la versión MÁS NUEVA. Antes, si la página de Play devolvía algo (aunque fuera una
 * versión vieja o un número mal leído), nunca se miraba el JSON y el aviso no salía.
 */
export async function fetchVersionInfo(): Promise<RemoteVersionInfo | null> {
  const [playStoreVersion, github] = await Promise.all([
    Platform.OS !== 'web' ? fetchVersionFromPlayStore() : Promise.resolve(null),
    fetchVersionFromGithub(),
  ]);

  if (playStoreVersion && github) {
    return isNewerVersion(github.version, playStoreVersion)
      ? { ...github, version: playStoreVersion, playStoreUrl: PLAY_STORE_URL }
      : github;
  }
  if (playStoreVersion) {
    return { version: playStoreVersion, playStoreUrl: PLAY_STORE_URL, forceUpdate: false };
  }
  return github;
}

export async function checkForUpdate(currentVersion: string): Promise<void> {
  try {
    const data = await fetchVersionInfo();
    if (!data) return;

    if (!isNewerVersion(currentVersion, data.version)) return;

    const isForced = !!data.forceUpdate;

    showAlert({
      type: 'info',
      title: '🚀 Nueva versión disponible',
      message: `La versión ${data.version} ya está disponible en Play Store. Actualízala para disfrutar de las últimas mejoras.`,
      buttons: isForced
        ? [
            {
              text: 'Actualizar ahora',
              onPress: () => Linking.openURL(data.playStoreUrl),
            },
          ]
        : [
            {
              text: 'Ahora no',
              style: 'cancel',
            },
            {
              text: 'Actualizar',
              onPress: () => Linking.openURL(data.playStoreUrl),
            },
          ],
    });
  } catch (error) {
    // Silenciar errores de red — no interrumpir el flujo de la app
  }
}