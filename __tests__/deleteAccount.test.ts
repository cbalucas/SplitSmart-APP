/**
 * Pruebas de la Edge Function delete-account (lógica y orden de pasos).
 * Se ejecuta con Deno y el cliente de Supabase simulados.
 */
const mockCalls: string[] = [];
let mockUserResult: any;
let mockRpcResult: any;
let mockDeleteUserResult: any;
let mockEvents: Array<{ id: string }>;
let mockFilesByFolder: Record<string, Array<{ name: string }>>;

jest.mock(
  'https://esm.sh/@supabase/supabase-js@2',
  () => ({
    createClient: (_url: string, key: string, opts?: any) => {
      const isAnon = key === 'anon-key';
      return {
        auth: {
          getUser: async () => {
            mockCalls.push(`getUser(${opts?.global?.headers?.Authorization})`);
            return mockUserResult;
          },
          admin: {
            deleteUser: async (id: string) => {
              mockCalls.push(`deleteUser(${id})`);
              return mockDeleteUserResult;
            },
          },
        },
        from: (table: string) => ({
          select: () => ({
            eq: async (col: string, val: string) => {
              mockCalls.push(`select ${table} where ${col}=${val}`);
              return { data: mockEvents };
            },
          }),
        }),
        rpc: async (fn: string, args: any) => {
          mockCalls.push(`rpc ${fn}(${args.p_user_id})`);
          return mockRpcResult;
        },
        storage: {
          from: (bucket: string) => ({
            list: async (folder: string) => ({ data: mockFilesByFolder[folder] ?? [] }),
            remove: async (paths: string[]) => {
              mockCalls.push(`remove ${bucket}: ${paths.join(',')}`);
              return {};
            },
          }),
        },
        _isAnon: isAnon,
      };
    },
  }),
  { virtual: true }
);

let handler: (req: Request) => Promise<Response>;

beforeAll(() => {
  (globalThis as any).Deno = {
    env: {
      get: (k: string) =>
        ({ SUPABASE_URL: 'https://x.supabase.co', SUPABASE_ANON_KEY: 'anon-key', SUPABASE_SERVICE_ROLE_KEY: 'service-key' } as any)[k],
    },
    serve: (h: any) => {
      handler = h;
    },
  };
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  require('../supabase/functions/delete-account/index.ts');
});

beforeEach(() => {
  mockCalls.length = 0;
  mockUserResult = { data: { user: { id: 'user-1' } }, error: null };
  mockRpcResult = { error: null };
  mockDeleteUserResult = { error: null };
  mockEvents = [{ id: 'ev-1' }, { id: 'ev-2' }];
  mockFilesByFolder = { 'ev-1': [{ name: 'expense-1.jpg' }, { name: 'expense-2.jpg' }], 'ev-2': [] };
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

const post = (headers: Record<string, string> = { Authorization: 'Bearer tok' }, method = 'POST') =>
  handler(new Request('https://x.supabase.co/functions/v1/delete-account', { method, headers }));

describe('delete-account', () => {
  test('rechaza GET con 405 y no toca nada', async () => {
    const r = await post({ Authorization: 'Bearer tok' }, 'GET');
    expect(r.status).toBe(405);
    expect(mockCalls).toEqual([]);
  });

  test('OPTIONS responde 200 (CORS)', async () => {
    const r = await post({}, 'OPTIONS');
    expect(r.status).toBe(200);
  });

  test('sin Authorization → 401 y no borra nada', async () => {
    const r = await post({});
    expect(r.status).toBe(401);
    expect(mockCalls).toEqual([]);
  });

  test('token inválido → 401 y no borra nada', async () => {
    mockUserResult = { data: { user: null }, error: { message: 'bad jwt' } };
    const r = await post();
    expect(r.status).toBe(401);
    expect(mockCalls.some((c) => c.startsWith('rpc') || c.startsWith('deleteUser'))).toBe(false);
  });

  test('flujo correcto: fotos → datos → login, con el uid sacado del JWT', async () => {
    const r = await post();
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true });
    expect(mockCalls).toEqual([
      'getUser(Bearer tok)',
      'select events where creator_id=user-1',
      'remove receipts: ev-1/expense-1.jpg,ev-1/expense-2.jpg',
      'rpc delete_user_data(user-1)',
      'deleteUser(user-1)',
    ]);
  });

  test('falla la base → 500, NO borra el login (se puede reintentar)', async () => {
    mockRpcResult = { error: new Error('fk violation') };
    const r = await post();
    expect(r.status).toBe(500);
    expect((await r.json()).error).toBe('delete_failed');
    expect(mockCalls.some((c) => c.startsWith('deleteUser'))).toBe(false);
  });

  test('falla el borrado del login → 500', async () => {
    mockDeleteUserResult = { error: new Error('auth down') };
    const r = await post();
    expect(r.status).toBe(500);
  });

  test('usuario sin eventos ni fotos también se elimina', async () => {
    mockEvents = [];
    const r = await post();
    expect(r.status).toBe(200);
    expect(mockCalls).toContain('rpc delete_user_data(user-1)');
    expect(mockCalls.some((c) => c.startsWith('remove'))).toBe(false);
  });
});
