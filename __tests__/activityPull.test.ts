/** Una actividad que no cambió en la nube no debe borrarse del teléfono al sincronizar. */

jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(), setItem: jest.fn() }));

const STAMP = '2026-01-01T00:00:00.000Z';

jest.mock('../src/services/supabase', () => {
  const tables: Record<string, any[]> = {
    events: [{ id: 'ev', creator_id: 'me', updated_at: '2026-01-01T00:00:00.000Z' }],
    activities: [{ id: 'act', event_id: 'ev', title: 'Hielo', updated_at: '2026-01-01T00:00:00.000Z' }],
  };
  const query = (table: string): any => {
    const result = { data: tables[table] ?? [], error: null };
    const chain: any = {
      select: () => chain, eq: () => chain, in: () => chain, or: () => chain, upsert: () => chain,
      then: (resolve: any) => resolve(result),
    };
    return chain;
  };
  return {
    supabase: {
      from: query,
      auth: { getSession: async () => ({ data: { session: { user: { id: 'me' } } } }) },
    },
  };
});

import { SupabaseSyncService } from '../src/services/SupabaseSyncService';

it('conserva la actividad local que ya estaba al día', async () => {
  const statements: string[] = [];
  const db = {
    getFirstAsync: async () => ({ sync_status: 'synced', updated_at: STAMP }),
    getAllAsync: async (sql: string) => (/SELECT id FROM activities WHERE event_id IN/.test(sql) ? [{ id: 'act' }] : []),
    runAsync: async (sql: string) => { statements.push(sql); },
  };

  const result = await new SupabaseSyncService({ db } as any).pull('me');

  expect(result.error).toBeUndefined();
  expect(statements.filter(sql => sql.includes('DELETE FROM activities'))).toEqual([]);
});
