import { useEffect, useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Flag del diseño nuevo, para toda la app.
 *
 * Cada área muestra el diseño nuevo si:
 *  - está aprobada en APPROVED (también en los builds de Play Store), o
 *  - es un entorno de desarrollo y el interruptor "Diseño nuevo" está prendido.
 *
 * Al aprobar un área: ponerla en true y borrar su versión clásica.
 */
export type DesignArea =
  | 'shell' // barra superior y carteles, comunes a todas las pantallas
  | 'profile'
  | 'friends'
  | 'home'
  | 'auth'
  | 'create'
  | 'eventDetail';

const APPROVED: Record<DesignArea, boolean> = {
  shell: false,
  profile: false,
  friends: false,
  home: false,
  auth: false,
  create: false,
  eventDetail: false,
};

export const DESIGN_SWITCH_AVAILABLE =
  __DEV__ || process.env.EXPO_PUBLIC_APP_ENV === 'development';

const STORAGE_KEY = 'splitsmart_flag_modern_design';

// Store mínimo compartido: al tocar el interruptor se actualizan todas las pantallas
let enabled = false;
let loaded = false;
const listeners = new Set<() => void>();

const emit = () => listeners.forEach(listener => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
const getSnapshot = () => enabled;

const load = () => {
  if (loaded || !DESIGN_SWITCH_AVAILABLE) return;
  loaded = true;
  AsyncStorage.getItem(STORAGE_KEY)
    .then(value => {
      enabled = value === '1';
      emit();
    })
    .catch(() => {});
};

const setEnabled = (value: boolean) => {
  enabled = value;
  emit();
  AsyncStorage.setItem(STORAGE_KEY, value ? '1' : '0').catch(() => {});
};

const useSwitchValue = () => {
  useEffect(load, []);
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
};

/** ¿Esta área debe mostrar el diseño nuevo? */
export const useDesign = (area: DesignArea): boolean => {
  const on = useSwitchValue();
  return APPROVED[area] || (DESIGN_SWITCH_AVAILABLE && on);
};

/** Estado del interruptor de desarrollo. */
export const useDesignSwitch = () => [useSwitchValue(), setEnabled] as const;
