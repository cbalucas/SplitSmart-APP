import { syncActivityTemplates } from '../src/services/templateSync';

/** Una nube compartida y varios equipos, cada uno con lo suyo */
function makeCloud() {
  const rows = new Map<string, any>();
  return {
    rows,
    fail: false,
    async fetch() { return this.fail ? { data: null, error: { message: 'sin tabla' } } : { data: [...rows.values()], error: null }; },
    async upsert(list: any[]) { list.forEach(row => rows.set(row.id, row)); return { error: null }; },
  };
}

function makeDevice(cloud: ReturnType<typeof makeCloud>) {
  const items = new Map<string, any>();
  const deleted = new Set<string>();
  const store = new Map<string, string>();
  return {
    items,
    create(id: string, name: string, updatedAt: string) {
      items.set(id, { id, userId: 'local', name, tasks: ['a'], createdAt: updatedAt, updatedAt });
    },
    delete(id: string) { items.delete(id); deleted.add(id); cloud.rows.delete(id); },
    sync: () => syncActivityTemplates({
      local: {
        getActivityTemplates: async owner => [...items.values()].filter(t => t.userId === owner),
        saveActivityTemplate: async t => { items.set(t.id, t); },
        removeActivityTemplate: async id => { items.delete(id); },
        getDeletedActivityTemplateIds: async () => [...deleted],
      },
      cloud,
      storage: { getItem: async k => store.get(k) ?? null, setItem: async (k, v) => { store.set(k, v); } },
      cloudUserId: 'cloud',
      ownerIds: ['cloud', 'local'],
    }),
  };
}

const T1 = '2026-01-01T00:00:00.000Z';
const T2 = '2026-01-02T00:00:00.000Z';

describe('syncActivityTemplates', () => {
  it('comparte altas, ediciones y borrados entre dos equipos', async () => {
    const cloud = makeCloud();
    const app = makeDevice(cloud);
    const web = makeDevice(cloud);

    app.create('1', 'Asado', T1);
    await app.sync();
    await web.sync();
    expect(web.items.get('1').name).toBe('Asado');

    web.items.set('1', { ...web.items.get('1'), name: 'Asado completo', updatedAt: T2 });
    await web.sync();
    await app.sync();
    expect(app.items.get('1').name).toBe('Asado completo');

    app.delete('1');
    await app.sync();
    await web.sync();
    expect(web.items.size).toBe(0);
    expect(cloud.rows.size).toBe(0);
  });

  it('no borra nada si la nube responde con error', async () => {
    const cloud = makeCloud();
    const app = makeDevice(cloud);
    app.create('1', 'Asado', T1);
    await app.sync();
    cloud.fail = true;
    await expect(app.sync()).rejects.toThrow('sin tabla');
    expect(app.items.size).toBe(1);
  });
});
