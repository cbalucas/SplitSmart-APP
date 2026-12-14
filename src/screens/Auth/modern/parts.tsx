import React from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, Image, ImageSourcePropType, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { type } from '../../../design/typography';

/** Botón redondeado de las pantallas de acceso: principal (relleno) o secundario (borde). */
export const ActionButton: React.FC<{
  label: string;
  onPress: () => void;
  primary?: boolean;
  disabled?: boolean;
  loading?: boolean;
  icon?: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  image?: ImageSourcePropType;
  style?: object;
}> = ({ label, onPress, primary, disabled, loading, icon, image, style }) => {
  const { theme } = useTheme();
  const color = primary ? theme.colors.onPrimary : theme.colors.onSurface;

  return (
    <TouchableOpacity
      style={[
        styles.button,
        primary
          ? { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary }
          : { backgroundColor: theme.colors.surface, borderColor: theme.colors.outline },
        (disabled || loading) && styles.disabled,
        style,
      ]}
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!(disabled || loading) }}
    >
      {loading ? <ActivityIndicator size={18} color={color} /> : null}
      {!loading && icon ? <MaterialCommunityIcons name={icon} size={22} color={primary ? color : theme.colors.primary} /> : null}
      {!loading && image ? <Image source={image} style={styles.image} resizeMode="contain" /> : null}
      <Text numberOfLines={1} style={[styles.label, { color }]}>{label}</Text>
    </TouchableOpacity>
  );
};

export const LinkText: React.FC<{ label: string; onPress: () => void; align?: 'center' | 'flex-end' }> = ({ label, onPress, align = 'center' }) => {
  const { theme } = useTheme();
  return (
    <TouchableOpacity style={{ alignSelf: align }} onPress={onPress} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityRole="button">
      <Text style={[styles.link, { color: theme.colors.primary }]}>{label}</Text>
    </TouchableOpacity>
  );
};

/** Pie fijo con Cancelar y la acción principal. */
export const AuthFooter: React.FC<{
  cancelLabel: string;
  onCancel: () => void;
  submitLabel: string;
  onSubmit: () => void;
  loading?: boolean;
}> = ({ cancelLabel, onCancel, submitLabel, onSubmit, loading }) => {
  const { theme } = useTheme();
  return (
    <View style={[styles.footer, { backgroundColor: theme.colors.surface, borderTopColor: theme.colors.outlineVariant }]}>
      <ActionButton label={cancelLabel} onPress={onCancel} style={styles.cancel} />
      <ActionButton label={submitLabel} onPress={onSubmit} loading={loading} primary style={styles.submit} />
    </View>
  );
};

const styles = StyleSheet.create({
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, borderWidth: 1, borderRadius: 24, minHeight: 48, paddingHorizontal: 16 },
  disabled: { opacity: 0.45 },
  image: { width: 20, height: 20 },
  label: { ...type.body, fontWeight: '700', flexShrink: 1 },
  link: { ...type.body, fontWeight: '600' },
  footer: { flexDirection: 'row', gap: 8, borderTopWidth: 1, paddingHorizontal: 16, paddingVertical: 10 },
  cancel: { flex: 1 },
  submit: { flex: 2 },
});
