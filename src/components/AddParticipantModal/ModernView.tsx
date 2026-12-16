/** Agregar participantes, diseño nuevo: popup centrado. Solo presentación; la lógica está en ./index. */
import React from 'react';
import { View, Text, TextInput, ScrollView, TouchableOpacity, Modal, KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { type } from '../../design/typography';
import { Participant } from '../../types';

const ACCENT = '#2196F3';

type Tab = 'friends' | 'new' | 'bulk';
type NewParticipant = { name: string; email: string; phone: string; alias_cbu: string };

interface Props {
  visible: boolean;
  onClose: () => void;
  tab: Tab;
  onTab: (tab: Tab) => void;

  friends: Participant[];
  search: string;
  onSearch: (value: string) => void;
  selected: Set<string>;
  onToggleFriend: (id: string) => void;
  onToggleAllFriends: () => void;
  onAddFriends: () => void;

  form: NewParticipant;
  onForm: (changes: Partial<NewParticipant>) => void;
  nameValid: boolean;
  nameMessage: string;
  saveAsFriend: boolean;
  onSaveAsFriend: (value: boolean) => void;
  onCreate: () => void;

  /** Con gastos cargados no se permite la carga de varios */
  bulkBlocked: boolean;
  onBulkBlocked: () => void;
  bulkType: 'custom' | 'generic';
  onBulkType: (value: 'custom' | 'generic') => void;
  bulkNames: string;
  onBulkNames: (value: string) => void;
  count: number;
  onCount: (value: number) => void;
  onCreateBulk: () => void;
}

export const ModernAddParticipantView: React.FC<Props> = props => {
  const { theme } = useTheme();
  const { t } = useLanguage();
  const { tab, form, selected, friends } = props;
  const [more, setMore] = React.useState(false);
  const muted = theme.colors.onSurfaceVariant;
  const text = theme.colors.onSurface;
  const line = theme.colors.outlineVariant;
  const choice = (active: boolean) => ({ borderColor: active ? ACCENT : line, backgroundColor: active ? ACCENT + '1F' : 'transparent' });

  const field = (label: string, value: string, onChange: (value: string) => void, extra: React.ComponentProps<typeof TextInput> = {}) => (
    <View style={styles.field}>
      <Text style={[styles.detail, { color: muted }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholderTextColor={muted}
        {...extra}
        style={[styles.input, { color: text, borderColor: theme.colors.outline }, extra.multiline && styles.multiline]}
      />
    </View>
  );
  const check = (on: boolean) => (
    <MaterialCommunityIcons name={on ? 'checkbox-marked' : 'checkbox-blank-outline'} size={22} color={on ? ACCENT : muted} />
  );

  const primary = tab === 'friends'
    ? {
        label: selected.size > 1 ? t('addParticipant.addFriends', { count: selected.size }) : t('addParticipant.addFriend'),
        disabled: selected.size === 0,
        onPress: props.onAddFriends,
      }
    : tab === 'new'
      ? {
          label: props.saveAsFriend ? t('addParticipant.saveAndAdd') : t('addParticipant.createAndAdd'),
          disabled: !form.name.trim(),
          onPress: props.onCreate,
        }
      : {
          label: props.bulkType === 'custom' ? t('addParticipant.createParticipants') : t('addParticipant.createGeneric', { count: props.count }),
          disabled: props.bulkType === 'custom' && !props.bulkNames.trim(),
          onPress: props.onCreateBulk,
        };

  const tabs: { key: Tab; label: string }[] = [
    { key: 'friends', label: t('addParticipant.tabFriends') },
    { key: 'new', label: t('addParticipant.tabNew') },
    { key: 'bulk', label: t('addParticipant.tabBulk') },
  ];
  const allSelected = friends.length > 0 && friends.every(f => selected.has(f.id));

  return (
    <Modal visible={props.visible} transparent animationType="fade" statusBarTranslucent onRequestClose={props.onClose}>
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: line }]}>
          <Text style={[styles.title, { color: text }]}>{t('addParticipant.title')}</Text>

          <View style={styles.tabs}>
            {tabs.map(item => {
              const blocked = item.key === 'bulk' && props.bulkBlocked;
              return (
                <TouchableOpacity
                  key={item.key}
                  style={[styles.tab, choice(tab === item.key), blocked && styles.blocked]}
                  onPress={() => (blocked ? props.onBulkBlocked() : props.onTab(item.key))}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: tab === item.key }}
                >
                  <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.tabText, { color: text }]}>{item.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            {tab === 'friends' ? (
              <>
                <TextInput
                  style={[styles.input, { color: text, borderColor: theme.colors.outline }]}
                  value={props.search}
                  onChangeText={props.onSearch}
                  placeholder={t('addParticipant.searchPlaceholder')}
                  placeholderTextColor={muted}
                />
                {friends.length === 0 ? (
                  <Text style={[styles.body, styles.centered, { color: muted }]}>
                    {props.search ? t('addParticipant.noSearchResults') : t('addParticipant.noFriends')}
                  </Text>
                ) : (
                  <>
                    {friends.length > 1 ? (
                      <TouchableOpacity style={styles.row} onPress={props.onToggleAllFriends} accessibilityRole="checkbox" accessibilityState={{ checked: allSelected }}>
                        {check(allSelected)}
                        <Text style={[styles.bodyBold, { color: text }]}>
                          {allSelected ? t('addParticipant.deselectAll') : t('addParticipant.selectAll')}
                        </Text>
                      </TouchableOpacity>
                    ) : null}
                    {friends.map(friend => (
                      <TouchableOpacity
                        key={friend.id}
                        style={[styles.row, styles.friend, { borderTopColor: line }]}
                        onPress={() => props.onToggleFriend(friend.id)}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: selected.has(friend.id) }}
                      >
                        {check(selected.has(friend.id))}
                        <View style={styles.flex}>
                          <Text style={[styles.body, { color: text }]}>{friend.name}</Text>
                          {friend.alias_cbu ? <Text style={[styles.detail, { color: muted }]}>{friend.alias_cbu}</Text> : null}
                        </View>
                      </TouchableOpacity>
                    ))}
                  </>
                )}
              </>
            ) : tab === 'new' ? (
              <>
                {field(t('addParticipant.fullNameLabel'), form.name, value => props.onForm({ name: value }), { placeholder: t('addParticipant.fullNamePlaceholder') })}
                {props.nameMessage ? (
                  <Text style={[styles.detail, { color: props.nameValid ? theme.colors.success : theme.colors.error }]}>{props.nameMessage}</Text>
                ) : null}
                {field(t('addParticipant.cbuLabel'), form.alias_cbu, value => props.onForm({ alias_cbu: value }), { placeholder: t('addParticipant.cbuPlaceholder') })}
                <TouchableOpacity style={styles.row} onPress={() => setMore(value => !value)} accessibilityRole="button" accessibilityState={{ expanded: more }}>
                  <MaterialCommunityIcons name={more ? 'chevron-up' : 'chevron-down'} size={22} color={ACCENT} />
                  <Text style={[styles.bodyBold, { color: text }]}>{t('addParticipant.optionalDataLabel')}</Text>
                </TouchableOpacity>
                {more ? (
                  <>
                    {field(t('addParticipant.phoneLabel'), form.phone, value => props.onForm({ phone: (value.startsWith('+') ? '+' : '') + value.replace(/\D/g, '').slice(0, 16) }), { placeholder: t('addParticipant.phonePlaceholder'), keyboardType: 'phone-pad' })}
                    {field(t('addParticipant.emailLabel'), form.email, value => props.onForm({ email: value.toLowerCase().replace(/\s/g, '') }), { placeholder: t('addParticipant.emailPlaceholder'), keyboardType: 'email-address', autoCapitalize: 'none' })}
                  </>
                ) : null}
                <TouchableOpacity style={styles.row} onPress={() => props.onSaveAsFriend(!props.saveAsFriend)} accessibilityRole="checkbox" accessibilityState={{ checked: props.saveAsFriend }}>
                  {check(props.saveAsFriend)}
                  <View style={styles.flex}>
                    <Text style={[styles.body, { color: text }]}>{t('addParticipant.saveAsFriend')}</Text>
                    <Text style={[styles.detail, { color: muted }]}>{t('addParticipant.saveAsFriendDesc')}</Text>
                  </View>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <View style={styles.tabs}>
                  {(['custom', 'generic'] as const).map(key => (
                    <TouchableOpacity key={key} style={[styles.tab, choice(props.bulkType === key)]} onPress={() => props.onBulkType(key)} accessibilityRole="button" accessibilityState={{ selected: props.bulkType === key }}>
                      <Text style={[styles.tabText, { color: text }]}>{t(key === 'custom' ? 'addParticipant.customNames' : 'addParticipant.generic')}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                {props.bulkType === 'custom' ? (
                  <>
                    {field(t('addParticipant.namesLabel'), props.bulkNames, props.onBulkNames, { placeholder: t('addParticipant.namesPlaceholder'), multiline: true })}
                    <Text style={[styles.detail, { color: muted }]}>{t('addParticipant.namesHint')}</Text>
                  </>
                ) : (
                  <>
                    <Text style={[styles.detail, { color: muted }]}>{t('addParticipant.quantityLabel')}</Text>
                    <View style={styles.counter}>
                      {([['minus', -1], ['plus', 1]] as const).map(([icon, step], index) => (
                        <React.Fragment key={icon}>
                          {index === 1 ? <Text style={[styles.title, styles.count, { color: text }]}>{props.count}</Text> : null}
                          <TouchableOpacity
                            style={[styles.step, { borderColor: theme.colors.outline }]}
                            onPress={() => props.onCount(Math.min(50, Math.max(1, props.count + step)))}
                            accessibilityRole="button"
                            accessibilityLabel={icon}
                          >
                            <MaterialCommunityIcons name={icon} size={22} color={ACCENT} />
                          </TouchableOpacity>
                        </React.Fragment>
                      ))}
                    </View>
                    <Text style={[styles.detail, styles.centered, { color: muted }]}>{t('addParticipant.genericPreview', { count: props.count })}</Text>
                  </>
                )}
              </>
            )}
          </ScrollView>

          <View style={styles.footer}>
            <TouchableOpacity style={[styles.button, styles.buttonSide, { borderColor: theme.colors.outline }]} onPress={props.onClose} accessibilityRole="button">
              <Text style={[styles.bodyBold, { color: text }]}>{t('common.cancel')}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.button, styles.buttonMain, { backgroundColor: ACCENT, opacity: primary.disabled ? 0.45 : 1 }]}
              onPress={primary.onPress}
              disabled={primary.disabled}
              accessibilityRole="button"
              accessibilityState={{ disabled: primary.disabled }}
            >
              <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.bodyBold, { color: '#FFFFFF' }]}>{primary.label}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: { width: '100%', maxWidth: 420, maxHeight: '90%', borderRadius: 24, borderWidth: 1, padding: 18, gap: 12 },
  tabs: { flexDirection: 'row', gap: 6 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 20, minHeight: 40, paddingHorizontal: 4 },
  tabText: { ...type.detail, fontWeight: '700' },
  blocked: { opacity: 0.4 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  content: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  friend: { borderTopWidth: 1, paddingTop: 6 },
  flex: { flex: 1 },
  centered: { textAlign: 'center' },
  field: { gap: 4 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, minHeight: 46, ...type.body },
  multiline: { minHeight: 120, textAlignVertical: 'top', paddingTop: 10 },
  counter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 20 },
  step: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  count: { minWidth: 40, textAlign: 'center' },
  footer: { flexDirection: 'row', gap: 10 },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderRadius: 24, minHeight: 48, paddingHorizontal: 8 },
  buttonSide: { flex: 1, borderWidth: 1 },
  buttonMain: { flex: 2 },
  title: { ...type.title },
  body: { ...type.body },
  bodyBold: { ...type.body, fontWeight: '700' },
  detail: { ...type.detail },
});
