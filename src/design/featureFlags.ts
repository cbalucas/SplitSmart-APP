/**
 * Funciones en prueba. Solo el usuario de desarrollo las ve (Perfil → Desarrollo) y puede prenderlas;
 * el resto de los usuarios recibe siempre `defaultValue`.
 *
 * Para crear una: agregarla a FEATURE_FLAGS y leerla con useFlag('clave').
 * `visible: false` la saca de la sección; `available: false` la muestra deshabilitada.
 * En los dos casos vale `defaultValue`.
 * Cuando queda definitiva, borrar la flag y su código viejo.
 */
import { useEffect, useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../context/AuthContext';

export interface FeatureFlag {
  key: string;
  title: string;
  description: string;
  defaultValue: boolean;
  visible: boolean;
  /** false mientras no haya nada nuevo para probar */
  available: boolean;
}

export const FEATURE_FLAGS: FeatureFlag[] = [
  // Para probar un rediseño: poner available en true y leerlo con useFlag('newDesign')
  { key: 'newDesign', title: 'Diseño nuevo', description: 'Inicio con resumen antes de Mis eventos', defaultValue: false, visible: true, available: true },
  { key: 'planLimits', title: 'Límites del plan gratis', description: 'Probar los avisos al llegar al tope de eventos', defaultValue: false, visible: true, available: true },
];

const DEVELOPER_EMAILS = ['cbalucas@gmail.com'];

export const isDeveloper = (email?: string | null): boolean =>
  !!email && DEVELOPER_EMAILS.includes(email.trim().toLowerCase());

/** El valor elegido solo cuenta para el desarrollador y mientras la flag siga visible */
export const flagValue = (flag: FeatureFlag | undefined, chosen: Record<string, boolean>, developer: boolean): boolean => {
  if (!flag) return false;
  return developer && flag.visible && flag.available ? chosen[flag.key] ?? flag.defaultValue : flag.defaultValue;
};

const STORAGE_KEY = 'splitsmart_feature_flags';

// Store mínimo compartido: al tocar un interruptor se actualizan todas las pantallas
let chosen: Record<string, boolean> = {};
let loaded = false;
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
const getSnapshot = () => chosen;

const update = (next: Record<string, boolean>) => {
  chosen = next;
  listeners.forEach(listener => listener());
};

const load = () => {
  if (loaded) return;
  loaded = true;
  AsyncStorage.getItem(STORAGE_KEY)
    .then(value => { if (value) update(JSON.parse(value)); })
    .catch(() => {});
};

export const setFlag = (key: string, value: boolean) => {
  update({ ...chosen, [key]: value });
  AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(chosen)).catch(() => {});
};

export const useFlag = (key: string): boolean => {
  const { user } = useAuth();
  useEffect(load, []);
  const values = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return flagValue(FEATURE_FLAGS.find(flag => flag.key === key), values, isDeveloper(user?.email));
};
