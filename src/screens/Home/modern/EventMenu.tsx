import React from 'react';
import { View, Text, TouchableOpacity, Modal, Pressable, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { type } from '../../../design/typography';

export interface MenuAction {
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  color: string;
  label: string;
  hint?: string;
  disabled?: boolean;
  onPress: () => void;
}

/** Menú centrado de un evento: encabezado con sus datos y una fila por acción. */
export const EventMenu: React.FC<{
  visible: boolean;
  title: string;
  subtitle: string;
  closeLabel: string;
  actions: MenuAction[];
  onClose: () => void;
}> = ({ visible, title, subtitle, closeLabel, actions, onClose }) => {
  const { theme } = useTheme();

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose}>
        <View
          style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}
          onStartShouldSetResponder={() => true}
        >
          <View style={[styles.header, { borderBottomColor: theme.colors.outlineVariant }]}>
            <View style={styles.text}>
              <Text numberOfLines={2} style={[styles.title, { color: theme.colors.onSurface }]}>{title}</Text>
              <Text numberOfLines={1} style={[styles.hint, { color: theme.colors.onSurfaceVariant }]}>{subtitle}</Text>
            </View>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} accessibilityRole="button" accessibilityLabel={closeLabel}>
              <MaterialCommunityIcons name="close" size={22} color={theme.colors.onSurfaceVariant} />
            </TouchableOpacity>
          </View>

          {actions.map(action => (
            <TouchableOpacity
              key={action.label}
              style={[styles.row, action.disabled && styles.disabled]}
              onPress={() => { onClose(); action.onPress(); }}
              disabled={action.disabled}
              accessibilityRole="button"
              accessibilityState={{ disabled: !!action.disabled }}
            >
              <View style={[styles.icon, { backgroundColor: action.color + '22' }]}>
                <MaterialCommunityIcons name={action.icon} size={20} color={action.color} />
              </View>
              <View style={styles.text}>
                <Text style={[styles.label, { color: theme.colors.onSurface }]}>{action.label}</Text>
                {action.hint ? <Text style={[styles.hint, { color: theme.colors.onSurfaceVariant }]}>{action.hint}</Text> : null}
              </View>
            </TouchableOpacity>
          ))}
        </View>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 32 },
  card: { width: '100%', maxWidth: 340, borderRadius: 20, borderWidth: 1, overflow: 'hidden', paddingBottom: 6 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderBottomWidth: 1, marginBottom: 6 },
  title: { ...type.title },
  text: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 8, minHeight: 56 },
  disabled: { opacity: 0.45 },
  icon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  label: { ...type.body },
  hint: { ...type.detail, marginTop: 2 },
});
