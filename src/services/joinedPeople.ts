/** Cuántas cuentas distintas ingresaron, aunque sea una vez, a tus eventos con un código (ver o editar). */
import { supabase } from './supabase';

/** null si no se pudo consultar (sin conexión o sin sesión) */
export async function countJoinedPeople(eventIds: string[]): Promise<number | null> {
  if (eventIds.length === 0) return 0;
  const joined = new Set<string>();
  let answered = 0;
  await Promise.all(eventIds.map(async id => {
    try {
      const { data, error } = await supabase.rpc('get_event_members', { event_uuid: id });
      if (error) return;
      answered += 1;
      for (const row of data ?? []) if (row.user_id) joined.add(row.user_id);
    } catch { /* sin conexión: se ignora */ }
  }));
  return answered === 0 ? null : joined.size;
}
