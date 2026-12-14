/** Ventanas de la pestaña Resumen: cerrar con pagos pendientes, QR de invitación y comprobante. Solo presentación. */
import React from 'react';
import { View, Text, TextInput, ScrollView, TouchableOpacity, Modal, ActivityIndicator, KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { useLanguage } from '../../../context/LanguageContext';
import { type } from '../../../design/typography';
import QRCodeView from '../../../components/QRCodeView';
import ReceiptImage from '../../../components/ReceiptImage';
import { ModernDetailStrings } from './strings';

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];
type Permission = 'editor' | 'viewer';

const GREEN = '#4CAF50';
const BLUE = '#2196F3';
const ORANGE = '#FF9800';

const Popup: React.FC<{ visible: boolean; onClose: () => void; children: React.ReactNode }> = ({ visible, onClose, children }) => {
  const { theme } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}>
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const Header: React.FC<{ icon: IconName; color: string; title: string }> = ({ icon, color, title }) => {
  const { theme } = useTheme();
  return (
    <View style={styles.header}>
      <View style={[styles.headerIcon, { backgroundColor: color + '22' }]}>
        <MaterialCommunityIcons name={icon} size={22} color={color} />
      </View>
      <Text style={[styles.title, { color: theme.colors.onSurface }]}>{title}</Text>
    </View>
  );
};

interface Props {
  strings: ModernDetailStrings;
  close: {
    visible: boolean;
    pendingCount: number;
    comment: string;
    onComment: (value: string) => void;
    onConfirm: () => void;
    onClose: () => void;
  };
  qr: {
    visible: boolean;
    isOnline: boolean;
    shareId: string | null;
    shortCode: string | null;
    permission: Permission;
    loading: boolean;
    onPermission: (value: Permission) => void;
    onGenerate: () => void;
    onRefresh: () => void;
    onCopyCode: () => void;
    onCopyLink: () => void;
    onNewPermission: () => void;
    onClose: () => void;
  };
  receipt: {
    visible: boolean;
    uri: string | null;
    onClose: () => void;
  };
}

export const SummaryDialogs: React.FC<Props> = ({ strings, close, qr, receipt }) => {
  const { theme } = useTheme();
  const { t } = useLanguage();
  const muted = theme.colors.onSurfaceVariant;
  const text = theme.colors.onSurface;
  const violet = theme.colors.violet;

  const permissionOption = (value: Permission, icon: IconName, color: string, label: string, hint: string) => {
    const selected = qr.permission === value;
    return (
      <TouchableOpacity
        style={[styles.option, { borderColor: selected ? color : theme.colors.outlineVariant, backgroundColor: selected ? color + '14' : 'transparent' }]}
        onPress={() => qr.onPermission(value)}
        accessibilityRole="radio"
        accessibilityState={{ selected }}
      >
        <MaterialCommunityIcons name={icon} size={22} color={selected ? color : muted} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.bodyBold, { color: text }]}>{label}</Text>
          <Text style={[styles.detail, { color: muted }]}>{hint}</Text>
        </View>
        <MaterialCommunityIcons name={selected ? 'radiobox-marked' : 'radiobox-blank'} size={22} color={selected ? color : muted} />
      </TouchableOpacity>
    );
  };

  const sideButton = (label: string, onPress: () => void, icon?: IconName, disabled?: boolean) => (
    <TouchableOpacity
      style={[styles.button, styles.buttonSide, { borderColor: theme.colors.outline, opacity: disabled ? 0.45 : 1 }]}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
    >
      {icon ? <MaterialCommunityIcons name={icon} size={18} color={text} /> : null}
      <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.bodyBold, { color: text }]}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <>
      {/* Cerrar el evento con pagos pendientes */}
      <Popup visible={close.visible} onClose={close.onClose}>
        <Header icon="archive-outline" color={ORANGE} title={t('message.closeWithPendingTitle')} />
        <Text style={[styles.body, { color: muted }]}>
          {t('message.closeWithPendingDesc').replace('{count}', String(close.pendingCount))}
        </Text>
        <View style={styles.field}>
          <Text style={[styles.label, { color: muted }]}>{t('message.closeCommentLabel')}</Text>
          <TextInput
            style={[styles.input, { color: text, borderColor: theme.colors.outline }]}
            value={close.comment}
            onChangeText={close.onComment}
            placeholder={t('message.closeCommentPlaceholder')}
            placeholderTextColor={muted}
            multiline
            textAlignVertical="top"
          />
        </View>
        <View style={styles.footer}>
          {sideButton(t('common.cancel'), close.onClose)}
          <TouchableOpacity style={[styles.button, styles.buttonMain, { backgroundColor: ORANGE }]} onPress={close.onConfirm} accessibilityRole="button">
            <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.bodyBold, { color: '#FFFFFF' }]}>{t('message.closeConfirmButton')}</Text>
          </TouchableOpacity>
        </View>
      </Popup>

      {/* Invitar con código QR */}
      <Popup visible={qr.visible} onClose={qr.onClose}>
        <Header icon="qrcode" color={violet} title={t('eventDetail.qrModalTitle')} />
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
          {!qr.isOnline ? (
            <View style={styles.centered}>
              <MaterialCommunityIcons name="cloud-off-outline" size={48} color={muted} />
              <Text style={[styles.bodyBold, styles.center, { color: text }]}>{t('eventDetail.qrRequiresOnlineTitle')}</Text>
              <Text style={[styles.detail, styles.center, { color: muted }]}>{t('eventDetail.qrRequiresOnlineDesc')}</Text>
            </View>
          ) : !qr.shareId ? (
            <>
              <Text style={[styles.label, { color: muted }]}>{t('eventDetail.qrPermissionLabel')}</Text>
              {permissionOption('editor', 'pencil-outline', GREEN, t('eventDetail.qrPermissionEdit'), t('eventDetail.qrPermissionEditDesc'))}
              {permissionOption('viewer', 'eye-outline', BLUE, t('eventDetail.qrPermissionView'), t('eventDetail.qrPermissionViewDesc'))}
            </>
          ) : (
            <View style={styles.centered}>
              <View style={[styles.badge, { backgroundColor: (qr.permission === 'editor' ? GREEN : BLUE) + '22' }]}>
                <MaterialCommunityIcons name={qr.permission === 'editor' ? 'pencil-outline' : 'eye-outline'} size={14} color={qr.permission === 'editor' ? GREEN : BLUE} />
                <Text style={[styles.detail, { color: text, fontWeight: '700' }]}>
                  {qr.permission === 'editor' ? t('eventDetail.qrPermissionEdit') : t('eventDetail.qrPermissionView')}
                </Text>
              </View>
              <View style={styles.qrFrame}>
                <QRCodeView value={`splitsmart://join?share=${qr.shareId}`} size={180} color="#1A1A1A" backgroundColor="#FFFFFF" />
              </View>
              <Text style={[styles.detail, styles.center, { color: muted }]}>{t('eventDetail.qrInstructions')}</Text>

              {qr.shortCode ? (
                <>
                  <Text style={[styles.label, { color: muted }]}>{t('eventDetail.qrCodeLabel')}</Text>
                  <TouchableOpacity style={[styles.code, { borderColor: theme.colors.outline }]} onPress={qr.onCopyCode} accessibilityRole="button">
                    <Text style={[styles.codeText, { color: text }]}>{qr.shortCode}</Text>
                    <MaterialCommunityIcons name="content-copy" size={18} color={muted} />
                  </TouchableOpacity>
                  <Text style={[styles.detail, styles.center, { color: muted }]}>{t('eventDetail.qrCodeInstructions')}</Text>
                </>
              ) : null}

              <View style={styles.row}>
                {sideButton(t('eventDetail.qrRefreshButton'), qr.onRefresh, 'refresh', qr.loading)}
                {sideButton(t('eventDetail.qrCopyLink'), qr.onCopyLink, 'content-copy')}
              </View>
              <TouchableOpacity style={styles.link} onPress={qr.onNewPermission} accessibilityRole="button">
                <Text style={[styles.detail, { color: violet, fontWeight: '700' }]}>{t('eventDetail.qrNewPermission')}</Text>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
        <View style={styles.footer}>
          {sideButton(t('common.close'), qr.onClose)}
          {qr.isOnline && !qr.shareId ? (
            <TouchableOpacity
              style={[styles.button, styles.buttonMain, { backgroundColor: violet, opacity: qr.loading ? 0.6 : 1 }]}
              onPress={qr.onGenerate}
              disabled={qr.loading}
              accessibilityRole="button"
            >
              {qr.loading ? <ActivityIndicator size="small" color={theme.colors.onViolet} /> : null}
              <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.bodyBold, { color: theme.colors.onViolet }]}>
                {qr.loading ? t('eventDetail.qrGenerating') : t('eventDetail.qrGenerateButton')}
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </Popup>

      {/* Comprobante */}
      <Modal visible={receipt.visible} transparent animationType="fade" statusBarTranslucent onRequestClose={receipt.onClose}>
        <View style={styles.viewer}>
          <Text style={[styles.title, styles.viewerTitle]}>{strings.receipt}</Text>
          {receipt.uri ? <ReceiptImage uri={receipt.uri} style={styles.image} resizeMode="contain" /> : null}
          <TouchableOpacity style={[styles.button, styles.viewerButton]} onPress={receipt.onClose} accessibilityRole="button">
            <Text style={[styles.bodyBold, { color: '#FFFFFF' }]}>{t('common.close')}</Text>
          </TouchableOpacity>
        </View>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  card: { width: '100%', maxWidth: 380, maxHeight: '92%', borderRadius: 20, borderWidth: 1, padding: 16, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headerIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  title: { ...type.title, flex: 1 },
  field: { gap: 4 },
  label: { ...type.section },
  input: { ...type.body, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, minHeight: 88 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  scrollContent: { gap: 10 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 14, padding: 12 },
  centered: { alignItems: 'center', gap: 10 },
  center: { textAlign: 'center' },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 12 },
  qrFrame: { padding: 16, borderRadius: 14, backgroundColor: '#FFFFFF' },
  code: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderStyle: 'dashed', borderRadius: 14, paddingHorizontal: 18, minHeight: 48 },
  codeText: { fontSize: 22, fontWeight: '800', letterSpacing: 4 },
  row: { flexDirection: 'row', gap: 8, alignSelf: 'stretch' },
  link: { minHeight: 36, justifyContent: 'center' },
  footer: { flexDirection: 'row', gap: 10 },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 24, minHeight: 48, paddingHorizontal: 10 },
  buttonSide: { flex: 1, borderWidth: 1 },
  buttonMain: { flex: 1.6 },
  viewer: { flex: 1, backgroundColor: 'rgba(0,0,0,0.95)', alignItems: 'center', justifyContent: 'center', padding: 20, gap: 12 },
  viewerTitle: { flex: 0, color: '#FFFFFF' },
  image: { flex: 1, width: '100%' },
  viewerButton: { alignSelf: 'stretch', borderWidth: 1, borderColor: '#FFFFFF' },
  body: { ...type.body },
  bodyBold: { ...type.body, fontWeight: '700' },
  detail: { ...type.detail },
});
