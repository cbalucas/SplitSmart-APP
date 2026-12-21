/** Perfil → Desarrollo: solo para el usuario de desarrollo. No se traduce. */
import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { type } from '../design/typography';
import { FEATURE_FLAGS, FeatureFlag, isDeveloper, useFlag, setFlag } from '../design/featureFlags';
import { AppSwitch } from './AppSwitch';

const FlagRow: React.FC<{ flag: FeatureFlag }> = ({ flag }) => {
  const { theme } = useTheme();
  const value = useFlag(flag.key);
  return (
    <View style={styles.row}>
      <View style={styles.flex}>
        <Text style={[styles.body, { color: theme.colors.onSurface }]}>{flag.title}</Text>
        <Text style={[styles.detail, { color: theme.colors.onSurfaceVariant }]}>
          {flag.available ? flag.description : 'No hay una versión de prueba disponible'}
        </Text>
      </View>
      <AppSwitch value={value} disabled={!flag.available} onValueChange={next => setFlag(flag.key, next)} />
    </View>
  );
};

export const DeveloperSection: React.FC<{ onDatabaseStats: () => void }> = ({ onDatabaseStats }) => {
  const { user } = useAuth();
  const { theme } = useTheme();
  const [open, setOpen] = useState(false);
  if (!isDeveloper(user?.email)) return null;

  const flags = FEATURE_FLAGS.filter(flag => flag.visible);
  return (
    <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}>
      <TouchableOpacity style={styles.row} onPress={() => setOpen(value => !value)} accessibilityRole="button" accessibilityState={{ expanded: open }}>
        <MaterialCommunityIcons name="flask-outline" size={20} color={theme.colors.primary} />
        <Text style={[styles.body, styles.flex, { color: theme.colors.onSurface }]}>Desarrollo</Text>
        <MaterialCommunityIcons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={theme.colors.onSurfaceVariant} />
      </TouchableOpacity>
      {open ? (
        <>
          <TouchableOpacity style={styles.row} onPress={onDatabaseStats} accessibilityRole="button">
            <View style={styles.flex}>
              <Text style={[styles.body, { color: theme.colors.onSurface }]}>Estadísticas de la base de datos</Text>
              <Text style={[styles.detail, { color: theme.colors.onSurfaceVariant }]}>Registros por tabla y tamaño</Text>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={20} color={theme.colors.onSurfaceVariant} />
          </TouchableOpacity>
          {flags.length === 0
            ? <Text style={[styles.detail, styles.empty, { color: theme.colors.onSurfaceVariant }]}>No hay funciones en prueba.</Text>
            : flags.map(flag => <FlagRow key={flag.key} flag={flag} />)}
        </>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  card: { marginHorizontal: 16, marginVertical: 6, borderWidth: 1, borderRadius: 16, paddingHorizontal: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
  flex: { flex: 1 },
  empty: { paddingBottom: 12 },
  body: { ...type.body },
  detail: { ...type.detail },
});
