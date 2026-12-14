import React from 'react';
import { View, Text, TouchableOpacity, Switch, Modal, Pressable, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../context/ThemeContext';
import { type } from '../../design/typography';

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

/** Bloque de filas con título, separadas por una línea fina. */
export const Group: React.FC<{ title?: string; danger?: boolean; children: React.ReactNode }> = ({ title, danger, children }) => {
  const { theme } = useTheme();
  const rows = React.Children.toArray(children);
  return (
    <View style={styles.group}>
      {title ? (
        <Text style={[styles.groupTitle, { color: danger ? theme.colors.error : theme.colors.onSurfaceVariant }]}>
          {title}
        </Text>
      ) : null}
      <View
        style={[
          styles.groupCard,
          { backgroundColor: theme.colors.surface, borderColor: danger ? theme.colors.error : theme.colors.outlineVariant },
        ]}
      >
        {rows.map((row, index) => (
          <View key={index}>
            {index > 0 && <View style={[styles.divider, { backgroundColor: theme.colors.outlineVariant }]} />}
            {row}
          </View>
        ))}
      </View>
    </View>
  );
};

interface RowProps {
  icon: IconName;
  label: string;
  hint?: string;
  /** Valor actual, a la derecha */
  value?: string;
  /** Si se define, la fila es de sí/no y muestra un interruptor */
  checked?: boolean;
  danger?: boolean;
  onPress: () => void;
}

export const Row: React.FC<RowProps> = ({ icon, label, hint, value, checked, danger, onPress }) => {
  const { theme } = useTheme();
  const isSwitch = checked !== undefined;
  const color = danger ? theme.colors.error : theme.colors.onSurface;

  return (
    <TouchableOpacity
      style={styles.row}
      onPress={onPress}
      activeOpacity={0.6}
      accessibilityRole={isSwitch ? 'switch' : 'button'}
      accessibilityState={isSwitch ? { checked } : undefined}
    >
      <MaterialCommunityIcons name={icon} size={22} color={danger ? theme.colors.error : theme.colors.primary} />
      <View style={styles.rowText}>
        <Text style={[styles.rowLabel, { color }]}>{label}</Text>
        {hint ? <Text style={[styles.rowHint, { color: theme.colors.onSurfaceVariant }]}>{hint}</Text> : null}
      </View>
      {isSwitch ? (
        // El toque lo maneja la fila: el Switch solo muestra el estado
        <View pointerEvents="none">
          <Switch value={checked} trackColor={{ false: theme.colors.outline, true: theme.colors.primary }} />
        </View>
      ) : (
        <>
          {value ? <Text numberOfLines={1} style={[styles.rowValue, { color: theme.colors.onSurfaceVariant }]}>{value}</Text> : null}
          <MaterialCommunityIcons name="chevron-right" size={20} color={theme.colors.onSurfaceVariant} />
        </>
      )}
    </TouchableOpacity>
  );
};

export interface SheetOption {
  value: string;
  label: string;
}

/** Panel inferior para elegir un valor. */
export const OptionSheet: React.FC<{
  visible: boolean;
  title: string;
  options: SheetOption[];
  selected: string;
  onSelect: (value: string) => void;
  onClose: () => void;
}> = ({ visible, title, options, selected, onSelect, onClose }) => {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose}>
        <View
          style={[styles.sheet, { backgroundColor: theme.colors.surface, paddingBottom: insets.bottom + 12 }]}
          onStartShouldSetResponder={() => true}
        >
          <View style={[styles.handle, { backgroundColor: theme.colors.outline }]} />
          <Text style={[styles.sheetTitle, { color: theme.colors.onSurface }]}>{title}</Text>
          {options.map(option => {
            const active = option.value === selected;
            return (
              <TouchableOpacity key={option.value} style={styles.row} onPress={() => { onClose(); onSelect(option.value); }}>
                <Text style={[styles.rowLabel, { flex: 1, color: active ? theme.colors.primary : theme.colors.onSurface, fontWeight: active ? '700' : '400' }]}>
                  {option.label}
                </Text>
                {active && <MaterialCommunityIcons name="check" size={22} color={theme.colors.primary} />}
              </TouchableOpacity>
            );
          })}
        </View>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  group: { marginHorizontal: 16, marginBottom: 18 },
  groupTitle: { ...type.section, marginBottom: 6, marginLeft: 4 },
  groupCard: { borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  divider: { height: 1, marginLeft: 52 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 10, minHeight: 56 },
  rowText: { flex: 1 },
  rowLabel: { ...type.body },
  rowHint: { ...type.detail, marginTop: 2 },
  rowValue: { ...type.body, maxWidth: 130 },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 8 },
  handle: { width: 36, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 12 },
  sheetTitle: { ...type.title, paddingHorizontal: 16, marginBottom: 4 },
});
