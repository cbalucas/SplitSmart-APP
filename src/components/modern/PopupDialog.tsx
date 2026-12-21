/** Popup centrado del diseño nuevo. Solo presentación. */
import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, Modal, KeyboardAvoidingView, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { type } from '../../design/typography';

const CLOSE = { es: 'Cerrar', en: 'Close', pt: 'Fechar' };

interface Props {
  visible: boolean;
  title: string;
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  onClose: () => void;
  children: React.ReactNode;
  /** Color del ícono del título; por defecto el primario */
  color?: string;
  /** Si hay acción principal, el otro botón pasa a ser "Cancelar" (closeLabel) */
  confirm?: { label: string; onPress: () => void; disabled?: boolean; danger?: boolean };
  closeLabel?: string;
}

export const PopupDialog: React.FC<Props> = ({ visible, title, icon, onClose, children, color, confirm, closeLabel }) => {
  const { theme } = useTheme();
  const { language } = useLanguage();

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      {/* El modal no se achica solo con el teclado: hay que correrlo */}
      <KeyboardAvoidingView style={styles.overlay} behavior="padding">
        <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}>
          <View style={styles.header}>
            <View style={[styles.icon, { backgroundColor: color ?? theme.colors.primary }]}>
              <MaterialCommunityIcons name={icon} size={22} color={color ? '#FFFFFF' : theme.colors.onPrimary} />
            </View>
            <Text style={[styles.title, { color: theme.colors.onSurface }]}>{title}</Text>
          </View>

          <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">{children}</ScrollView>

          <View style={styles.footer}>
            <TouchableOpacity style={[styles.button, styles.buttonSide, { borderColor: theme.colors.outline }]} onPress={onClose} accessibilityRole="button">
              <Text style={[styles.buttonText, { color: theme.colors.onSurface }]}>{closeLabel ?? CLOSE[language] ?? CLOSE.es}</Text>
            </TouchableOpacity>
            {confirm ? (
              <TouchableOpacity
                style={[styles.button, styles.buttonMain, { backgroundColor: confirm.danger ? theme.colors.error : theme.colors.primary, opacity: confirm.disabled ? 0.5 : 1 }]}
                onPress={confirm.onPress}
                disabled={confirm.disabled}
                accessibilityRole="button"
              >
                <Text style={[styles.buttonText, { color: confirm.danger ? '#FFFFFF' : theme.colors.onPrimary }]}>{confirm.label}</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

/** Bloque con título opcional, separado del anterior por una línea fina. */
export const PopupBlock: React.FC<{ title?: string; children?: React.ReactNode }> = ({ title, children }) => {
  const { theme } = useTheme();
  return (
    <View style={[styles.block, { borderTopColor: theme.colors.outlineVariant }]}>
      {title ? <Text style={[styles.section, { color: theme.colors.onSurfaceVariant }]}>{title}</Text> : null}
      {children}
    </View>
  );
};

export const PopupText: React.FC<{ children: React.ReactNode; muted?: boolean }> = ({ children, muted }) => {
  const { theme } = useTheme();
  return <Text style={[styles.body, { color: muted ? theme.colors.onSurfaceVariant : theme.colors.onSurface }]}>{children}</Text>;
};

/** Fila con ícono; se puede tocar si tiene onPress. */
export const PopupRow: React.FC<{ icon: Props['icon']; label: string; value?: string; onPress?: () => void }> = ({ icon, label, value, onPress }) => {
  const { theme } = useTheme();
  return (
    <TouchableOpacity style={styles.row} onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : 'text'}>
      <MaterialCommunityIcons name={icon} size={20} color={theme.colors.primary} />
      <Text style={[styles.body, styles.flex, { color: theme.colors.onSurface }]}>{label}</Text>
      {value ? <Text style={[styles.buttonText, { color: theme.colors.onSurface }]}>{value}</Text> : null}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: { width: '100%', maxWidth: 420, maxHeight: '90%', borderRadius: 24, borderWidth: 1, padding: 18, gap: 14 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  // La barra de desplazamiento va sobre el margen de la tarjeta, no sobre los valores
  scroll: { flexGrow: 0, flexShrink: 1, marginRight: -12 },
  content: { gap: 14, paddingRight: 12 },
  block: { borderTopWidth: 1, paddingTop: 10, gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4 },
  flex: { flex: 1 },
  footer: { flexDirection: 'row', gap: 10 },
  button: { alignItems: 'center', justifyContent: 'center', borderRadius: 24, minHeight: 48, paddingHorizontal: 8 },
  buttonSide: { flex: 1, borderWidth: 1 },
  buttonMain: { flex: 2 },
  title: { ...type.title, flex: 1 },
  section: { ...type.section },
  body: { ...type.body },
  buttonText: { ...type.body, fontWeight: '700' },
});
