import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { type } from '../../design/typography';

/** Hoy / Ayer / Otra fecha: la opción elegida muestra la fecha; las otras, su nombre. */
export const DateChips: React.FC<{
  value: Date | null;
  labels: { today: string; yesterday: string; other: string };
  onChange: (date: Date) => void;
  onPickOther: () => void;
}> = ({ value, labels, onChange, onPickOther }) => {
  const { theme } = useTheme();
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1, 12);
  const selected = value?.toDateString();
  const isToday = selected === today.toDateString();
  const isYesterday = selected === yesterday.toDateString();
  const isOther = !!value && !isToday && !isYesterday;
  const dateText = value?.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: '2-digit' });

  const chip = (label: string, active: boolean, onPress: () => void, calendar?: boolean) => (
    <TouchableOpacity
      style={[styles.chip, { borderColor: active ? theme.colors.primary : theme.colors.outlineVariant, backgroundColor: active ? theme.colors.primary + '1A' : theme.colors.surface }]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
    >
      {calendar ? <MaterialCommunityIcons name="calendar-month-outline" size={17} color={theme.colors.primary} /> : null}
      <Text numberOfLines={1} style={[styles.text, { color: theme.colors.onSurface }]}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <View style={styles.line}>
      {chip(isToday ? dateText! : labels.today, isToday, () => onChange(new Date()))}
      {chip(isYesterday ? dateText! : labels.yesterday, isYesterday, () => onChange(yesterday))}
      {chip(isOther ? dateText! : labels.other, isOther, onPickOther, true)}
    </View>
  );
};

const styles = StyleSheet.create({
  line: { flexDirection: 'row', gap: 8 },
  chip: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, borderWidth: 1, borderRadius: 12, minHeight: 44, paddingHorizontal: 6 },
  text: { ...type.detail, fontWeight: '700', flexShrink: 1 },
});
