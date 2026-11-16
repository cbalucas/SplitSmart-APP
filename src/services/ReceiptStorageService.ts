/**
 * ReceiptStorageService.ts
 *
 * Sincroniza los comprobantes (fotos) de gastos y liquidaciones vía Supabase Storage.
 *
 * Modelo de datos (columna receipt_image):
 *   - Local:  ruta/URI del archivo del dispositivo (file://, content://, blob:, data:)
 *             o una referencia de nube "storage:<eventId>/<expense|settlement>-<id>.jpg".
 *   - Nube:   SIEMPRE una referencia "storage:<path>" (nunca una ruta local).
 *
 * Push: si el valor local es un archivo del dispositivo, se sube a Storage (ruta
 *       determinística → reintentos idempotentes) y a la tabla va la referencia.
 * Pull/import: la referencia se guarda tal cual; la imagen se descarga "a demanda"
 *       (URL firmada) cuando la UI la muestra (ver components/ReceiptImage).
 *
 * Requiere ejecutar supabase/receipts-storage.sql (bucket privado + políticas RLS).
 */
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';

export const RECEIPTS_BUCKET = 'receipts';
const REF_PREFIX = 'storage:';
const SIGNED_URL_TTL_SECONDS = 3600;
// Caché en memoria corta: si el comprobante se reemplaza en otro equipo, se ve el cambio en pocos minutos.
const SIGNED_URL_CACHE_MS = 2 * 60 * 1000;

export type ReceiptKind = 'expense' | 'settlement';

const signedCache = new Map<string, { url: string; exp: number }>();

export const isStorageRef = (v: any): v is string => typeof v === 'string' && v.startsWith(REF_PREFIX);
export const isRemoteUrl = (v: any): v is string => typeof v === 'string' && /^https?:\/\//i.test(v);
/** Archivo/URI del propio dispositivo (lo que devuelve el ImagePicker). */
export const isLocalUri = (v: any): v is string =>
  typeof v === 'string' && (/^(file|content|blob|data|ph|assets-library):/i.test(v) || v.startsWith('/'));

export const receiptRef = (eventId: string, kind: ReceiptKind, id: string) => `${REF_PREFIX}${eventId}/${kind}-${id}.jpg`;
const pathOf = (ref: string) => ref.slice(REF_PREFIX.length);

const signature = (uri: string) => `${uri.length}:${uri.slice(-48)}`;

class MissingLocalFile extends Error {}

/** Lee el archivo local como cuerpo subible (Blob en web, ArrayBuffer en nativo). */
function guessContentType(uri: string, blobType?: string): string {
  if (blobType && blobType.startsWith('image/')) return blobType;
  const ext = (uri.split('?')[0].split('.').pop() || '').toLowerCase();
  if (ext === 'png') return 'image/png';
  if (ext === 'heic' || ext === 'heif') return 'image/heic';
  if (ext === 'webp') return 'image/webp';
  return 'image/jpeg';
}

async function readLocalBody(uri: string): Promise<Blob | ArrayBuffer> {
  if (Platform.OS === 'web' || /^(blob|data):/i.test(uri)) {
    try {
      const res = await fetch(uri);
      return await res.blob();
    } catch {
      throw new MissingLocalFile(uri);
    }
  }
  const FileSystem = await import('expo-file-system/legacy');
  const info = await FileSystem.getInfoAsync(uri);
  if (!info.exists) throw new MissingLocalFile(uri);
  const b64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

export interface PreparedReceipt {
  /** Valor para la columna receipt_image de la NUBE. */
  value: string | null;
  /** true si la subida falló y hay que reintentar (el registro debe quedar pendiente). */
  failed: boolean;
}

export const ReceiptStorageService = {
  /**
   * Convierte el comprobante local en lo que debe guardarse en la nube,
   * subiendo la imagen a Storage si hace falta. Nunca lanza.
   */
  async prepareForCloud(kind: ReceiptKind, row: { id: string; event_id: string; receipt_image?: string | null }): Promise<PreparedReceipt> {
    const local = row.receipt_image;
    if (!local) return { value: null, failed: false };
    if (isStorageRef(local) || isRemoteUrl(local)) return { value: local, failed: false };
    if (!isLocalUri(local)) return { value: null, failed: false };

    const ref = receiptRef(row.event_id, kind, row.id);
    const path = pathOf(ref);
    const sig = signature(local);
    const cacheKey = `receipt_up:${path}`;
    try {
      if ((await AsyncStorage.getItem(cacheKey)) === sig) return { value: ref, failed: false };
    } catch { /* sin caché: se sube igual */ }

    // Si no se puede (re)subir, NUNCA se debe borrar la referencia que ya exista en la nube:
    // si el objeto ya está en Storage se conserva la referencia; solo si no existe va null.
    const keepExistingOr = async (failed: boolean): Promise<PreparedReceipt> => {
      try {
        const { data } = await supabase.storage.from(RECEIPTS_BUCKET).exists(path);
        if (data) return { value: ref, failed };
      } catch { /* sin información: se asume que no existe */ }
      return { value: null, failed };
    };

    let body: Blob | ArrayBuffer;
    try {
      body = await readLocalBody(local);
    } catch (e) {
      // El archivo local ya no existe (p.ej. el SO limpió la caché): no hay nada que subir.
      if (e instanceof MissingLocalFile) return keepExistingOr(false);
      console.warn('⚠️ Receipt: no se pudo leer el archivo local:', (e as any)?.message || e);
      return keepExistingOr(true);
    }
    try {
      const contentType = guessContentType(local, (body as any)?.type);
      const { error } = await supabase.storage.from(RECEIPTS_BUCKET).upload(path, body as any, { contentType, upsert: true });
      if (error) throw error;
      signedCache.delete(path); // el objeto cambió: invalidar la URL firmada en caché
      try { await AsyncStorage.setItem(cacheKey, sig); } catch { /* ignorar */ }
      return { value: ref, failed: false };
    } catch (e: any) {
      console.warn('⚠️ Receipt: falló la subida a Storage (se reintenta en el próximo sync):', e?.message || e);
      return keepExistingOr(true);
    }
  },

  /** Prepara en lote y devuelve valor por id + ids con subida fallida. */
  async prepareMany(kind: ReceiptKind, rows: Array<{ id: string; event_id: string; receipt_image?: string | null }>) {
    const values = new Map<string, string | null>();
    const failed = new Set<string>();
    for (const row of rows) {
      const r = await this.prepareForCloud(kind, row);
      values.set(row.id, r.value);
      if (r.failed) failed.add(row.id);
    }
    return { values, failed };
  },

  /** Referencia de nube que corresponde a un comprobante local ya sincronizado (para armar snapshots). */
  cloudRefFor(kind: ReceiptKind, row: { id: string; event_id: string; receipt_image?: string | null }): string | undefined {
    const v = row.receipt_image;
    if (!v) return undefined;
    if (isStorageRef(v)) return v;
    if (isLocalUri(v)) return receiptRef(row.event_id, kind, row.id);
    return undefined;
  },

  /** URL mostrable para la UI (resuelve referencias de nube con URL firmada). null si no se pudo. */
  async resolveDisplayUri(value?: string | null): Promise<string | null> {
    if (!value) return null;
    if (!isStorageRef(value)) return value;
    const path = pathOf(value);
    const hit = signedCache.get(path);
    if (hit && hit.exp > Date.now()) return hit.url;
    try {
      const { data, error } = await supabase.storage.from(RECEIPTS_BUCKET).createSignedUrl(path, SIGNED_URL_TTL_SECONDS);
      if (error || !data?.signedUrl) throw error || new Error('sin URL');
      signedCache.set(path, { url: data.signedUrl, exp: Date.now() + SIGNED_URL_CACHE_MS });
      return data.signedUrl;
    } catch (e: any) {
      console.warn('⚠️ Receipt: no se pudo obtener la imagen de la nube:', e?.message || e);
      return null;
    }
  },

  /**
   * Regla de pull (solo se ejecuta cuando la fila remota GANA, o sea es más nueva):
   *  - Referencia de nube: gana la remota (el objeto existe en Storage; la imagen se pide a demanda,
   *    así los reemplazos hechos en otro equipo se ven).
   *  - URL http(s): gana la remota.
   *  - null / ruta de archivo ajena: se conserva el local (nunca se pierde un comprobante por un
   *    valor vacío o por la ruta de otro celular).
   */
  mergeOnPull(localReceipt: any, remoteReceipt: any): string | null {
    if (isStorageRef(remoteReceipt) || isRemoteUrl(remoteReceipt)) return remoteReceipt;
    return localReceipt ?? null;
  },
};

export default ReceiptStorageService;
