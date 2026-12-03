import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Etiqueta flotante que indica contra qué base de Supabase está corriendo la app.
 *  - EXPO_PUBLIC_APP_ENV=development (.env.development) → "DEV" (naranja).
 *  - Modo desarrollo (Metro) apuntando a otra base → "PROD" (rojo): son datos reales.
 *  - Build de release normal (Google Play): no se muestra nada.
 */
const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const ref = url.replace(/^https?:\/\//, '').split('.')[0] || 'sin-url';
const isDevEnv = process.env.EXPO_PUBLIC_APP_ENV === 'development';
const show = isDevEnv || __DEV__;

export default function EnvBadge() {
  const insets = useSafeAreaInsets();
  if (!show) return null;
  return (
    <View
      pointerEvents="none"
      style={[
        styles.badge,
        { bottom: insets.bottom + 2, backgroundColor: isDevEnv ? '#FF9800' : '#D32F2F' },
      ]}
    >
      <Text style={[styles.text, { color: isDevEnv ? '#000' : '#FFF' }]}>
        {isDevEnv ? 'DEV' : 'PROD'} · {ref}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    position: 'absolute',
    left: 6,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
    opacity: 0.85,
    zIndex: 9999,
    elevation: 9999,
  },
  text: { fontSize: 9, fontWeight: '800', letterSpacing: 0.3 },
});
