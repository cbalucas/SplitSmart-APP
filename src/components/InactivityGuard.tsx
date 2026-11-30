import React, { useCallback, useEffect, useRef } from 'react';
import { AppState, View } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { showAlert } from '../services/alertService';

const MINUTES: Record<string, number> = { never: 0, '5min': 5, '15min': 15, '30min': 30 };
const CHECK_EVERY_MS = 15000;

/**
 * Cierra la sesión tras el tiempo de inactividad elegido en Perfil → "Cierre Aut.".
 * - Cuenta como actividad cualquier toque en la app (se observa sin interceptarlo).
 * - Si la app estuvo en segundo plano más que el límite, al volver se cierra la sesión.
 */
export default function InactivityGuard({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const { t } = useLanguage();
  const lastActivity = useRef(Date.now());
  const minutes = MINUTES[user?.autoLogout ?? 'never'] ?? 0;
  const userId = user?.id;

  const check = useCallback(() => {
    if (!minutes) return;
    if (Date.now() - lastActivity.current >= minutes * 60000) {
      lastActivity.current = Date.now();
      logout();
      showAlert({
        type: 'info',
        title: t('profile.autoLogoutDoneTitle'),
        message: t('profile.autoLogoutDoneMessage', { minutes }),
      });
    }
  }, [minutes, logout, t]);

  useEffect(() => {
    lastActivity.current = Date.now();
    if (!minutes || !userId) return;
    const timer = setInterval(check, CHECK_EVERY_MS);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [minutes, userId, check]);

  return (
    <View
      style={{ flex: 1 }}
      onStartShouldSetResponderCapture={() => {
        lastActivity.current = Date.now();
        return false; // solo observa; no se queda con el toque
      }}
    >
      {children}
    </View>
  );
}
