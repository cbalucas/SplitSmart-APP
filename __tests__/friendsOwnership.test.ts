/**
 * Cuenta local enlazada con la nube: tiene un id local y otro en Supabase. Los amigos que
 * bajan de la nube llevan el de la nube y tienen que verse como propios.
 * DatabaseService real sobre SQLite en memoria (node:sqlite).
 */
jest.mock('uuid', () => ({ v4: () => require('crypto').randomUUID() }));
jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(), setItem: jest.fn() }));
jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: async () => {
    const { DatabaseSync } = require('node:sqlite');
    const raw = new DatabaseSync(':memory:');
    const bind = (args: any[]) =>
      (args.length === 1 && Array.isArray(args[0]) ? args[0] : args).map((v: any) =>
        v === undefined ? null : typeof v === 'boolean' ? Number(v) : v
      );
    return {
      execAsync: async (sql: string) => { raw.exec(sql); },
      runAsync: async (sql: string, ...args: any[]) => raw.prepare(sql).run(...bind(args)),
      getAllAsync: async (sql: string, ...args: any[]) => raw.prepare(sql).all(...bind(args)),
      getFirstAsync: async (sql: string, ...args: any[]) => raw.prepare(sql).get(...bind(args)) ?? null,
      withTransactionAsync: async (fn: () => Promise<void>) => { await fn(); },
    };
  },
}));

import { databaseService } from '../src/services/database';

const LOCAL = 'user_1700000000000';
const CLOUD = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const NOW = '2026-01-01T00:00:00.000Z';

async function setup() {
  const service: any = new (databaseService.constructor as any)();
  await service.init();
  await service.db.runAsync(
    `INSERT INTO users (id, username, email, password, name, supabase_user_id, created_at, updated_at)
     VALUES (?, 'u', 'a@b.com', 'x', 'U', ?, ?, ?)`,
    [LOCAL, CLOUD, NOW, NOW]
  );
  // Igual que las filas que escribe la descarga de la nube (sin FK al usuario local)
  await service.db.execAsync('PRAGMA foreign_keys = OFF');
  const add = (id: string, name: string, owner: string, userId: string | null = null, isPublic = 0) =>
    service.db.runAsync(
      `INSERT INTO participants (id, name, is_active, participant_type, user_id, created_by_user_id, is_public, created_at, updated_at)
       VALUES (?, ?, 1, 'friend', ?, ?, ?, ?, ?)`,
      [id, name, userId, owner, isPublic, NOW, NOW]
    );
  await add('p1', 'De la nube', CLOUD);
  await add('p2', 'Local', LOCAL);
  await add('p3', 'Yo', CLOUD, CLOUD);
  await add('p4', 'Privado ajeno', OTHER);
  await add('p5', 'Publico ajeno', OTHER, null, 1);
  return service;
}

it('muestra como propios los amigos con el id de la nube', async () => {
  const service = await setup();
  const friends = await service.getFriendsByUser(LOCAL);
  expect(friends.map((f: any) => f.name).sort()).toEqual(['De la nube', 'Local', 'Publico ajeno', 'Yo']);
  // La pantalla compara contra el id local: tienen que venir traducidos
  const mine = friends.filter((f: any) => f.createdByUserId === LOCAL).map((f: any) => f.name).sort();
  expect(mine).toEqual(['De la nube', 'Local', 'Yo']);
  expect(friends.find((f: any) => f.name === 'Yo').userId).toBe(LOCAL);
});

it('encuentra el amigo vinculado al propio usuario', async () => {
  const service = await setup();
  expect((await service.getParticipantByUserId(LOCAL))?.name).toBe('Yo');
});
