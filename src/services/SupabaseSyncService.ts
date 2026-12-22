/**
 * SupabaseSyncService.ts
 *
 * Implementación real del servicio de sincronización local ↔ Supabase.
 *
 * ESTRATEGIA offline-first:
 *  1. Cada escritura local queda con sync_status = 'pending' (default en SQLite).
 *  2. push()  → sube los 'pending' a Supabase → marca como 'synced'.
 *  3. pull()  → descarga datos del cloud → upsert en SQLite (cloud gana si synced,
 *               respeta local si está 'pending').
 *  4. syncAll() → push primero (protege cambios locales), luego pull.
 *
 * EVENTOS COMPARTIDOS VIA QR:
 *  Al importar un evento por QR, se guarda localmente con is_shared=true y creator_id=null.
 *  En el push, se sustituye creator_id por el userId del usuario actual para que quede
 *  registrado en Supabase y sea recuperable en cualquier otro dispositivo.
 *
 * PLATAFORMAS:
 *  - Native (iOS/Android): accede a SQLite via (databaseService as any).db
 *  - Web: no-op (devuelve éxito vacío) porque usa IndexedDB y no necesita SQLite sync.
 */

import { DEMO_USER_ID } from '../constants/demoUser';
const isDemoUserId = (id?: string | null) => id === DEMO_USER_ID;
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { syncActivityTemplates } from './templateSync';
import { supabase } from './supabase';
import { ReceiptStorageService } from './ReceiptStorageService';
import { IDatabaseService } from './IDatabaseService';
import { ISyncService, SyncResult, SyncableTable } from './ISyncService';

const LAST_PULL_KEY = '@splitsmart/last_pull_at';

export class SupabaseSyncService implements ISyncService {
  readonly isEnabled = true;

  constructor(private readonly databaseService: IDatabaseService) {}

  // ─── Acceso a SQLite raw (solo nativo) ────────────────────────────────────
  private getDb(): any | null {
    if (Platform.OS === 'web') return null;
    return (this.databaseService as any).db ?? null;
  }

  // ─── Acceso a IndexedDB raw (solo web) ────────────────────────────────────
  private getWebDb(): any | null {
    if (Platform.OS !== 'web') return null;
    return (this.databaseService as any).db ?? null;
  }

  // ─── checkConnection ──────────────────────────────────────────────────────
  async checkConnection(): Promise<boolean> {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return false;
      const { error } = await supabase.from('users').select('id').limit(1);
      return !error;
    } catch {
      return false;
    }
  }

  // ─── markAllPending ───────────────────────────────────────────────────────
  async markAllPending(_userId: string): Promise<void> {
    const db = this.getDb();
    if (!db) return;
    const tables = ['events', 'participants', 'expenses', 'splits', 'settlements', 'activities', 'activity_participants', 'event_participants'];
    for (const table of tables) {
      try {
        await db.runAsync(`UPDATE ${table} SET sync_status = 'pending'`);
      } catch { /* ignorar errores por tabla inexistente */ }
    }
  }

  // ─── resolveConflict ──────────────────────────────────────────────────────
  async resolveConflict(
    _table: SyncableTable,
    _recordId: string,
    _strategy: 'local' | 'server'
  ): Promise<void> {
    // Implementación básica — se puede extender con lógica de merge
  }

  // ─── PUSH: local → Supabase ───────────────────────────────────────────────
  async push(userId: string): Promise<SyncResult> {
    if (isDemoUserId(userId)) return { success: true, pushed: 0, pulled: 0, conflicts: 0 };
    // En web usamos IndexedDB con full-sync (upsert idempotente)
    if (Platform.OS === 'web') {
      return this._pushWeb(userId);
    }

    const db = this.getDb();
    if (!db) return { success: true, pushed: 0, pulled: 0, conflicts: 0 };

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        return { success: false, pushed: 0, pulled: 0, conflicts: 0, error: 'Sin sesión Supabase' };
      }

      let pushed = 0;
      const pushErrors: string[] = [];

      // Ids locales del usuario actual (p.ej. `user_<timestamp>`) → se traducen a su UUID de Supabase
      const localIds = await this._localOwnerIds(db, false, userId, session.user.email);
      const ownerIds = [userId, ...localIds];
      const ownerPh = ownerIds.map(() => '?').join(',');

      // ── 0. Adopción de registros huérfanos ────────────────────────────────
      // Eventos/amigos creados sin un dueño válido (creator_id nulo, vacío o
      // 'anonymous', p.ej. creados antes de iniciar sesión) se reasignan al
      // usuario actual para que puedan subirse (RLS exige creator_id = auth.uid()).
      await this._adoptOrphanRecords(db, userId);

      // ── 0.1 Propagar eliminaciones locales (tombstones) a Supabase ────────
      await this._pushDeletions();
      await this._syncTemplates(userId, session.user);

      // ── 0.5 Asegurar que el usuario existe en public.users ────────────────
      // events.creator_id → users.id (FK). Si la fila del usuario no existe en
      // Supabase (p.ej. se vació la tabla, o el trigger de alta no corrió para
      // una sesión ya existente), el push de eventos falla con
      // "events_creator_id_fkey". Hacemos upsert idempotente del perfil propio.
      try {
        const authUser = session.user;
        let localUser: any = null;
        try {
          localUser =
            (await db.getFirstAsync(`SELECT * FROM users WHERE id = ?`, [userId])) ||
            (authUser.email
              ? await db.getFirstAsync(`SELECT * FROM users WHERE email = ?`, [authUser.email])
              : null);
        } catch {}
        const emailPrefix = (authUser.email || 'user').split('@')[0];
        const userPayload = {
          id: userId,
          username: localUser?.username || `${emailPrefix}_${userId.substring(0, 8)}`,
          email: authUser.email || localUser?.email || `${userId}@placeholder.local`,
          name:
            localUser?.name ||
            authUser.user_metadata?.full_name ||
            authUser.user_metadata?.name ||
            emailPrefix,
          avatar: localUser?.avatar || authUser.user_metadata?.avatar_url || null,
        };
        const { error: userErr } = await supabase
          .from('users')
          .upsert(userPayload, { onConflict: 'id' });
        if (userErr) {
          console.warn('⚠️ SyncPush users error:', userErr.message);
          return { success: false, pushed: 0, pulled: 0, conflicts: 0, error: `users: ${userErr.message}` };
        }
        pushed += 1;
      } catch (e: any) {
        console.warn('⚠️ SyncPush ensure-user error:', e?.message || e);
      }

      // ── 1. Eventos ────────────────────────────────────────────────────────
      // Incluye eventos propios del usuario y eventos importados via QR (is_shared=1, creator_id NULL)
      const pendingOwnEvents: any[] = await db.getAllAsync(
        `SELECT * FROM events WHERE creator_id IN (${ownerPh}) AND sync_status = 'pending'`,
        ownerIds
      );
      const pendingSharedEvents: any[] = await db.getAllAsync(
        `SELECT * FROM events WHERE is_shared = 1 AND (creator_id IS NULL OR creator_id = '') AND sync_status = 'pending'`,
        []
      );
      const allPendingEvents = [...pendingOwnEvents, ...pendingSharedEvents];

      if (allPendingEvents.length > 0) {
        const eventsToUpsert = allPendingEvents.map(e => ({
          id: e.id,
          name: e.name,
          description: e.description || null,
          start_date: e.start_date,
          location: e.location || null,
          currency: e.currency,
          total_amount: e.total_amount ?? 0,
          status: e.status || 'active',
          type: e.type || 'public',
          category: e.category || null,
          creator_id: this._cloudUserRef(e.creator_id, userId, localIds) || userId,   // QR events: asignar al usuario importador
          is_locked: e.is_locked === 1 || e.is_locked === true,
          is_express: e.is_express === 1 || e.is_express === true,
          is_shared: e.is_shared === 1 || e.is_shared === true,
          shared_role: e.shared_role || null,
          share_id: e.share_id || null,
          closing_comment: e.closing_comment || null,
          closed_at: e.closed_at || null,
          completed_at: e.completed_at || null,
          created_at: e.created_at,
          updated_at: e.updated_at,
        }));

        const { error: evError } = await supabase
          .from('events')
          .upsert(eventsToUpsert, { onConflict: 'id' });

        if (!evError) {
          await this._markSynced(db, 'events', allPendingEvents.map(e => e.id));
          // Para shared events sin creator_id, actualizar también localmente
          for (const e of pendingSharedEvents) {
            if (!e.creator_id || e.creator_id === '') {
              await db.runAsync(`UPDATE events SET creator_id = ? WHERE id = ?`, [userId, e.id]);
            }
          }
          pushed += allPendingEvents.length;
        } else {
          console.warn('⚠️ SyncPush events error:', evError.message);
          pushErrors.push(`events: ${evError.message}`);
        }
      }

      // ── 2. Obtener todos los event IDs escribibles por el usuario ─────────
      // (a) Eventos propios (creator_id = userId).
      const userEventRows: any[] = await db.getAllAsync(
        `SELECT id FROM events WHERE creator_id IN (${ownerPh})`,
        ownerIds
      );
      const ownedEventIds: string[] = userEventRows.map(r => r.id);

      // (b) Eventos compartidos recibidos con rol EDITOR (colaboración en la nube).
      //     El usuario NO es el creador pero puede escribir gastos/splits/liquidaciones.
      const sharedEditorRows: any[] = await db.getAllAsync(
        `SELECT id, share_id FROM events
         WHERE is_shared = 1 AND shared_role = 'editor'
           AND share_id IS NOT NULL
           AND (creator_id IS NULL OR creator_id NOT IN (${ownerPh}))`,
        ownerIds
      );
      const sharedEditorEventIds: string[] = sharedEditorRows.map(r => r.id);

      // Asegurar el registro de colaborador en la nube (idempotente) para que las
      // políticas RLS habiliten la escritura. Best-effort: no bloquea el push.
      for (const row of sharedEditorRows) {
        if (!row.share_id) continue;
        try {
          const { data, error } = await supabase
            .from('event_collaborators')
            .upsert(
              { event_id: row.id, user_id: userId, role: 'editor', share_id: row.share_id },
              { onConflict: 'event_id,user_id', ignoreDuplicates: true }
            );
          if (error) {
            console.error('❌ SyncPush event_collaborators upsert rechazado por RLS:', {
              eventId: row.id,
              userId,
              shareId: row.share_id,
              error: error.message
            });
          } else {
            console.log('✅ SyncPush event_collaborators registrado:', {
              eventId: row.id,
              userId,
              shareId: row.share_id
            });
          }
        } catch (e: any) {
          console.error('❌ SyncPush registrar colaborador exception:', {
            eventId: row.id,
            userId,
            shareId: row.share_id,
            error: e?.message || String(e)
          });
        }
      }

      // Conjunto combinado de eventos cuyos registros hijos se suben.
      const localEventIds: string[] = [...ownedEventIds, ...sharedEditorEventIds];

      if (localEventIds.length === 0) {
        console.log('✅ SyncPush: sin eventos, fin de push');
        return { success: pushErrors.length === 0, pushed, pulled: 0, conflicts: 0, error: pushErrors.length ? pushErrors.join(' | ') : undefined };
      }

      // Un evento borrado desde otro dispositivo (o compartido ya revocado) sigue en este
      // teléfono. Subir sus hijos lo rechaza RLS y, como van en un lote, trababa los de
      // todos los demás eventos.
      const writable = await this._writableEventIds(localEventIds, userId);
      const userEventIds = writable ? localEventIds.filter(id => writable.has(id)) : localEventIds;
      const blockedIds = writable ? localEventIds.filter(id => !writable.has(id)) : [];
      if (blockedIds.length > 0) {
        console.warn('⚠️ SyncPush: eventos sin permiso de escritura en la nube:', blockedIds);
        // Solo se avisa si hay algo cargado por el usuario; las liquidaciones sin pagar
        // se recalculan solas.
        const blocked: any[] = await db.getAllAsync(
          `SELECT name FROM events e WHERE e.id IN (${blockedIds.map(() => '?').join(',')})
             AND (EXISTS (SELECT 1 FROM expenses x WHERE x.event_id = e.id AND x.sync_status = 'pending')
               OR EXISTS (SELECT 1 FROM settlements st WHERE st.event_id = e.id AND st.sync_status = 'pending' AND st.is_paid = 1))`,
          blockedIds
        );
        if (blocked.length > 0) {
          pushErrors.push(`No se pueden subir los cambios de ${blocked.map(e => `"${e.name}"`).join(', ')}: el evento ya no está en la nube o no tenés permiso para editarlo.`);
        }
      }

      const eventPlaceholders = userEventIds.map(() => '?').join(',');

      // ── 3. Participantes ──────────────────────────────────────────────────
      // Participantes creados por el usuario (amigos)
      const pendingFriends: any[] = await db.getAllAsync(
        `SELECT * FROM participants WHERE created_by_user_id IN (${ownerPh}) AND sync_status = 'pending'`,
        ownerIds
      );
      // Participantes en eventos del usuario sin creator_id (importados via QR)
      const pendingEventParticipants: any[] = await db.getAllAsync(
        `SELECT DISTINCT p.* FROM participants p
         JOIN event_participants ep ON ep.participant_id = p.id
         WHERE ep.event_id IN (${eventPlaceholders}) AND p.sync_status = 'pending'
           AND (p.created_by_user_id IS NULL OR p.created_by_user_id = '')`,
        userEventIds
      );

      // Deduplicar
      const seenIds = new Set(pendingFriends.map((p: any) => p.id));
      const uniquePendingParticipants = [
        ...pendingFriends,
        ...pendingEventParticipants.filter((p: any) => !seenIds.has(p.id)),
      ];

      if (uniquePendingParticipants.length > 0) {
        const participantsToUpsert = uniquePendingParticipants.map(p => ({
          id: p.id,
          name: p.name,
          nickname: p.nickname || null,
          email: p.email || null,
          phone: p.phone || null,
          alias_cbu: p.alias_cbu || null,
          avatar: p.avatar || null,
          is_active: p.is_active === 1 || p.is_active === true,
          participant_type: p.participant_type || 'temporary',
          user_id: this._cloudUserRef(p.user_id, userId, localIds),
          created_by_user_id: this._cloudUserRef(p.created_by_user_id, userId, localIds) || userId,  // RLS exige este campo
          is_public: p.is_public === 1 || p.is_public === true,
          times_used: p.times_used ?? 0,
          last_used_at: p.last_used_at || null,
          created_at: p.created_at || new Date().toISOString(),
          updated_at: p.updated_at || new Date().toISOString(),
        }));

        const { error: pError } = await this._upsertParticipants(participantsToUpsert);

        if (!pError) {
          await this._markSynced(db, 'participants', uniquePendingParticipants.map(p => p.id));
          pushed += uniquePendingParticipants.length;
        } else {
          console.warn('⚠️ SyncPush participants error:', pError.message);
          pushErrors.push(`participants: ${pError.message}`);
        }
      }

      // ── 4. Event_participants (relaciones evento ↔ participante) ──────────
      const allLocalEPs: any[] = await db.getAllAsync(
        `SELECT ep.* FROM event_participants ep
         WHERE ep.event_id IN (${eventPlaceholders}) AND ep.sync_status = 'pending'`,
        userEventIds
      );

      if (allLocalEPs.length > 0) {
        // Evitar violar la FK event_participants.participant_id → participants.id:
        // solo subimos relaciones cuyo participante YA existe en Supabase (recién
        // subido arriba o creado por el dueño). Las relaciones cuyo participante
        // aún no está en la nube se reintentan en el próximo sync.
        const existingPids = await this._existingIds('participants',
          allLocalEPs.flatMap((ep: any) => [ep.participant_id, ep.parent_participant_id]));

        const epsToUpsert = allLocalEPs
          .filter((ep: any) => existingPids.has(ep.participant_id))
          .map(ep => ({
            id: ep.id,
            event_id: ep.event_id,
            participant_id: ep.participant_id,
            role: ep.role || 'member',
            balance: ep.balance ?? 0,
            joined_at: ep.joined_at || new Date().toISOString(),
            // Anular el padre si aún no existe en la nube (FK a participants).
            parent_participant_id: (ep.parent_participant_id && existingPids.has(ep.parent_participant_id))
              ? ep.parent_participant_id
              : null,
          }));

        if (epsToUpsert.length > 0) {
          const { error: epError } = await supabase
            .from('event_participants')
            .upsert(epsToUpsert, { onConflict: 'event_id,participant_id', ignoreDuplicates: true });

          if (epError) {
            console.warn('⚠️ SyncPush event_participants error:', epError.message);
            pushErrors.push(`event_participants: ${epError.message}`);
          } else {
            // Si el padre todavía no está en la nube, la fila queda pendiente.
            await this._markSynced(db, 'event_participants', allLocalEPs
              .filter((ep: any) => existingPids.has(ep.participant_id) &&
                (!ep.parent_participant_id || existingPids.has(ep.parent_participant_id)))
              .map((ep: any) => ep.id));
          }
        }
      }

      // ── 5. Gastos (expenses) ──────────────────────────────────────────────
      const pendingExpenses: any[] = await db.getAllAsync(
        `SELECT * FROM expenses WHERE event_id IN (${eventPlaceholders}) AND sync_status = 'pending'`,
        userEventIds
      );

      if (pendingExpenses.length > 0) {
        // Guardia FK: expenses.payer_id → participants.id (RESTRICT). No subir
        // gastos cuyo pagador aún no está en la nube; se reintentan luego.
        const validPayerIds = await this._existingIds('participants', pendingExpenses.map(ex => ex.payer_id));
        const syncableExpenses = pendingExpenses.filter(ex => validPayerIds.has(ex.payer_id));
        const exReceipts = await ReceiptStorageService.prepareMany('expense', syncableExpenses);
        const expensesToUpsert = syncableExpenses.map(ex => ({
          id: ex.id,
          event_id: ex.event_id,
          description: ex.description,
          amount: ex.amount,
          currency: ex.currency,
          original_amount: ex.original_amount || null,
          conversion_rate: ex.conversion_rate ?? 1.0,
          date: ex.date,
          category: ex.category || null,
          payer_id: ex.payer_id,
          payer_name: ex.payer_name || '',
          receipt_image: exReceipts.values.get(ex.id) ?? null,
          is_active: ex.is_active === 1 || ex.is_active === true,
          created_at: ex.created_at || new Date().toISOString(),
          updated_at: ex.updated_at || new Date().toISOString(),
        }));

        if (expensesToUpsert.length > 0) {
          const { error: exError } = await supabase
            .from('expenses')
            .upsert(expensesToUpsert, { onConflict: 'id' });

          if (!exError) {
            // Si la subida del comprobante falló, el gasto queda pendiente para reintentar.
            await this._markSynced(db, 'expenses', syncableExpenses.filter(ex => !exReceipts.failed.has(ex.id)).map(ex => ex.id));
            pushed += syncableExpenses.length;
          } else {
            console.warn('⚠️ SyncPush expenses error:', exError.message);
            pushErrors.push(`expenses: ${exError.message}`);
          }
        }
      }

      // ── 6. Splits ─────────────────────────────────────────────────────────
      const allExpenseIds: any[] = await db.getAllAsync(
        `SELECT id FROM expenses WHERE event_id IN (${eventPlaceholders})`,
        userEventIds
      );
      const expenseIds: string[] = allExpenseIds.map(r => r.id);

      if (expenseIds.length > 0) {
        const expensePlaceholders = expenseIds.map(() => '?').join(',');
        const pendingSplits: any[] = await db.getAllAsync(
          `SELECT * FROM splits WHERE expense_id IN (${expensePlaceholders}) AND sync_status = 'pending'`,
          expenseIds
        );

        if (pendingSplits.length > 0) {
          // Guardia FK: splits.expense_id → expenses.id y splits.participant_id →
          // participants.id. Solo subir splits cuyos padres ya existen en la nube.
          const validSplitExpenseIds = await this._existingIds('expenses', pendingSplits.map(sp => sp.expense_id));
          const validSplitPids = await this._existingIds('participants', pendingSplits.map(sp => sp.participant_id));
          const syncableSplits = pendingSplits.filter(
            sp => validSplitExpenseIds.has(sp.expense_id) && validSplitPids.has(sp.participant_id)
          );
          const splitsToUpsert = syncableSplits.map(sp => ({
            id: sp.id,
            expense_id: sp.expense_id,
            participant_id: sp.participant_id,
            amount: sp.amount,
            percentage: sp.percentage ?? null,
            type: sp.type || 'equal',
            is_paid: sp.is_paid === 1 || sp.is_paid === true,
            created_at: sp.created_at || new Date().toISOString(),
            updated_at: sp.updated_at || new Date().toISOString(),
          }));

          if (splitsToUpsert.length > 0) {
            const { error: spError } = await supabase
              .from('splits')
              .upsert(splitsToUpsert, { onConflict: 'id' });

            if (!spError) {
              await this._markSynced(db, 'splits', syncableSplits.map(sp => sp.id));
              pushed += syncableSplits.length;
            } else {
              console.warn('⚠️ SyncPush splits error:', spError.message);
              pushErrors.push(`splits: ${spError.message}`);
            }
          }
        }
      }

      // ── 7. Liquidaciones (settlements) ────────────────────────────────────
      const pendingSettlements: any[] = await db.getAllAsync(
        `SELECT * FROM settlements WHERE event_id IN (${eventPlaceholders}) AND sync_status = 'pending'`,
        userEventIds
      );

      if (pendingSettlements.length > 0) {
        // Guardia FK: settlements.from/to_participant_id → participants.id (RESTRICT).
        const validStPids = await this._existingIds('participants',
          pendingSettlements.flatMap(s => [s.from_participant_id, s.to_participant_id]));
        const syncableSettlements = pendingSettlements.filter(
          s => validStPids.has(s.from_participant_id) && validStPids.has(s.to_participant_id)
        );
        const stReceipts = await ReceiptStorageService.prepareMany('settlement', syncableSettlements);
        const settlementsToUpsert = syncableSettlements.map(s => ({
          id: s.id,
          event_id: s.event_id,
          from_participant_id: s.from_participant_id,
          from_participant_name: s.from_participant_name,
          to_participant_id: s.to_participant_id,
          to_participant_name: s.to_participant_name,
          amount: s.amount,
          is_paid: s.is_paid === 1 || s.is_paid === true,
          paid_at: s.paid_at || null,
          event_status: s.event_status || 'active',
          receipt_image: stReceipts.values.get(s.id) ?? null,
          notes: s.notes || null,
          created_at: s.created_at || new Date().toISOString(),
          updated_at: s.updated_at || new Date().toISOString(),
        }));

        if (settlementsToUpsert.length > 0) {
          const { error: stError } = await supabase
            .from('settlements')
            .upsert(settlementsToUpsert, { onConflict: 'id' });

          if (!stError) {
            await this._markSynced(db, 'settlements', syncableSettlements.filter(s => !stReceipts.failed.has(s.id)).map(s => s.id));
            pushed += syncableSettlements.length;
          } else {
            console.warn('⚠️ SyncPush settlements error:', stError.message);
            pushErrors.push(`settlements: ${stError.message}`);
          }
        }
      }

      // ── 8. Actividades (organización) ─────────────────────────────────────
      const pendingActivities: any[] = await db.getAllAsync(
        `SELECT * FROM activities WHERE event_id IN (${eventPlaceholders}) AND sync_status = 'pending'`,
        userEventIds
      );

      if (pendingActivities.length > 0) {
        const activitiesToUpsert = pendingActivities.map(a => ({
          id: a.id,
          event_id: a.event_id,
          title: a.title,
          description: a.description || null,
          icon: a.icon || null,
          position: a.position ?? 0,
          created_by_user_id: this._cloudUserRef(a.created_by_user_id, userId, localIds),
          created_at: a.created_at || new Date().toISOString(),
          updated_at: a.updated_at || new Date().toISOString(),
        }));

        const { error: actError, pendingIconIds } = await this._upsertActivities(activitiesToUpsert);

        if (!actError) {
          // Las que tienen un ícono que la nube todavía no puede guardar quedan pendientes
          await this._markSynced(db, 'activities', pendingActivities.map(a => a.id).filter(id => !pendingIconIds.has(id)));
          pushed += pendingActivities.length;
        } else {
          console.warn('⚠️ SyncPush activities error:', actError.message);
          pushErrors.push(`activities: ${actError.message}`);
        }
      }

      // ── 9. Asignaciones de actividades (activity_participants) ─────────────
      const allActivityIds: any[] = await db.getAllAsync(
        `SELECT id FROM activities WHERE event_id IN (${eventPlaceholders})`,
        userEventIds
      );
      const activityIds: string[] = allActivityIds.map(r => r.id);

      if (activityIds.length > 0) {
        const activityPlaceholders = activityIds.map(() => '?').join(',');
        const pendingActivityParticipants: any[] = await db.getAllAsync(
          `SELECT * FROM activity_participants WHERE activity_id IN (${activityPlaceholders}) AND sync_status = 'pending'`,
          activityIds
        );

        if (pendingActivityParticipants.length > 0) {
          // Guardia FK: activity_participants.activity_id → activities.id y
          // participant_id → participants.id. Solo subir si ambos padres existen.
          const validApActivityIds = await this._existingIds('activities', pendingActivityParticipants.map(ap => ap.activity_id));
          const validApPids = await this._existingIds('participants', pendingActivityParticipants.map(ap => ap.participant_id));
          const syncableAP = pendingActivityParticipants.filter(
            ap => validApActivityIds.has(ap.activity_id) && validApPids.has(ap.participant_id)
          );
          const apToUpsert = syncableAP.map(ap => ({
            id: ap.id,
            activity_id: ap.activity_id,
            participant_id: ap.participant_id,
            created_at: ap.created_at || new Date().toISOString(),
          }));

          if (apToUpsert.length > 0) {
            const { error: apError } = await supabase
              .from('activity_participants')
              .upsert(apToUpsert, { onConflict: 'activity_id,participant_id', ignoreDuplicates: true });

            if (!apError) {
              await this._markSynced(db, 'activity_participants', syncableAP.map(ap => ap.id));
              pushed += syncableAP.length;
            } else {
              console.warn('⚠️ SyncPush activity_participants error:', apError.message);
              pushErrors.push(`activity_participants: ${apError.message}`);
            }
          }
        }
      }

      console.log(`✅ SyncPush completo: ${pushed} registros subidos`);
      return { success: pushErrors.length === 0, pushed, pulled: 0, conflicts: 0, error: pushErrors.length ? pushErrors.join(' | ') : undefined };
    } catch (error: any) {
      console.error('❌ SyncPush error:', error);
      return { success: false, pushed: 0, pulled: 0, conflicts: 0, error: error.message };
    }
  }

  // ─── PULL: Supabase → local ────────────────────────────────────────────────
  async pull(userId: string): Promise<SyncResult> {
    if (isDemoUserId(userId)) return { success: true, pushed: 0, pulled: 0, conflicts: 0 };
    // En web usamos IndexedDB
    if (Platform.OS === 'web') {
      return this._pullWeb(userId);
    }

    const db = this.getDb();
    if (!db) return { success: true, pushed: 0, pulled: 0, conflicts: 0 };

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        return { success: false, pushed: 0, pulled: 0, conflicts: 0, error: 'Sin sesión Supabase' };
      }

      let pulled = 0;
      await this._syncTemplates(userId, session.user);

      // La reconciliación borra lo local que no venga de la nube: un resultado vacío
      // por error de consulta haría borrar datos, así que se aborta el pull.
      const must = <T,>(res: { data: T | null; error: any }, label: string): T | null => {
        if (res.error) throw new Error(`Pull ${label}: ${res.error.message}`);
        return res.data;
      };

      // ── 0. Reintentar registro de colaborador (editor Y viewer) ───────────
      // Si el alta en event_collaborators falló al importar por QR (p.ej. sin
      // conexión en ese momento), el pull nunca traería actualizaciones del
      // evento compartido (RLS `user_can_access_event` lo bloquea sin esta fila).
      // Se reintenta en CADA pull, de forma idempotente, hasta que quede registrado.
      await this._ensureCollaboratorRegistration(db, userId);

      // ── 1. Eventos del usuario como creador ───────────────────────────────
      const { data: ownedEvents, error: oeError } = await supabase
        .from('events')
        .select('*')
        .eq('creator_id', userId);

      if (oeError) throw new Error(`Pull events: ${oeError.message}`);

      // ── 2. Eventos donde el usuario es participante ───────────────────────
      const { data: userParticipants, error: upError } = await supabase
        .from('participants')
        .select('id')
        .eq('user_id', userId);

      let participatedEventIds: string[] = [];
      if (upError) throw new Error(`Pull participants(user): ${upError.message}`);
      if (userParticipants && userParticipants.length > 0) {
        const pIds = userParticipants.map(p => p.id);
        const epData = must(await supabase
          .from('event_participants')
          .select('event_id')
          .in('participant_id', pIds), 'event_participants(event_id)');

        if (epData) {
          const ownedIds = new Set((ownedEvents || []).map(e => e.id));
          participatedEventIds = [...new Set(epData.map(ep => ep.event_id))].filter(id => !ownedIds.has(id));
        }
      }

      let participatedEvents: any[] = [];
      if (participatedEventIds.length > 0) {
        const pEvents = must(await supabase
          .from('events')
          .select('*')
          .in('id', participatedEventIds), 'events(participated)');
        participatedEvents = pEvents ?? [];
      }

      // ── 2.5. Eventos donde el usuario es COLABORADOR (share editor/viewer) ─
      // Permite que el colaborador reciba las actualizaciones del dueño y de
      // otros colaboradores del evento compartido.
      let collaboratorEvents: any[] = [];
      const collabRows = must(await supabase
        .from('event_collaborators')
        .select('event_id')
        .eq('user_id', userId), 'event_collaborators');
      if (collabRows && collabRows.length > 0) {
        const ownedIds = new Set((ownedEvents || []).map(e => e.id));
        const participatedIds = new Set(participatedEventIds);
        const collabEventIds = [...new Set(collabRows.map((c: any) => c.event_id))]
          .filter(id => !ownedIds.has(id) && !participatedIds.has(id));
        if (collabEventIds.length > 0) {
          const cEvents = must(await supabase
            .from('events')
            .select('*')
            .in('id', collabEventIds), 'events(collab)');
          collaboratorEvents = cEvents ?? [];
        }
      }

      const allCloudEvents = [...(ownedEvents ?? []), ...participatedEvents, ...collaboratorEvents];

      if (allCloudEvents.length === 0) {
        console.log('ℹ️ SyncPull: no hay eventos en Supabase para este usuario');
        await AsyncStorage.setItem(LAST_PULL_KEY, new Date().toISOString());
        return { success: true, pushed: 0, pulled: 0, conflicts: 0 };
      }

      const allEventIds = allCloudEvents.map(e => e.id);

      // ── 3. Upsert eventos → SQLite (respeta pending y LWW por updated_at) ──
      for (const e of allCloudEvents) {
        // No sobrescribir si hay cambios locales pending o si el local es más nuevo
        const localRow: any = await db.getFirstAsync(
          `SELECT sync_status, updated_at FROM events WHERE id = ?`, [e.id]
        );
        if (!this._remoteWins(localRow, e.updated_at)) continue;

        await db.runAsync(
          `INSERT OR REPLACE INTO events (
            id, name, description, start_date, location, currency, total_amount,
            status, type, category, creator_id, is_locked, is_express, is_shared,
            shared_role, share_id, closing_comment, closed_at, completed_at,
            created_at, updated_at, sync_status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced')`,
          [
            e.id, e.name, e.description ?? null, e.start_date, e.location ?? null,
            e.currency, e.total_amount ?? 0, e.status, e.type, e.category ?? null,
            e.creator_id ?? null, e.is_locked ? 1 : 0, e.is_express ? 1 : 0,
            e.is_shared ? 1 : 0, e.shared_role ?? null, e.share_id ?? null,
            e.closing_comment ?? null, e.closed_at ?? null, e.completed_at ?? null,
            e.created_at, e.updated_at,
          ]
        );
        pulled++;
      }

      // ── 4a. Fetch event_participants desde Supabase (sin insertar aún) ────
      // IMPORTANTE: el ORDEN de inserción importa. event_participants.participant_id
      // tiene FK a participants(id). Con PRAGMA foreign_keys = ON, insertar
      // event_participants antes que sus participants dispara
      // "FOREIGN KEY constraint failed". Por eso primero se traen los IDs,
      // luego se insertan los participants (paso 5) y AL FINAL los
      // event_participants (paso 4b).
      const cloudEPs = must(await supabase
        .from('event_participants')
        .select('*')
        .in('event_id', allEventIds), 'event_participants');

      const allParticipantIds: string[] = (cloudEPs ?? []).map((ep: any) => ep.participant_id);

      // ── 5. Participantes (de eventos + amigos del usuario) ─────────────────
      const uniqueParticipantIds = [...new Set(allParticipantIds)];

      // Amigos creados por el usuario (pueden no estar en sus eventos)
      const userFriends = must(await supabase
        .from('participants')
        .select('*')
        .eq('created_by_user_id', userId), 'participants(friends)');

      const friendIds = (userFriends ?? []).map(p => p.id);
      const allParticipantIdsToFetch = [...new Set([...uniqueParticipantIds, ...friendIds])];

      if (allParticipantIdsToFetch.length > 0) {
        const cloudParticipants = must(await supabase
          .from('participants')
          .select('*')
          .in('id', allParticipantIdsToFetch), 'participants');

        if (cloudParticipants) {
          for (const p of cloudParticipants) {
            const localP: any = await db.getFirstAsync(
              `SELECT sync_status, updated_at FROM participants WHERE id = ?`, [p.id]
            );
            if (!this._remoteWins(localP, p.updated_at)) continue;

            await db.runAsync(
              `INSERT OR REPLACE INTO participants (
                id, name, email, phone, alias_cbu, avatar, is_active, participant_type,
                user_id, created_by_user_id, is_public, times_used, last_used_at,
                created_at, updated_at, sync_status, nickname
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced', ?)`,
              [
                p.id, p.name, p.email ?? null, p.phone ?? null, p.alias_cbu ?? null,
                p.avatar ?? null, p.is_active ? 1 : 0, p.participant_type ?? 'temporary',
                p.user_id ?? null, p.created_by_user_id ?? null, p.is_public ? 1 : 0,
                p.times_used ?? 0, p.last_used_at ?? null, p.created_at, p.updated_at,
                p.nickname ?? null,
              ]
            );
            pulled++;
          }
        }
      }

      // ── 4b. Event_participants (ahora que los participants ya existen) ────
      // Solo se insertan las filas cuyo participant_id existe localmente, para
      // no violar la FK si algún participante no llegó (RLS, borrado, etc.).
      if (cloudEPs && cloudEPs.length > 0) {
        const localPRows: any[] = await db.getAllAsync(`SELECT id FROM participants`);
        const localPIds = new Set(localPRows.map((r: any) => r.id));
        for (const ep of cloudEPs) {
          if (!localPIds.has(ep.participant_id)) {
            console.warn('⚠️ SyncPull: event_participant omitido, participante ausente:', ep.participant_id);
            continue;
          }
          const parentId = ep.parent_participant_id && localPIds.has(ep.parent_participant_id)
            ? ep.parent_participant_id
            : null;
          // Una membresía local pendiente se respeta hasta que el push la confirme.
          const localEP: any = await db.getFirstAsync(
            `SELECT sync_status FROM event_participants WHERE event_id = ? AND participant_id = ?`,
            [ep.event_id, ep.participant_id]
          );
          if (localEP?.sync_status === 'pending') continue;

          await db.runAsync(
            `INSERT OR REPLACE INTO event_participants (
              id, event_id, participant_id, role, balance, joined_at, parent_participant_id, sync_status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 'synced')`,
            [ep.id, ep.event_id, ep.participant_id, ep.role,
             ep.balance ?? 0, ep.joined_at ?? new Date().toISOString(),
             parentId]
          );
        }
      }

      // ── 6. Gastos (expenses) ──────────────────────────────────────────────
      // Set de participantes locales para validar FKs (payer_id, participant_id)
      // y evitar "FOREIGN KEY constraint failed" al insertar hijos.
      const localPRowsForFk: any[] = await db.getAllAsync(`SELECT id FROM participants`);
      const localParticipantIds = new Set(localPRowsForFk.map((r: any) => r.id));

      const cloudExpenses = must(await supabase
        .from('expenses')
        .select('*')
        .in('event_id', allEventIds), 'expenses');

      const cloudExpenseIds: string[] = [];
      if (cloudExpenses && cloudExpenses.length > 0) {
        for (const ex of cloudExpenses) {
          const localEx: any = await db.getFirstAsync(
            `SELECT sync_status, updated_at, receipt_image FROM expenses WHERE id = ?`, [ex.id]
          );
          if (!this._remoteWins(localEx, ex.updated_at)) {
            cloudExpenseIds.push(ex.id);
            continue;
          }

          // Guarda FK: payer_id → participants(id)
          if (ex.payer_id && !localParticipantIds.has(ex.payer_id)) {
            console.warn('⚠️ SyncPull: gasto omitido, payer ausente:', ex.payer_id);
            continue;
          }

          await db.runAsync(
            `INSERT OR REPLACE INTO expenses (
              id, event_id, description, amount, currency, original_amount,
              conversion_rate, date, category, payer_id, payer_name, receipt_image,
              is_active, created_at, updated_at, sync_status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced')`,
            [
              ex.id, ex.event_id, ex.description, ex.amount, ex.currency,
              ex.original_amount ?? null, ex.conversion_rate ?? 1.0, ex.date,
              ex.category ?? null, ex.payer_id, ex.payer_name ?? '', this._mergeReceipt(localEx?.receipt_image, ex.receipt_image),
              ex.is_active ? 1 : 0, ex.created_at, ex.updated_at,
            ]
          );
          cloudExpenseIds.push(ex.id);
          pulled++;
        }
      }

      // ── 7. Splits ─────────────────────────────────────────────────────────
      const cloudSplitIds = new Set<string>();
      if (cloudExpenseIds.length > 0) {
        const cloudSplits = must(await supabase
          .from('splits')
          .select('*')
          .in('expense_id', cloudExpenseIds), 'splits');

        if (cloudSplits) {
          for (const sp of cloudSplits) {
            cloudSplitIds.add(sp.id);
            const localSp: any = await db.getFirstAsync(
              `SELECT sync_status, updated_at FROM splits WHERE id = ?`, [sp.id]
            );
            if (!this._remoteWins(localSp, sp.updated_at)) continue;

            // Guarda FK: participant_id → participants(id)
            if (sp.participant_id && !localParticipantIds.has(sp.participant_id)) {
              console.warn('⚠️ SyncPull: split omitido, participante ausente:', sp.participant_id);
              continue;
            }

            await db.runAsync(
              `INSERT OR REPLACE INTO splits (
                id, expense_id, participant_id, amount, percentage, type, is_paid,
                created_at, updated_at, sync_status
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced')`,
              [
                sp.id, sp.expense_id, sp.participant_id, sp.amount, sp.percentage ?? null,
                sp.type ?? 'equal', sp.is_paid ? 1 : 0, sp.created_at, sp.updated_at,
              ]
            );
            pulled++;
          }
        }
      }

      // ── 8. Liquidaciones (settlements) ────────────────────────────────────
      const cloudSettlements = must(await supabase
        .from('settlements')
        .select('*')
        .in('event_id', allEventIds), 'settlements');

      if (cloudSettlements) {
        for (const s of cloudSettlements) {
          const localS: any = await db.getFirstAsync(
            `SELECT sync_status, updated_at, receipt_image FROM settlements WHERE id = ?`, [s.id]
          );
          if (!this._remoteWins(localS, s.updated_at)) continue;

          // Guarda FK: from/to_participant_id → participants(id)
          if ((s.from_participant_id && !localParticipantIds.has(s.from_participant_id)) ||
              (s.to_participant_id && !localParticipantIds.has(s.to_participant_id))) {
            console.warn('⚠️ SyncPull: liquidación omitida, participante ausente:', s.from_participant_id, s.to_participant_id);
            continue;
          }

          await db.runAsync(
            `INSERT OR REPLACE INTO settlements (
              id, event_id, from_participant_id, from_participant_name,
              to_participant_id, to_participant_name, amount, is_paid, paid_at,
              event_status, receipt_image, notes, created_at, updated_at, sync_status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced')`,
            [
              s.id, s.event_id, s.from_participant_id, s.from_participant_name,
              s.to_participant_id, s.to_participant_name, s.amount,
              s.is_paid ? 1 : 0, s.paid_at ?? null, s.event_status ?? 'active',
              this._mergeReceipt(localS?.receipt_image, s.receipt_image), s.notes ?? null, s.created_at, s.updated_at,
            ]
          );
          pulled++;
        }
      }

      // ── 9. Actividades (organización) ─────────────────────────────────────
      const cloudActivityIds: string[] = [];
      const cloudActivities = must(await supabase
        .from('activities')
        .select('*')
        .in('event_id', allEventIds), 'activities');

      if (cloudActivities) {
        for (const a of cloudActivities) {
          const localA: any = await db.getFirstAsync(
            `SELECT sync_status, updated_at, icon FROM activities WHERE id = ?`, [a.id]
          );
          // Antes de comparar: una actividad que no cambió sigue existiendo en la nube, y si
          // no se anota acá la reconciliación de borrados la elimina del teléfono.
          cloudActivityIds.push(a.id);
          if (!this._remoteWins(localA, a.updated_at)) continue;

          await db.runAsync(
            `INSERT OR REPLACE INTO activities (
              id, event_id, title, description, icon, position, created_by_user_id,
              created_at, updated_at, sync_status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced')`,
            [
              // Si la nube todavía no tiene la columna icon, se conserva el elegido en el equipo
              a.id, a.event_id, a.title, a.description ?? null, (a.icon === undefined ? localA?.icon : a.icon) ?? null,
              a.position ?? 0, a.created_by_user_id ?? null,
              a.created_at, a.updated_at,
            ]
          );
          pulled++;
        }
      }

      // ── 10. Asignaciones de actividades (activity_participants) ────────────
      const cloudActivityParticipantIds = new Set<string>();
      if (cloudActivityIds.length > 0) {
        const cloudActivityParticipants = must(await supabase
          .from('activity_participants')
          .select('*')
          .in('activity_id', cloudActivityIds), 'activity_participants');

        if (cloudActivityParticipants) {
          for (const ap of cloudActivityParticipants) {
            cloudActivityParticipantIds.add(ap.id);
            const localAp: any = await db.getFirstAsync(
              `SELECT sync_status FROM activity_participants WHERE id = ?`, [ap.id]
            );
            if (localAp?.sync_status === 'pending') continue;

            // Guarda FK: participant_id → participants(id)
            if (ap.participant_id && !localParticipantIds.has(ap.participant_id)) {
              console.warn('⚠️ SyncPull: asignación omitida, participante ausente:', ap.participant_id);
              continue;
            }

            await db.runAsync(
              `INSERT OR REPLACE INTO activity_participants (
                id, activity_id, participant_id, created_at, sync_status
              ) VALUES (?, ?, ?, ?, 'synced')`,
              [ap.id, ap.activity_id, ap.participant_id, ap.created_at]
            );
            pulled++;
          }
        }
      }

      // ── 11. Reconciliación de borrados remotos ────────────────────────────
      // Lo eliminado en la nube debe reflejarse localmente al sincronizar.
      // Solo se borran filas 'synced' (ya sincronizadas): las 'pending' son
      // cambios locales aún no subidos y se respetan. El push corre antes del
      // pull en syncAll, por lo que la nube ya es la fuente de verdad.
      try {
        const inClause = allEventIds.map(() => '?').join(',');
        const cloudEPIdSet = new Set((cloudEPs ?? []).map((ep: any) => ep.id));
        const cloudExpenseIdSet = new Set(cloudExpenseIds);
        const cloudSettlementIdSet = new Set((cloudSettlements ?? []).map((s: any) => s.id));
        const cloudActivityIdSet = new Set(cloudActivityIds);
        const cloudEventIdSet = new Set(allEventIds);

        // 1) Gastos eliminados en la nube → borrar local (synced) + sus splits
        const localExpenses: any[] = await db.getAllAsync(
          `SELECT id FROM expenses WHERE event_id IN (${inClause}) AND sync_status = 'synced'`, allEventIds
        );
        for (const le of localExpenses) {
          if (!cloudExpenseIdSet.has(le.id)) {
            await db.runAsync(`DELETE FROM splits WHERE expense_id = ?`, [le.id]);
            await db.runAsync(`DELETE FROM expenses WHERE id = ?`, [le.id]);
          }
        }

        // 2) Splits eliminados individualmente (el gasto sigue existiendo)
        if (cloudExpenseIds.length > 0) {
          const exClause = cloudExpenseIds.map(() => '?').join(',');
          const localSplits: any[] = await db.getAllAsync(
            `SELECT id FROM splits WHERE expense_id IN (${exClause}) AND sync_status = 'synced'`, cloudExpenseIds
          );
          for (const ls of localSplits) {
            if (!cloudSplitIds.has(ls.id)) await db.runAsync(`DELETE FROM splits WHERE id = ?`, [ls.id]);
          }
        }

        // 3) Liquidaciones eliminadas en la nube
        const localSettlements: any[] = await db.getAllAsync(
          `SELECT id FROM settlements WHERE event_id IN (${inClause}) AND sync_status = 'synced'`, allEventIds
        );
        for (const ls of localSettlements) {
          if (!cloudSettlementIdSet.has(ls.id)) await db.runAsync(`DELETE FROM settlements WHERE id = ?`, [ls.id]);
        }

        // 4) Actividades eliminadas → borrar local + sus asignaciones
        const localActivities: any[] = await db.getAllAsync(
          `SELECT id FROM activities WHERE event_id IN (${inClause}) AND sync_status = 'synced'`, allEventIds
        );
        for (const la of localActivities) {
          if (!cloudActivityIdSet.has(la.id)) {
            await db.runAsync(`DELETE FROM activity_participants WHERE activity_id = ?`, [la.id]);
            await db.runAsync(`DELETE FROM activities WHERE id = ?`, [la.id]);
          }
        }

        // 5) Asignaciones de actividad eliminadas (la actividad sigue existiendo)
        if (cloudActivityIds.length > 0) {
          const acClause = cloudActivityIds.map(() => '?').join(',');
          const localAP: any[] = await db.getAllAsync(
            `SELECT id FROM activity_participants WHERE activity_id IN (${acClause})`, cloudActivityIds
          );
          for (const lap of localAP) {
            if (!cloudActivityParticipantIds.has(lap.id)) {
              await db.runAsync(`DELETE FROM activity_participants WHERE id = ?`, [lap.id]);
            }
          }
        }

        // 6) Membresías (event_participants) eliminadas en la nube.
        // Solo las 'synced': las 'pending' son altas locales que todavía no subieron.
        const localEPs: any[] = await db.getAllAsync(
          `SELECT id, participant_id FROM event_participants WHERE event_id IN (${inClause}) AND sync_status = 'synced'`, allEventIds
        );
        const removedParticipantIds: string[] = [];
        for (const lep of localEPs) {
          if (!cloudEPIdSet.has(lep.id)) {
            await db.runAsync(`DELETE FROM event_participants WHERE id = ?`, [lep.id]);
            if (lep.participant_id) removedParticipantIds.push(lep.participant_id);
          }
        }

        // 7) Participantes temporales/secundarios huérfanos (sin membresía local)
        for (const pid of [...new Set(removedParticipantIds)]) {
          const stillLinked: any = await db.getFirstAsync(
            `SELECT COUNT(*) as c FROM event_participants WHERE participant_id = ?`, [pid]
          );
          if ((stillLinked?.c ?? 0) === 0) {
            const p: any = await db.getFirstAsync(
              `SELECT participant_type FROM participants WHERE id = ?`, [pid]
            );
            if (p && p.participant_type !== 'friend') {
              await db.runAsync(`DELETE FROM participants WHERE id = ?`, [pid]);
            }
          }
        }

        // 8) Eventos COMPARTIDOS (importados) eliminados o revocados en la nube.
        // Solo se reconcilian eventos is_shared=1 para NO arriesgar datos propios
        // del dueño ante fallos transitorios de consulta.
        const localSyncedShared: any[] = await db.getAllAsync(
          `SELECT id FROM events WHERE sync_status = 'synced' AND is_shared = 1`
        );
        for (const lev of localSyncedShared) {
          if (!cloudEventIdSet.has(lev.id)) {
            await db.runAsync(`DELETE FROM activity_participants WHERE activity_id IN (SELECT id FROM activities WHERE event_id = ?)`, [lev.id]);
            await db.runAsync(`DELETE FROM activities WHERE event_id = ?`, [lev.id]);
            await db.runAsync(`DELETE FROM splits WHERE expense_id IN (SELECT id FROM expenses WHERE event_id = ?)`, [lev.id]);
            await db.runAsync(`DELETE FROM expenses WHERE event_id = ?`, [lev.id]);
            await db.runAsync(`DELETE FROM settlements WHERE event_id = ?`, [lev.id]);
            await db.runAsync(`DELETE FROM event_participants WHERE event_id = ?`, [lev.id]);
            await db.runAsync(`DELETE FROM events WHERE id = ?`, [lev.id]);
          }
        }
      } catch (reconErr: any) {
        console.warn('⚠️ SyncPull: reconciliación de borrados falló:', reconErr?.message || reconErr);
      }

      await AsyncStorage.setItem(LAST_PULL_KEY, new Date().toISOString());

      console.log(`✅ SyncPull completo: ${pulled} registros descargados (${allCloudEvents.length} eventos)`);
      return { success: true, pushed: 0, pulled, conflicts: 0 };
    } catch (error: any) {
      console.error('❌ SyncPull error:', error);
      return { success: false, pushed: 0, pulled: 0, conflicts: 0, error: error.message };
    }
  }

  // ─── syncAll: push → pull ──────────────────────────────────────────────────
  async syncAll(userId: string): Promise<SyncResult> {
    if (isDemoUserId(userId)) return { success: true, pushed: 0, pulled: 0, conflicts: 0 };
    console.log('🔄 SyncAll iniciando para usuario:', userId);
    const pushResult = await this.push(userId);
    const pullResult = await this.pull(userId);
    return {
      success: pushResult.success && pullResult.success,
      pushed: pushResult.pushed,
      pulled: pullResult.pulled,
      conflicts: 0,
      error: pushResult.error || pullResult.error,
    };
  }

  // ─── Helper LWW: ¿el registro remoto debe sobreescribir al local? ─────────
  // Aplica Last-Write-Wins por updated_at al hacer pull:
  //  - Sin fila local → sí (traer el remoto).
  //  - Local con cambios sin sincronizar (pending) → no (se sube en el push).
  //  - Local igual o más nuevo que el remoto → no (se prioriza el dato más nuevo).
  /** Regla de pull para comprobantes: ver ReceiptStorageService.mergeOnPull. */
  private _mergeReceipt(localReceipt: any, remoteReceipt: any): string | null {
    return ReceiptStorageService.mergeOnPull(localReceipt, remoteReceipt);
  }

  private _remoteWins(localRow: any, remoteUpdatedAt?: string | null): boolean {
    if (!localRow) return true;
    if (localRow.sync_status === 'pending') return false;
    const localTs = localRow.updated_at ? new Date(localRow.updated_at).getTime() : 0;
    const remoteTs = remoteUpdatedAt ? new Date(remoteUpdatedAt).getTime() : 0;
    return remoteTs > localTs;
  }

  // Variante web: lee la fila local de IndexedDB por su clave primaria.
  private async _remoteWinsWeb(
    db: any,
    store: string,
    id: string,
    remoteUpdatedAt?: string | null
  ): Promise<boolean> {
    try {
      const local = await db.get(store, id);
      return this._remoteWins(local, remoteUpdatedAt);
    } catch {
      return true;
    }
  }

  // Orden de borrado en Supabase respetando las FKs (hijos → padres).
  private readonly _deletionOrder = [
    'splits', 'expense_payers', 'event_participants', 'activity_participants',
    'settlements', 'expenses', 'activities', 'participants', 'events',
  ];

  // ─── Propaga eliminaciones locales (tombstones) a Supabase ────────────────
  // Sin esto, el push (solo upsert) nunca borra en la nube y el pull vuelve a
  // traer el registro eliminado. Los tombstones aplicados con éxito se limpian.
  private async _pushDeletions(): Promise<number> {
    const isWeb = Platform.OS === 'web';
    const db = isWeb ? this.getWebDb() : this.getDb();
    if (!db) return 0;

    let rows: Array<{ table_name: string; record_id: string }> = [];
    try {
      if (isWeb) {
        const all: any[] = await db.getAll('deletions');
        rows = all.map((r) => ({ table_name: r.table_name, record_id: r.record_id }));
      } else {
        rows = (await db.getAllAsync(`SELECT table_name, record_id FROM deletions`)) as any[];
      }
    } catch {
      return 0; // tabla/store inexistente (versión previa) → nada que hacer
    }
    if (!rows || rows.length === 0) return 0;

    const byTable = new Map<string, string[]>();
    for (const r of rows) {
      if (!byTable.has(r.table_name)) byTable.set(r.table_name, []);
      byTable.get(r.table_name)!.push(r.record_id);
    }

    const orderedTables = [
      ...this._deletionOrder.filter((t) => byTable.has(t)),
      ...[...byTable.keys()].filter((t) => !this._deletionOrder.includes(t)),
    ];

    let deleted = 0;
    for (const table of orderedTables) {
      const ids = byTable.get(table)!;
      const { error } = await supabase.from(table).delete().in('id', ids);
      if (error) {
        // El lote falló (FK/RLS sobre algún id). Reintentar id por id para que
        // las eliminaciones válidas igual se propaguen y quede claro cuál falla.
        console.warn(`⚠️ pushDeletions ${table} (lote):`, error.message);
        for (const id of ids) {
          const { error: oneErr } = await supabase.from(table).delete().eq('id', id);
          if (oneErr) {
            console.warn(`⚠️ pushDeletions ${table}:${id}:`, oneErr.message);
            continue; // conservar tombstone para reintentar en el próximo sync
          }
          deleted += 1;
          try {
            if (isWeb) await db.delete('deletions', `${table}:${id}`);
            else await db.runAsync(`DELETE FROM deletions WHERE table_name = ? AND record_id = ?`, [table, id]);
          } catch { /* ignorar */ }
        }
        continue;
      }
      deleted += ids.length;
      for (const id of ids) {
        try {
          if (isWeb) await db.delete('deletions', `${table}:${id}`);
          else await db.runAsync(`DELETE FROM deletions WHERE table_name = ? AND record_id = ?`, [table, id]);
        } catch { /* ignorar */ }
      }
    }
    if (deleted > 0) console.log(`🗑️ pushDeletions: ${deleted} eliminaciones propagadas a Supabase`);
    return deleted;
  }

  /** Plantillas de actividades: van aparte y nunca frenan el resto de la sincronización. */
  private async _syncTemplates(userId: string, sessionUser: { id: string; email?: string | null }): Promise<void> {
    try {
      const isWeb = Platform.OS === 'web';
      const db = isWeb ? this.getWebDb() : this.getDb();
      if (!db) return;
      const localIds = await this._localOwnerIds(db, isWeb, userId, sessionUser.email);
      await syncActivityTemplates({
        local: this.databaseService,
        cloud: {
          fetch: async () => await supabase.from('activity_templates').select('*').eq('user_id', sessionUser.id),
          upsert: async (rows) => await supabase.from('activity_templates').upsert(rows, { onConflict: 'id' }),
        },
        storage: AsyncStorage,
        cloudUserId: sessionUser.id,
        ownerIds: [sessionUser.id, userId, ...localIds],
      });
    } catch (e) {
      console.warn('⚠️ Sync de plantillas:', (e as any)?.message);
    }
  }

  /**
   * Sube actividades. Si la nube todavía no tiene la columna "icon"
   * (falta correr supabase/12-add-activity-icon.sql), sube el resto sin ella para no
   * frenar la sincronización, y devuelve cuáles quedaron con el ícono sin subir.
   */
  private async _upsertActivities(rows: any[]): Promise<{ error: any; pendingIconIds: Set<string> }> {
    const { error } = await supabase.from('activities').upsert(rows, { onConflict: 'id' });
    if (!error || !/\bicon\b/.test(error.message || '')) return { error, pendingIconIds: new Set() };

    console.warn('⚠️ Falta la columna activities.icon en Supabase: se sube sin ícono');
    const retry = await supabase.from('activities').upsert(rows.map(({ icon, ...row }) => row), { onConflict: 'id' });
    return { error: retry.error, pendingIconIds: new Set(rows.filter(r => r.icon).map(r => r.id)) };
  }

  // ─── Helper: marcar registros como 'synced' en SQLite ─────────────────────
  private async _markSynced(db: any, table: string, ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    const placeholders = ids.map(() => '?').join(',');
    await db.runAsync(
      `UPDATE ${table} SET sync_status = 'synced' WHERE id IN (${placeholders})`,
      ids
    );
  }

  // ─── Helper: reintentar alta en event_collaborators (nativo) ─────────────
  // Cubre editor Y viewer. Se llama en cada pull (idempotente vía upsert +
  // ignoreDuplicates) para autocurar el caso en que el registro falló al
  // importar el QR (p.ej. import offline, sesión aún no lista).
  private async _ensureCollaboratorRegistration(db: any, userId: string): Promise<void> {
    let localSharedRows: any[] = [];
    try {
      localSharedRows = await db.getAllAsync(
        `SELECT id, share_id, shared_role FROM events
         WHERE is_shared = 1 AND share_id IS NOT NULL AND shared_role IN ('editor', 'viewer')`
      );
    } catch {
      return;
    }
    for (const row of localSharedRows) {
      try {
        const { error } = await supabase
          .from('event_collaborators')
          .upsert(
            { event_id: row.id, user_id: userId, role: row.shared_role, share_id: row.share_id },
            { onConflict: 'event_id,user_id', ignoreDuplicates: true }
          );
        if (error) {
          console.error('❌ SyncPull event_collaborators upsert rechazado por RLS:', {
            eventId: row.id, userId, shareId: row.share_id, role: row.shared_role, error: error.message
          });
        }
      } catch (e: any) {
        console.error('❌ SyncPull registrar colaborador exception:', {
          eventId: row.id, userId, error: e?.message || String(e)
        });
      }
    }
  }

  // ─── Helper: reintentar alta en event_collaborators (web) ─────────────────
  private async _ensureCollaboratorRegistrationWeb(db: any, userId: string): Promise<void> {
    let localSharedRows: any[] = [];
    try {
      const allEvents: any[] = await db.getAll('events');
      localSharedRows = allEvents.filter(
        (e) => e.is_shared && e.share_id && (e.shared_role === 'editor' || e.shared_role === 'viewer')
      );
    } catch {
      return;
    }
    for (const row of localSharedRows) {
      try {
        const { error } = await supabase
          .from('event_collaborators')
          .upsert(
            { event_id: row.id, user_id: userId, role: row.shared_role, share_id: row.share_id },
            { onConflict: 'event_id,user_id', ignoreDuplicates: true }
          );
        if (error) {
          console.error('❌ WebPull event_collaborators upsert rechazado por RLS:', {
            eventId: row.id, userId, shareId: row.share_id, role: row.shared_role, error: error.message
          });
        }
      } catch (e: any) {
        console.error('❌ WebPull registrar colaborador exception:', {
          eventId: row.id, userId, error: e?.message || String(e)
        });
      }
    }
  }

  // ─── Helper: eventos cuyos registros la nube permite escribir ─────────────
  // Replica user_can_edit_event (creador, participante vinculado o colaborador
  // editor). Devuelve null si no se pudo consultar: se sube todo, como siempre.
  private async _writableEventIds(ids: string[], userId: string): Promise<Set<string> | null> {
    if (ids.length === 0) return new Set();
    try {
      const result = new Set<string>();
      const add = (res: { data: any[] | null; error: any }, column: string) => {
        if (res.error) throw new Error(res.error.message);
        (res.data || []).forEach((r: any) => result.add(r[column]));
      };
      add(await supabase.from('events').select('id').eq('creator_id', userId), 'id');
      add(await supabase.from('event_collaborators').select('event_id').eq('user_id', userId).eq('role', 'editor'), 'event_id');
      const mine = await supabase.from('participants').select('id').eq('user_id', userId);
      if (mine.error) throw new Error(mine.error.message);
      if (mine.data && mine.data.length > 0) {
        add(await supabase.from('event_participants').select('event_id').in('participant_id', mine.data.map((p: any) => p.id)), 'event_id');
      }
      return result;
    } catch (e: any) {
      console.warn('⚠️ No se pudieron consultar los permisos de eventos:', e?.message);
      return null;
    }
  }

  // ─── Helper: qué ids ya existen en una tabla de Supabase (guardia FK) ─────
  // Se usa para no subir hijos cuyo padre aún no está en la nube (evita violar
  // FKs como expenses.payer_id / splits.expense_id / settlements.*_participant_id).
  private async _existingIds(table: string, ids: (string | null | undefined)[]): Promise<Set<string>> {
    const result = new Set<string>();
    const unique = [...new Set(ids.filter(Boolean) as string[])];
    for (let i = 0; i < unique.length; i += 100) {
      const chunk = unique.slice(i, i + 100);
      const { data } = await supabase.from(table).select('id').in('id', chunk);
      (data || []).forEach((r: any) => result.add(r.id));
    }
    return result;
  }

  // ─── Helper (web): descartar filas locales más viejas que la copia en la nube ─
  // El push web sube todo (no hay sync_status fiable en IndexedDB). Para no pisar
  // cambios más recientes hechos desde otro dispositivo, solo se suben las filas
  // cuyo updated_at local es >= al remoto; las demás las trae el pull posterior (LWW).
  // ─── Ledger web: ids que YA estuvieron sincronizados con la nube ───────────
  // IndexedDB no marca sync_status en cada escritura, así que no se puede saber si una fila
  // local ausente en la nube es NUEVA (hay que subirla) o fue BORRADA desde otro dispositivo
  // (hay que descartarla). Antes el push web subía todo y "resucitaba" lo borrado en la app.
  // El ledger guarda, por tabla, los ids vistos en la nube en el último pull / subidos en un
  // push exitoso:
  //   • local + ausente en la nube + en el ledger  → borrado remoto: NO se sube, el pull lo borra.
  //   • local + ausente en la nube + fuera del ledger → fila nueva: se sube.
  private _ledgerKey(userId: string): string {
    return `@splitsmart/web_synced_ids:${userId}`;
  }

  private async _loadLedger(userId: string): Promise<Map<string, Set<string>>> {
    const ledger = new Map<string, Set<string>>();
    try {
      const raw = await AsyncStorage.getItem(this._ledgerKey(userId));
      if (raw) {
        const obj = JSON.parse(raw) as { [table: string]: string[] };
        Object.keys(obj).forEach(t => ledger.set(t, new Set(obj[t])));
      }
    } catch (e) {
      console.warn('⚠️ No se pudo leer el ledger de sync web:', (e as any)?.message);
    }
    return ledger;
  }

  private async _saveLedger(userId: string, ledger: Map<string, Set<string>>): Promise<void> {
    try {
      const obj: { [table: string]: string[] } = {};
      ledger.forEach((ids, t) => { obj[t] = [...ids]; });
      await AsyncStorage.setItem(this._ledgerKey(userId), JSON.stringify(obj));
    } catch (e) {
      console.warn('⚠️ No se pudo guardar el ledger de sync web:', (e as any)?.message);
    }
  }

  private _ledgerAdd(ledger: Map<string, Set<string>>, table: string, rows: { id: string }[]): void {
    if (rows.length === 0) return;
    const set = ledger.get(table) ?? new Set<string>();
    rows.forEach(r => set.add(r.id));
    ledger.set(table, set);
  }

  /** Separa las filas locales entre vigentes y "borradas en la nube" (estuvieron sincronizadas y ya no existen allá). */
  private _splitRemoteDeleted<T extends { id: string }>(
    table: string,
    rows: T[],
    remote: Map<string, Map<string, number>>,
    ledger: Map<string, Set<string>>
  ): { alive: T[]; gone: T[] } {
    const remoteIds = remote.get(table);
    const known = ledger.get(table);
    if (!remoteIds || !known) return { alive: rows, gone: [] };
    const alive: T[] = [];
    const gone: T[] = [];
    for (const r of rows) {
      if (!remoteIds.has(r.id) && known.has(r.id)) gone.push(r);
      else alive.push(r);
    }
    if (gone.length > 0) {
      console.log(`🧹 WebPush (${table}): ${gone.length} fila(s) borradas en la nube; no se vuelven a subir`);
    }
    return { alive, gone };
  }

  // Trae de la nube, para los ids dados, su existencia y (si la tabla lo tiene) updated_at.
  // ESTRICTO: ante cualquier error lanza; un resultado vacío por error haría parecer que
  // todo fue borrado en la nube.
  private async _fetchRemoteStamps(table: string, ids: string[], withStamp = true): Promise<Map<string, number>> {
    const remote = new Map<string, number>();
    const CHUNK = 150;
    const chunks: string[][] = [];
    for (let i = 0; i < ids.length; i += CHUNK) chunks.push(ids.slice(i, i + CHUNK));
    const results = await Promise.all(
      chunks.map(async chunk => {
        const { data, error } = await supabase.from(table).select(withStamp ? 'id, updated_at' : 'id').in('id', chunk);
        if (error) throw new Error(`${table}: ${error.message}`);
        return data || [];
      })
    );
    results.flat().forEach((r: any) => {
      const t = r.updated_at ? Date.parse(r.updated_at) : NaN;
      remote.set(r.id, t); // NaN = existe pero sin fecha comparable
    });
    return remote;
  }

  // Precarga, EN PARALELO y de una sola vez, el estado remoto de todas las tablas que el
  // push web va a subir. Propaga errores (el push se aborta y se reintenta).
  private async _prefetchRemoteStamps(db: any): Promise<Map<string, Map<string, number>>> {
    const stamps = new Map<string, Map<string, number>>();
    const tables: { name: string; withStamp: boolean }[] = [
      { name: 'events', withStamp: true },
      { name: 'participants', withStamp: true },
      { name: 'expenses', withStamp: true },
      { name: 'splits', withStamp: true },
      { name: 'settlements', withStamp: true },
      { name: 'activities', withStamp: true },
      { name: 'event_participants', withStamp: false },
      { name: 'activity_participants', withStamp: false },
    ];
    await Promise.all(tables.map(async ({ name, withStamp }) => {
      const rows: any[] = await db.getAll(name);
      stamps.set(name, await this._fetchRemoteStamps(name, rows.map(r => r.id), withStamp));
    }));
    return stamps;
  }

  private async _notOlderThanRemote<T extends { id: string; updated_at?: string | null }>(
    table: string,
    rows: T[],
    stamps?: Map<string, Map<string, number>>
  ): Promise<T[]> {
    const remote = stamps?.get(table);
    if (!remote || rows.length === 0) return rows;
    const kept = rows.filter(r => {
      const rt = remote.get(r.id);
      if (rt === undefined || isNaN(rt)) return true;
      const lt = r.updated_at ? Date.parse(r.updated_at) : NaN;
      return isNaN(lt) || lt >= rt;
    });
    if (kept.length !== rows.length) {
      console.log(`🛡️ WebPush LWW guard (${table}): ${rows.length - kept.length} fila(s) omitidas por tener versión más nueva en la nube`);
    }
    return kept;
  }

  // ─── IDs de usuario locales vs. UUID de Supabase ──────────────────────────
  // Las cuentas locales creadas desde el registro usaban ids tipo `user_<timestamp>`
  // (no UUID). En Supabase `participants.user_id`, `created_by_user_id`, `creator_id`,
  // etc. son UUID → el upsert fallaba con "invalid input syntax for type uuid".
  // Los datos locales NO se reescriben (la app compara creatorId === user.id): solo se
  // traducen al armar lo que se sube.
  private _isUuid(v: any): boolean {
    return typeof v === 'string' &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
  }

  /** Ids locales (no UUID) que representan al usuario actual en la tabla users. */
  private async _localOwnerIds(db: any, isWeb: boolean, userId: string, email?: string | null): Promise<Set<string>> {
    const ids = new Set<string>();
    try {
      const rows: any[] = isWeb
        ? await db.getAll('users')
        : await db.getAllAsync(
            `SELECT id, email, supabase_user_id FROM users WHERE id = ? OR supabase_user_id = ? OR (email IS NOT NULL AND email = ?)`,
            [userId, userId, email || '']
          );
      for (const u of rows) {
        const matches = u.id === userId || u.supabase_user_id === userId || (!!email && u.email === email);
        if (matches && u.id && u.id !== userId) ids.add(u.id);
      }
    } catch (e) {
      console.warn('⚠️ _localOwnerIds:', (e as any)?.message);
    }
    return ids;
  }

  /** Valor apto para una columna UUID de usuario en la nube: UUID válido, el usuario actual (si era su id local) o null. */
  private _cloudUserRef(v: any, userId: string, localIds: Set<string>): string | null {
    if (!v) return null;
    if (this._isUuid(v)) return v;
    return localIds.has(v) ? userId : null;
  }

  // ─── Helper: subir participantes ──────────────────────────────────────────
  // Un participante puede quedar vinculado a una cuenta que no existe en este servidor
  // (cuenta eliminada, o datos que vienen de otra base). Una sola fila así hacía rechazar
  // el lote entero y el evento no se podía compartir: se sube de a una, sin ese vínculo.
  private async _upsertParticipants(rows: any[]): Promise<{ error: any }> {
    const upload = async (batch: any[]) => await supabase.from('participants').upsert(batch, { onConflict: 'id' });
    const badLink = (error: any) => /participants_user_id_fkey/.test(error?.message || '');

    const { error } = await upload(rows);
    if (!badLink(error)) return { error };
    for (const row of rows) {
      let result = await upload([row]);
      if (badLink(result.error)) result = await upload([{ ...row, user_id: null }]);
      if (result.error) return { error: result.error };
    }
    return { error: null };
  }

  // ─── Helper: adoptar registros huérfanos (sin dueño válido) ───────────────
  private async _adoptOrphanRecords(db: any, userId: string): Promise<void> {
    try {
      await db.runAsync(
        `UPDATE events SET creator_id = ?, sync_status = 'pending'
         WHERE creator_id IS NULL OR creator_id = '' OR creator_id = 'anonymous'`,
        [userId]
      );
    } catch (e) {
      console.warn('⚠️ adoptOrphan events:', (e as any)?.message);
    }
    try {
      await db.runAsync(
        `UPDATE participants SET created_by_user_id = ?, sync_status = 'pending'
         WHERE participant_type = 'friend'
           AND (created_by_user_id IS NULL OR created_by_user_id = '' OR created_by_user_id = 'anonymous')`,
        [userId]
      );
    } catch (e) {
      console.warn('⚠️ adoptOrphan participants:', (e as any)?.message);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // IMPLEMENTACIÓN WEB (IndexedDB)
  //
  // A diferencia de SQLite, IndexedDB no rastrea sync_status en cada escritura.
  // Se usa full-sync: se suben TODOS los registros del usuario en cada push.
  // upsert con onConflict:'id' es idempotente → sin duplicados.
  // Dado que la web es un acceso secundario con data modesta, es eficiente.
  // ═══════════════════════════════════════════════════════════════════════════

  // ─── Adopción web: reclamar registros locales para el usuario actual ──────
  // En web IndexedDB es de un solo usuario (el logueado en este navegador).
  // Los eventos NO compartidos y los amigos deben pertenecer al usuario actual
  // para poder subirse a Supabase (RLS exige creator_id / created_by_user_id
  // = auth.uid()). Reasigna los que tengan otro dueño, null, '' o 'anonymous'.
  private async _adoptOrphanRecordsWeb(db: any, userId: string): Promise<void> {
    try {
      const events: any[] = await db.getAll('events');
      for (const e of events) {
        const isShared = e.is_shared === 1 || e.is_shared === true;
        if (!isShared && e.creator_id !== userId && !isDemoUserId(e.creator_id)) {
          await db.put('events', { ...e, creator_id: userId, sync_status: 'pending' });
        }
      }

      const participants: any[] = await db.getAll('participants');
      for (const p of participants) {
        const isFriend = p.participant_type === 'friend';
        if (isFriend && p.created_by_user_id !== userId && !isDemoUserId(p.created_by_user_id)) {
          await db.put('participants', { ...p, created_by_user_id: userId, sync_status: 'pending' });
        }
      }
    } catch (err) {
      console.warn('⚠️ _adoptOrphanRecordsWeb error:', err);
    }
  }

  // ─── Subir solo amigos del usuario (cuando no hay eventos) ─────────────────
  private async _pushWebFriendsOnly(
    db: any,
    userId: string,
    localIds: Set<string>,
    stamps: Map<string, Map<string, number>>,
    ledger: Map<string, Set<string>>
  ): Promise<{ pushed: number; error?: string }> {
    try {
      const allParticipants: any[] = await db.getAll('participants');
      const friends = await this._notOlderThanRemote('participants', this._splitRemoteDeleted('participants',
        allParticipants.filter((p) => p.created_by_user_id === userId || localIds.has(p.created_by_user_id)),
        stamps, ledger).alive, stamps);
      if (friends.length === 0) return { pushed: 0 };

      const toUpsert = friends.map((p) => ({
        id: p.id,
        name: p.name,
        nickname: p.nickname || null,
        email: p.email || null,
        phone: p.phone || null,
        alias_cbu: p.alias_cbu || null,
        avatar: p.avatar || null,
        is_active: p.is_active === 1 || p.is_active === true,
        participant_type: p.participant_type || 'temporary',
        user_id: this._cloudUserRef(p.user_id, userId, localIds),
        created_by_user_id: this._cloudUserRef(p.created_by_user_id, userId, localIds) || userId,
        is_public: p.is_public === 1 || p.is_public === true,
        times_used: p.times_used ?? 0,
        last_used_at: p.last_used_at || null,
        created_at: p.created_at || new Date().toISOString(),
        updated_at: p.updated_at || new Date().toISOString(),
      }));
      const { error } = await this._upsertParticipants(toUpsert);
      if (error) return { pushed: 0, error: `participants: ${error.message}` };
      this._ledgerAdd(ledger, 'participants', friends);
      return { pushed: friends.length };
    } catch (err: any) {
      return { pushed: 0, error: err?.message };
    }
  }

  // ─── PUSH web: IndexedDB → Supabase ───────────────────────────────────────
  private async _pushWeb(userId: string): Promise<SyncResult> {
    const db = this.getWebDb();
    if (!db) return { success: true, pushed: 0, pulled: 0, conflicts: 0 };

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        return { success: false, pushed: 0, pulled: 0, conflicts: 0, error: 'Sin sesión Supabase' };
      }

      let pushed = 0;
      let criticalError: string | null = null;

      // ── 0. Adopción: reclamar registros locales para el usuario actual ────
      // En web la base IndexedDB pertenece al usuario logueado. Los eventos/amigos
      // NO compartidos (is_shared) que no tengan al usuario como dueño se reasignan,
      // de modo que puedan subirse a Supabase (RLS exige creator_id = auth.uid()).
      await this._adoptOrphanRecordsWeb(db, userId);

      // ── 0.1 Propagar eliminaciones locales (tombstones) a Supabase ────────
      await this._pushDeletions();
      await this._syncTemplates(userId, session.user);

      // ── 0.2 Sellos remotos (updated_at) para la guarda LWW, todo en paralelo ─
      const stamps = await this._prefetchRemoteStamps(db);
      const ledger = await this._loadLedger(userId);

      // Ids locales del usuario actual (p.ej. `user_<timestamp>`) → se traducen a su UUID de Supabase
      const localIds = await this._localOwnerIds(db, true, userId, session.user.email);

      // ── 0.5 Asegurar que el usuario existe en public.users ────────────────
      // events.creator_id → users.id (FK). Si la fila del usuario no existe en
      // Supabase (p.ej. se vació la tabla, o el trigger de alta no corrió para
      // una sesión ya existente), el push de eventos falla con
      // "events_creator_id_fkey". Hacemos upsert idempotente del perfil propio.
      try {
        const authUser = session.user;
        let localUser: any = null;
        try {
          const allUsers: any[] = await db.getAll('users');
          localUser =
            allUsers.find((u) => u.id === userId) ||
            allUsers.find((u) => u.email && u.email === authUser.email) ||
            null;
        } catch {}
        const emailPrefix = (authUser.email || 'user').split('@')[0];
        const userPayload = {
          id: userId,
          username: localUser?.username || `${emailPrefix}_${userId.substring(0, 8)}`,
          email: authUser.email || localUser?.email || `${userId}@placeholder.local`,
          name:
            localUser?.name ||
            authUser.user_metadata?.full_name ||
            authUser.user_metadata?.name ||
            emailPrefix,
          avatar: localUser?.avatar || authUser.user_metadata?.avatar_url || null,
        };
        const { error: userErr } = await supabase
          .from('users')
          .upsert(userPayload, { onConflict: 'id' });
        if (userErr) {
          criticalError = `users: ${userErr.message}`;
          console.warn('⚠️ WebPush users error:', userErr.message);
        } else {
          pushed += 1;
        }
      } catch (e: any) {
        console.warn('⚠️ WebPush ensure-user error:', e?.message || e);
      }

      // ── 1. Eventos: propios (creator_id=userId) + importados via QR ───────
      const allEvents: any[] = await db.getAll('events');
      const ownEvents = this._splitRemoteDeleted('events', allEvents.filter(
        (e) => e.creator_id === userId || localIds.has(e.creator_id) ||
               ((e.is_shared === 1 || e.is_shared === true) && (!e.creator_id || e.creator_id === ''))
      ), stamps, ledger).alive;

      const eventsToPush = await this._notOlderThanRemote('events', ownEvents, stamps);
      if (eventsToPush.length > 0) {
        const eventsToUpsert = eventsToPush.map((e) => ({
          id: e.id,
          name: e.name,
          description: e.description || null,
          start_date: e.start_date,
          location: e.location || null,
          currency: e.currency,
          total_amount: e.total_amount ?? 0,
          status: e.status || 'active',
          type: e.type || 'public',
          category: e.category || null,
          creator_id: this._cloudUserRef(e.creator_id, userId, localIds) || userId,
          is_locked: e.is_locked === 1 || e.is_locked === true,
          is_express: e.is_express === 1 || e.is_express === true,
          is_shared: e.is_shared === 1 || e.is_shared === true,
          shared_role: e.shared_role || null,
          share_id: e.share_id || null,
          closing_comment: e.closing_comment || null,
          closed_at: e.closed_at || null,
          completed_at: e.completed_at || null,
          created_at: e.created_at,
          updated_at: e.updated_at,
        }));

        const { error } = await supabase.from('events').upsert(eventsToUpsert, { onConflict: 'id' });
        if (!error) {
          pushed += eventsToPush.length;
          this._ledgerAdd(ledger, 'events', eventsToPush);
          // Actualizar creator_id local para eventos importados
          for (const e of eventsToPush) {
            if (!e.creator_id || e.creator_id === '') {
              await db.put('events', { ...e, creator_id: userId });
            }
          }
        } else {
          criticalError = `events: ${error.message}`;
          console.warn('⚠️ WebPush events error:', error.message);
        }
      }

      const ownEventIds = ownEvents.map((e) => e.id);

      // ── 1.5 Eventos compartidos recibidos con rol EDITOR (colaboración) ───
      // No se sube la fila del evento (pertenece al dueño), pero sí sus hijos.
      const sharedEditorEvents = allEvents.filter(
        (e) =>
          (e.is_shared === 1 || e.is_shared === true) &&
          e.shared_role === 'editor' &&
          e.share_id &&
          e.creator_id && e.creator_id !== userId && !localIds.has(e.creator_id)
      );
      // Registrar al colaborador en la nube (idempotente) para habilitar RLS.
      for (const e of sharedEditorEvents) {
        try {
          await supabase
            .from('event_collaborators')
            .upsert(
              { event_id: e.id, user_id: userId, role: 'editor', share_id: e.share_id },
              { onConflict: 'event_id,user_id', ignoreDuplicates: true }
            );
        } catch (err: any) {
          console.warn('⚠️ WebPush registrar colaborador error:', err?.message || err);
        }
      }

      const localEventIds = [...ownEventIds, ...sharedEditorEvents.map((e) => e.id)];
      const writable = await this._writableEventIds(localEventIds, userId);
      const userEventIds = writable ? localEventIds.filter((id) => writable.has(id)) : localEventIds;
      if (userEventIds.length === 0) {
        // Aún así intentamos subir los amigos del usuario (pueden no tener eventos)
        const friendsOnly = await this._pushWebFriendsOnly(db, userId, localIds, stamps, ledger);
        pushed += friendsOnly.pushed;
        await this._saveLedger(userId, ledger);
        return {
          success: !criticalError && !friendsOnly.error,
          pushed,
          pulled: 0,
          conflicts: 0,
          error: criticalError || friendsOnly.error || undefined,
        };
      }
      const eventIdSet = new Set(userEventIds);

      // ── 2. Event_participants + Participantes ─────────────────────────────
      // IMPORTANTE: se suben primero los participants y luego event_participants
      // por la FK event_participants.participant_id → participants.id
      const allEPs: any[] = await db.getAll('event_participants');
      const relevantEPs = this._splitRemoteDeleted('event_participants',
        allEPs.filter((ep: any) => eventIdSet.has(ep.event_id)), stamps, ledger).alive;
      const participantIdsInEvents = new Set(relevantEPs.map((ep) => ep.participant_id));

      // 2a. Participantes: amigos del usuario + los de sus eventos SIN dueño.
      // IMPORTANTE: no re-subir participantes que pertenecen a OTRO usuario (p.ej.
      // los del dueño de un evento compartido, importados vía QR con created_by ajeno).
      // Hacerlo viola la política RLS `participants_update_own` (created_by = auth.uid())
      // y marca un error espurio. El dueño ya los mantiene sincronizados.
      const allParticipants: any[] = await db.getAll('participants');
      const relevantParticipants = await this._notOlderThanRemote('participants', this._splitRemoteDeleted('participants', allParticipants.filter(
        (p) =>
          p.created_by_user_id === userId || localIds.has(p.created_by_user_id) ||
          (participantIdsInEvents.has(p.id) && (!p.created_by_user_id || p.created_by_user_id === ''))
      ), stamps, ledger).alive, stamps);

      if (relevantParticipants.length > 0) {
        const participantsToUpsert = relevantParticipants.map((p) => ({
          id: p.id,
          name: p.name,
          nickname: p.nickname || null,
          email: p.email || null,
          phone: p.phone || null,
          alias_cbu: p.alias_cbu || null,
          avatar: p.avatar || null,
          is_active: p.is_active === 1 || p.is_active === true,
          participant_type: p.participant_type || 'temporary',
          user_id: this._cloudUserRef(p.user_id, userId, localIds),
          created_by_user_id: this._cloudUserRef(p.created_by_user_id, userId, localIds) || userId,
          is_public: p.is_public === 1 || p.is_public === true,
          times_used: p.times_used ?? 0,
          last_used_at: p.last_used_at || null,
          created_at: p.created_at || new Date().toISOString(),
          updated_at: p.updated_at || new Date().toISOString(),
        }));
        const { error } = await this._upsertParticipants(participantsToUpsert);
        if (!error) { pushed += relevantParticipants.length; this._ledgerAdd(ledger, 'participants', relevantParticipants); }
        else {
          if (!criticalError) criticalError = `participants: ${error.message}`;
          console.warn('⚠️ WebPush participants error:', error.message);
        }
      }

      // 2b. Event_participants (después de participants por la FK)
      if (relevantEPs.length > 0) {
        // Guardia FK: solo subir relaciones cuyo participante ya existe en la nube.
        const referencedPids = [...new Set(
          relevantEPs.flatMap((ep) => [ep.participant_id, ep.parent_participant_id].filter(Boolean))
        )];
        const existingPids = await this._existingIds('participants', referencedPids);

        const epsToUpsert = relevantEPs
          .filter((ep: any) => existingPids.has(ep.participant_id))
          .map((ep) => ({
            id: ep.id,
            event_id: ep.event_id,
            participant_id: ep.participant_id,
            role: ep.role || 'member',
            balance: ep.balance ?? 0,
            joined_at: ep.joined_at || new Date().toISOString(),
            parent_participant_id: (ep.parent_participant_id && existingPids.has(ep.parent_participant_id))
              ? ep.parent_participant_id
              : null,
          }));
        if (epsToUpsert.length > 0) {
          const { error } = await supabase.from('event_participants').upsert(epsToUpsert, { onConflict: 'event_id,participant_id', ignoreDuplicates: true });
          if (error) {
            if (!criticalError) criticalError = `event_participants: ${error.message}`;
            console.warn('⚠️ WebPush event_participants error:', error.message);
          } else {
            this._ledgerAdd(ledger, 'event_participants', epsToUpsert);
          }
        }
      }

      // ── 4. Gastos ─────────────────────────────────────────────────────────
      const allExpenses: any[] = await db.getAll('expenses');
      const relevantExpenses = this._splitRemoteDeleted('expenses',
        allExpenses.filter((ex: any) => eventIdSet.has(ex.event_id)), stamps, ledger).alive;
      const expenseIdSet = new Set(relevantExpenses.map((ex) => ex.id));

      if (relevantExpenses.length > 0) {
        // Guardia FK: expenses.payer_id → participants.id (RESTRICT).
        const validPayerIds = await this._existingIds('participants', relevantExpenses.map((ex) => ex.payer_id));
        const exCandidatesW = (await this._notOlderThanRemote('expenses', relevantExpenses, stamps))
          .filter((ex: any) => validPayerIds.has(ex.payer_id));
        // Solo se suben comprobantes de lo que realmente se envía (la web reenvía todo en cada push,
        // así que una subida fallida se reintenta sola en el próximo sync).
        const exReceiptsW = await ReceiptStorageService.prepareMany('expense', exCandidatesW);
        const expensesToUpsert = exCandidatesW
          .map((ex) => ({
          id: ex.id,
          event_id: ex.event_id,
          description: ex.description,
          amount: ex.amount,
          currency: ex.currency,
          original_amount: ex.original_amount || null,
          conversion_rate: ex.conversion_rate ?? 1.0,
          date: ex.date,
          category: ex.category || null,
          payer_id: ex.payer_id,
          payer_name: ex.payer_name || '',
          receipt_image: exReceiptsW.values.get(ex.id) ?? null,
          is_active: ex.is_active === 1 || ex.is_active === true,
          created_at: ex.created_at || new Date().toISOString(),
          updated_at: ex.updated_at || new Date().toISOString(),
        }));
        if (expensesToUpsert.length > 0) {
          const { error } = await supabase.from('expenses').upsert(expensesToUpsert, { onConflict: 'id' });
          if (!error) { pushed += expensesToUpsert.length; this._ledgerAdd(ledger, 'expenses', expensesToUpsert); }
          else {
            if (!criticalError) criticalError = `expenses: ${error.message}`;
            console.warn('⚠️ WebPush expenses error:', error.message);
          }
        }
      }

      // ── 5. Splits ─────────────────────────────────────────────────────────
      const allSplits: any[] = await db.getAll('splits');
      const relevantSplits = this._splitRemoteDeleted('splits',
        allSplits.filter((sp: any) => expenseIdSet.has(sp.expense_id)), stamps, ledger).alive;

      if (relevantSplits.length > 0) {
        // Guardia FK: splits.expense_id → expenses.id y participant_id → participants.id.
        const validSplitExpenseIds = await this._existingIds('expenses', relevantSplits.map((sp) => sp.expense_id));
        const validSplitPids = await this._existingIds('participants', relevantSplits.map((sp) => sp.participant_id));
        const splitsToUpsert = (await this._notOlderThanRemote('splits', relevantSplits, stamps))
          .filter((sp: any) => validSplitExpenseIds.has(sp.expense_id) && validSplitPids.has(sp.participant_id))
          .map((sp) => ({
          id: sp.id,
          expense_id: sp.expense_id,
          participant_id: sp.participant_id,
          amount: sp.amount,
          percentage: sp.percentage ?? null,
          type: sp.type || 'equal',
          is_paid: sp.is_paid === 1 || sp.is_paid === true,
          created_at: sp.created_at || new Date().toISOString(),
          updated_at: sp.updated_at || new Date().toISOString(),
        }));
        if (splitsToUpsert.length > 0) {
          const { error } = await supabase.from('splits').upsert(splitsToUpsert, { onConflict: 'id' });
          if (!error) { pushed += splitsToUpsert.length; this._ledgerAdd(ledger, 'splits', splitsToUpsert); }
          else {
            if (!criticalError) criticalError = `splits: ${error.message}`;
            console.warn('⚠️ WebPush splits error:', error.message);
          }
        }
      }

      // ── 6. Liquidaciones ──────────────────────────────────────────────────
      const allSettlements: any[] = await db.getAll('settlements');
      const relevantSettlements = this._splitRemoteDeleted('settlements',
        allSettlements.filter((s: any) => eventIdSet.has(s.event_id)), stamps, ledger).alive;

      if (relevantSettlements.length > 0) {
        // Guardia FK: settlements.from/to_participant_id → participants.id (RESTRICT).
        const validStPids = await this._existingIds('participants',
          relevantSettlements.flatMap((s) => [s.from_participant_id, s.to_participant_id]));
        const stCandidatesW = (await this._notOlderThanRemote('settlements', relevantSettlements, stamps))
          .filter((s: any) => validStPids.has(s.from_participant_id) && validStPids.has(s.to_participant_id));
        const stReceiptsW = await ReceiptStorageService.prepareMany('settlement', stCandidatesW);
        const settlementsToUpsert = stCandidatesW
          .map((s) => ({
          id: s.id,
          event_id: s.event_id,
          from_participant_id: s.from_participant_id,
          from_participant_name: s.from_participant_name,
          to_participant_id: s.to_participant_id,
          to_participant_name: s.to_participant_name,
          amount: s.amount,
          is_paid: s.is_paid === 1 || s.is_paid === true,
          paid_at: s.paid_at || null,
          event_status: s.event_status || 'active',
          receipt_image: stReceiptsW.values.get(s.id) ?? null,
          notes: s.notes || null,
          created_at: s.created_at || new Date().toISOString(),
          updated_at: s.updated_at || new Date().toISOString(),
        }));
        if (settlementsToUpsert.length > 0) {
          const { error } = await supabase.from('settlements').upsert(settlementsToUpsert, { onConflict: 'id' });
          if (!error) { pushed += settlementsToUpsert.length; this._ledgerAdd(ledger, 'settlements', settlementsToUpsert); }
          else {
            if (!criticalError) criticalError = `settlements: ${error.message}`;
            console.warn('⚠️ WebPush settlements error:', error.message);
          }
        }
      }

      // ── 7. Actividades (organización) ─────────────────────────────────────
      const allActivities: any[] = await db.getAll('activities');
      const relevantActivities = this._splitRemoteDeleted('activities',
        allActivities.filter((a: any) => eventIdSet.has(a.event_id)), stamps, ledger).alive;
      const activityIdSet = new Set(relevantActivities.map((a) => a.id));

      if (relevantActivities.length > 0) {
        const activitiesToPush = await this._notOlderThanRemote('activities', relevantActivities, stamps);
        const activitiesToUpsert = activitiesToPush.map((a) => ({
          id: a.id,
          event_id: a.event_id,
          title: a.title,
          description: a.description || null,
          icon: a.icon || null,
          position: a.position ?? 0,
          created_by_user_id: this._cloudUserRef(a.created_by_user_id, userId, localIds),
          created_at: a.created_at || new Date().toISOString(),
          updated_at: a.updated_at || new Date().toISOString(),
        }));
        const { error } = activitiesToUpsert.length > 0
          ? await this._upsertActivities(activitiesToUpsert)
          : { error: null };
        if (!error) { pushed += activitiesToPush.length; this._ledgerAdd(ledger, 'activities', activitiesToPush); }
        else {
          if (!criticalError) criticalError = `activities: ${error.message}`;
          console.warn('⚠️ WebPush activities error:', error.message);
        }
      }

      // ── 8. Asignaciones de actividades ────────────────────────────────────
      const allActivityParticipants: any[] = await db.getAll('activity_participants');
      const relevantActivityParticipants = this._splitRemoteDeleted('activity_participants',
        allActivityParticipants.filter((ap: any) => activityIdSet.has(ap.activity_id)), stamps, ledger).alive;

      if (relevantActivityParticipants.length > 0) {
        // Guardia FK: activity_participants.activity_id → activities.id y
        // participant_id → participants.id.
        const validApActivityIds = await this._existingIds('activities', relevantActivityParticipants.map((ap) => ap.activity_id));
        const validApPids = await this._existingIds('participants', relevantActivityParticipants.map((ap) => ap.participant_id));
        const apToUpsert = relevantActivityParticipants
          .filter((ap: any) => validApActivityIds.has(ap.activity_id) && validApPids.has(ap.participant_id))
          .map((ap) => ({
          id: ap.id,
          activity_id: ap.activity_id,
          participant_id: ap.participant_id,
          created_at: ap.created_at || new Date().toISOString(),
        }));
        if (apToUpsert.length > 0) {
          const { error } = await supabase.from('activity_participants').upsert(apToUpsert, { onConflict: 'activity_id,participant_id', ignoreDuplicates: true });
          if (!error) { pushed += apToUpsert.length; this._ledgerAdd(ledger, 'activity_participants', apToUpsert); }
          else {
            if (!criticalError) criticalError = `activity_participants: ${error.message}`;
            console.warn('⚠️ WebPush activity_participants error:', error.message);
          }
        }
      }

      await this._saveLedger(userId, ledger);
      console.log(`${criticalError ? '⚠️' : '✅'} WebPush completo: ${pushed} registros subidos${criticalError ? ` (con error: ${criticalError})` : ''}`);
      return {
        success: !criticalError,
        pushed,
        pulled: 0,
        conflicts: 0,
        error: criticalError || undefined,
      };
    } catch (error: any) {
      console.error('❌ WebPush error:', error);
      return { success: false, pushed: 0, pulled: 0, conflicts: 0, error: error.message };
    }
  }

  // ─── PULL web: Supabase → IndexedDB ───────────────────────────────────────
  private async _pullWeb(userId: string): Promise<SyncResult> {
    const db = this.getWebDb();
    if (!db) return { success: true, pushed: 0, pulled: 0, conflicts: 0 };

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        return { success: false, pushed: 0, pulled: 0, conflicts: 0, error: 'Sin sesión Supabase' };
      }

      let pulled = 0;
      await this._syncTemplates(userId, session.user);

      // ── 0. Reintentar registro de colaborador (editor Y viewer) ───────────
      // Ver comentario equivalente en pull() nativo: sin esta fila el colaborador
      // nunca recibe actualizaciones posteriores del evento compartido.
      await this._ensureCollaboratorRegistrationWeb(db, userId);

      // Ledger de ids ya sincronizados (ver _loadLedger) y helper estricto: si una consulta
      // falla, el pull se aborta. Un resultado vacío por error haría borrar datos locales.
      const ledger = await this._loadLedger(userId);
      const known = (table: string, id: string): boolean => !!ledger.get(table)?.has(id);
      const must = <T,>(res: { data: T | null; error: any }, label: string): T | null => {
        if (res.error) throw new Error(`WebPull ${label}: ${res.error.message}`);
        return res.data;
      };

      // ── 1. Eventos: propios + donde participa ─────────────────────────────
      // Las 3 consultas iniciales son independientes: se lanzan juntas.
      const [ownedRes, userParticipantsRes, collabRowsRes] = await Promise.all([
        supabase.from('events').select('*').eq('creator_id', userId),
        supabase.from('participants').select('id').eq('user_id', userId),
        supabase.from('event_collaborators').select('event_id').eq('user_id', userId),
      ]);
      const { data: ownedEvents, error: oeError } = ownedRes;
      if (oeError) throw new Error(`WebPull events: ${oeError.message}`);
      const userParticipants = must(userParticipantsRes, 'participants(user)');

      let participatedEventIds: string[] = [];
      if (userParticipants && userParticipants.length > 0) {
        const pIds = userParticipants.map((p) => p.id);
        const epData = must(await supabase
          .from('event_participants').select('event_id').in('participant_id', pIds), 'event_participants(event_id)');
        if (epData) {
          const ownedIds = new Set((ownedEvents || []).map((e) => e.id));
          participatedEventIds = [...new Set(epData.map((ep) => ep.event_id))].filter((id) => !ownedIds.has(id));
        }
      }

      let participatedEvents: any[] = [];
      if (participatedEventIds.length > 0) {
        const pEvents = must(await supabase.from('events').select('*').in('id', participatedEventIds), 'events(participated)');
        participatedEvents = pEvents ?? [];
      }

      // Eventos donde el usuario es COLABORADOR (share editor/viewer).
      let collaboratorEvents: any[] = [];
      const collabRows = must(collabRowsRes, 'event_collaborators');
      if (collabRows && collabRows.length > 0) {
        const ownedIds = new Set((ownedEvents || []).map((e) => e.id));
        const participatedIds = new Set(participatedEventIds);
        const collabEventIds = [...new Set(collabRows.map((c: any) => c.event_id))]
          .filter((id) => !ownedIds.has(id) && !participatedIds.has(id));
        if (collabEventIds.length > 0) {
          const cEvents = must(await supabase.from('events').select('*').in('id', collabEventIds), 'events(collab)');
          collaboratorEvents = cEvents ?? [];
        }
      }

      const allCloudEvents = [...(ownedEvents ?? []), ...participatedEvents, ...collaboratorEvents];
      if (allCloudEvents.length === 0) {
        await AsyncStorage.setItem(LAST_PULL_KEY, new Date().toISOString());
        return { success: true, pushed: 0, pulled: 0, conflicts: 0 };
      }
      const allEventIds = allCloudEvents.map((e) => e.id);

      // Consultas que solo dependen de los ids de eventos: se lanzan YA, en paralelo con
      // el resto del pull (antes se esperaba cada una en serie).
      const startQuery = <T,>(q: PromiseLike<T>): Promise<T> => Promise.resolve(q);
      const epsQ = startQuery(supabase.from('event_participants').select('*').in('event_id', allEventIds));
      const friendsQ = startQuery(supabase.from('participants').select('*').eq('created_by_user_id', userId));
      const expensesQ = startQuery(supabase.from('expenses').select('*').in('event_id', allEventIds));
      const settlementsQ = startQuery(supabase.from('settlements').select('*').in('event_id', allEventIds));
      const activitiesQ = startQuery(supabase.from('activities').select('*').in('event_id', allEventIds));

      // Upsert eventos → IndexedDB (LWW: no pisar lo local si es igual o más nuevo)
      for (const e of allCloudEvents) {
        if (!(await this._remoteWinsWeb(db, 'events', e.id, e.updated_at))) continue;
        await db.put('events', {
          id: e.id,
          name: e.name,
          description: e.description ?? null,
          start_date: e.start_date,
          location: e.location ?? null,
          currency: e.currency,
          total_amount: e.total_amount ?? 0,
          status: e.status,
          type: e.type,
          category: e.category ?? null,
          creator_id: e.creator_id ?? null,
          is_locked: e.is_locked ? 1 : 0,
          is_express: e.is_express ? 1 : 0,
          is_shared: e.is_shared ? 1 : 0,
          shared_role: e.shared_role ?? null,
          share_id: e.share_id ?? null,
          closing_comment: e.closing_comment ?? null,
          closed_at: e.closed_at ?? null,
          completed_at: e.completed_at ?? null,
          created_at: e.created_at,
          updated_at: e.updated_at,
        });
        pulled++;
      }

      // ── 2. Event_participants ─────────────────────────────────────────────
      const cloudEPs = must(await epsQ, 'event_participants');
      const participantIds: string[] = [];
      if (cloudEPs) {
        for (const ep of cloudEPs) {
          await db.put('event_participants', {
            id: ep.id,
            event_id: ep.event_id,
            participant_id: ep.participant_id,
            role: ep.role,
            balance: ep.balance ?? 0,
            joined_at: ep.joined_at ?? new Date().toISOString(),
            parent_participant_id: ep.parent_participant_id ?? null,
          });
          participantIds.push(ep.participant_id);
        }
      }

      // ── 3. Participantes (de eventos + amigos) ────────────────────────────
      const userFriends = must(await friendsQ, 'participants(friends)');
      const friendIds = (userFriends ?? []).map((p) => p.id);
      const allParticipantIdsToFetch = [...new Set([...participantIds, ...friendIds])];
      const cloudParticipantIdSet = new Set<string>();

      if (allParticipantIdsToFetch.length > 0) {
        const cloudParticipants = must(await supabase
          .from('participants').select('*').in('id', allParticipantIdsToFetch), 'participants');
        if (cloudParticipants) {
          for (const p of cloudParticipants) {
            cloudParticipantIdSet.add(p.id);
            if (!(await this._remoteWinsWeb(db, 'participants', p.id, p.updated_at))) continue;
            await db.put('participants', {
              id: p.id,
              name: p.name,
              nickname: p.nickname ?? null,
              email: p.email ?? null,
              phone: p.phone ?? null,
              alias_cbu: p.alias_cbu ?? null,
              avatar: p.avatar ?? null,
              is_active: p.is_active ? 1 : 0,
              participant_type: p.participant_type ?? 'temporary',
              user_id: p.user_id ?? null,
              created_by_user_id: p.created_by_user_id ?? null,
              is_public: p.is_public ? 1 : 0,
              times_used: p.times_used ?? 0,
              last_used_at: p.last_used_at ?? null,
              created_at: p.created_at,
              updated_at: p.updated_at,
            });
            pulled++;
          }
        }
      }

      // ── 4. Gastos ─────────────────────────────────────────────────────────
      const cloudExpenses = must(await expensesQ, 'expenses');
      const cloudExpenseIds: string[] = [];
      if (cloudExpenses) {
        for (const ex of cloudExpenses) {
          cloudExpenseIds.push(ex.id);
          if (!(await this._remoteWinsWeb(db, 'expenses', ex.id, ex.updated_at))) continue;
          const localExW: any = await db.get('expenses', ex.id).catch(() => null);
          await db.put('expenses', {
            id: ex.id,
            event_id: ex.event_id,
            description: ex.description,
            amount: ex.amount,
            currency: ex.currency,
            original_amount: ex.original_amount ?? null,
            conversion_rate: ex.conversion_rate ?? 1.0,
            date: ex.date,
            category: ex.category ?? null,
            payer_id: ex.payer_id,
            payer_name: ex.payer_name ?? '',
            receipt_image: this._mergeReceipt(localExW?.receipt_image, ex.receipt_image),
            is_active: ex.is_active ? 1 : 0,
            created_at: ex.created_at,
            updated_at: ex.updated_at,
          });
          pulled++;
        }
      }

      // ── 5. Splits ─────────────────────────────────────────────────────────
      const cloudSplitIds = new Set<string>();
      if (cloudExpenseIds.length > 0) {
        const cloudSplits = must(await supabase
          .from('splits').select('*').in('expense_id', cloudExpenseIds), 'splits');
        if (cloudSplits) {
          for (const sp of cloudSplits) {
            cloudSplitIds.add(sp.id);
            if (!(await this._remoteWinsWeb(db, 'splits', sp.id, sp.updated_at))) continue;
            await db.put('splits', {
              id: sp.id,
              expense_id: sp.expense_id,
              participant_id: sp.participant_id,
              amount: sp.amount,
              percentage: sp.percentage ?? null,
              type: sp.type ?? 'equal',
              is_paid: sp.is_paid ? 1 : 0,
              created_at: sp.created_at,
              updated_at: sp.updated_at,
            });
            pulled++;
          }
        }
      }

      // ── 6. Liquidaciones ──────────────────────────────────────────────────
      const cloudSettlements = must(await settlementsQ, 'settlements');
      if (cloudSettlements) {
        for (const s of cloudSettlements) {
          if (!(await this._remoteWinsWeb(db, 'settlements', s.id, s.updated_at))) continue;
          const localSW: any = await db.get('settlements', s.id).catch(() => null);
          await db.put('settlements', {
            id: s.id,
            event_id: s.event_id,
            from_participant_id: s.from_participant_id,
            from_participant_name: s.from_participant_name,
            to_participant_id: s.to_participant_id,
            to_participant_name: s.to_participant_name,
            amount: s.amount,
            is_paid: s.is_paid ? 1 : 0,
            paid_at: s.paid_at ?? null,
            event_status: s.event_status ?? 'active',
            receipt_image: this._mergeReceipt(localSW?.receipt_image, s.receipt_image),
            notes: s.notes ?? null,
            created_at: s.created_at,
            updated_at: s.updated_at,
          });
          pulled++;
        }
      }

      // ── 7. Actividades (organización) ─────────────────────────────────────
      const cloudActivities = must(await activitiesQ, 'activities');
      const cloudActivityIds: string[] = [];
      if (cloudActivities) {
        for (const a of cloudActivities) {
          cloudActivityIds.push(a.id);
          if (!(await this._remoteWinsWeb(db, 'activities', a.id, a.updated_at))) continue;
          const localActivity: any = await db.get('activities', a.id);
          await db.put('activities', {
            id: a.id,
            event_id: a.event_id,
            title: a.title,
            description: a.description ?? null,
            icon: (a.icon === undefined ? localActivity?.icon : a.icon) ?? null,
            position: a.position ?? 0,
            created_by_user_id: a.created_by_user_id ?? null,
            created_at: a.created_at,
            updated_at: a.updated_at,
            sync_status: 'synced',
          });
          pulled++;
        }
      }

      // ── 8. Asignaciones de actividades ────────────────────────────────────
      const cloudActivityParticipantIds = new Set<string>();
      if (cloudActivityIds.length > 0) {
        const cloudActivityParticipants = must(await supabase
          .from('activity_participants').select('*').in('activity_id', cloudActivityIds), 'activity_participants');
        if (cloudActivityParticipants) {
          for (const ap of cloudActivityParticipants) {
            cloudActivityParticipantIds.add(ap.id);
            try {
              // El índice único (activity_id, participant_id) aborta el put si ya
              // existe localmente la misma pareja con OTRO id. Se elimina el
              // duplicado local (la nube es la fuente de verdad) antes de insertar.
              const existing: any = await db.getFromIndex(
                'activity_participants', 'activity_participant',
                [ap.activity_id, ap.participant_id]
              );
              if (existing && existing.id !== ap.id) {
                await db.delete('activity_participants', existing.id);
              }
              await db.put('activity_participants', {
                id: ap.id,
                activity_id: ap.activity_id,
                participant_id: ap.participant_id,
                created_at: ap.created_at,
                sync_status: 'synced',
              });
              pulled++;
            } catch (apErr: any) {
              console.warn('⚠️ WebPull activity_participant omitido:', apErr?.message);
            }
          }
        }
      }

      // ── 9. Reconciliación de borrados remotos (web / IndexedDB) ───────────
      // Igual que en nativo: lo eliminado en la nube se borra localmente.
      // Se respetan filas con sync_status = 'pending' (cambios locales sin subir).
      try {
        const eligible = (row: any) => row?.sync_status !== 'pending';
        const cloudEventIdSet = new Set(allEventIds);
        const cloudEPIdSet = new Set((cloudEPs ?? []).map((ep: any) => ep.id));
        const cloudExpenseIdSet = new Set(cloudExpenseIds);
        const cloudSettlementIdSet = new Set((cloudSettlements ?? []).map((s: any) => s.id));
        const cloudActivityIdSet = new Set(cloudActivityIds);
        const cloudExpenseIdArrSet = new Set(cloudExpenseIds);

        // 1) Gastos eliminados → borrar local + sus splits
        const allLocalExpenses: any[] = await db.getAll('expenses');
        const localExpensesInScope = allLocalExpenses.filter((ex: any) => cloudEventIdSet.has(ex.event_id) && eligible(ex) && known('expenses', ex.id));
        for (const le of localExpensesInScope) {
          if (!cloudExpenseIdSet.has(le.id)) {
            const spOfEx: any[] = (await db.getAll('splits')).filter((sp: any) => sp.expense_id === le.id);
            for (const sp of spOfEx) await db.delete('splits', sp.id);
            await db.delete('expenses', le.id);
          }
        }

        // 2) Splits eliminados individualmente (el gasto sigue existiendo)
        const allLocalSplits: any[] = await db.getAll('splits');
        for (const ls of allLocalSplits) {
          if (cloudExpenseIdArrSet.has(ls.expense_id) && eligible(ls) && known('splits', ls.id) && !cloudSplitIds.has(ls.id)) {
            await db.delete('splits', ls.id);
          }
        }

        // 3) Liquidaciones eliminadas
        const allLocalSettlements: any[] = await db.getAll('settlements');
        for (const ls of allLocalSettlements) {
          if (cloudEventIdSet.has(ls.event_id) && eligible(ls) && known('settlements', ls.id) && !cloudSettlementIdSet.has(ls.id)) {
            await db.delete('settlements', ls.id);
          }
        }

        // 4) Actividades eliminadas → borrar local + asignaciones
        const allLocalActivities: any[] = await db.getAll('activities');
        for (const la of allLocalActivities) {
          if (cloudEventIdSet.has(la.event_id) && eligible(la) && known('activities', la.id) && !cloudActivityIdSet.has(la.id)) {
            const apOfAct: any[] = (await db.getAll('activity_participants')).filter((ap: any) => ap.activity_id === la.id);
            for (const ap of apOfAct) await db.delete('activity_participants', ap.id);
            await db.delete('activities', la.id);
          }
        }

        // 5) Asignaciones de actividad eliminadas (la actividad sigue existiendo)
        const allLocalAP: any[] = await db.getAll('activity_participants');
        for (const lap of allLocalAP) {
          if (cloudActivityIdSet.has(lap.activity_id) && known('activity_participants', lap.id) && !cloudActivityParticipantIds.has(lap.id)) {
            await db.delete('activity_participants', lap.id);
          }
        }

        // 6) Membresías (event_participants) eliminadas en la nube
        const allLocalEPs: any[] = await db.getAll('event_participants');
        const removedParticipantIds: string[] = [];
        for (const lep of allLocalEPs) {
          if (cloudEventIdSet.has(lep.event_id) && known('event_participants', lep.id) && !cloudEPIdSet.has(lep.id)) {
            await db.delete('event_participants', lep.id);
            if (lep.participant_id) removedParticipantIds.push(lep.participant_id);
          }
        }

        // 7) Participantes temporales/secundarios huérfanos (sin membresía local)
        if (removedParticipantIds.length > 0) {
          const remainingEPs: any[] = await db.getAll('event_participants');
          const linkedPids = new Set(remainingEPs.map((ep) => ep.participant_id));
          for (const pid of [...new Set(removedParticipantIds)]) {
            if (!linkedPids.has(pid)) {
              const p: any = await db.get('participants', pid);
              if (p && p.participant_type !== 'friend') {
                await db.delete('participants', pid);
              }
            }
          }
        }

        // 7b) Participantes eliminados en la nube (p.ej. borrados desde la app)
        // Solo si ya no queda ninguna membresía local que lo use (las que estuvieron sincronizadas
        // ya se eliminaron en el paso 6; una membresía local aún sin subir lo mantiene a salvo).
        const localParticipantsAll: any[] = await db.getAll('participants');
        const stillLinked = new Set((await db.getAll('event_participants')).map((ep: any) => ep.participant_id));
        for (const lp of localParticipantsAll) {
          if (known('participants', lp.id) && eligible(lp) && !cloudParticipantIdSet.has(lp.id) && !stillLinked.has(lp.id)) {
            await db.delete('participants', lp.id);
          }
        }

        // 8) Eventos (propios o compartidos) eliminados/revocados en la nube
        const allLocalEvents: any[] = await db.getAll('events');
        for (const lev of allLocalEvents) {
          if (known('events', lev.id) && eligible(lev) && !cloudEventIdSet.has(lev.id)) {
            const exToDel: any[] = (await db.getAll('expenses')).filter((ex: any) => ex.event_id === lev.id);
            for (const ex of exToDel) {
              const spToDel: any[] = (await db.getAll('splits')).filter((sp: any) => sp.expense_id === ex.id);
              for (const sp of spToDel) await db.delete('splits', sp.id);
              await db.delete('expenses', ex.id);
            }
            const actToDel: any[] = (await db.getAll('activities')).filter((a: any) => a.event_id === lev.id);
            for (const a of actToDel) {
              const apToDel: any[] = (await db.getAll('activity_participants')).filter((ap: any) => ap.activity_id === a.id);
              for (const ap of apToDel) await db.delete('activity_participants', ap.id);
              await db.delete('activities', a.id);
            }
            const stToDel: any[] = (await db.getAll('settlements')).filter((s: any) => s.event_id === lev.id);
            for (const s of stToDel) await db.delete('settlements', s.id);
            const epToDel: any[] = (await db.getAll('event_participants')).filter((ep: any) => ep.event_id === lev.id);
            for (const ep of epToDel) await db.delete('event_participants', ep.id);
            await db.delete('events', lev.id);
          }
        }
      } catch (reconErr: any) {
        console.warn('⚠️ WebPull: reconciliación de borrados falló:', reconErr?.message || reconErr);
      }

      // El ledger pasa a ser exactamente lo que hoy existe en la nube (visible para este usuario).
      await this._saveLedger(userId, new Map<string, Set<string>>([
        ['events', new Set(allEventIds)],
        ['event_participants', new Set((cloudEPs ?? []).map((ep: any) => ep.id))],
        ['participants', cloudParticipantIdSet],
        ['expenses', new Set(cloudExpenseIds)],
        ['splits', cloudSplitIds],
        ['settlements', new Set((cloudSettlements ?? []).map((st: any) => st.id))],
        ['activities', new Set(cloudActivityIds)],
        ['activity_participants', cloudActivityParticipantIds],
      ]));

      await AsyncStorage.setItem(LAST_PULL_KEY, new Date().toISOString());
      console.log(`✅ WebPull completo: ${pulled} registros descargados (${allCloudEvents.length} eventos)`);
      return { success: true, pushed: 0, pulled, conflicts: 0 };
    } catch (error: any) {
      console.error('❌ WebPull error:', error);
      return { success: false, pushed: 0, pulled: 0, conflicts: 0, error: error.message };
    }
  }
}
