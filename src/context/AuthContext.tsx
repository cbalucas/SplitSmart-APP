import React, { createContext, useContext, useState, ReactNode, useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as LocalAuthentication from 'expo-local-authentication';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { User } from '../types';
import { DEMO_USER, DEMO_USER_ID, DEMO_CREDENTIALS } from '../constants/demoUser';
import { databaseService } from '../services/DatabaseFactory';
import { supabase } from '../services/supabase';
import { isNativeGoogleSignInAvailable, nativeGoogleSignIn, nativeGoogleSignOut, silentGoogleSignIn } from '../services/googleSignIn';
import { showAlert } from '../services/alertService';
import { useLanguage } from './LanguageContext';
import { getLockRemainingSeconds, registerFailedAttempt, clearFailedAttempts } from '../utils/loginThrottle';

// Necesario para completar el flujo OAuth en iOS/Android
WebBrowser.maybeCompleteAuthSession();

/** Cuenta local que se ofrece para vincular con el Google que acaba de ingresar. */
export interface LinkableLocalUser {
  id: string;
  name: string;
  username: string;
  /** false = la cuenta no tiene contraseña (no hay nada que pedir). */
  hasPassword: boolean;
}
export interface PendingGoogleLink {
  email: string;
  candidates: LinkableLocalUser[];
}
export type GoogleLinkResult = 'ok' | 'bad_password' | 'locked' | 'error';

interface AuthContextValue {
  user: User | null;
  isAuthenticated: boolean;
  login: (credential: string, password: string) => Promise<boolean>;
  /** Segundos que faltan para poder reintentar el login de esa credencial (0 = sin bloqueo). */
  getLoginLockSeconds: (credential: string) => Promise<number>;
  logout: () => void;
  loading: boolean;
  isInitializing: boolean;
  initializeAuth: () => Promise<void>;
  refreshUser: () => Promise<void>;
  autoLoginIfEnabled: () => Promise<User | null>;
  toggleAutoLogin: (enabled: boolean) => Promise<void>;
  toggleChatMode: (enabled: boolean) => Promise<void>;
  loginWithBiometric: (userId?: string) => Promise<boolean>;
  toggleBiometric: (enabled: boolean) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  /** Elimina la cuenta en la nube (datos + login). Lanza error si falla. No toca los datos locales. */
  deleteCloudAccount: () => Promise<void>;
  isOnlineUser: boolean;
  /** Distinto de null cuando entró un Google sin cuenta local equivalente y hay cuentas locales para vincular. */
  pendingGoogleLink: PendingGoogleLink | null;
  /** Vincula el Google pendiente con la cuenta local elegida (pide su contraseña si tiene). */
  confirmGoogleLink: (localUserId: string, password: string) => Promise<GoogleLinkResult>;
  /** No vincular: se crea una cuenta nueva para este Google. */
  skipGoogleLink: () => Promise<void>;
  /** Cancelar el ingreso con Google (cierra la sesión de Google). */
  cancelGoogleLink: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  isAuthenticated: false,
  login: async () => false,
  getLoginLockSeconds: async () => 0,
  logout: () => {},
  loading: false,
  isInitializing: true,
  initializeAuth: async () => {},
  refreshUser: async () => {},
  autoLoginIfEnabled: async () => null,
  toggleAutoLogin: async () => {},
  toggleChatMode: async () => {},
  loginWithBiometric: async (_userId?: string) => false,
  toggleBiometric: async () => {},
  loginWithGoogle: async () => {},
  deleteCloudAccount: async () => {},
  isOnlineUser: false,
  pendingGoogleLink: null,
  confirmGoogleLink: async () => 'error',
  skipGoogleLink: async () => {},
  cancelGoogleLink: async () => {},
});

/** Valor guardado → opción válida; cualquier cosa desconocida o vacía equivale a "nunca". */
const parseAutoLogout = (value: unknown): User['autoLogout'] =>
  value === '5min' || value === '15min' || value === '30min' ? value : 'never';

export function AuthProvider({ children }: { children: ReactNode }) {
  const { t } = useLanguage();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(false);
  const [isInitializing, setIsInitializing] = useState(true);
  const [isOnlineUser, setIsOnlineUser] = useState(false);
  const [pendingGoogleLink, setPendingGoogleLink] = useState<PendingGoogleLink | null>(null);
  const pendingSupaRef = useRef<any>(null);

  // Mapea datos de BD local a objeto User
  const _mapDbUserToUser = (dbUser: any, supabaseBased = false): User => ({
    id: dbUser.id,
    name: dbUser.name,
    username: dbUser.username,
    email: dbUser.email,
    avatar: dbUser.avatar,
    skipPassword: supabaseBased ? true : dbUser.skip_password === 1,
    autoLogin: dbUser.auto_login === 1,
    chatModeAdvanced: dbUser.chat_mode_advanced === 1,
    biometricEnabled: dbUser.biometric_enabled === 1,
    autoLogout: parseAutoLogout(dbUser.auto_logout),
    createdAt: dbUser.created_at,
    updatedAt: dbUser.updated_at,
    supabaseUserId: dbUser.supabase_user_id || undefined,
  });

  // Inicializar usuario demo en BD si no existe
  const initializeAuth = async () => {
    setIsInitializing(true);
    try {
      // Asegurar que la base de datos esté completamente inicializada
      await databaseService.init();
      
      // Wait a bit to ensure database is fully ready after potential nuke
      await new Promise(resolve => setTimeout(resolve, 100));
      
      const existingUser = await databaseService.getUserByCredential(DEMO_CREDENTIALS.username);
      
      if (!existingUser) {
        // Crear usuario demo en BD
        await databaseService.createUser({
          id: DEMO_USER.id,
          username: DEMO_CREDENTIALS.username,
          email: DEMO_CREDENTIALS.email,
          password: DEMO_CREDENTIALS.password,
          name: DEMO_USER.name,
          skipPassword: true,
          autoLogin: true,
        });
        console.log('✅ Demo user created in database with skipPassword and autoLogin enabled');
      } else {
        console.log('📋 Demo user exists. skip_password:', existingUser.skip_password, 'auto_login:', existingUser.auto_login);
        
        // Verificar si necesita actualización SOLO de skip_password 
        // NO forzar auto_login - respetar configuración del usuario
        const needsSkipPasswordUpdate = existingUser.skip_password !== 1;
        
        if (needsSkipPasswordUpdate) {
          console.log('🔧 Updating Demo user skip_password...');
          try {
            await databaseService.updateUserProfile(existingUser.id, { skipPassword: true });
            console.log('✅ Demo user skipPassword enabled');
          } catch (updateError) {
            console.error('❌ Error updating demo user skip_password:', updateError);
            // Continue anyway, don't block the initialization
          }
        } else {
          console.log('✅ Demo user already has skipPassword enabled');
        }
      }
    } catch (error) {
      console.error('❌ Error initializing auth:', error);
      // Don't rethrow - let the app continue with basic functionality
    }

    // Restaurar sesión Supabase existente (si el usuario ya había hecho login online)
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user && session.user.app_metadata?.provider !== 'google') {
        // Solo las cuentas de Google usan la nube; cualquier otra sesión residual se descarta.
        await supabase.auth.signOut().catch(() => {});
      } else if (session?.user?.email) {
        console.log('\ud83d\udd11 Supabase session found for:', session.user.email);
        let localUser = await databaseService.getUserByCredential(session.user.email);
        if (!localUser) {
          // Crear usuario local desde datos de Supabase
          await databaseService.createUser({
            id: session.user.id,
            username: session.user.user_metadata?.username || session.user.email.split('@')[0],
            email: session.user.email,
            password: '',
            name: session.user.user_metadata?.name || session.user.email.split('@')[0],
            skipPassword: true,
          });
          localUser = await databaseService.getUserById(session.user.id);
        }
        if (localUser) {
          setUser(_mapDbUserToUser(localUser, true));
          setIsOnlineUser(true);
          console.log('\u2705 Supabase session restored for:', localUser.username);
        }
      }
    } catch (sessionError) {
      console.warn('⚠️ Could not restore Supabase session:', sessionError);
    } finally {
      setIsInitializing(false);
    }
  };

  useEffect(() => {
    initializeAuth();
  }, []);

  // v2.0.1: la opción "Cierre automático" empieza a funcionar. Para que nadie quede con un valor
  // viejo que nunca se aplicaba, se reinicia UNA sola vez a "Nunca" por usuario en este dispositivo.
  useEffect(() => {
    if (!user?.id) return;
    const userId = user.id;
    const currentValue = user.autoLogout;
    (async () => {
      const flagKey = `@splitsmart/auto_logout_reset_v201_${userId}`;
      try {
        if (await AsyncStorage.getItem(flagKey)) return;
        if (currentValue && currentValue !== 'never') {
          await databaseService.updateUserProfile(userId, { auto_logout: 'never' });
          const dbUser = await databaseService.getUserProfile(userId);
          if (dbUser) setUser(_mapDbUserToUser(dbUser, isOnlineUser));
        }
        await AsyncStorage.setItem(flagKey, '1');
      } catch (e) {
        console.warn('⚠️ No se pudo reiniciar el cierre automático:', e);
      }
    })();
  }, [user?.id]);

  // ── Login con Google: crear/enlazar el usuario local ─────────────────────
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-/i;

  /** Todas las cuentas locales con su fila completa. */
  const loadLocalUsers = async (): Promise<any[]> => {
    const infos = await databaseService.getAllUsersWithLoginInfo();
    const rows = await Promise.all(infos.map((i: any) => databaseService.getUserById(i.id)));
    return rows.filter(Boolean);
  };

  /**
   * Termina el ingreso con Google. Con linkLocalId se vincula esa cuenta local (se le pone el
   * email de Google y el id de Supabase) y se entra con ella: conserva todos sus datos.
   */
  const finishGoogleSignIn = async (supaUser: any, linkLocalId?: string, updateEmail = true) => {
    const email = supaUser.email!;
    const name =
      supaUser.user_metadata?.full_name ||
      supaUser.user_metadata?.name ||
      email.split('@')[0];
    const rawUsername = (supaUser.user_metadata?.preferred_username || email.split('@')[0])
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '_');
    const avatarUrl =
      supaUser.user_metadata?.avatar_url ||
      supaUser.user_metadata?.picture ||
      undefined;

    await databaseService.init();
    let localUser: any = null;
    if (linkLocalId) {
      if (updateEmail) await databaseService.updateUserProfile(linkLocalId, { email });
      await databaseService.linkUserToSupabase(linkLocalId, supaUser.id);
      localUser = await databaseService.getUserById(linkLocalId);
    } else {
      localUser = await databaseService.getUserByCredential(email);
      if (!localUser) {
        // Evitar colisión de username
        let username = rawUsername;
        const existingUsername = await databaseService.getUserByCredential(username);
        if (existingUsername) username = `${rawUsername}_${Date.now().toString().slice(-4)}`;

        await databaseService.createUser({
          id: supaUser.id,
          username,
          email,
          password: '',
          name,
          skipPassword: true,
        });
        localUser = await databaseService.getUserById(supaUser.id);
      } else if (localUser.id !== supaUser.id && !localUser.supabase_user_id) {
        // Cuenta local con el mismo email: se enlaza para que la sincronización use el id de Supabase.
        try {
          await databaseService.linkUserToSupabase(localUser.id, supaUser.id);
          localUser = await databaseService.getUserById(localUser.id);
        } catch (e) {
          console.warn('⚠️ No se pudo enlazar la cuenta local por email:', (e as any)?.message || e);
        }
      }
    }
    if (localUser) {
      // Usar el avatar de la cuenta de Google si el usuario aún no tiene uno propio
      if (avatarUrl && !localUser.avatar) {
        try {
          await databaseService.updateUserProfile(localUser.id, { avatar: avatarUrl });
          localUser = await databaseService.getUserById(localUser.id);
        } catch (_) {}
      }
      // El "amigo" propio NO se crea aquí: en un dispositivo nuevo la base local aún está
      // vacía y se duplicaría el que ya existe en la nube. DataContext lo crea (si de
      // verdad no existe) después de la primera sincronización.
      try { await databaseService.updateLastLogin(localUser.id); } catch (_) {}
      setUser(_mapDbUserToUser(localUser, true));
      setIsOnlineUser(true);
      console.log('✅ Google OAuth: usuario autenticado como', localUser.username);
    }
  };

  /**
   * Entrada de un Google: si no hay cuenta local equivalente (mismo email / mismo id) y hay
   * cuentas locales para vincular, se consulta al usuario antes de crear una cuenta nueva.
   */
  const processGoogleSignIn = async (supaUser: any) => {
    await databaseService.init();
    const known =
      (await databaseService.getUserByCredential(supaUser.email!)) ||
      (await databaseService.getUserById(supaUser.id));
    if (!known) {
      const all = await loadLocalUsers();
      const alreadyLinked = all.find((u) => u.supabase_user_id === supaUser.id);
      if (alreadyLinked) return finishGoogleSignIn(supaUser, alreadyLinked.id, false);
      const candidates = all.filter(
        (u) => u.id !== DEMO_USER_ID && !u.supabase_user_id && !UUID_RE.test(u.id)
      );
      if (candidates.length > 0) {
        if (pendingSupaRef.current) return; // ya hay una consulta abierta
        pendingSupaRef.current = supaUser;
        setPendingGoogleLink({
          email: supaUser.email!,
          candidates: candidates.map((u) => ({
            id: u.id,
            name: u.name,
            username: u.username,
            hasPassword: !!u.password,
          })),
        });
        return;
      }
    }
    return finishGoogleSignIn(supaUser);
  };

  const clearPendingLink = () => {
    pendingSupaRef.current = null;
    setPendingGoogleLink(null);
  };

  const confirmGoogleLink = async (localUserId: string, password: string): Promise<GoogleLinkResult> => {
    const supaUser = pendingSupaRef.current;
    if (!supaUser) return 'error';
    try {
      const row = await databaseService.getUserById(localUserId);
      if (!row) return 'error';
      if (row.password) {
        if ((await getLockRemainingSeconds(localUserId)) > 0) return 'locked';
        if (!(await databaseService.verifyUserPassword(localUserId, password))) {
          await registerFailedAttempt(localUserId);
          return (await getLockRemainingSeconds(localUserId)) > 0 ? 'locked' : 'bad_password';
        }
        await clearFailedAttempts(localUserId);
      }
      await finishGoogleSignIn(supaUser, localUserId);
      clearPendingLink();
      return 'ok';
    } catch (e) {
      console.error('❌ Error vinculando cuenta local con Google:', e);
      return 'error';
    }
  };

  const skipGoogleLink = async (): Promise<void> => {
    const supaUser = pendingSupaRef.current;
    clearPendingLink();
    if (!supaUser) return;
    try {
      await finishGoogleSignIn(supaUser);
    } catch (e) {
      console.error('❌ Error creando usuario Google:', e);
    }
  };

  const cancelGoogleLink = async (): Promise<void> => {
    clearPendingLink();
    try { await supabase.auth.signOut(); } catch (_) {}
  };

  // Listener para eventos OAuth (Google, etc.)
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === 'SIGNED_IN' && session?.user) {
        // Solo procesar sign-ins de Google (email/password los maneja login())
        const provider = session.user.app_metadata?.provider;
        if (provider !== 'google') return;
        try {
          await processGoogleSignIn(session.user);
        } catch (err) {
          console.error('❌ Error procesando usuario Google OAuth:', err);
        }
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  /**
   * Reingreso local (avatar, usuario o huella) a una cuenta de Google: recupera la sesión en la
   * nube para que vuelva a sincronizar. Si no se puede (sin conexión o canceló), queda el ingreso
   * local y se avisa. No bloquea la entrada: corre después de iniciar sesión.
   */
  const resumeGoogleSession = async (dbUser: any): Promise<void> => {
    // Las cuentas de la nube son las vinculadas o las creadas con Google (id UUID)
    if (dbUser.id === DEMO_USER_ID || (!dbUser.supabase_user_id && !UUID_RE.test(dbUser.id))) return;
    if (Platform.OS === 'web') return;
    const email = String(dbUser.email).toLowerCase();
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user?.email?.toLowerCase() === email) {
        setIsOnlineUser(true);
        return;
      }
      // Primero la cuenta recordada en el teléfono: no muestra nada
      const idToken = await silentGoogleSignIn(email);
      if (idToken) {
        const { error } = await supabase.auth.signInWithIdToken({ provider: 'google', token: idToken });
        if (!error) return;
        console.warn('⚠️ Falló el reingreso silencioso de Google:', error.message);
      }
      // Si no, el mismo camino que "Continuar con Google"
      if (!(await connectGoogle(email))) throw new Error('CANCELLED');
      // onAuthStateChange ('SIGNED_IN') deja al usuario en línea
    } catch (e: any) {
      console.warn('⚠️ No se pudo recuperar la sesión de Google:', e?.message || e);
      showAlert({ type: 'warning', title: t('message.googleNotSynced'), message: t('message.googleNotSyncedDesc') });
    }
  };

  const login = async (credential: string, password: string): Promise<boolean> => {
    setLoading(true);
    
    try {
      console.log('🔐 Login attempt with credential:', credential);

      // Asegurar que la base de datos esté inicializada (importante en web)
      await databaseService.init();

      // Buscar usuario en BD
      const dbUser = await databaseService.getUserByCredential(credential);
      
      if (!dbUser) {
        console.log('❌ User not found in database');
        setLoading(false);
        return false;
      }

      console.log('👤 User found:', dbUser.username, 'skip_password:', dbUser.skip_password);

      // Si tiene skipPassword habilitado, solo validar credencial
      if (dbUser.skip_password === 1) {
        console.log('✅ Login successful with skipPassword');
        
        // Actualizar last_login
        try {
          console.log(`🔄 Updating last_login for user ${dbUser.id}...`);
          await databaseService.updateLastLogin(dbUser.id);
          console.log(`✅ Last_login updated successfully for user ${dbUser.id}`);
        } catch (error) {
          console.error('⚠️ Could not update last_login:', error);
          // No bloquear el login por este error
        }
        
        const authenticatedUser: User = {
          id: dbUser.id,
          name: dbUser.name,
          username: dbUser.username,
          email: dbUser.email,
          avatar: dbUser.avatar,
          skipPassword: true,
          autoLogin: dbUser.auto_login === 1,
          chatModeAdvanced: dbUser.chat_mode_advanced === 1,
          biometricEnabled: dbUser.biometric_enabled === 1,
          autoLogout: parseAutoLogout(dbUser.auto_logout),
          createdAt: dbUser.created_at,
          updatedAt: dbUser.updated_at,
          supabaseUserId: dbUser.supabase_user_id || undefined,
        };
        setUser(authenticatedUser);
        setLoading(false);
        void resumeGoogleSession(dbUser);
        return true;
      }

      // Validación normal con contraseña (con bloqueo temporal tras intentos fallidos)
      if ((await getLockRemainingSeconds(dbUser.id)) > 0) {
        console.log('⏳ Login bloqueado temporalmente por intentos fallidos');
        setLoading(false);
        return false;
      }
      console.log('🔑 Checking password... provided:', !!password);
      if (await databaseService.verifyUserPassword(dbUser.id, password)) {
        await clearFailedAttempts(dbUser.id);
        console.log('✅ Login successful with password');
        
        // Actualizar last_login
        try {
          console.log(`🔄 Updating last_login for user ${dbUser.id}...`);
          await databaseService.updateLastLogin(dbUser.id);
          console.log(`✅ Last_login updated successfully for user ${dbUser.id}`);
        } catch (error) {
          console.error('⚠️ Could not update last_login:', error);
          // No bloquear el login por este error
        }
        
        const authenticatedUser: User = {
          id: dbUser.id,
          name: dbUser.name,
          username: dbUser.username,
          email: dbUser.email,
          avatar: dbUser.avatar,
          skipPassword: dbUser.skip_password === 1,
          autoLogin: dbUser.auto_login === 1,
          chatModeAdvanced: dbUser.chat_mode_advanced === 1,
          biometricEnabled: dbUser.biometric_enabled === 1,
          autoLogout: parseAutoLogout(dbUser.auto_logout),
          createdAt: dbUser.created_at,
          updatedAt: dbUser.updated_at,
          supabaseUserId: dbUser.supabase_user_id || undefined,
        };
        setUser(authenticatedUser);
        setLoading(false);
        void resumeGoogleSession(dbUser);
        return true;
      }

      console.log('❌ Password mismatch');
      await registerFailedAttempt(dbUser.id);
      setLoading(false);
      return false;
    } catch (error) {
      console.error('❌ Error during login:', error);
      setLoading(false);
      return false;
    }
  };

  // El bloqueo se lleva por id de usuario (no por texto tipeado) para que no se evada alternando usuario/email.
  const getLoginLockSeconds = async (credential: string): Promise<number> => {
    try {
      const dbUser = await databaseService.getUserByCredential(credential);
      return dbUser ? await getLockRemainingSeconds(dbUser.id) : 0;
    } catch {
      return 0;
    }
  };

  const deleteCloudAccount = async (): Promise<void> => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return; // cuenta solo local: no hay nada en la nube
    const { data, error } = await supabase.functions.invoke('delete-account', { method: 'POST' });
    if (error || (data && (data as any).error)) {
      throw new Error(error?.message || (data as any)?.detail || 'delete_failed');
    }
    await nativeGoogleSignOut().catch(() => {}); // cuenta eliminada: no se la recuerda
  };

  const logout = () => {
    console.log('🚪 Logging out');
    if (user && user.autoLogin) {
      console.log('\ud83d\udd12 Auto-login disabled due to manual logout');
      databaseService.toggleAutoLogin(user.id, false).catch(error =>
        console.error('Error disabling auto-login:', error)
      );
    }
    // Cerrar sesión en Supabase si el usuario era online
    if (isOnlineUser) {
      supabase.auth.signOut().catch(e => console.warn('\u26a0\ufe0f Supabase signOut error:', e));
      // El SDK de Google conserva la cuenta: así el avatar puede volver a entrar y sincronizar
    }
    setIsOnlineUser(false);
    setUser(null);
  };

  const refreshUser = async () => {
    if (!user) return;
    try {
      const dbUser = await databaseService.getUserProfile(user.id);
      if (dbUser) {
        setUser(_mapDbUserToUser(dbUser, isOnlineUser));
        console.log('✅ User refreshed:', dbUser.username);
      }
    } catch (error) {
      console.error('❌ Error refreshing user:', error);
    }
  };

  const autoLoginIfEnabled = async (): Promise<User | null> => {
    try {
      console.log('🔍 Starting auto-login validation process...');
      
      // Asegurar que la base de datos esté inicializada
      await databaseService.init();

      // 1. Verificar si existe algún usuario además del DEMO
      const allUsers = await databaseService.getAllUsersWithLoginInfo();
      
      if (!allUsers || allUsers.length === 0) {
        console.log('⚠️ No users found in database');
        return null;
      }
      
      console.log(`📊 Found ${allUsers.length} users in database`);
      
      const nonDemoUsers = allUsers.filter((user: any) => user.id !== DEMO_USER_ID);
      const demoUser = allUsers.find((user: any) => user.id === DEMO_USER_ID);
      
      console.log(`👥 Non-demo users: ${nonDemoUsers.length}`);
      console.log(`🎭 Demo user exists: ${!!demoUser}`);
      
      let candidateUser = null;
      
      if (nonDemoUsers.length === 0) {
        // Caso 1: Solo existe usuario DEMO
        console.log('📋 Case 1: Only DEMO user exists');
        
        if (!demoUser) {
          console.log('❌ DEMO user not found');
          return null;
        }
        
        console.log(`🎭 DEMO user - skip_password: ${demoUser.skip_password}, auto_login: ${demoUser.auto_login}`);
        
        if (demoUser.skip_password === 1 && demoUser.auto_login === 1) {
          console.log('✅ DEMO user has both skip_password and auto_login enabled');
          candidateUser = demoUser;
        } else {
          console.log('❌ DEMO user does not meet auto-login requirements');
          return null;
        }
      } else {
        // Caso 2: Existen otros usuarios además del DEMO
        console.log('📋 Case 2: Other users exist besides DEMO');
        
        // Debug: mostrar todos los usuarios non-demo
        nonDemoUsers.forEach((user: any, index: number) => {
          console.log(`👤 Non-demo user ${index + 1}: ${user.username} - last_login: ${user.last_login} - skip_password: ${user.skip_password} - auto_login: ${user.auto_login}`);
        });
        
        // Buscar el último usuario que se logeó (incluyendo DEMO)
        const usersWithLogin = allUsers.filter((user: any) => user.last_login);
        console.log(`📊 Users with last_login (including DEMO): ${usersWithLogin.length}`);
        
        // Debug: mostrar todos los usuarios con login
        usersWithLogin.forEach((user: any, index: number) => {
          console.log(`👤 User ${index + 1} with login: ${user.username} - last_login: ${user.last_login} - skip_password: ${user.skip_password} - auto_login: ${user.auto_login}`);
        });
        
        const lastLoginUser = usersWithLogin
          .sort((a: any, b: any) => new Date(b.last_login).getTime() - new Date(a.last_login).getTime())[0];
        
        if (!lastLoginUser) {
          console.log('❌ No user with last_login found');
          console.log('🔄 Fallback: Checking DEMO user as alternative');
          if (demoUser && demoUser.skip_password === 1 && demoUser.auto_login === 1) {
            console.log('✅ DEMO user meets requirements, using as fallback');
            candidateUser = demoUser;
          } else {
            console.log('❌ DEMO user does not meet requirements for fallback');
            console.log('ℹ️ Will show login screen - no valid auto-login user found');
            return null;
          }
        } else {
          console.log(`👤 Last login user: ${lastLoginUser.username} (${lastLoginUser.last_login})`);
          console.log(`👤 User settings - skip_password: ${lastLoginUser.skip_password}, auto_login: ${lastLoginUser.auto_login}`);
          
          if (lastLoginUser.skip_password === 1 && lastLoginUser.auto_login === 1) {
            console.log('✅ Last login user has both skip_password and auto_login enabled');
            candidateUser = lastLoginUser;
          } else {
            console.log('❌ Last login user does not meet auto-login requirements');
            console.log('ℹ️ Will show login screen - last user disabled auto-login');
            return null;
          }
        }
      }
      
      if (!candidateUser) {
        console.log('❌ No candidate user found for auto-login');
        return null;
      }
      
      // Obtener los datos completos del usuario
      const fullUserData = await databaseService.getUserById(candidateUser.id);
      
      if (!fullUserData) {
        console.log('❌ Could not fetch full user data');
        return null;
      }
      
      console.log('🚀 AUTO-LOGIN: Authenticating automatically with:', fullUserData.username);
      try { await databaseService.updateLastLogin(fullUserData.id); } catch (_) {}
      const authenticatedUser = _mapDbUserToUser(fullUserData);
      setUser(authenticatedUser);
      setIsOnlineUser(false);
      return authenticatedUser;
    } catch (error) {
      console.error('❌ Error in auto-login:', error);
      return null;
    }
  };

  const toggleAutoLogin = async (enabled: boolean): Promise<void> => {
    if (!user) {
      throw new Error('No user logged in');
    }

    try {
      console.log(`🔧 AuthContext: Toggling auto-login for user ID: ${user.id}, enabled: ${enabled}`);
      console.log(`👤 Current user object:`, { id: user.id, username: user.username, autoLogin: user.autoLogin });
      
      await databaseService.toggleAutoLogin(user.id, enabled);
      
      // Actualizar el estado local del usuario
      setUser(prev => prev ? { ...prev, autoLogin: enabled } : null);
      
      console.log(`✅ Auto-login ${enabled ? 'enabled' : 'disabled'} successfully`);
    } catch (error) {
      console.error('❌ Error toggling auto-login:', error);
      throw error;
    }
  };

  const toggleChatMode = async (enabled: boolean): Promise<void> => {
    if (!user) throw new Error('No user logged in');
    try {
      await databaseService.updateUserProfile(user.id, { chatModeAdvanced: enabled });
      setUser(prev => prev ? { ...prev, chatModeAdvanced: enabled } : null);
    } catch (error) {
      console.error('❌ Error toggling chat mode:', error);
      throw error;
    }
  };

  const toggleBiometric = async (enabled: boolean): Promise<void> => {
    if (!user) throw new Error('No user logged in');
    try {
      await databaseService.updateUserProfile(user.id, { biometricEnabled: enabled });
      setUser(prev => prev ? { ...prev, biometricEnabled: enabled } : null);
    } catch (error) {
      console.error('❌ Error toggling biometric:', error);
      throw error;
    }
  };

  const loginWithBiometric = async (userId?: string): Promise<boolean> => {
    if (Platform.OS === 'web') return false;
    try {
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      if (!hasHardware) {
        console.log('❌ Biometric: no hardware available');
        return false;
      }
      const isEnrolled = await LocalAuthentication.isEnrolledAsync();
      if (!isEnrolled) {
        console.log('❌ Biometric: no biometrics enrolled');
        return false;
      }
      const allUsers = await databaseService.getAllUsersWithLoginInfo();
      // Si se especifica userId, usar ese usuario; si no, el primero con biométrico
      const biometricUser = userId
        ? allUsers.find((u: any) => u.id === userId && u.biometric_enabled === 1)
        : allUsers.find((u: any) => u.biometric_enabled === 1);
      if (!biometricUser) {
        console.log('❌ Biometric: user not found or biometric not enabled');
        return false;
      }
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Verificar identidad',
        fallbackLabel: 'Usar contraseña',
        cancelLabel: 'Cancelar',
        disableDeviceFallback: false,
      });
      if (!result.success) {
        console.log('❌ Biometric authentication failed:', result);
        return false;
      }
      const fullUser = await databaseService.getUserById(biometricUser.id);
      if (!fullUser) return false;
      try { await databaseService.updateLastLogin(fullUser.id); } catch (_) {}
      setUser(_mapDbUserToUser(fullUser));
      setIsOnlineUser(false);
      console.log('✅ Biometric login successful for:', fullUser.username);
      void resumeGoogleSession(fullUser);
      return true;
    } catch (error) {
      console.error('❌ Error in biometric login:', error);
      return false;
    }
  };

  /**
   * Conecta con Google en la app (selector nativo, o el navegador si el nativo falla).
   * Devuelve false si el usuario cancela.
   */
  const connectGoogle = async (expectedEmail?: string): Promise<boolean> => {
    // En nativo (Android/iOS): usar el SELECTOR NATIVO de cuentas si está
    // disponible. Obtiene un idToken de Google y lo intercambia con Supabase
    // sin abrir el navegador (experiencia in-app).
    if (isNativeGoogleSignInAvailable()) {
      try {
        const { idToken, email } = await nativeGoogleSignIn();
        // Desde el avatar, otra cuenta de Google entraría como otro usuario: se descarta
        if (expectedEmail && email?.toLowerCase() !== expectedEmail) throw new Error('google_account_mismatch');
        const { error: idTokenError } = await supabase.auth.signInWithIdToken({
          provider: 'google',
          token: idToken,
        });
        if (idTokenError) throw idTokenError;
        // onAuthStateChange ('SIGNED_IN') se encarga de crear el usuario local
        return true;
      } catch (nativeErr: any) {
        if (nativeErr?.code === 'CANCELLED') {
          console.log('ℹ️ Login con Google cancelado por el usuario');
          return false;
        }
        if (nativeErr?.message === 'google_account_mismatch') throw nativeErr;
        // Si el flujo nativo falla por config/entorno, caemos al navegador
        console.warn('⚠️ Login nativo de Google falló, usando navegador:', nativeErr?.message);
      }
    }

    // Fallback: expo-web-browser + expo-linking (flujo OAuth por navegador)
    // Forzamos el scheme nativo (splitsmart://) en vez del prefijo exp:// que
    // usa el dev server de Metro, para que el redirect coincida con la
    // Redirect URL registrada en Supabase (splitsmart://auth/callback).
    const redirectTo = Linking.createURL('auth/callback', { scheme: 'splitsmart' });
    console.log('🔗 Google OAuth redirect URI:', redirectTo);

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        skipBrowserRedirect: true,
        // Con la cuenta ya sabida, Google la propone sin hacer elegir
        queryParams: expectedEmail ? { login_hint: expectedEmail } : undefined,
      },
    });
    if (error || !data.url) throw error || new Error('No OAuth URL returned');

    const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    if (result.type === 'success') {
      // El navegador vuelve a splitsmart://auth/callback?code=XXX
      // exchangeCodeForSession() espera SOLO el código, no la URL completa.
      const { queryParams } = Linking.parse(result.url);
      const code = queryParams?.code as string | undefined;
      if (!code) {
        throw new Error('No se recibió el código de autorización de Google');
      }
      const { error: sessionError } = await supabase.auth.exchangeCodeForSession(code);
      if (sessionError) throw sessionError;
      // onAuthStateChange ('SIGNED_IN') se encarga de crear el usuario local
      return true;
    } else if (result.type === 'cancel' || result.type === 'dismiss') {
      // El usuario cerró el navegador sin completar el login: no es un error real
      console.log('ℹ️ Login con Google cancelado por el usuario');
    }
    return false;
  };

  // Login con Google via Supabase OAuth
  const loginWithGoogle = async (): Promise<void> => {
    setLoading(true);
    try {
      if (Platform.OS === 'web') {
        // En web: Supabase maneja el redirect automáticamente
        const redirectTo = typeof window !== 'undefined' ? window.location.origin : undefined;
        const { error } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo },
        });
        if (error) throw error;
        return;
      }

      await connectGoogle();
    } catch (err: any) {
      console.error('❌ Google sign-in error:', err);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthContext.Provider value={{
      user,
      isAuthenticated: !!user,
      login,
      getLoginLockSeconds,
      logout,
      loading,
      isInitializing,
      initializeAuth,
      refreshUser,
      autoLoginIfEnabled,
      toggleAutoLogin,
      toggleChatMode,
      loginWithBiometric,
      toggleBiometric,
      loginWithGoogle,
      deleteCloudAccount,
      isOnlineUser: isOnlineUser && user?.id !== DEMO_USER_ID && !!user,
      pendingGoogleLink,
      confirmGoogleLink,
      skipGoogleLink,
      cancelGoogleLink,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);