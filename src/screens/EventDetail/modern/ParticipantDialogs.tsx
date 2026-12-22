/** Popups centrados de Participantes: información, edición y nombre de dependiente. Solo presentación. */
import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, ScrollView, TouchableOpacity, Modal, KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { useLanguage } from '../../../context/LanguageContext';
import { type } from '../../../design/typography';
import { Participant } from '../../../types';
import { formatMoney } from '../../../utils/amount';
import { ModernDetailStrings } from './strings';
import { ParticipantAvatar, ParticipantRow, PARTICIPANTS_COLOR, signedMoney } from './ModernParticipantsView';
import { PhoneInput } from '../../../components/PhoneInput';
import { displayName, matchesPerson } from '../../../utils/displayName';

interface DialogProps {
  visible: boolean;
  onClose: () => void;
  closeLabel: string;
  primary?: { label: string; disabled?: boolean; onPress: () => void };
  header: React.ReactNode;
  children: React.ReactNode;
}

const Dialog: React.FC<DialogProps> = ({ visible, onClose, closeLabel, primary, header, children }) => {
  const { theme } = useTheme();

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}>
          {header}
          <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
          <View style={styles.footer}>
            <TouchableOpacity style={[styles.button, styles.buttonSide, { borderColor: theme.colors.outline }]} onPress={onClose} accessibilityRole="button">
              <Text style={[styles.bodyBold, { color: theme.colors.onSurface }]}>{closeLabel}</Text>
            </TouchableOpacity>
            {primary ? (
              <TouchableOpacity
                style={[styles.button, styles.buttonMain, { backgroundColor: PARTICIPANTS_COLOR, opacity: primary.disabled ? 0.45 : 1 }]}
                onPress={primary.onPress}
                disabled={primary.disabled}
                accessibilityRole="button"
                accessibilityState={{ disabled: !!primary.disabled }}
              >
                <Text style={[styles.bodyBold, { color: '#FFFFFF' }]}>{primary.label}</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const Field: React.FC<React.ComponentProps<typeof TextInput> & { label: string }> = ({ label, ...input }) => {
  const { theme } = useTheme();
  return (
    <View style={styles.field}>
      <Text style={[styles.detail, { color: theme.colors.onSurfaceVariant }]}>{label}</Text>
      <TextInput
        placeholderTextColor={theme.colors.onSurfaceVariant}
        {...input}
        style={[styles.input, { color: theme.colors.onSurface, borderColor: theme.colors.outline }]}
      />
    </View>
  );
};

interface EditProps {
  participant: Participant | null;
  visible: boolean;
  friends: Participant[];
  onSave: (name: string, email?: string, phone?: string, aliasCbu?: string, convertToFriend?: boolean) => void;
  onClose: () => void;
}

const EditDialog: React.FC<EditProps & { strings: ModernDetailStrings }> = ({ strings, participant, visible, friends, onSave, onClose }) => {
  const { theme } = useTheme();
  const { t } = useLanguage();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [alias, setAlias] = useState('');
  const [toFriend, setToFriend] = useState(false);
  const text = theme.colors.onSurface;

  useEffect(() => {
    if (!visible || !participant) return;
    setName(participant.name || '');
    setEmail(participant.email || '');
    setPhone(participant.phone || '');
    setAlias(participant.alias_cbu || '');
    setToFriend(false);
  }, [visible, participant]);

  const duplicate = toFriend
    ? friends.find(p => p.participantType === 'friend' && p.name.trim().toLowerCase() === name.trim().toLowerCase())
    : undefined;

  return (
    <Dialog
      visible={visible}
      onClose={onClose}
      closeLabel={strings.cancel}
      primary={{ label: t('common.save'), disabled: !name.trim(), onPress: () => onSave(name, email, phone, alias, toFriend) }}
      header={<Text style={[styles.title, { color: text }]}>{t('eventDetail.editParticipantTitle')}</Text>}
    >
      <Field label={t('eventDetail.labelName')} value={name} onChangeText={setName} placeholder={t('eventDetail.placeholderName')} />
      <Field label={t('eventDetail.labelCbu')} value={alias} onChangeText={setAlias} placeholder={t('eventDetail.placeholderCbu')} />
      <PhoneInput
        label={t('eventDetail.labelPhone')}
        value={phone}
        onChange={setPhone}
      />
      <TouchableOpacity style={styles.check} onPress={() => setToFriend(value => !value)} accessibilityRole="checkbox" accessibilityState={{ checked: toFriend }}>
        <MaterialCommunityIcons name={toFriend ? 'checkbox-marked' : 'checkbox-blank-outline'} size={22} color={toFriend ? PARTICIPANTS_COLOR : theme.colors.onSurfaceVariant} />
        <View style={styles.flex}>
          <Text style={[styles.body, { color: text }]}>{t('eventDetail.convertToFriendTitle')}</Text>
          <Text style={[styles.detail, { color: theme.colors.onSurfaceVariant }]}>{t('eventDetail.convertToFriendSubtitle')}</Text>
        </View>
      </TouchableOpacity>
      {toFriend ? (
        <Field
          label={t('eventDetail.labelEmail')}
          value={email}
          keyboardType="email-address"
          autoCapitalize="none"
          placeholder={t('eventDetail.placeholderEmail')}
          onChangeText={value => setEmail(value.toLowerCase().replace(/\s/g, ''))}
        />
      ) : null}
      {duplicate ? (
        <Text style={[styles.detail, { color: '#FF9800' }]}>{t('eventDetail.duplicateFriendWarning', { name: duplicate.name })}</Text>
      ) : null}
    </Dialog>
  );
};

interface Props {
  strings: ModernDetailStrings;
  info: {
    visible: boolean;
    row: ParticipantRow | null;
    canEdit: boolean;
    onEdit: (participant: Participant) => void;
    onClose: () => void;
  };
  edit: EditProps;
  rename: {
    visible: boolean;
    value: string;
    onValue: (value: string) => void;
    onSave: () => void;
    onClose: () => void;
  };
}

export const ParticipantDialogs: React.FC<Props> = ({ strings, info, edit, rename }) => {
  const { theme } = useTheme();
  const { t, language } = useLanguage();
  const muted = theme.colors.onSurfaceVariant;
  const text = theme.colors.onSurface;
  const line = theme.colors.outlineVariant;
  const row = info.row;
  const person = row?.participant;
  const contact = person ? ([
    ['credit-card-outline', person.alias_cbu],
    ['phone-outline', person.phone],
    ['email-outline', person.email],
  ] as const).filter(([, value]) => !!value) : [];

  // La cuenta completa: pagó − le toca + devolvió − cobró ± consolidado = saldo
  const members = row && person
    ? [{ id: person.id, name: person.name, share: row.owed }, ...row.dependents.map(d => ({ id: d.participant.id, name: `↳ ${d.participant.name}`, share: d.owed }))]
    : [];
  const share = members.reduce((sum, m) => sum + m.share, 0);
  const adjustment = row ? row.balance - (row.paid - share) - row.returned + row.collected : 0;
  const balance = row?.balance ?? 0;
  const resultColor = balance > 0.01 ? theme.colors.success : balance < -0.01 ? theme.colors.error : text;

  const line_ = (label: string, value: string, strong = false) => (
    <View style={styles.row}>
      <Text style={[strong ? styles.bodyBold : styles.body, styles.flex, { color: text }]}>{label}</Text>
      <Text style={[strong ? styles.bodyBold : styles.body, { color: text }]}>{value}</Text>
    </View>
  );

  return (
    <>
      {row && person ? (
        <Dialog
          visible={info.visible}
          onClose={info.onClose}
          closeLabel={strings.close}
          primary={info.canEdit && person.participantType === 'temporary' && !person.parentParticipantId
            ? { label: strings.editParticipant, onPress: () => info.onEdit(person) }
            : undefined}
          header={(
            <View style={styles.header}>
              <ParticipantAvatar participant={person} size={48} />
              <View style={styles.flex}>
                <Text numberOfLines={2} style={[styles.title, { color: text }]}>{displayName(person)}</Text>
                <Text style={[styles.detail, { color: muted }]}>
                  {t(person.participantType === 'friend' ? 'participants.friendPermanent' : 'participants.temporaryParticipant')}
                </Text>
              </View>
            </View>
          )}
        >
          {person.participantType === 'friend' ? (
            <View style={[styles.note, { backgroundColor: PARTICIPANTS_COLOR + '1A' }]}>
              <MaterialCommunityIcons name="information-outline" size={20} color={PARTICIPANTS_COLOR} />
              <Text style={[styles.body, styles.flex, { color: text }]}>{displayName(person)} {t('message.editFriendMessage')}</Text>
            </View>
          ) : null}

          {line_(strings.paidAmount, `$${formatMoney(row.paid)}`, true)}

          <View style={[styles.group, { borderTopColor: line }]}>
            <Text accessibilityRole="header" style={[styles.shareTitle, { color: text }]}>{strings.perPerson}</Text>
            {members.map(m => (
              <View key={m.id} style={[styles.row, styles.member]}>
                <Text style={[styles.body, styles.flex, { color: text }]}>{m.name}</Text>
                <Text style={[styles.body, { color: text }]}>${formatMoney(m.share)}</Text>
              </View>
            ))}
            {members.length > 1 ? line_(strings.shareTotal, `$${formatMoney(share)}`, true) : null}
          </View>

          {row.returned > 0 || row.collected > 0 ? (
            <View style={[styles.group, { borderTopColor: line }]}>
              {row.returned > 0 ? line_(strings.returned, `$${formatMoney(row.returned)}`) : null}
              {row.collected > 0 ? line_(strings.collected, `$${formatMoney(row.collected)}`) : null}
            </View>
          ) : null}

          {Math.abs(adjustment) > 0.01 ? (
            <View style={[styles.group, { borderTopColor: line }]}>
              {line_(strings.adjustment, signedMoney(adjustment))}
            </View>
          ) : null}

          <View style={[styles.result, { backgroundColor: resultColor + '1A' }]}>
            <Text style={[styles.bodyBold, styles.flex, { color: resultColor }]}>
              {t(balance > 0.01 ? 'participants.owes' : balance < -0.01 ? 'participants.shouldPay' : 'participants.balanced')}
            </Text>
            <Text style={[styles.amount, { color: resultColor }]}>${formatMoney(Math.abs(balance))}</Text>
          </View>

          <View style={[styles.group, { borderTopColor: line }]}>
            <Text style={[styles.section, { color: muted }]}>{t('participants.contactInfo')}</Text>
            {contact.length === 0 ? (
              <Text style={[styles.body, { color: muted }]}>{t('participants.noContactInfo')}</Text>
            ) : contact.map(([icon, value]) => (
              <View key={icon} style={styles.row}>
                <MaterialCommunityIcons name={icon} size={18} color={PARTICIPANTS_COLOR} />
                <Text selectable style={[styles.body, styles.flex, { color: text }]}>{value}</Text>
              </View>
            ))}
          </View>
          {person.createdAt ? (
            <Text style={[styles.detail, { color: muted }]}>
              {t('participants.addedToEvent')}: {new Date(person.createdAt).toLocaleDateString(language)}
            </Text>
          ) : null}
        </Dialog>
      ) : null}

      <EditDialog strings={strings} {...edit} />

      <Dialog
        visible={rename.visible}
        onClose={rename.onClose}
        closeLabel={strings.cancel}
        primary={{ label: t('common.save'), disabled: !rename.value.trim(), onPress: rename.onSave }}
        header={<Text style={[styles.title, { color: text }]}>{strings.rename}</Text>}
      >
        <Field label={t('eventDetail.labelName')} value={rename.value} onChangeText={rename.onValue} autoFocus onSubmitEditing={rename.onSave} />
      </Dialog>
    </>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: { width: '100%', maxWidth: 420, maxHeight: '90%', borderRadius: 24, borderWidth: 1, padding: 18, gap: 14 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  content: { gap: 12 },
  group: { borderTopWidth: 1, paddingTop: 10, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex: { flex: 1 },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, borderRadius: 14, padding: 12 },
  result: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, padding: 14 },
  check: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  field: { gap: 4 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, minHeight: 46, ...type.body },
  footer: { flexDirection: 'row', gap: 10 },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderRadius: 24, minHeight: 48, paddingHorizontal: 8 },
  buttonSide: { flex: 1, borderWidth: 1 },
  buttonMain: { flex: 2 },
  title: { ...type.title },
  section: { ...type.section },
  shareTitle: { ...type.body, fontWeight: '800' },
  member: { paddingLeft: 12 },
  body: { ...type.body },
  bodyBold: { ...type.body, fontWeight: '700' },
  detail: { ...type.detail },
  amount: { ...type.highlight },
});
