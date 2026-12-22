import type { ImportProgressFn } from '../services/importProgress';
import { EventShareCodes, groupShareCodes } from '../utils/shareCodes';
﻿import React, { createContext, useContext, useState, useEffect, useCallback, useRef, ReactNode } from 'react';
import { AppState, AppStateStatus, Platform } from 'react-native';
import { Event, Participant, Expense, EventParticipant, Split, Payment, Activity, ActivityTemplate } from '../types';
import { databaseService } from '../services/DatabaseFactory';
import { syncService } from '../services/SyncFactory';
import { ReceiptStorageService } from '../services/ReceiptStorageService';
import { supabase } from '../services/supabase';
import { notificationService } from '../services/NotificationService';
import { useAuth } from './AuthContext';
import { useLanguage } from './LanguageContext';
import { isCurrentUser } from '../utils/phone';
import { generateId } from '../utils/uuid';
import { describeSyncError } from '../utils/syncErrors';
import { selfParticipantId } from '../utils/selfParticipant';
import { linkSelfParticipant } from '../utils/linkSelfParticipant';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Estado de sincronización con la nube:
 * - 'disabled': el usuario no es online (local-only) o sync deshabilitado → no mostrar indicador
 * - 'synced':   todo sincronizado con Supabase
 * - 'syncing':  sincronización en curso
 * - 'offline':  sin conexión a la nube
 * - 'error':    la última sincronización falló
 */
export type SyncStatus = 'disabled' | 'synced' | 'syncing' | 'offline' | 'error';

interface DataContextValue {
  events: Event[];
  participants: Participant[];
  expenses: Expense[];
  splits: Split[];
  loading: boolean;
  isSyncing: boolean;
  syncStatus: SyncStatus;
  lastSyncedAt: string | null;
  lastSyncError: string | null;
  /** Marca de tiempo (ms) en que se reintentará solo la sincronización fallida; null si no hay reintento programado. */
  syncRetryAt: number | null;
  /** true mientras haya cambios locales (altas/ediciones/borrados) que todavía no se confirmaron en la nube. */
  hasPendingChanges: boolean;
  syncNow: () => Promise<void>;
  // Event methods
  addEvent: (event: Partial<Event>) => Promise<void>;
  updateEvent: (id: string, updates: Partial<Event>) => Promise<void>;
  deleteEvent: (id: string) => Promise<void>;
  importSharedEvent: (payload: any, role: 'editor' | 'viewer', shareId?: string, ownerName?: string, ownerId?: string, onProgress?: ImportProgressFn) => Promise<Event>;
  /** Sube un snapshot del evento a Supabase. Retorna el share_id (UUID para QR) y el código corto legible. Requiere usuario online. */
  createShareLink: (eventId: string, role: 'editor' | 'viewer') => Promise<{ shareId: string; shortCode: string }>;
  /** Códigos vigentes de los eventos que compartió el usuario, por evento. Vacío sin sesión en la nube. */
  getMyShareCodes: () => Promise<Record<string, EventShareCodes>>;
  /** Anula los códigos de esos permisos y quita el acceso a quienes entraron con ellos. */
  stopSharingEvent: (eventId: string, roles: ('editor' | 'viewer')[]) => Promise<void>;
  /** Actualiza el snapshot en Supabase con los datos actuales del evento. */
  refreshShareLink: (shareId: string, eventId: string, role: 'editor' | 'viewer') => Promise<void>;
  // Participant methods
  addParticipant: (participant: Participant) => Promise<void>;
  addParticipantToEvent: (eventId: string, participant: Participant) => Promise<void>;
  addExistingParticipantToEvent: (eventId: string, participant: Participant) => Promise<void>;
  getEventParticipants: (eventId: string) => Promise<(Participant & { role: EventParticipant['role']; balance: number; joinedAt: string })[]>;
  getFriends: () => Promise<Participant[]>;
  getFriendsByUser: (userId: string) => Promise<Participant[]>;
  getParticipantByUserId: (userId: string) => Promise<Participant | null>;
  getUserPreference: (userId: string, key: string) => Promise<string | null>;
  setUserPreference: (userId: string, key: string, value: string) => Promise<void>;
  incrementParticipantUsage: (participantId: string) => Promise<void>;
  updateParticipantType: (id: string, type: 'friend' | 'temporary') => Promise<void>;
  updateParticipant: (id: string, updates: Partial<Participant>) => Promise<void>;
  deleteParticipant: (id: string) => Promise<void>;
  // Expense methods
  addExpense: (expense: Expense, splits?: Split[]) => Promise<void>;
  updateExpense: (expenseId: string, expense: Partial<Expense>, splits?: Split[]) => Promise<void>;
  deleteExpense: (expenseId: string) => Promise<void>;
  getExpensesByEvent: (eventId: string) => Promise<Expense[]>;
  getSplitsByEvent: (eventId: string) => Promise<Split[]>;
  // Activity methods (Organización)
  getActivitiesByEvent: (eventId: string) => Promise<Activity[]>;
  addActivity: (activity: Activity) => Promise<void>;
  updateActivity: (activityId: string, updates: Partial<Activity>) => Promise<void>;
  deleteActivity: (activityId: string) => Promise<void>;
  setActivityAssignees: (activityId: string, participantIds: string[]) => Promise<void>;
  getActivityTemplates: (userId: string) => Promise<ActivityTemplate[]>;
  addActivityTemplate: (template: ActivityTemplate) => Promise<void>;
  updateActivityTemplate: (templateId: string, updates: Partial<ActivityTemplate>) => Promise<void>;
  deleteActivityTemplate: (templateId: string) => Promise<void>;
  // Payment methods
  createPayment: (payment: Payment) => Promise<void>;
  notifyPaymentReceived: (notice: PaymentNotice) => Promise<void>;
  updatePayment: (paymentId: string, updates: Partial<Payment>) => Promise<void>;
  getPaymentsByEvent: (eventId: string) => Promise<Payment[]>;
  // Participant management
  removeParticipantFromEvent: (eventId: string, participantId: string) => Promise<void>;
  addSecondaryParticipant: (eventId: string, primaryParticipantId: string, name: string) => Promise<string>;
  removeSecondaryParticipant: (eventId: string, secondaryParticipantId: string) => Promise<void>;
  // User Profile methods
  getUserProfile: (userId: string) => Promise<any | null>;
  getUserByCredential: (credential: string) => Promise<any | null>;
  createUser: (user: any) => Promise<void>;
  updateUserProfile: (userId: string, updates: any) => Promise<void>;
  updateUserPassword: (userId: string, newPassword: string) => Promise<void>;
  verifyUserPassword: (userId: string, password: string) => Promise<boolean>;
  updateUserNotifications: (userId: string, notifications: any) => Promise<void>;
  updateUserPrivacy: (userId: string, privacy: any) => Promise<void>;
  // Utility methods
  refreshData: () => Promise<void>;
  clearAllData: (includeVersions?: boolean) => Promise<void>;
  resetDatabase: () => Promise<void>;
  nukeDatabase: () => Promise<void>;
  exportData: () => Promise<string>;
  importData: (importData: any) => Promise<boolean>;
}

const DataContext = createContext<DataContextValue>({
  events: [],
  participants: [],
  expenses: [],
  splits: [],
  loading: false,
  isSyncing: false,
  syncStatus: 'disabled',
  lastSyncedAt: null,
  lastSyncError: null,
  syncRetryAt: null,
  hasPendingChanges: false,
  syncNow: async () => {},
  addEvent: async () => {},
  updateEvent: async () => {},
  deleteEvent: async () => {},
  importSharedEvent: async () => { throw new Error('Not implemented'); },
  createShareLink: async () => { throw new Error('Not implemented'); },
  getMyShareCodes: async () => ({}),
  stopSharingEvent: async () => { throw new Error('Not implemented'); },
  refreshShareLink: async () => { throw new Error('Not implemented'); },
  addParticipant: async () => {},
  addParticipantToEvent: async () => {},
  addExistingParticipantToEvent: async () => {},
  getEventParticipants: async () => [],
  getFriends: async () => [],
  getFriendsByUser: async () => [],
  getParticipantByUserId: async () => null,
  getUserPreference: async () => null,
  setUserPreference: async () => {},
  incrementParticipantUsage: async () => {},
  updateParticipantType: async () => {},
  updateParticipant: async () => {},
  deleteParticipant: async () => {},
  getUserProfile: async () => null,
  getUserByCredential: async () => null,
  createUser: async () => {},
  updateUserProfile: async () => {},
  updateUserPassword: async () => {},
  verifyUserPassword: async () => false,
  updateUserNotifications: async () => {},
  updateUserPrivacy: async () => {},
  addExpense: async () => {},
  updateExpense: async () => {},
  deleteExpense: async () => {},
  getExpensesByEvent: async () => [],
  getSplitsByEvent: async () => [],
  getActivitiesByEvent: async () => [],
  addActivity: async () => {},
  updateActivity: async () => {},
  deleteActivity: async () => {},
  setActivityAssignees: async () => {},
  getActivityTemplates: async () => [],
  addActivityTemplate: async () => {},
  updateActivityTemplate: async () => {},
  deleteActivityTemplate: async () => {},
  createPayment: async () => {},
  notifyPaymentReceived: async () => {},
  updatePayment: async () => {},
  getPaymentsByEvent: async () => [],
  addSecondaryParticipant: async () => '',
  removeSecondaryParticipant: async () => {},
  removeParticipantFromEvent: async () => {},
  refreshData: async () => {},
  clearAllData: async () => {},
  resetDatabase: async () => {},
  nukeDatabase: async () => {},
  exportData: async () => '',
  importData: async () => false
});

export interface PaymentNotice {
  eventId: string;
  fromParticipantId: string;
  toParticipantId: string;
  amount: number;
  receiptImage?: string | null;
}

export function DataProvider({ children }: { children: ReactNode }) {
  const { user, isOnlineUser } = useAuth();
  const { t } = useLanguage();
  const [events, setEvents] = useState<Event[]>([]);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [splits, setSplits] = useState<Split[]>([]);
  const [loading, setLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('disabled');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [lastSyncError, setLastSyncError] = useState<string | null>(null);
  const hasSyncedRef = useRef(false);

  // ID que debe usarse para sincronizar con Supabase.
  // - Usuario Google OAuth: user.id ya ES el auth.uid() de Supabase.
  // - Usuario local vinculado: el auth.uid() está en supabaseUserId.
  // La RLS exige que creator_id = auth.uid(), por lo que siempre usamos este id.
  const syncUserId = user?.supabaseUserId || user?.id;

  useEffect(() => {
    initializeData();
  }, []);

  const initializeData = useCallback(async () => {
    setLoading(true);
    try {
      console.log('ðŸ”„ DataContext: Initializing database service...');
      await databaseService.init();
      console.log('âœ… DataContext: Database service initialized');
      
      // Load initial data
      console.log('ðŸ“¥ DataContext: Loading initial data...');
      const [eventsData, participantsData, expensesData, splitsData] = await Promise.all([
        databaseService.getEvents(),
        databaseService.getParticipants(),
        databaseService.getExpenses(),
        databaseService.getSplits().catch((error) => {
          console.error('âŒ Error loading initial splits, using empty array:', error);
          return [];
        })
      ]);
      
      console.log(`âœ… DataContext: Loaded ${eventsData.length} events, ${participantsData.length} participants, ${expensesData.length} expenses, ${splitsData.length} splits`);
      
      setEvents(eventsData);
      setParticipants(participantsData);
      setExpenses(expensesData);
      setSplits(splitsData);
      console.log('âœ… DataContext initialized with SQLite');
    } catch (error) {
      console.error('âŒ Error initializing DataContext:', error);
      // Set empty data on error to prevent crashes
      setEvents([]);
      setParticipants([]);
      setExpenses([]);
    }
    setLoading(false);
  }, []);

  const refreshData = useCallback(async () => {
    try {
      const [eventsData, participantsData, expensesData, splitsData] = await Promise.all([
        databaseService.getEvents(),
        databaseService.getParticipants(),
        databaseService.getExpenses(),
        databaseService.getSplits().catch((error) => {
          console.error('âŒ Error loading splits, using empty array:', error);
          return [];
        })
      ]);
      
      setEvents(eventsData);
      setParticipants(participantsData);
      setExpenses(expensesData);
      setSplits(splitsData);
      
      console.log(`ðŸ“Š Data refreshed: ${eventsData.length} events, ${participantsData.length} participants, ${expensesData.length} expenses, ${splitsData.length} splits`);
    } catch (error) {
      console.error('âŒ Error refreshing data:', error);
    }
  }, []);

  // ─── Coordinador de sincronización ─────────────────────────────────────────
  // Antes cada escritura lanzaba su propio push completo (17 puntos de llamada, sin
  // debounce) y los pushes se solapaban, sobre todo en web donde se sube todo. Ahora:
  //  • una sola sincronización a la vez (si llega otra, se encola y corre al terminar);
  //  • los pushes tras escrituras se agrupan (debounce);
  //  • todo camino (inicial, manual, segundo plano, Realtime, primer plano) informa el
  //    MOTIVO del fallo y, si falla, se reintenta solo con espera creciente.
  const RETRY_DELAYS_MS = [10_000, 30_000, 60_000, 120_000];
  type SyncMode = 'full' | 'push' | 'pull';
  const syncRunningRef = useRef(false);
  const queuedModeRef = useRef<SyncMode | null>(null);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryAttemptRef = useRef(0);
  const pushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [syncRetryAt, setSyncRetryAt] = useState<number | null>(null);

  // Cambios locales sin confirmar en la nube. writeSeqRef cuenta las escrituras: si durante
  // una sync entra una escritura nueva, al terminar NO se limpia la marca (queda un push en cola).
  // Se persiste para que, tras cerrar la app con cambios sin enviar, el indicador lo siga mostrando.
  const PENDING_KEY = '@splitsmart/pending_push';
  const writeSeqRef = useRef(0);
  const pendingRef = useRef(false);
  const [hasPendingChanges, setHasPendingChanges] = useState(false);
  const setPending = (value: boolean) => {
    pendingRef.current = value;
    setHasPendingChanges(value);
    AsyncStorage.setItem(PENDING_KEY, value ? '1' : '0').catch(() => {});
  };
  useEffect(() => {
    AsyncStorage.getItem(PENDING_KEY)
      .then(v => { if (v === '1') { pendingRef.current = true; setHasPendingChanges(true); } })
      .catch(() => {});
  }, []);

  const mergeModes = (a: SyncMode | null, b: SyncMode): SyncMode =>
    !a ? b : a === b ? a : 'full';

  const clearRetry = () => {
    if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    retryTimerRef.current = null;
    setSyncRetryAt(null);
  };

  const runSyncRef = useRef<(mode: SyncMode) => Promise<void>>(async () => {});

  // "Amigo" propio del usuario online. Se crea recién tras una sync completa exitosa: así, en un
  // dispositivo nuevo ya se descargó el que existe en la nube y no se crea un duplicado.
  // Usa un id determinista (ver utils/selfParticipant) para que varios dispositivos converjan.
  const selfEnsuredForRef = useRef<string | null>(null);
  const ensureSelfParticipantRef = useRef<() => Promise<void>>(async () => {});
  ensureSelfParticipantRef.current = async () => {
    if (!user?.id || !syncUserId || selfEnsuredForRef.current === user.id) return;
    selfEnsuredForRef.current = user.id;
    try {
      const existing = await linkSelfParticipant(databaseService as any, {
        id: user.id,
        email: user.email,
        supabaseUserId: syncUserId,
      });
      if (existing) return;
      const nowIso = new Date().toISOString();
      await databaseService.createParticipant({
        id: selfParticipantId(syncUserId),
        name: user.name || 'Yo',
        email: user.email || undefined,
        avatar: user.avatar || undefined,
        isActive: true,
        participantType: 'friend',
        userId: user.id,
        createdByUserId: user.id,
        isPublic: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      } as any);
      await refreshData();
      backgroundPushRef.current();
    } catch (e) {
      selfEnsuredForRef.current = null; // reintentar en la próxima sync
      console.warn('⚠️ No se pudo crear el amigo propio del usuario:', (e as any)?.message || e);
    }
  };
  const backgroundPushRef = useRef<() => void>(() => {});

  const runSync = useCallback(async (mode: SyncMode): Promise<void> => {
    if (!isOnlineUser || !syncUserId || !syncService.isEnabled) return;
    if (syncRunningRef.current) {
      queuedModeRef.current = mergeModes(queuedModeRef.current, mode);
      return;
    }
    syncRunningRef.current = true;
    setIsSyncing(true);
    setSyncStatus('syncing');
    const writeSeqAtStart = writeSeqRef.current;
    let failure: ReturnType<typeof describeSyncError> | null = null;
    try {
      const result = mode === 'push' ? await syncService.push(syncUserId)
        : mode === 'pull' ? await syncService.pull(syncUserId)
        : await syncService.syncAll(syncUserId);
      console.log(`Sync (${mode}) completado:`, result.pushed, 'subidos,', result.pulled, 'descargados');
      if (result.pulled > 0 || (mode === 'full' && result.pushed > 0)) {
        await refreshData();
      }
      if (result.success) {
        if (mode !== 'pull' && writeSeqRef.current === writeSeqAtStart) setPending(false);
        if (mode === 'full') ensureSelfParticipantRef.current();
        retryAttemptRef.current = 0;
        clearRetry();
        setLastSyncError(null);
        setSyncStatus('synced');
        setLastSyncedAt(new Date().toISOString());
      } else {
        failure = describeSyncError(result.error || 'Error desconocido de sincronización');
      }
    } catch (err) {
      failure = describeSyncError(err);
    } finally {
      syncRunningRef.current = false;
      setIsSyncing(false);
    }

    if (failure) {
      console.warn('Sync fallido:', failure.raw);
      setLastSyncError(failure.message);
      setSyncStatus(failure.isNetwork ? 'offline' : 'error');
      // Reintento automático con espera creciente (10 s, 30 s, 1 min, 2 min)
      const attempt = retryAttemptRef.current;
      if (attempt < RETRY_DELAYS_MS.length) {
        const delay = RETRY_DELAYS_MS[attempt];
        retryAttemptRef.current = attempt + 1;
        if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
        setSyncRetryAt(Date.now() + delay);
        retryTimerRef.current = setTimeout(() => {
          retryTimerRef.current = null;
          setSyncRetryAt(null);
          runSyncRef.current('full');
        }, delay);
      } else {
        setSyncRetryAt(null);
      }
    }

    const queued = queuedModeRef.current;
    if (queued) {
      queuedModeRef.current = null;
      await runSyncRef.current(queued);
    }
  }, [isOnlineUser, syncUserId, refreshData]); // eslint-disable-line react-hooks/exhaustive-deps

  runSyncRef.current = runSync;

  // --- Sync: disparo automatico al login con Google/Supabase ---
  useEffect(() => {
    // Ajustar estado base según disponibilidad de sync
    if (!isOnlineUser || !syncService.isEnabled) {
      setSyncStatus('disabled');
      clearRetry();
      retryAttemptRef.current = 0;
    } else if (syncStatus === 'disabled') {
      setSyncStatus('synced');
    }

    if (isOnlineUser && syncUserId && syncService.isEnabled && !hasSyncedRef.current) {
      hasSyncedRef.current = true;
      console.log('Iniciando sync automatico para usuario (auth id):', syncUserId);
      runSyncRef.current('full');
    } else if (!user) {
      hasSyncedRef.current = false;
    }
  }, [syncUserId, isOnlineUser]); // eslint-disable-line react-hooks/exhaustive-deps

  // Limpieza de timers al desmontar
  useEffect(() => () => {
    if (pushTimerRef.current) clearTimeout(pushTimerRef.current);
    if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
  }, []);

  // Push en background despues de cada escritura (solo usuarios online).
  // Se agrupa: varias escrituras seguidas generan UN solo push.
  const backgroundPush = useCallback(() => {
    if (!isOnlineUser || !syncUserId || !syncService.isEnabled) return;
    writeSeqRef.current += 1;
    if (!pendingRef.current) setPending(true);
    if (pushTimerRef.current) clearTimeout(pushTimerRef.current);
    pushTimerRef.current = setTimeout(() => {
      pushTimerRef.current = null;
      runSyncRef.current('push');
    }, 800);
  }, [isOnlineUser, syncUserId]);

  backgroundPushRef.current = backgroundPush;

  // Sync manual completo (para exponer en contexto y UI). También cancela la espera de reintento.
  const syncNow = useCallback(async (): Promise<void> => {
    clearRetry();
    retryAttemptRef.current = 0;
    await runSyncRef.current('full');
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ─── Supabase Realtime: recibir cambios de otros dispositivos en vivo ───────
  useEffect(() => {
    if (!isOnlineUser || !syncUserId || !syncService.isEnabled) return;

    // Debounce: esperar 1.5s desde el último cambio antes de hacer pull
    const debounceRef = { timer: null as ReturnType<typeof setTimeout> | null };

    const schedulePull = () => {
      if (debounceRef.timer) clearTimeout(debounceRef.timer);
      debounceRef.timer = setTimeout(() => {
        console.log('☁️ Realtime: cambio detectado en la nube, sincronizando...');
        runSyncRef.current('pull');
      }, 1500);
    };

    const channel = supabase
      .channel(`splitsmart-user-${syncUserId}`)
      // Eventos creados/modificados/borrados por el usuario
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'events',
        filter: `creator_id=eq.${syncUserId}`,
      }, schedulePull)
      // Gastos de eventos del usuario (no se puede filtrar por creator_id aquí,
      // pero Supabase RLS garantiza que solo llegan cambios accesibles)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'expenses',
      }, schedulePull)
      // Liquidaciones
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'settlements',
      }, schedulePull)
      // Amigos del usuario
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'participants',
        filter: `created_by_user_id=eq.${syncUserId}`,
      }, schedulePull)
      // Membresías (alta/baja de participantes en un evento), splits y actividades:
      // sin estas, quitar un participante o un reparto desde otro dispositivo no avisaba.
      .on('postgres_changes', { event: '*', schema: 'public', table: 'event_participants' }, schedulePull)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'splits' }, schedulePull)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'activities' }, schedulePull)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'activity_participants' }, schedulePull)
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          console.log('✅ Realtime: suscripción activa para usuario', syncUserId);
          setSyncStatus((prev) => (prev === 'offline' || prev === 'error' ? 'synced' : prev));
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.warn('⚠️ Realtime: error en el canal, se reintentará automáticamente');
          setSyncStatus('offline');
        }
      });

    return () => {
      if (debounceRef.timer) clearTimeout(debounceRef.timer);
      supabase.removeChannel(channel);
      console.log('🔌 Realtime: canal cerrado');
    };
  }, [user?.id, isOnlineUser, refreshData]); // eslint-disable-line react-hooks/exhaustive-deps

  // ─── AppState: sync al volver al primer plano ──────────────────────────────
  useEffect(() => {
    if (!isOnlineUser || !user?.id || !syncUserId || !syncService.isEnabled) return;

    const MIN_INTERVAL_MS = 30_000; // Mínimo 30 segundos entre syncs por AppState
    const lastSyncRef = { time: Date.now() };

    const handleAppStateChange = (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        const now = Date.now();
        if (now - lastSyncRef.time > MIN_INTERVAL_MS) {
          lastSyncRef.time = now;
          console.log('📲 App en primer plano → sincronizando con Supabase...');
          retryAttemptRef.current = 0;
          runSyncRef.current('full');
        }
      }
    };

    const subscription = AppState.addEventListener('change', handleAppStateChange);
    return () => subscription.remove();
  }, [syncUserId, isOnlineUser, refreshData]); // eslint-disable-line react-hooks/exhaustive-deps

  // ─── Actualizaciones remotas: chequeo periódico y al volver a la pestaña ─────
  // Realtime es el camino rápido, pero puede perder eventos (red caída, pestaña dormida).
  // Red de seguridad: cada 60 s (app/pestaña visible) y al volver a la pestaña web se trae lo
  // nuevo con un pull; si hay cambios locales sin enviar se hace una sync completa.
  useEffect(() => {
    if (!isOnlineUser || !syncUserId || !syncService.isEnabled) return;
    const POLL_MS = 60_000;
    const MIN_FOCUS_GAP_MS = 20_000;
    let lastAuto = Date.now();

    const isVisible = (): boolean => {
      if (Platform.OS === 'web') {
        return typeof document === 'undefined' || document.visibilityState === 'visible';
      }
      return AppState.currentState === 'active';
    };
    const auto = (reason: string) => {
      if (!isVisible()) return;
      lastAuto = Date.now();
      console.log(`⏱️ Auto-sync (${reason})`);
      runSyncRef.current(pendingRef.current ? 'full' : 'pull');
    };

    const timer = setInterval(() => auto('periódico'), POLL_MS);
    const onVisible = () => {
      if (isVisible() && Date.now() - lastAuto > MIN_FOCUS_GAP_MS) auto('volvió a la pestaña');
    };
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisible);
      window.addEventListener('focus', onVisible);
    }
    return () => {
      clearInterval(timer);
      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisible);
        window.removeEventListener('focus', onVisible);
      }
    };
  }, [syncUserId, isOnlineUser]); // eslint-disable-line react-hooks/exhaustive-deps

  // ─── Web: al volver la conexión, sincronizar sin esperar al próximo reintento ──
  useEffect(() => {
    if (Platform.OS !== 'web' || !isOnlineUser || !syncUserId || !syncService.isEnabled) return;
    if (typeof window === 'undefined' || !window.addEventListener) return;
    const onOnline = () => {
      console.log('🌐 Conexión recuperada → sincronizando...');
      clearRetry();
      retryAttemptRef.current = 0;
      runSyncRef.current('full');
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [syncUserId, isOnlineUser]); // eslint-disable-line react-hooks/exhaustive-deps

  // Event methods
  const addEvent = useCallback(async (eventData: Partial<Event>) => {
    try {
      const newEvent: Omit<Event, 'totalAmount'> = {
        id: eventData.id || generateId(),
        name: eventData.name || '',
        description: eventData.description,
        startDate: eventData.startDate || new Date().toISOString(),
        location: eventData.location,
        currency: eventData.currency || 'USD',
        status: eventData.status || 'active',
        type: eventData.type || 'private',
        category: eventData.category,
        creatorId: eventData.creatorId,
        isExpress: eventData.isExpress === true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      await databaseService.createEvent(newEvent);
      await refreshData();
      backgroundPush();
      console.log('âœ… Event added successfully:', newEvent.name);
    } catch (error) {
      console.error('âŒ Error adding event:', error);
      throw error;
    }
  }, [refreshData, backgroundPush]);

  const updateEvent = useCallback(async (id: string, updates: Partial<Event>) => {
    try {
      const updatedData = {
        ...updates,
        updatedAt: new Date().toISOString()
      };
      await databaseService.updateEvent(id, updatedData);
      await refreshData();
      backgroundPush();
      console.log('âœ… Event updated successfully:', id);
    } catch (error) {
      console.error('âŒ Error updating event:', error);
      throw error;
    }
  }, [refreshData, backgroundPush]);

  const deleteEvent = useCallback(async (id: string) => {
    try {
      await databaseService.deleteEvent(id);
      await refreshData();
      // Eliminar también en Supabase si el usuario está online
      if (isOnlineUser && user?.id) {
        supabase.from('events').delete().eq('id', id).then(
          () => {},
          () => {}
        );
      }
      console.log('âœ… Event deleted successfully:', id);
    } catch (error) {
      console.error('âŒ Error deleting event:', error);
      throw error;
    }
  }, [refreshData, isOnlineUser, user?.id]);

  // Participant methods
  const addParticipant = useCallback(async (participant: Participant) => {
    try {
      await databaseService.createParticipant(participant);
      await refreshData();
      backgroundPush();
      console.log('âœ… Participant added successfully:', participant.name);
    } catch (error: any) {
      // If it's a UNIQUE constraint error, the participant already exists
      if (error.message?.includes('UNIQUE constraint failed: participants.id')) {
        console.log('âš ï¸ Participant already exists:', participant.name);
        await refreshData(); // Still refresh to ensure data is up to date
        return;
      }
      console.error('âŒ Error adding participant:', error);
      throw error;
    }
  }, [refreshData, backgroundPush]);

  const addParticipantToEvent = useCallback(async (eventId: string, participant: Participant) => {
    try {
      // First create the participant if it doesn't exist (ignore error if already exists)
      try {
        await databaseService.createParticipant(participant);
      } catch (participantError: any) {
        // If it's a UNIQUE constraint error, the participant already exists, which is fine
        if (!participantError.message?.includes('UNIQUE constraint failed: participants.id')) {
          throw participantError;
        }
        console.log('âš ï¸ Participant already exists, continuing with event association');
      }
      
      // Then create the event-participant relationship
      const eventParticipant: EventParticipant = {
        id: generateId(),
        eventId,
        participantId: participant.id,
        role: 'member',
        balance: 0,
        joinedAt: new Date().toISOString()
      };
      
      try {
        await databaseService.addParticipantToEvent(eventParticipant);
      } catch (relationError: any) {
        // If it's a UNIQUE constraint error for event-participant relationship, ignore it
        if (!relationError.message?.includes('UNIQUE constraint failed: event_participants')) {
          throw relationError;
        }
        console.log('âš ï¸ Participant already associated with event, skipping');
      }

      // Add participant to all existing expenses and recalculate splits
      await databaseService.addParticipantToAllExpenses(eventId, participant.id);
      
      // Clear existing settlements for this event to avoid duplicates
      // Solo eliminar si realmente hay gastos y settlements existentes
      const expenses = await databaseService.getExpensesByEvent(eventId);
      if (expenses.length > 0) {
        const existingSettlements = await databaseService.getSettlementsByEvent(eventId);
        if (existingSettlements.length > 0) {
          console.log('ðŸ”„ Clearing', existingSettlements.length, 'settlements due to new participant with existing expenses');
          await databaseService.deleteSettlementsByEvent(eventId);
        }
        
        // ðŸ”„ RECALCULAR LIQUIDACIONES CON EL NUEVO PARTICIPANTE
        await databaseService.recalculateSettlementsForEvent(eventId);
        console.log('âœ… Settlements recalculated after adding participant');
      }
      
      await refreshData();
      backgroundPush();
      console.log('âœ… Participant added to event successfully:', participant.name);
    } catch (error) {
      console.error('âŒ Error adding participant to event:', error);
      throw error;
    }
  }, [refreshData, backgroundPush]);

  // Function to add existing participant to event (without creating participant)
  const addExistingParticipantToEvent = useCallback(async (eventId: string, participant: Participant) => {
    try {
      // Only create the event-participant relationship (participant already exists)
      const eventParticipant: EventParticipant = {
        id: generateId(),
        eventId,
        participantId: participant.id,
        role: 'member',
        balance: 0,
        joinedAt: new Date().toISOString()
      };
      
      try {
        await databaseService.addParticipantToEvent(eventParticipant);
      } catch (relationError: any) {
        // If it's a UNIQUE constraint error for event-participant relationship, ignore it
        if (!relationError.message?.includes('UNIQUE constraint failed: event_participants')) {
          throw relationError;
        }
        console.log('âš ï¸ Participant already associated with event');
        return; // Don't throw error, just return
      }

      // Add participant to all existing expenses and recalculate splits
      await databaseService.addParticipantToAllExpenses(eventId, participant.id);
      
      // Clear existing settlements for this event to avoid duplicates
      // Solo eliminar si realmente hay gastos y settlements existentes
      const expenses = await databaseService.getExpensesByEvent(eventId);
      if (expenses.length > 0) {
        const existingSettlements = await databaseService.getSettlementsByEvent(eventId);
        if (existingSettlements.length > 0) {
          console.log('ðŸ”„ Clearing', existingSettlements.length, 'existing settlements due to existing participant');
          await databaseService.deleteSettlementsByEvent(eventId);
        }
        
        // ðŸ”„ RECALCULAR LIQUIDACIONES CON EL PARTICIPANTE AGREGADO
        await databaseService.recalculateSettlementsForEvent(eventId);
        console.log('âœ… Settlements recalculated after adding existing participant');
      }
      
      await refreshData();
      backgroundPush();
      console.log('âœ… Existing participant added to event successfully:', participant.name);
    } catch (error) {
      console.error('âŒ Error adding existing participant to event:', error);
      throw error;
    }
  }, [refreshData, backgroundPush]);

  const getEventParticipants = useCallback(async (eventId: string) => {
    try {
      return await databaseService.getEventParticipants(eventId);
    } catch (error) {
      console.error('âŒ Error getting event participants:', error);
      return [];
    }
  }, []);

  const getFriends = useCallback(async () => {
    try {
      return await databaseService.getFriends();
    } catch (error) {
      console.error('âŒ Error getting friends:', error);
      return [];
    }
  }, []);

  const getFriendsByUser = async (userId: string): Promise<Participant[]> => {
    try {
      return await databaseService.getFriendsByUser(userId);
    } catch (error) {
      console.error('Error getFriendsByUser:', error);
      return [];
    }
  };

  const getParticipantByUserId = async (userId: string): Promise<Participant | null> => {
    try {
      return await databaseService.getParticipantByUserId(userId);
    } catch (error) {
      console.error('Error getParticipantByUserId:', error);
      return null;
    }
  };

  const getUserPreference = async (userId: string, key: string): Promise<string | null> => {
    try {
      return await databaseService.getUserPreference(userId, key);
    } catch (error) {
      return null;
    }
  };

  const setUserPreference = async (userId: string, key: string, value: string): Promise<void> => {
    try {
      await databaseService.setUserPreference(userId, key, value);
    } catch (error) {
      console.error('Error setUserPreference:', error);
    }
  };

  const incrementParticipantUsage = async (participantId: string): Promise<void> => {
    try {
      await databaseService.incrementParticipantUsage(participantId);
    } catch (error) {
      console.error('Error incrementParticipantUsage:', error);
    }
  };

  const updateParticipantType = useCallback(async (id: string, type: 'friend' | 'temporary') => {
    try {
      await databaseService.updateParticipantType(id, type);
      await refreshData();
      backgroundPush();
      console.log(`âœ… Participant type updated: ${type}`);
    } catch (error) {
      console.error('âŒ Error updating participant type:', error);
      throw error;
    }
  }, [refreshData, backgroundPush]);

  const updateParticipant = useCallback(async (id: string, updates: Partial<Participant>) => {
    try {
      await databaseService.updateParticipant(id, updates);
      
      // If name was updated, also update settlement names
      if (updates.name) {
        await databaseService.updateSettlementParticipantNames(id, updates.name);
      }
      
      await refreshData();
      backgroundPush();
      console.log(`âœ… Participant updated successfully`);
    } catch (error) {
      console.error('âŒ Error updating participant:', error);
      throw error;
    }
  }, [refreshData, backgroundPush]);

  const deleteParticipant = useCallback(async (id: string) => {
    try {
      await databaseService.deleteParticipant(id);
      await refreshData();
      backgroundPush();
      console.log(`âœ… Participant deleted successfully`);
    } catch (error) {
      console.error('âŒ Error deleting participant:', error);
      throw error;
    }
  }, [refreshData, backgroundPush]);

  // User Profile methods
  const getUserProfile = useCallback(async (userId: string) => {
    try {
      return await databaseService.getUserProfile(userId);
    } catch (error) {
      console.error('âŒ Error getting user profile:', error);
      return null;
    }
  }, []);

  const getUserByCredential = useCallback(async (credential: string) => {
    try {
      return await databaseService.getUserByCredential(credential);
    } catch (error) {
      console.error('âŒ Error getting user by credential:', error);
      return null;
    }
  }, []);

  const createUser = useCallback(async (user: any) => {
    try {
      await databaseService.createUser(user);
      console.log('âœ… User created successfully');
    } catch (error) {
      console.error('âŒ Error creating user:', error);
      throw error;
    }
  }, []);

  const updateUserProfile = useCallback(async (userId: string, updates: any) => {
    try {
      await databaseService.updateUserProfile(userId, updates);
      await refreshData();
      backgroundPush();
      console.log('âœ… User profile updated successfully');
    } catch (error) {
      console.error('âŒ Error updating user profile:', error);
      throw error;
    }
  }, [refreshData, backgroundPush]);

  const verifyUserPassword = useCallback(async (userId: string, password: string): Promise<boolean> => {
    try {
      return await databaseService.verifyUserPassword(userId, password);
    } catch (error) {
      console.error('âŒ Error verifying user password:', error);
      return false;
    }
  }, []);

  const updateUserPassword = useCallback(async (userId: string, newPassword: string) => {
    try {
      await databaseService.updateUserPassword(userId, newPassword);
      console.log('âœ… User password updated successfully');
    } catch (error) {
      console.error('âŒ Error updating user password:', error);
      throw error;
    }
  }, []);

  const updateUserNotifications = useCallback(async (userId: string, notifications: any) => {
    try {
      await databaseService.updateUserNotifications(userId, notifications);
      console.log('âœ… User notifications updated successfully');
    } catch (error) {
      console.error('âŒ Error updating user notifications:', error);
      throw error;
    }
  }, []);

  const updateUserPrivacy = useCallback(async (userId: string, privacy: any) => {
    try {
      await databaseService.updateUserPrivacy(userId, privacy);
      console.log('âœ… User privacy settings updated successfully');
    } catch (error) {
      console.error('âŒ Error updating user privacy:', error);
      throw error;
    }
  }, []);

  // Expense methods
  const addExpense = useCallback(async (expense: Expense, splits?: Split[]) => {
    try {
      // Crear expense SIN recalculaciÃ³n automÃ¡tica (la haremos manualmente despuÃ©s)
      await databaseService.createExpenseWithoutRecalculation(expense);
      console.log('âœ… Expense added successfully:', expense.description);
      
      // Add splits if provided
      if (splits && splits.length > 0) {
        for (const split of splits) {
          await databaseService.createSplit(split);
        }
        console.log(`âœ… ${splits.length} splits added for expense ${expense.id}`);
        
        // ðŸ”„ RECALCULAR LIQUIDACIONES DESPUÃ‰S DE CREAR TODOS LOS SPLITS
        await databaseService.recalculateSettlementsForEvent(expense.eventId);
        console.log('âœ… Settlements recalculated after creating splits');
      }
      
      // Refresh data to update UI
      await refreshData();
      backgroundPush();
    } catch (error) {
      console.error('âŒ Error adding expense:', error);
      throw error;
    }
  }, [refreshData, backgroundPush]);

  const getExpensesByEvent = useCallback(async (eventId: string) => {
    try {
      return await databaseService.getExpensesByEvent(eventId);
    } catch (error) {
      console.error('âŒ Error getting expenses by event:', error);
      return [];
    }
  }, []);

  const getSplitsByEvent = useCallback(async (eventId: string) => {
    try {
      return await databaseService.getSplitsByEvent(eventId);
    } catch (error) {
      console.error('âŒ Error getting splits by event:', error);
      return [];
    }
  }, []);

  // Activity methods (Organización)
  const getActivitiesByEvent = useCallback(async (eventId: string) => {
    try {
      return await databaseService.getActivitiesByEvent(eventId);
    } catch (error) {
      console.error('❌ Error getting activities by event:', error);
      return [];
    }
  }, []);

  const addActivity = useCallback(async (activity: Activity) => {
    try {
      await databaseService.createActivity(activity);
      backgroundPush();
    } catch (error) {
      console.error('❌ Error creating activity:', error);
      throw error;
    }
  }, [backgroundPush]);

  const updateActivity = useCallback(async (activityId: string, updates: Partial<Activity>) => {
    try {
      await databaseService.updateActivity(activityId, updates);
      backgroundPush();
    } catch (error) {
      console.error('❌ Error updating activity:', error);
      throw error;
    }
  }, [backgroundPush]);

  const deleteActivity = useCallback(async (activityId: string) => {
    try {
      await databaseService.deleteActivity(activityId);
      backgroundPush();
    } catch (error) {
      console.error('❌ Error deleting activity:', error);
      throw error;
    }
  }, [backgroundPush]);

  const setActivityAssignees = useCallback(async (activityId: string, participantIds: string[]) => {
    try {
      await databaseService.setActivityParticipants(activityId, participantIds);
      backgroundPush();
    } catch (error) {
      console.error('❌ Error setting activity assignees:', error);
      throw error;
    }
  }, [backgroundPush]);

  const getActivityTemplates = useCallback(async (userId: string) => {
    try {
      // Con cuentas vinculadas, las bajadas de la nube pueden quedar bajo el id de Supabase
      const ids = [...new Set([userId, user?.supabaseUserId].filter(Boolean) as string[])];
      const lists = await Promise.all(ids.map(id => databaseService.getActivityTemplates(id)));
      return [...new Map(lists.flat().map(t => [t.id, t])).values()]
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    } catch (error) {
      console.error('❌ Error getting activity templates:', error);
      return [];
    }
  }, [user?.supabaseUserId]);

  const addActivityTemplate = useCallback(async (template: ActivityTemplate) => {
    try {
      await databaseService.createActivityTemplate(template);
      backgroundPush();
    } catch (error) {
      console.error('❌ Error creating activity template:', error);
      throw error;
    }
  }, [backgroundPush]);

  const updateActivityTemplate = useCallback(async (templateId: string, updates: Partial<ActivityTemplate>) => {
    try {
      await databaseService.updateActivityTemplate(templateId, updates);
      backgroundPush();
    } catch (error) {
      console.error('❌ Error updating activity template:', error);
      throw error;
    }
  }, [backgroundPush]);

  const deleteActivityTemplate = useCallback(async (templateId: string) => {
    try {
      await databaseService.deleteActivityTemplate(templateId);
      backgroundPush();
    } catch (error) {
      console.error('❌ Error deleting activity template:', error);
      throw error;
    }
  }, [backgroundPush]);

  // Payment methods
  const createPayment = useCallback(async (payment: Payment) => {
    try {
      await databaseService.createPayment(payment);
      console.log('âœ… Payment created successfully');
    } catch (error) {
      console.error('âŒ Error creating payment:', error);
      throw error;
    }
  }, []);

  /** Avisa por WhatsApp a quien cobra, si el check del perfil está activo y tiene teléfono */
  const notifyPaymentReceived = useCallback(async (notice: PaymentNotice) => {
    try {
      const profile = await databaseService.getUserProfile(user?.id || 'demo-user');
      if (profile?.notifications_payment_received !== 1) return;

      const recipient = await databaseService.getParticipantById(notice.toParticipantId);
      if (!recipient?.phone) return;
      // Si cobra quien está usando la app, no se manda un aviso a sí mismo
      if (isCurrentUser(recipient, user?.id || 'demo-user', profile)) return;
      const payer = await databaseService.getParticipantById(notice.fromParticipantId);
      const event = await databaseService.getEventById(notice.eventId);
      if (!payer || !event) return;

      await notificationService.notifyPaymentReceived({
        payerName: payer.name,
        amount: notice.amount,
        eventName: event.name,
        recipientPhone: recipient.phone,
        receiptImage: notice.receiptImage ?? undefined,
        t,
      });
    } catch (error) {
      // El pago ya quedó guardado: el aviso no puede hacerlo fallar
      console.warn('Payment notification failed:', error);
    }
  }, [t, user]);

  const updatePayment = useCallback(async (paymentId: string, updates: Partial<Payment>) => {
    try {
      await databaseService.updatePayment(paymentId, updates);
      console.log('âœ… Payment updated successfully');
    } catch (error) {
      console.error('âŒ Error updating payment:', error);
      throw error;
    }
  }, []);

  const getPaymentsByEvent = useCallback(async (eventId: string) => {
    try {
      return await databaseService.getPaymentsByEvent(eventId);
    } catch (error) {
      console.error('âŒ Error getting payments by event:', error);
      return [];
    }
  }, []);

  // Utility methods
  const clearAllData = useCallback(async (includeVersions?: boolean) => {
    try {
      await databaseService.clearAllData(includeVersions);
      setEvents([]);
      setParticipants([]);
      setExpenses([]);
      console.log('âœ… All data cleared successfully');
    } catch (error) {
      console.error('âŒ Error clearing data:', error);
      throw error;
    }
  }, []);

  const resetDatabase = useCallback(async () => {
    try {
      await databaseService.resetDatabase();
      setEvents([]);
      setParticipants([]);
      setExpenses([]);
      console.log('âœ… Database reset successfully');
    } catch (error) {
      console.error('âŒ Error resetting database:', error);
      throw error;
    }
  }, []);

  const nukeDatabase = useCallback(async () => {
    try {
      await databaseService.nukeDatabase();
      setEvents([]);
      setParticipants([]);
      setExpenses([]);
      console.log('âœ… Database nuked successfully');
    } catch (error) {
      console.error('âŒ Error nuking database:', error);
      throw error;
    }
  }, []);

  const exportData = useCallback(async () => {
    try {
      const exportedData = await databaseService.exportData();
      console.log('âœ… Data exported successfully');
      return exportedData;
    } catch (error) {
      console.error('âŒ Export error:', error);
      throw error;
    }
  }, []);

  const importData = useCallback(async (importDataPayload: any): Promise<boolean> => {
    try {
      console.log('ðŸ“¥ Starting data import to database...');
      
      const data = importDataPayload.data || {};
      
      // Import in the correct order due to foreign key constraints
      // 1. Users first (set skip_password = 1 for imported users)
      if (data.users && data.users.length > 0) {
        console.log(`ðŸ“¥ Importing ${data.users.length} users...`);
        for (const user of data.users) {
          try {
            // Prepare required fields with safe defaults
            const userData = {
              id: user.id,
              name: user.name || 'Usuario Importado',
              email: user.email,
              username: user.username || user.email || `user_${user.id}`, // Username is required and unique
              password: '', // Empty password for imported users (they use skip_password=1)
              phone: user.phone || null,
              alias_cbu: user.alias_cbu || null,
              avatar: null, // avatar set to null for import
              preferred_currency: user.preferred_currency || 'ARS',
              auto_logout: user.auto_logout || 'never',
              skip_password: 1, // Always set to 1 for imported users
              notifications_expense_added: user.notifications_expense_added !== undefined ? (user.notifications_expense_added ? 1 : 0) : 1,
              notifications_payment_received: user.notifications_payment_received !== undefined ? (user.notifications_payment_received ? 1 : 0) : 0,
              notifications_event_updated: user.notifications_event_updated !== undefined ? (user.notifications_event_updated ? 1 : 0) : 0,
              notifications_weekly_report: user.notifications_weekly_report !== undefined ? (user.notifications_weekly_report ? 1 : 0) : 0,
              privacy_share_email: user.privacy_share_email !== undefined ? (user.privacy_share_email ? 1 : 0) : 0,
              privacy_share_phone: user.privacy_share_phone !== undefined ? (user.privacy_share_phone ? 1 : 0) : 0,
              privacy_allow_invitations: user.privacy_allow_invitations !== undefined ? (user.privacy_allow_invitations ? 1 : 0) : 1,
              privacy_share_event: user.privacy_share_event !== undefined ? (user.privacy_share_event ? 1 : 0) : 1,
              created_at: user.created_at || new Date().toISOString(),
              updated_at: user.updated_at || new Date().toISOString()
            };
            
            console.log(`ðŸ“¥ Importing user: ${userData.username} (${userData.email})`);
            
            // First, check if username already exists and make it unique if needed
            let finalUsername = userData.username;
            let counter = 1;
            while (true) {
              try {
                const existingUser = await (databaseService as any).db.getFirstAsync(
                  'SELECT id FROM users WHERE username = ? AND id != ?',
                  [finalUsername, userData.id]
                );
                if (!existingUser) break;
                finalUsername = `${userData.username}_${counter}`;
                counter++;
              } catch (checkError: any) {
                break; // If check fails, proceed with original username
              }
            }
            userData.username = finalUsername;
            
            // Insert user with all required and optional fields
            await (databaseService as any).db.runAsync(
              `INSERT OR REPLACE INTO users (
                id, name, email, username, password, phone, alias_cbu, avatar,
                preferred_currency, auto_logout, skip_password,
                notifications_expense_added, notifications_payment_received, 
                notifications_event_updated, notifications_weekly_report,
                privacy_share_email, privacy_share_phone, privacy_allow_invitations, privacy_share_event,
                created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                userData.id, userData.name, userData.email, userData.username, userData.password,
                userData.phone, userData.alias_cbu, userData.avatar,
                userData.preferred_currency, userData.auto_logout, userData.skip_password,
                userData.notifications_expense_added, userData.notifications_payment_received,
                userData.notifications_event_updated, userData.notifications_weekly_report,
                userData.privacy_share_email, userData.privacy_share_phone, userData.privacy_allow_invitations, userData.privacy_share_event,
                userData.created_at, userData.updated_at
              ]
            );
            
            console.log(`âœ… User imported: ${userData.username}`);
            
            // Import user notifications and privacy settings with separate updates
            const updates = [];
            if (user.notifications_payment_received !== undefined) {
              updates.push({
                field: 'notifications_payment_received',
                value: user.notifications_payment_received
              });
            }
            if (user.privacy_share_event !== undefined) {
              updates.push({
                field: 'privacy_share_event', 
                value: user.privacy_share_event
              });
            }
            
            // Execute updates
            for (const update of updates) {
              try {
                await (databaseService as any).db.runAsync(
                  `UPDATE users SET ${update.field} = ? WHERE id = ?`,
                  [update.value, user.id]
                );
              } catch (updateError: any) {
                console.warn(`âš ï¸ Could not update ${update.field} for user ${user.id}:`, updateError);
              }
            }
            
          } catch (userError: any) {
            console.error(`âŒ Error importing user ${user.id} (${user.email}):`, userError);
            console.error('âŒ User data:', user);
            throw new Error(`Failed to import user ${user.email}: ${userError.message}`);
          }
        }
      }
      
      // 2. Events
      if (data.events && data.events.length > 0) {
        console.log(`ðŸ“¥ Importing ${data.events.length} events...`);
        for (const event of data.events) {
          try {
            const eventData = {
              id: event.id,
              name: event.name || 'Evento Importado',
              description: event.description || '',
              start_date: event.startDate || event.start_date || new Date().toISOString(),
              location: event.location || '',
              currency: event.currency || 'ARS',
              total_amount: event.totalAmount || event.total_amount || 0,
              status: event.status || 'active',
              type: event.type || 'public',
              category: event.category || 'evento',
              creator_id: event.creatorId || event.creator_id || event.created_by || '',
              closed_at: event.closedAt || event.closed_at || null,
              completed_at: event.completedAt || event.completed_at || null,
              is_locked: event.isLocked !== undefined ? (event.isLocked ? 1 : 0) : (event.is_locked !== undefined ? (event.is_locked ? 1 : 0) : 0),
              created_at: event.createdAt || event.created_at || new Date().toISOString(),
              updated_at: event.updatedAt || event.updated_at || new Date().toISOString()
            };
            
            await (databaseService as any).db.runAsync(
              `INSERT OR REPLACE INTO events (
                id, name, description, start_date, location, currency, 
                total_amount, status, type, category, creator_id, 
                closed_at, completed_at, is_locked, created_at, updated_at,
                is_express, is_shared, shared_role, share_id, closing_comment
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                eventData.id, eventData.name, eventData.description, eventData.start_date,
                eventData.location, eventData.currency, eventData.total_amount, eventData.status,
                eventData.type, eventData.category, eventData.creator_id, eventData.closed_at,
                eventData.completed_at, eventData.is_locked, eventData.created_at, eventData.updated_at,
                event.isExpress || event.is_express ? 1 : 0,
                event.isShared || event.is_shared ? 1 : 0,
                event.sharedRole || event.shared_role || null,
                event.shareId || event.share_id || null,
                event.closingComment || event.closing_comment || null
              ]
            );
          } catch (eventError: any) {
            console.error(`âŒ Error importing event ${event.id}:`, eventError);
            throw new Error(`Failed to import event ${event.name || event.id}: ${eventError.message}`);
          }
        }
      }
      
      // Los vínculos con usuarios solo se restauran si el usuario viene en el archivo (clave foránea)
      const importedUserIds = new Set((data.users || []).map((u: any) => u.id));
      const userRef = (id: any) => (importedUserIds.has(id) ? id : null);

      // 3. Participants
      if (data.participants && data.participants.length > 0) {
        console.log(`ðŸ“¥ Importing ${data.participants.length} participants...`);
        for (const participant of data.participants) {
          try {
            const participantData = {
              id: participant.id,
              name: participant.name || 'Participante Importado',
              email: participant.email || '',
              phone: participant.phone || null,
              alias_cbu: participant.alias_cbu || null,
              avatar: null, // avatar set to null
              is_active: participant.isActive !== undefined ? (participant.isActive ? 1 : 0) : 1,
              participant_type: participant.participantType || participant.participant_type || 'temporary',
              created_at: participant.createdAt || participant.created_at || new Date().toISOString(),
              updated_at: participant.updatedAt || participant.updated_at || new Date().toISOString()
            };
            
            await (databaseService as any).db.runAsync(
              `INSERT OR REPLACE INTO participants (
                id, name, email, phone, alias_cbu, avatar, is_active, participant_type, created_at, updated_at,
                user_id, created_by_user_id, is_public, times_used, last_used_at, nickname
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                participantData.id, participantData.name, participantData.email, participantData.phone,
                participantData.alias_cbu, participantData.avatar, participantData.is_active, participantData.participant_type, 
                participantData.created_at, participantData.updated_at,
                userRef(participant.userId || participant.user_id),
                userRef(participant.createdByUserId || participant.created_by_user_id),
                participant.isPublic || participant.is_public ? 1 : 0,
                participant.timesUsed || participant.times_used || 0,
                participant.lastUsedAt || participant.last_used_at || null,
                participant.nickname || null
              ]
            );
          } catch (participantError: any) {
            console.error(`âŒ Error importing participant ${participant.id}:`, participantError);
            throw new Error(`Failed to import participant ${participant.name || participant.id}: ${participantError.message}`);
          }
        }
      }
      
      // 4. Event Participants
      if (data.event_participants && data.event_participants.length > 0) {
        console.log(`ðŸ“¥ Importing ${data.event_participants.length} event participants...`);
        for (const ep of data.event_participants) {
          try {
            const epData = {
              id: ep.id,
              event_id: ep.eventId || ep.event_id,
              participant_id: ep.participantId || ep.participant_id,
              role: ep.role || 'member',
              balance: ep.balance || 0,
              joined_at: ep.joinedAt || ep.joined_at || new Date().toISOString()
            };

            await (databaseService as any).db.runAsync(
              `INSERT OR REPLACE INTO event_participants (
                id, event_id, participant_id, role, balance, joined_at, parent_participant_id
              ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
              [epData.id, epData.event_id, epData.participant_id, epData.role, epData.balance, epData.joined_at,
                ep.parentParticipantId || ep.parent_participant_id || null]
            );
          } catch (epError: any) {
            console.error(`âŒ Error importing event participant ${ep.id}:`, epError);
            throw new Error(`Failed to import event participant ${ep.id}: ${epError.message}`);
          }
        }
      }
      
      // 5. Expenses
      if (data.expenses && data.expenses.length > 0) {
        console.log(`ðŸ“¥ Importing ${data.expenses.length} expenses...`);
        for (const expense of data.expenses) {
          try {
            const expenseData = {
              id: expense.id,
              event_id: expense.eventId || expense.event_id,
              description: expense.description || 'Gasto Importado',
              amount: expense.amount || 0,
              currency: expense.currency || 'ARS',
              date: expense.date || new Date().toISOString(),
              category: expense.category || null,
              payer_id: expense.payerId || expense.payer_id || expense.paid_by,
              receipt_image: null, // receipt_image set to null
              is_active: expense.isActive !== undefined ? (expense.isActive ? 1 : 0) : (expense.is_active !== undefined ? expense.is_active : 1),
              created_at: expense.createdAt || expense.created_at || new Date().toISOString(),
              updated_at: expense.updatedAt || expense.updated_at || new Date().toISOString()
            };
            
            await (databaseService as any).db.runAsync(
              `INSERT OR REPLACE INTO expenses (
                id, event_id, description, amount, currency, date, category, payer_id, 
                receipt_image, is_active, created_at, updated_at, original_amount, conversion_rate
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                expenseData.id, expenseData.event_id, expenseData.description, expenseData.amount,
                expenseData.currency, expenseData.date, expenseData.category, expenseData.payer_id, 
                expenseData.receipt_image, expenseData.is_active, expenseData.created_at, expenseData.updated_at,
                expense.originalAmount ?? expense.original_amount ?? null,
                expense.conversionRate ?? expense.conversion_rate ?? 1
              ]
            );

            for (const payer of expense.payers || []) {
              await (databaseService as any).db.runAsync(
                `INSERT OR REPLACE INTO expense_payers (id, expense_id, participant_id, amount, created_at, updated_at)
                 VALUES (?, ?, ?, ?, ?, ?)`,
                [generateId(), expenseData.id, payer.participantId, payer.amount, expenseData.created_at, expenseData.updated_at]
              );
            }
          } catch (expenseError: any) {
            console.error(`âŒ Error importing expense ${expense.id}:`, expenseError);
            throw new Error(`Failed to import expense ${expense.description || expense.id}: ${expenseError.message}`);
          }
        }
      }
      
      // 6. Splits
      if (data.splits && data.splits.length > 0) {
        console.log(`ðŸ“¥ Importing ${data.splits.length} splits...`);
        for (const split of data.splits) {
          try {
            const splitData = {
              id: split.id,
              expense_id: split.expenseId || split.expense_id,
              participant_id: split.participantId || split.participant_id,
              amount: split.amount || 0,
              percentage: split.percentage || null,
              type: split.type || 'equal',
              is_paid: split.is_paid !== undefined ? split.is_paid : 0,
              created_at: split.createdAt || split.created_at || new Date().toISOString(),
              updated_at: split.updatedAt || split.updated_at || new Date().toISOString()
            };
            
            await (databaseService as any).db.runAsync(
              `INSERT OR REPLACE INTO splits (
                id, expense_id, participant_id, amount, percentage, type, is_paid, created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                splitData.id, splitData.expense_id, splitData.participant_id, 
                splitData.amount, splitData.percentage, splitData.type, splitData.is_paid,
                splitData.created_at, splitData.updated_at
              ]
            );
          } catch (splitError: any) {
            console.error(`âŒ Error importing split ${split.id}:`, splitError);
            throw new Error(`Failed to import split ${split.id}: ${splitError.message}`);
          }
        }
      }
      
      // 7. Settlements (nueva tabla unificada)
      if (data.settlements && data.settlements.length > 0) {
        console.log(`ðŸ“¥ Importing ${data.settlements.length} settlements...`);
        for (const settlement of data.settlements) {
          try {
            const settlementData = {
              id: settlement.id,
              event_id: settlement.event_id || settlement.eventId,
              from_participant_id: settlement.from_participant_id || settlement.from_id || settlement.fromParticipantId,
              from_participant_name: settlement.from_participant_name || settlement.from_name || settlement.fromParticipantName || 'Participante',
              to_participant_id: settlement.to_participant_id || settlement.to_id || settlement.toParticipantId,
              to_participant_name: settlement.to_participant_name || settlement.to_name || settlement.toParticipantName || 'Participante',
              amount: settlement.amount || 0,
              is_paid: settlement.is_paid !== undefined ? (settlement.is_paid ? 1 : 0) : (settlement.isPaid ? 1 : 0),
              paid_at: settlement.paid_at || settlement.paidAt || null,
              event_status: settlement.event_status || 'active',
              notes: settlement.notes || null,
              created_at: settlement.created_at || settlement.createdAt || new Date().toISOString(),
              updated_at: settlement.updated_at || settlement.updatedAt || new Date().toISOString()
            };

            await (databaseService as any).db.runAsync(
              `INSERT OR REPLACE INTO settlements (
                id, event_id, from_participant_id, from_participant_name, to_participant_id, to_participant_name,
                amount, is_paid, paid_at, event_status, notes, created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                settlementData.id, settlementData.event_id,
                settlementData.from_participant_id, settlementData.from_participant_name,
                settlementData.to_participant_id, settlementData.to_participant_name,
                settlementData.amount, settlementData.is_paid, settlementData.paid_at,
                settlementData.event_status, settlementData.notes,
                settlementData.created_at, settlementData.updated_at
              ]
            );
          } catch (settlementError: any) {
            console.error(`âŒ Error importing settlement ${settlement.id}:`, settlementError);
            throw new Error(`Failed to import settlement ${settlement.id}: ${settlementError.message}`);
          }
        }
      }

      // 8. Handle legacy payments format by converting to settlements
      if (data.payments && data.payments.length > 0 && (!data.settlements || data.settlements.length === 0)) {
        console.log(`ðŸ“¥ Converting ${data.payments.length} legacy payments to settlements...`);
        for (const payment of data.payments) {
          try {
            const settlementData = {
              id: payment.id,
              event_id: payment.eventId || payment.event_id,
              from_participant_id: payment.fromParticipantId || payment.from_participant_id,
              from_participant_name: 'Manual Payment',
              to_participant_id: payment.toParticipantId || payment.to_participant_id,
              to_participant_name: 'Manual Payment',
              amount: payment.amount || 0,
              is_paid: payment.isConfirmed ? 1 : 0,
              paid_at: payment.isConfirmed ? (payment.date || new Date().toISOString()) : null,
              event_status: 'active',
              notes: null,
              created_at: payment.createdAt || payment.created_at || new Date().toISOString(),
              updated_at: payment.updatedAt || payment.updated_at || new Date().toISOString()
            };

            await (databaseService as any).db.runAsync(
              `INSERT OR REPLACE INTO settlements (
                id, event_id, from_participant_id, from_participant_name, to_participant_id, to_participant_name,
                amount, is_paid, paid_at, event_status, notes, created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                settlementData.id, settlementData.event_id,
                settlementData.from_participant_id, settlementData.from_participant_name,
                settlementData.to_participant_id, settlementData.to_participant_name,
                settlementData.amount, settlementData.is_paid, settlementData.paid_at,
                settlementData.event_status, settlementData.notes,
                settlementData.created_at, settlementData.updated_at
              ]
            );
          } catch (paymentError: any) {
            console.error(`âŒ Error converting payment ${payment.id}:`, paymentError);
            throw new Error(`Failed to convert payment ${payment.id}: ${paymentError.message}`);
          }
        }
      }
      
      // 9. Import consolidations (consolidation_assignments)
      if (data.consolidations && data.consolidations.length > 0) {
        console.log(`ðŸ“¥ Importing ${data.consolidations.length} consolidations...`);
        for (const consolidation of data.consolidations) {
          try {
            const consolidationData = {
              id: consolidation.id,
              event_id: consolidation.eventId || consolidation.event_id,
              payer_id: consolidation.payerId || consolidation.payer_id,
              payer_name: consolidation.payerName || consolidation.payer_name || 'Unknown Payer',
              debtor_id: consolidation.debtorId || consolidation.debtor_id,
              debtor_name: consolidation.debtorName || consolidation.debtor_name || 'Unknown Debtor',
              created_at: consolidation.createdAt || consolidation.created_at || new Date().toISOString(),
              updated_at: consolidation.updatedAt || consolidation.updated_at || new Date().toISOString()
            };

            console.log(`ðŸ“¥ Importing consolidation: ${consolidationData.payer_name} -> ${consolidationData.debtor_name}`);

            await (databaseService as any).db.runAsync(
              `INSERT OR REPLACE INTO consolidation_assignments (
                event_id, payer_id, payer_name, debtor_id, debtor_name,
                created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
              [
                consolidationData.event_id, consolidationData.payer_id, consolidationData.payer_name,
                consolidationData.debtor_id, consolidationData.debtor_name,
                consolidationData.created_at, consolidationData.updated_at
              ]
            );

            console.log(`âœ… Consolidation imported: ${consolidationData.payer_name} -> ${consolidationData.debtor_name}`);
          } catch (consolidationError: any) {
            console.error(`âŒ Error importing consolidation ${consolidation.id}:`, consolidationError);
            throw new Error(`Failed to import consolidation ${consolidation.id}: ${consolidationError.message}`);
          }
        }
      }
      
      console.log('âœ… All data imported successfully');
      
      // Refresh data after import
      await refreshData();
      
      return true;
    } catch (error) {
      console.error('âŒ Import error:', error);
      throw error;
    }
  }, [refreshData]);

  const updateExpense = useCallback(async (expenseId: string, expense: Partial<Expense>, splits?: Split[]) => {
    try {
      await databaseService.updateExpense(expenseId, expense, splits);
      await refreshData();
      backgroundPush();
      console.log('âœ… Expense updated successfully');
    } catch (error) {
      console.error('âŒ Error updating expense:', error);
      throw error;
    }
  }, [refreshData, backgroundPush]);

  const deleteExpense = useCallback(async (expenseId: string) => {
    try {
      await databaseService.deleteExpense(expenseId);
      await refreshData();
      backgroundPush();
      // Eliminar en Supabase si el usuario esta online
      if (isOnlineUser && user?.id) { supabase.from('expenses').delete().eq('id', expenseId).then(() => {}, () => {}); }
      console.log('âœ… Expense deleted successfully');
    } catch (error) {
      console.error('âŒ Error deleting expense:', error);
      throw error;
    }
  }, [refreshData, backgroundPush, isOnlineUser, user?.id]);

  const removeParticipantFromEvent = useCallback(async (eventId: string, participantId: string) => {
    try {
      await databaseService.removeParticipantFromEvent(eventId, participantId);
      
      // Clear existing settlements for this event to avoid orphaned settlements
      // Solo si hay gastos y settlements existentes
      const expenses = await databaseService.getExpensesByEvent(eventId);
      if (expenses.length > 0) {
        const existingSettlements = await databaseService.getSettlementsByEvent(eventId);
        if (existingSettlements.length > 0) {
          console.log('ðŸ”„ Clearing', existingSettlements.length, 'existing settlements due to participant removal');
          await databaseService.deleteSettlementsByEvent(eventId);
        }
        
        // ðŸ”„ RECALCULAR LIQUIDACIONES DESPUÃ‰S DE REMOVER PARTICIPANTE
        await databaseService.recalculateSettlementsForEvent(eventId);
        console.log('âœ… Settlements recalculated after removing participant');
      }
      
      await refreshData();
      backgroundPush();
      console.log('âœ… Participant removed successfully');
    } catch (error) {
      console.error('âŒ Error removing participant:', error);
      throw error;
    }
  }, [refreshData, backgroundPush]);

  const addSecondaryParticipant = useCallback(async (eventId: string, primaryParticipantId: string, name: string): Promise<string> => {
    try {
      const secondaryId = await databaseService.addSecondaryParticipant(eventId, primaryParticipantId, name);
      await databaseService.recalculateSettlementsForEvent(eventId);
      await refreshData();
      backgroundPush();
      console.log('âœ… Secondary participant added:', name);
      return secondaryId;
    } catch (error) {
      console.error('âŒ Error adding secondary participant:', error);
      throw error;
    }
  }, [refreshData, backgroundPush]);

  const removeSecondaryParticipant = useCallback(async (eventId: string, secondaryParticipantId: string): Promise<void> => {
    try {
      await databaseService.removeSecondaryParticipant(eventId, secondaryParticipantId);
      await databaseService.recalculateSettlementsForEvent(eventId);
      await refreshData();
      backgroundPush();
      console.log('âœ… Secondary participant removed');
    } catch (error) {
      console.error('âŒ Error removing secondary participant:', error);
      throw error;
    }
  }, [refreshData, backgroundPush]);

  const importSharedEvent = useCallback(async (payload: any, role: 'editor' | 'viewer', shareId?: string, ownerName?: string, ownerId?: string, onProgress?: ImportProgressFn): Promise<Event> => {
    const newEvent = await databaseService.importSharedEvent(payload, role, shareId, ownerName, ownerId, onProgress);
    // Registrar al usuario como colaborador en la nube (solo shares con shareId).
    // Esto habilita las políticas RLS: editor → puede escribir gastos; viewer → solo lee.
    if (shareId) {
      onProgress?.('collaborator', 'running');
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const uid = session?.user?.id;
        if (!uid) {
          onProgress?.('collaborator', 'error', 'NO_SESSION');
          console.error('❌ importSharedEvent: sesión no disponible, no se pudo registrar colaborador', {
            shareId, eventId: newEvent.id, role
          });
        } else {
        const SharedEventService = (await import('../services/SharedEventService')).default;
        await SharedEventService.registerCollaborator(newEvent.id, uid, role, shareId);
        console.log('✅ Colaborador registrado en event_collaborators:', { eventId: newEvent.id, uid, role, shareId });
        onProgress?.('collaborator', 'ok');
        }
      } catch (e) {
        onProgress?.('collaborator', 'error', (e as any)?.message || String(e));
        // No bloquear el import si el registro de colaborador falla (p.ej. offline).
        // Pero loguear con ERROR para que sea visible: esto explica por qué las ediciones no propagan.
        console.error('❌ importSharedEvent → registerCollaborator falló (ediciones no propagarán hasta que se registre):', {
          eventId: newEvent.id,
          role,
          shareId,
          error: (e as any)?.message || String(e)
        });
      }
    }
    onProgress?.('sync', 'running');
    try {
      await refreshData();
      // Subir el evento importado a Supabase para que sea accesible desde otros dispositivos
      backgroundPush();
      onProgress?.('sync', 'ok');
    } catch (e) {
      onProgress?.('sync', 'error', (e as any)?.message || String(e));
      throw e;
    }
    // Verificación de integridad del evento recién importado (informativa, no bloquea).
    onProgress?.('verify', 'running');
    try {
      const { IntegrityService } = await import('../services/integrity/IntegrityService');
      const { summarizeReport } = await import('../services/integrity/checkIntegrity');
      const report = await IntegrityService.check(databaseService as any, newEvent.id);
      // Solo los ERRORES marcan el paso en rojo; los avisos se muestran pero el paso queda OK.
      if (report.issues.length === 0) onProgress?.('verify', 'ok');
      else onProgress?.('verify', report.errors > 0 ? 'error' : 'ok', summarizeReport(report, 6), report);
    } catch (e) {
      onProgress?.('verify', 'error', (e as any)?.message || String(e));
    }
    return newEvent;
  }, [refreshData, backgroundPush]);

  /** Arma el snapshot COMPLETO del evento (todo lo que ve el dueño). */
  const buildShareSnapshot = useCallback(async (eventId: string, role: 'editor' | 'viewer') => {
    const [ev, participants, expenses, splits, extras] = await Promise.all([
      databaseService.getEventById(eventId),
      databaseService.getEventParticipants(eventId),
      databaseService.getExpensesByEvent(eventId),
      databaseService.getSplitsByEvent(eventId),
      (databaseService as any).getEventShareExtras ? (databaseService as any).getEventShareExtras(eventId) : Promise.resolve({}),
    ]);
    if (!ev) throw new Error('Event not found');
    const exExtra = new Map<string, any>((extras.expenseExtras || []).map((r: any) => [r.id, r]));
    return {
      v: 2,
      role,
      e: { id: ev.id, n: ev.name, d: ev.description || '', s: ev.startDate, l: ev.location || '', c: ev.currency, cat: ev.category || 'evento' },
      p: participants.map(p => ({ id: p.id, n: p.name, pp: (p as any).parentParticipantId || undefined })),
      ex: expenses.map(e => {
        const x = exExtra.get(e.id);
        return { id: e.id, d: e.description, a: e.amount, dt: e.date, c: e.currency, cat: e.category || '', pid: e.payerId, pn: e.payerName || '',
          oa: x?.original_amount ?? undefined, cr: x?.conversion_rate ?? undefined,
          rc: ReceiptStorageService.cloudRefFor('expense', { id: e.id, event_id: eventId, receipt_image: x?.receipt_image ?? (e as any).receiptImage }) };
      }),
      sp: splits.map(s => ({ id: s.id, eid: s.expenseId, pid: s.participantId, a: s.amount, t: s.type || 'equal' })),
      epy: (extras.expensePayers || []).map((r: any) => ({ id: r.id, eid: r.expense_id, pid: r.participant_id, a: r.amount })),
      st: (extras.settlements || []).map((r: any) => ({ id: r.id, fp: r.from_participant_id, fn: r.from_participant_name, tp: r.to_participant_id, tn: r.to_participant_name,
        a: r.amount, ip: r.is_paid ? 1 : 0, pa: r.paid_at || undefined, es: r.event_status, n: r.notes || undefined,
        rc: ReceiptStorageService.cloudRefFor('settlement', { id: r.id, event_id: eventId, receipt_image: r.receipt_image }) })),
      ca: (extras.consolidations || []).map((r: any) => ({ p: r.payer_id, pn: r.payer_name, d: r.debtor_id, dn: r.debtor_name })),
      ac: (extras.activities || []).map((r: any) => ({ id: r.id, t: r.title, d: r.description || undefined, ic: r.icon || undefined, pos: r.position ?? 0, cb: r.created_by_user_id || undefined })),
      ap: (extras.activityParticipants || []).map((r: any) => ({ id: r.id, aid: r.activity_id, pid: r.participant_id })),
    };
  }, []);

  /**
   * Exige que el evento esté 100% sincronizado en la nube antes de compartirlo.
   * Sin esto, el invitado no podría registrarse como colaborador (FK a events)
   * ni recibir todos los datos. Sube lo pendiente y verifica; si no se logra, aborta.
   */
  const ensureEventSyncedForShare = useCallback(async (eventId: string) => {
    // Error con código para que la UI lo muestre traducido (detail: NO_SYNC | PENDING:<n> | NOT_IN_CLOUD | texto técnico).
    const notSynced = (detail?: string) => {
      const err: any = new Error(`EVENT_NOT_SYNCED${detail ? `: ${detail}` : ''}`);
      err.code = 'EVENT_NOT_SYNCED';
      err.detail = detail;
      return err;
    };
    const dbs: any = databaseService;
    const countPending = async () => (dbs.countPendingSyncForEvent ? await dbs.countPendingSyncForEvent(eventId) : 0);

    // 1) Sincronización FORZADA (siempre, haya o no pendientes aparentes).
    if (!syncUserId || !syncService.isEnabled) throw notSynced('NO_SYNC');
    const result = await syncService.push(syncUserId);
    if (!result.success) throw notSynced(result.error);
    // 2) Verificar que no quede nada pendiente localmente. En web no sirve: el push sube
    // todo (no solo lo pendiente) y nunca quita la marca, así que alcanza con que haya salido bien.
    const left = Platform.OS === 'web' ? 0 : await countPending();
    if (left > 0) throw notSynced(`PENDING:${left}`);
    // 3) Verificar que el evento realmente está en la nube.
    const { data, error } = await supabase.from('events').select('id').eq('id', eventId).maybeSingle();
    if (error) throw notSynced(error.message);
    if (!data) throw notSynced('NOT_IN_CLOUD');
  }, [syncUserId]);

  const getMyShareCodes = useCallback(async (): Promise<Record<string, EventShareCodes>> => {
    const SharedEventService = (await import('../services/SharedEventService')).default;
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user?.id) return {};
    return groupShareCodes(await SharedEventService.getMyShareCodes(session.user.id));
  }, []);

  const stopSharingEvent = useCallback(async (eventId: string, roles: ('editor' | 'viewer')[]): Promise<void> => {
    const SharedEventService = (await import('../services/SharedEventService')).default;
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user?.id) throw new Error('REQUIRES_ONLINE');
    await SharedEventService.stopSharing(eventId, session.user.id, roles);
  }, []);

  const createShareLink = useCallback(async (eventId: string, role: 'editor' | 'viewer'): Promise<{ shareId: string; shortCode: string }> => {
    const SharedEventService = (await import('../services/SharedEventService')).default;
    // Obtener el owner_id desde la sesión REAL de Supabase para garantizar que
    // auth.uid() = owner_id (requisito de la política RLS shared_events_insert).
    const { data: { session } } = await supabase.auth.getSession();
    const ownerId = session?.user?.id;
    if (!ownerId) throw new Error('REQUIRES_ONLINE');
    // Regla: no se puede compartir un evento que no esté sincronizado.
    await ensureEventSyncedForShare(eventId);
    const snapshot = await buildShareSnapshot(eventId, role);
    // Si ya hay un código vigente con ese permiso se reutiliza, con los datos actualizados
    const existing = (await getMyShareCodes())[eventId]?.[role];
    if (existing) {
      await SharedEventService.refreshShare(existing.shareId, snapshot as any);
      await databaseService.saveEventShare(existing.shareId, eventId, 'sent', role);
      return { shareId: existing.shareId, shortCode: existing.shortCode };
    }
    const { shareId, shortCode } = await SharedEventService.createShare(snapshot as any, ownerId, user?.name || 'SplitSmart');
    // Guardar registro local
    await databaseService.saveEventShare(shareId, eventId, 'sent', role);
    return { shareId, shortCode };
  }, [user, ensureEventSyncedForShare, buildShareSnapshot, getMyShareCodes]);

  const refreshShareLink = useCallback(async (shareId: string, eventId: string, role: 'editor' | 'viewer'): Promise<void> => {
    const SharedEventService = (await import('../services/SharedEventService')).default;
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user?.id) throw new Error('REQUIRES_ONLINE');
    await ensureEventSyncedForShare(eventId);
    const snapshot = await buildShareSnapshot(eventId, role);
    await SharedEventService.refreshShare(shareId, snapshot as any);
    // Actualizar synced_at local
    await databaseService.saveEventShare(shareId, eventId, 'sent', role);
  }, [user, ensureEventSyncedForShare, buildShareSnapshot]);

  return (
    <DataContext.Provider value={{
      getMyShareCodes,
      stopSharingEvent,
      events,
      participants,
      expenses,
      splits,
      loading,
      addEvent,
      updateEvent,
      deleteEvent,
      addParticipant,
      addParticipantToEvent,
      addExistingParticipantToEvent,
      getEventParticipants,
      getFriends,
      getFriendsByUser,
      getParticipantByUserId,
      getUserPreference,
      setUserPreference,
      incrementParticipantUsage,
      updateParticipantType,
      updateParticipant,
      deleteParticipant,
      getUserProfile,
      getUserByCredential,
      createUser,
      updateUserProfile,
      updateUserPassword,
      verifyUserPassword,
      updateUserNotifications,
      updateUserPrivacy,
      addExpense,
      updateExpense,
      deleteExpense,
      getExpensesByEvent,
      getSplitsByEvent,
      getActivitiesByEvent,
      addActivity,
      updateActivity,
      deleteActivity,
      setActivityAssignees,
      getActivityTemplates,
      addActivityTemplate,
      updateActivityTemplate,
      deleteActivityTemplate,
      createPayment,
      notifyPaymentReceived,
      updatePayment,
      getPaymentsByEvent,
      removeParticipantFromEvent,
      addSecondaryParticipant,
      removeSecondaryParticipant,
      refreshData,
      isSyncing,
      syncStatus,
      lastSyncedAt,
      lastSyncError,
      syncRetryAt,
      hasPendingChanges,
      syncNow,
      clearAllData,
      resetDatabase,
      nukeDatabase,
      exportData,
      importData,
      importSharedEvent,
      createShareLink,
      refreshShareLink,
    }}>
      {children}
    </DataContext.Provider>
  );
}

export const useData = () => useContext(DataContext);
