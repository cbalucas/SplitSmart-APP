/** Compartir: qué mandar por WhatsApp (cuentas y/o organización) y la invitación con QR. */
import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, Modal, Pressable, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { useLanguage } from '../../../context/LanguageContext';
import { type } from '../../../design/typography';
import { ModernDetailStrings } from './strings';
import { modernStrings as codeStrings } from '../../Home/modern/strings';
import { membersStrings } from './MembersDialog';

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

const WHATSAPP = '#25D366';

export interface ShareSelection {
  /** Resumen y Detalle se excluyen; null = no mandar las cuentas */
  account: 'summary' | 'detail' | null;
  organization: boolean;
}

interface Props {
  visible: boolean;
  strings: ModernDetailStrings;
  eventName: string;
  /** Sin actividades no se ofrece la Organización */
  hasActivities: boolean;
  canInvite: boolean;
  onSend: (selection: ShareSelection) => void;
  onInvite: () => void;
  /** Sin códigos generados la opción queda deshabilitada */
  hasCodes: boolean;
  onViewCodes: () => void;
  /** Solo para el creador del evento */
  onViewMembers?: () => void;
  onClose: () => void;
}

export const ShareDialog: React.FC<Props> = ({ visible, strings, eventName, hasActivities, canInvite, onSend, onInvite, hasCodes, onViewCodes, onViewMembers, onClose }) => {
  const { theme } = useTheme();
  const { language, t } = useLanguage();
  const codes = codeStrings[language] ?? codeStrings.es;
  const members = membersStrings[language] ?? membersStrings.es;
  const [account, setAccount] = useState<ShareSelection['account']>('summary');
  const [organization, setOrganization] = useState(false);

  // Cada vez que se abre arranca en el caso más común: el resumen
  useEffect(() => {
    if (!visible) return;
    setAccount('summary');
    setOrganization(false);
  }, [visible]);

  const muted = theme.colors.onSurfaceVariant;
  const text = theme.colors.onSurface;
  const withOrganization = hasActivities && organization;
  const nothing = !account && !withOrganization;

  const option = (key: string, kind: 'radio' | 'checkbox', checked: boolean, label: string, hint: string, onPress: () => void) => {
    const icon: IconName = kind === 'radio'
      ? (checked ? 'radiobox-marked' : 'radiobox-blank')
      : (checked ? 'checkbox-marked' : 'checkbox-blank-outline');
    return (
      <TouchableOpacity
        key={key}
        style={[styles.option, checked && { backgroundColor: WHATSAPP + '14' }]}
        onPress={onPress}
        accessibilityRole={kind}
        accessibilityState={{ checked }}
      >
        <MaterialCommunityIcons name={icon} size={24} color={checked ? WHATSAPP : muted} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.bodyBold, { color: text }]}>{label}</Text>
          <Text style={[styles.detail, { color: muted }]}>{hint}</Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose}>
        <View
          style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}
          onStartShouldSetResponder={() => true}
        >
          <Text style={[styles.title, { color: text }]}>{t('events.share')}</Text>
          <Text numberOfLines={1} style={[styles.detail, { color: muted }]}>{eventName}</Text>

          <Text style={[styles.section, { color: muted }]}>{strings.sendByWhatsapp}</Text>
          {option('summary', 'radio', account === 'summary', strings.shareSummary, strings.shareSummaryHint,
            () => setAccount(current => (current === 'summary' ? null : 'summary')))}
          {option('detail', 'radio', account === 'detail', strings.shareDetail, strings.shareDetailHint,
            () => setAccount(current => (current === 'detail' ? null : 'detail')))}
          {hasActivities
            ? option('organization', 'checkbox', organization, t('organization.title'), strings.shareOrganizationHint,
              () => setOrganization(current => !current))
            : null}

          <TouchableOpacity
            style={[styles.button, { backgroundColor: WHATSAPP, opacity: nothing ? 0.45 : 1 }]}
            onPress={() => onSend({ account, organization: withOrganization })}
            disabled={nothing}
            accessibilityRole="button"
            accessibilityState={{ disabled: nothing }}
          >
            <MaterialCommunityIcons name="whatsapp" size={20} color="#FFFFFF" />
            <Text style={[styles.bodyBold, { color: '#FFFFFF' }]}>{strings.sendByWhatsapp}</Text>
          </TouchableOpacity>

          <TouchableOpacity style={[styles.invite, { borderTopColor: theme.colors.outlineVariant }]} onPress={onInvite} accessibilityRole="button">
            <View style={[styles.inviteIcon, { backgroundColor: theme.colors.violet + '22' }]}>
              <MaterialCommunityIcons name="qrcode" size={20} color={theme.colors.violet} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.bodyBold, { color: text }]}>{t('eventDetail.qrInviteButton')}</Text>
              <Text style={[styles.detail, { color: muted }]}>
                {canInvite ? `${t('eventDetail.qrPermissionEdit')} / ${t('eventDetail.qrPermissionView')}` : strings.qrNeedsGoogle}
              </Text>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={22} color={muted} />
          </TouchableOpacity>

          {canInvite ? (
            <TouchableOpacity
              style={[styles.view, { opacity: hasCodes ? 1 : 0.45 }]}
              onPress={onViewCodes}
              disabled={!hasCodes}
              accessibilityRole="button"
              accessibilityState={{ disabled: !hasCodes }}
            >
              <View style={[styles.inviteIcon, { backgroundColor: theme.colors.violet + '22' }]}>
                <MaterialCommunityIcons name="eye-outline" size={20} color={theme.colors.violet} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.bodyBold, { color: text }]}>{codes.viewQr}</Text>
                <Text style={[styles.detail, { color: muted }]}>{hasCodes ? codes.viewQrHint : codes.noQr}</Text>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={22} color={muted} />
            </TouchableOpacity>
          ) : null}

          {onViewMembers ? (
            <TouchableOpacity style={styles.view} onPress={onViewMembers} accessibilityRole="button">
              <View style={[styles.inviteIcon, { backgroundColor: theme.colors.violet + '22' }]}>
                <MaterialCommunityIcons name="account-check-outline" size={20} color={theme.colors.violet} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.bodyBold, { color: text }]}>{members.title}</Text>
                <Text style={[styles.detail, { color: muted }]}>{members.hint}</Text>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={22} color={muted} />
            </TouchableOpacity>
          ) : null}

          <TouchableOpacity style={[styles.button, styles.close, { borderColor: theme.colors.outline }]} onPress={onClose} accessibilityRole="button">
            <Text style={[styles.bodyBold, { color: text }]}>{t('common.close')}</Text>
          </TouchableOpacity>
        </View>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  card: { width: '100%', maxWidth: 360, borderRadius: 20, borderWidth: 1, padding: 16, gap: 6 },
  title: { ...type.title },
  section: { ...type.section, marginTop: 8 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 8, paddingVertical: 8, minHeight: 52, borderRadius: 12 },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 24, minHeight: 48, marginTop: 6 },
  close: { borderWidth: 1 },
  invite: { flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: 1, paddingTop: 12, marginTop: 8, minHeight: 56 },
  view: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 },
  inviteIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  bodyBold: { ...type.body, fontWeight: '700' },
  detail: { ...type.detail },
});
