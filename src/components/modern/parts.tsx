import React from 'react';
import { View, Text, Image, ImageSourcePropType, TouchableOpacity, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { type } from '../../design/typography';
import { PopupDialog } from './PopupDialog';
import { AppSwitch } from '../AppSwitch';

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
  icon?: IconName;
  /** Imagen en lugar del ícono (p. ej. Splitty) */
  image?: ImageSourcePropType;
  label: string;
  hint?: string;
  /** Valor actual, a la derecha */
  value?: string;
  /** Si se define, la fila es de sí/no y muestra un interruptor */
  checked?: boolean;
  danger?: boolean;
  onPress: () => void;
}

export const Row: React.FC<RowProps> = ({ icon, image, label, hint, value, checked, danger, onPress }) => {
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
      {image ? (
        <Image source={image} style={styles.rowImage} />
      ) : (
        <MaterialCommunityIcons name={icon!} size={22} color={danger ? theme.colors.error : theme.colors.primary} />
      )}
      <View style={styles.rowText}>
        <Text style={[styles.rowLabel, { color }]}>{label}</Text>
        {hint ? <Text style={[styles.rowHint, { color: theme.colors.onSurfaceVariant }]}>{hint}</Text> : null}
      </View>
      {isSwitch ? (
        // El toque lo maneja la fila: el Switch solo muestra el estado
        <View pointerEvents="none">
          <AppSwitch value={checked} trackColor={{ false: theme.colors.outline, true: theme.colors.primary }} />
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

/** Popup para elegir un valor: al tocar una opción se cierra. */
export const OptionSheet: React.FC<{
  visible: boolean;
  title: string;
  icon: IconName;
  options: SheetOption[];
  selected: string;
  onSelect: (value: string) => void;
  onClose: () => void;
}> = ({ visible, title, icon, options, selected, onSelect, onClose }) => {
  const { theme } = useTheme();

  return (
    <PopupDialog visible={visible} title={title} icon={icon} onClose={onClose}>
      <View style={styles.options}>
        {options.map(option => {
          const active = option.value === selected;
          return (
            <TouchableOpacity
              key={option.value}
              style={[styles.option, { borderColor: active ? theme.colors.primary : theme.colors.outlineVariant }]}
              onPress={() => { onClose(); onSelect(option.value); }}
              accessibilityRole="radio"
              accessibilityState={{ checked: active }}
            >
              <Text style={[styles.rowLabel, { flex: 1, color: active ? theme.colors.primary : theme.colors.onSurface, fontWeight: active ? '700' : '400' }]}>
                {option.label}
              </Text>
              {active && <MaterialCommunityIcons name="check" size={22} color={theme.colors.primary} />}
            </TouchableOpacity>
          );
        })}
      </View>
    </PopupDialog>
  );
};

const styles = StyleSheet.create({
  group: { marginHorizontal: 16, marginBottom: 18 },
  groupTitle: { ...type.section, marginBottom: 6, marginLeft: 4 },
  groupCard: { borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  divider: { height: 1, marginLeft: 52 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 10, minHeight: 56 },
  // La imagen trae margen propio: se agranda sin correr el texto (ocupa 22 de ancho, como un ícono)
  rowImage: { width: 40, height: 40, marginHorizontal: -9, resizeMode: 'contain' },
  rowText: { flex: 1 },
  rowLabel: { ...type.body },
  rowHint: { ...type.detail, marginTop: 2 },
  rowValue: { ...type.body, maxWidth: 130 },
  options: { gap: 8 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 16, paddingHorizontal: 14, minHeight: 52 },
});
