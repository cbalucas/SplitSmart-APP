import React from 'react';
import { View, Text, TouchableOpacity, Modal, Pressable, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { useLanguage } from '../../../context/LanguageContext';
import { type } from '../../../design/typography';
import { ActionButton } from './parts';
import { modernStrings } from './strings';

/** Datos de la cuenta de prueba, con un botón para cargarla en el ingreso. */
export const DemoPopup: React.FC<{
  visible: boolean;
  title: string;
  passwordNote: string;
  onUse: () => void;
  onClose: () => void;
}> = ({ visible, title, passwordNote, onUse, onClose }) => {
  const { theme } = useTheme();
  const { language } = useLanguage();
  const s = modernStrings[language] ?? modernStrings.es;

  // Los textos clásicos traen un emoji adelante
  const noEmoji = (text: string) => text.replace(/^[^\p{L}]+/u, '');
  const rows: { icon: React.ComponentProps<typeof MaterialCommunityIcons>['name']; label: string; value: string }[] = [
    { icon: 'account-outline', label: s.user, value: 'Demo' },
    { icon: 'email-outline', label: 'Email', value: 'demo@splitsmart.com' },
    { icon: 'lock-open-outline', label: s.password, value: noEmoji(passwordNote) },
  ];

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose}>
        <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]} onStartShouldSetResponder={() => true}>
          <View style={[styles.header, { borderBottomColor: theme.colors.outlineVariant }]}>
            <Text style={[styles.title, { color: theme.colors.onSurface }]}>{noEmoji(title)}</Text>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} accessibilityRole="button" accessibilityLabel={s.close}>
              <MaterialCommunityIcons name="close" size={22} color={theme.colors.onSurfaceVariant} />
            </TouchableOpacity>
          </View>

          {rows.map(row => (
            <View key={row.label} style={styles.row}>
              <View style={[styles.icon, { backgroundColor: theme.colors.primary + '1A' }]}>
                <MaterialCommunityIcons name={row.icon} size={20} color={theme.colors.primary} />
              </View>
              <View style={styles.text}>
                <Text style={[styles.label, { color: theme.colors.onSurfaceVariant }]}>{row.label}</Text>
                <Text selectable style={[styles.value, { color: theme.colors.onSurface }]}>{row.value}</Text>
              </View>
            </View>
          ))}

          <ActionButton primary label={s.useDemo} onPress={onUse} style={styles.button} />
        </View>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 32 },
  card: { width: '100%', maxWidth: 340, borderRadius: 20, borderWidth: 1, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderBottomWidth: 1, marginBottom: 6 },
  title: { ...type.title, flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 8 },
  icon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1 },
  label: { ...type.detail },
  value: { ...type.body, fontWeight: '600' },
  button: { margin: 16, marginTop: 10 },
});
