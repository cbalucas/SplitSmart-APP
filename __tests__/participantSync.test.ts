/**
 * Sincronización de participantes (app nativa): DatabaseService y SupabaseSyncService reales
 * sobre un SQLite en memoria (node:sqlite) y una nube simulada.
 */

jest.mock('uuid', () => ({ v4: () => require('crypto').randomUUID() }));

jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: async () => {
    const { DatabaseSync } = require('node:sqlite');
    const raw = new DatabaseSync(':memory:');
    const bind = (args: any[]) =>
      (args.length === 1 && Array.isArray(args[0]) ? args[0] : args).map((v: any) =>
        v === undefined ? null : typeof v === 'boolean' ? Number(v) : v
      );
    const db = {
      execAsync: async (sql: string) => { raw.exec(sql); },
      runAsync: async (sql: string, ...args: any[]) => raw.prepare(sql).run(...bind(args)),
      getAllAsync: async (sql: string, ...args: any[]) => raw.prepare(sql).all(...bind(args)),
      getFirstAsync: async (sql: string, ...args: any[]) => raw.prepare(sql).get(...bind(args)) ?? null,
      withTransactionAsync: async (fn: () => Promise<void>) => { await fn(); },
    };
    return db;
  },
}));

// Nube simulada: tablas en memoria con el subconjunto de la API de supabase-js que usa el sync.
const mockCloud: Record<string, any[]> = {};
const mockFail: Record<string, string> = {}; // "tabla:operación" → mensaje de error

jest.mock('../src/services/supabase', () => {
  const builder = (table: string) => {
    const filters: ((r: any) => boolean)[] = [];
    let op = 'select';
    let payload: any[] = [];
    let conflict: string[] = ['id'];
    let ignore = false;
    const run = () => {
      if (mockFail[`${table}:${op}`]) return { data: null, error: { message: mockFail[`${table}:${op}`] } };
      const rows = (mockCloud[table] = mockCloud[table] || []);
      if (op === 'upsert') {
        for (const item of payload) {
          const i = rows.findIndex(r => conflict.every(k => r[k] === item[k]));
          if (i < 0) rows.push({ ...item });
          else if (!ignore) rows[i] = { ...rows[i], ...item };
        }
        return { data: null, error: null };
      }
      const match = (r: any) => filters.every(f => f(r));
      if (op === 'delete') {
        mockCloud[table] = rows.filter(r => !match(r));
        return { data: null, error: null };
      }
      return { data: rows.filter(match).map(r => ({ ...r })), error: null };
    };
    const q: any = {
      select: () => q,
      limit: () => q,
      eq: (k: string, v: any) => { filters.push(r => r[k] === v); return q; },
      in: (k: string, v: any[]) => { filters.push(r => v.includes(r[k])); return q; },
      delete: () => { op = 'delete'; return q; },
      upsert: (data: any, opts: any = {}) => {
        op = 'upsert';
        payload = Array.isArray(data) ? data : [data];
        conflict = (opts.onConflict || 'id').split(',');
        ignore = !!opts.ignoreDuplicates;
        return q;
      },
      then: (ok: any, ko: any) => Promise.resolve(run()).then(ok, ko),
    };
    return q;
  };
  return {
    supabase: {
      from: builder,
      auth: {
        getSession: async () => ({
          data: { session: { user: { id: '11111111-1111-4111-8111-111111111111', email: 'a@b.com', user_metadata: {} } } },
        }),
      },
    },
  };
});

jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(), setItem: jest.fn() }));

import { databaseService } from '../src/services/database';
import { SupabaseSyncService } from '../src/services/SupabaseSyncService';

const USER = '11111111-1111-4111-8111-111111111111';
const NOW = '2026-01-01T00:00:00.000Z';

async function setup() {
  Object.keys(mockCloud).forEach(k => delete mockCloud[k]);
  Object.keys(mockFail).forEach(k => delete mockFail[k]);
  const service: any = new (databaseService.constructor as any)();
  await service.init();
  const db = service.db;
  await db.runAsync(
    `INSERT OR IGNORE INTO users (id, username, email, password, name, created_at, updated_at) VALUES (?, 'u', 'a@b.com', 'x', 'U', ?, ?)`,
    [USER, NOW, NOW]
  );
  const sync = new SupabaseSyncService(service);
  await service.createEvent({
    id: 'ev1', name: 'Asado', startDate: NOW, currency: 'ARS', status: 'active',
    type: 'private', creatorId: USER, createdAt: NOW, updatedAt: NOW,
  });
  expect((await sync.syncAll(USER)).success).toBe(true);

  const add = async (id: string, type: 'friend' | 'temporary' = 'temporary') => {
    await service.createParticipant({
      id, name: id, isActive: true, participantType: type, createdAt: NOW, updatedAt: NOW,
    });
    await service.addParticipantToEvent({
      id: `ep-${id}`, eventId: 'ev1', participantId: id, role: 'member', balance: 0, joinedAt: NOW,
    });
  };
  const members = async () =>
    (await db.getAllAsync(`SELECT participant_id FROM event_participants ORDER BY participant_id`))
      .map((r: any) => r.participant_id);

  return { service, db, sync, add, members };
}

beforeAll(() => {
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

describe('sincronización de participantes', () => {
  it('un pull no borra participantes que todavía no se subieron', async () => {
    const { sync, add, members, db } = await setup();
    await add('temp');
    await add('amigo', 'friend');

    expect((await sync.pull(USER)).success).toBe(true);

    expect(await members()).toEqual(['amigo', 'temp']);
    expect(await db.getFirstAsync(`SELECT id FROM participants WHERE id = 'temp'`)).toBeTruthy();
  });

  it('si la subida de participantes falla, syncAll no los borra y se suben al reintentar', async () => {
    const { sync, add, members } = await setup();
    await add('temp');
    mockFail['participants:upsert'] = 'rechazado';

    expect((await sync.syncAll(USER)).success).toBe(false);
    expect(await members()).toEqual(['temp']);

    delete mockFail['participants:upsert'];
    expect((await sync.syncAll(USER)).success).toBe(true);
    expect(mockCloud.event_participants.map(e => e.participant_id)).toEqual(['temp']);
    expect(await members()).toEqual(['temp']);
  });

  it('una baja hecha en la nube sí se refleja (y el push no la resucita)', async () => {
    const { sync, add, members } = await setup();
    await add('temp');
    await sync.syncAll(USER);

    mockCloud.event_participants = [];
    await sync.syncAll(USER);

    expect(await members()).toEqual([]);
    expect(mockCloud.event_participants).toEqual([]);
  });

  it('si la consulta de membresías falla, el pull aborta sin borrar nada', async () => {
    const { sync, add, members } = await setup();
    await add('temp');
    await sync.syncAll(USER);
    mockFail['event_participants:select'] = 'timeout';

    expect((await sync.pull(USER)).success).toBe(false);
    expect(await members()).toEqual(['temp']);
  });

  it('agregar un participante a un evento con gastos deja los repartos recalculados para subir', async () => {
    const { service, db, sync, add } = await setup();
    await add('a');
    await db.runAsync(
      `INSERT INTO expenses (id, event_id, description, amount, currency, date, payer_id, payer_name, created_at, updated_at)
       VALUES ('ex1', 'ev1', 'Carne', 100, 'ARS', ?, 'a', 'a', ?, ?)`,
      [NOW, NOW, NOW]
    );
    await db.runAsync(
      `INSERT INTO splits (id, expense_id, participant_id, amount, type, is_paid, created_at, updated_at)
       VALUES ('sp1', 'ex1', 'a', 100, 'equal', 0, ?, ?)`,
      [NOW, NOW]
    );
    await sync.syncAll(USER);

    await add('b');
    await service.addParticipantToAllExpenses('ev1', 'b');
    await sync.syncAll(USER);

    expect(mockCloud.splits.map(s => s.amount)).toEqual([50, 50]);
  });
});
