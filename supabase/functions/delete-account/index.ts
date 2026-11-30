// Edge Function: delete-account
// Elimina TODA la cuenta del usuario autenticado (datos, fotos y login).
// Despliegue:  supabase functions deploy delete-account
// (SUPABASE_URL, SUPABASE_ANON_KEY y SUPABASE_SERVICE_ROLE_KEY las inyecta Supabase.)
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const authHeader = req.headers.get('Authorization');
  if (!authHeader) return json({ error: 'unauthorized' }, 401);

  const url = Deno.env.get('SUPABASE_URL')!;
  // 1) Identidad: SIEMPRE se toma del JWT, nunca del body.
  const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: { user }, error: userErr } = await asUser.auth.getUser();
  if (userErr || !user) return json({ error: 'unauthorized' }, 401);

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  try {
    // 2) Fotos de comprobantes de los eventos que creó (ruta: <event_id>/<archivo>)
    const { data: events } = await admin.from('events').select('id').eq('creator_id', user.id);
    for (const ev of events ?? []) {
      const { data: files } = await admin.storage.from('receipts').list(ev.id, { limit: 1000 });
      const paths = (files ?? []).map((f) => `${ev.id}/${f.name}`);
      if (paths.length) await admin.storage.from('receipts').remove(paths);
    }

    // 3) Datos en la base
    const { error: dbErr } = await admin.rpc('delete_user_data', { p_user_id: user.id });
    if (dbErr) throw dbErr;

    // 4) Login (auth.users)
    const { error: authErr } = await admin.auth.admin.deleteUser(user.id);
    if (authErr) throw authErr;

    return json({ ok: true });
  } catch (e) {
    console.error('delete-account error', e);
    return json({ error: 'delete_failed', detail: String((e as Error).message ?? e) }, 500);
  }
});
