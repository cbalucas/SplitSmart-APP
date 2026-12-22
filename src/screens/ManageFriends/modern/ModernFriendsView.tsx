import React, { useEffect, useRef, useState } from 'react';
import { View, Text, FlatList, ScrollView, TouchableOpacity, BackHandler, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { useLanguage } from '../../../context/LanguageContext';
import { Participant } from '../../../types';
import { Button, Input } from '../../../components';
import Avatar from '../../../components/Avatar';
import SearchBar from '../../../components/SearchBar';
import TutorialOverlay, { TourStep } from '../../../components/TutorialOverlay';
import { type } from '../../../design/typography';
import { ManageFriendsLanguage } from '../language';
import { NewFriendData } from '../types';
import { modernStrings } from './strings';
import { PhoneInput } from '../../../components/PhoneInput';
import { AppSwitch } from '../../../components/AppSwitch';
import { displayName, shortName } from '../../../utils/displayName';

export type FriendFilter = 'all' | 'own' | 'public' | 'private';

/** Solo presentación: el estado y las acciones son los de la pantalla clásica. */
interface Props {
  t: ManageFriendsLanguage;
  friends: Participant[];
  filtered: Participant[];
  searchQuery: string;
  onSearch: (value: string) => void;
  filter: FriendFilter;
  onFilter: (value: FriendFilter) => void;
  canEdit: (friend: Participant) => boolean;
  onPressFriend: (friend: Participant) => void;
  // Formulario
  showForm: boolean;
  editing: Participant | null;
  form: NewFriendData;
  setForm: React.Dispatch<React.SetStateAction<NewFriendData>>;
  nameState: { isValid: boolean; isChecking: boolean; message: string };
  /** Avisos de parecido con otra persona (no bloquean) */
  warnings: string[];
  submittedOnce: boolean;
  onNew: () => void;
  onCloseForm: () => void;
  onSave: () => void;
  onDeleteMany: (selected: Participant[], onDone: () => void) => void;
  currentUserId?: string;
  onDelete: (friend: Participant) => void;
  onPickAvatar: () => void;
  tour: {
    visible: boolean;
    step: number;
    onNext: () => void;
    onPrev: () => void;
    onClose: () => void;
    showForm: () => void;
  };
}

export const ModernFriendsView: React.FC<Props> = (props) => {
  const { theme } = useTheme();
  const { language } = useLanguage();
  const s = modernStrings[language] ?? modernStrings.es;
  const { t, friends, filtered, form, setForm, editing, nameState } = props;

  // Casilla que abre o no el campo del apodo
  const [useNickname, setUseNickname] = useState(!!form.nickname);
  useEffect(() => { setUseNickname(!!form.nickname); }, [editing?.id, props.showForm]);

  const searchRef = useRef<View>(null);
  const listRef = useRef<View>(null);
  const addRef = useRef<View>(null);
  const formRef = useRef<View>(null);

  // ── Selección múltiple ──
  const [selecting, setSelecting] = useState(false);
  const [selection, setSelection] = useState<string[]>([]);
  const endSelection = () => { setSelecting(false); setSelection([]); };
  const toggle = (id: string) =>
    setSelection(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  // Solo cuentan los que se ven: nunca se borra algo oculto por un filtro o la búsqueda
  const selected = filtered.filter(p => selection.includes(p.id) && props.canEdit(p));
  // "Todos" no incluye el amigo vinculado al propio usuario
  const selectAll = () =>
    setSelection(filtered.filter(p => props.canEdit(p) && !(p.userId && p.userId === props.currentUserId)).map(p => p.id));

  useEffect(() => {
    if (!selecting) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      endSelection();
      return true;
    });
    return () => sub.remove();
  }, [selecting]);

  // El tour explica la pantalla sin selección
  useEffect(() => {
    if (props.tour.visible) endSelection();
  }, [props.tour.visible]);

  // En Android, "atrás" en el formulario vuelve a la lista
  useEffect(() => {
    if (!props.showForm) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      props.onCloseForm();
      return true;
    });
    return () => sub.remove();
  }, [props.showForm, props.onCloseForm]);

  const chips: { key: FriendFilter; label: string; count: number }[] = [
    { key: 'all', label: t.filter.all, count: friends.length },
    { key: 'own', label: t.filter.own, count: friends.filter(props.canEdit).length },
    { key: 'public', label: t.filter.public, count: friends.filter(p => p.isPublic).length },
    { key: 'private', label: t.filter.private, count: friends.filter(p => !p.isPublic).length },
  ];

  const renderFriend = ({ item, index }: { item: Participant; index: number }) => {
    const editable = props.canEdit(item);
    const contact = [item.phone, item.email].filter(Boolean).join(' · ');
    return (
      <TouchableOpacity
        style={[
          styles.friend,
          { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant },
          index === 0 && styles.friendFirst,
          index === filtered.length - 1 && styles.friendLast,
        ]}
        onPress={() => (selecting ? toggle(item.id) : props.onPressFriend(item))}
        onLongPress={() => { setSelecting(true); toggle(item.id); }}
        disabled={!editable}
        activeOpacity={0.6}
        accessibilityState={selecting ? { selected: selection.includes(item.id) } : undefined}
      >
        {selecting ? (
          <MaterialCommunityIcons
            name={!editable ? 'checkbox-blank-off-outline' : selection.includes(item.id) ? 'checkbox-marked' : 'checkbox-blank-outline'}
            size={22}
            color={selection.includes(item.id) ? theme.colors.primary : theme.colors.outline}
          />
        ) : null}
        <Avatar name={shortName(item)} image={item.avatar} size="medium" />
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={[styles.friendName, { color: theme.colors.onSurface }]}>{displayName(item)}</Text>
          {item.alias_cbu ? <Text numberOfLines={1} style={[styles.detail, { color: theme.colors.onSurfaceVariant }]}>{item.alias_cbu}</Text> : null}
          {contact ? <Text numberOfLines={1} style={[styles.detail, { color: theme.colors.onSurfaceVariant }]}>{contact}</Text> : null}
          {!editable ? <Text style={[styles.detail, { color: theme.colors.primary }]}>{s.readOnly}</Text> : null}
        </View>
        <MaterialCommunityIcons
          name={item.isPublic ? 'earth' : 'lock-outline'}
          size={18}
          color={theme.colors.onSurfaceVariant}
          accessibilityLabel={item.isPublic ? t.form.visibilityPublic : t.form.visibilityPrivate}
        />
        {editable && !selecting ? <MaterialCommunityIcons name="chevron-right" size={20} color={theme.colors.onSurfaceVariant} /> : null}
      </TouchableOpacity>
    );
  };

  const list = (
    <View style={styles.flex}>
      <View ref={searchRef} collapsable={false} style={styles.search}>
        <SearchBar value={props.searchQuery} onChangeText={props.onSearch} placeholder={t.screen.searchPlaceholder} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {chips.map(chip => {
            const active = props.filter === chip.key;
            return (
              <TouchableOpacity
                key={chip.key}
                style={[
                  styles.chip,
                  { borderColor: active ? theme.colors.primary : theme.colors.outlineVariant, backgroundColor: active ? theme.colors.primary : theme.colors.surface },
                ]}
                onPress={() => props.onFilter(chip.key)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.chipText, { color: active ? theme.colors.onPrimary : theme.colors.onSurface }]}>
                  {chip.label} {chip.count}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
        {friends.length > 0 ? (
          selecting ? (
            <View style={styles.selectionBar}>
              <Text style={[styles.selectionCount, { color: theme.colors.onSurface }]}>{s.selected.replace('{n}', String(selected.length))}</Text>
              <TouchableOpacity onPress={selectAll} style={styles.link}>
                <Text style={[styles.linkText, { color: theme.colors.primary }]}>{s.selectAll}</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={endSelection} style={styles.link}>
                <Text style={[styles.linkText, { color: theme.colors.primary }]}>{s.cancel}</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.selectionBar}>
              <View style={styles.flex} />
              <TouchableOpacity onPress={() => setSelecting(true)} style={styles.link}>
                <Text style={[styles.linkText, { color: theme.colors.primary }]}>{s.select}</Text>
              </TouchableOpacity>
            </View>
          )
        ) : null}
      </View>

      <View ref={listRef} collapsable={false} style={styles.flex}>
        {friends.length === 0 ? (
          <View style={styles.empty}>
            <MaterialCommunityIcons name="account-group-outline" size={64} color={theme.colors.onSurfaceVariant} />
            <Text style={[styles.emptyTitle, { color: theme.colors.onSurface }]}>{t.empty.title}</Text>
            <Text style={[styles.emptyText, { color: theme.colors.onSurfaceVariant }]}>{t.empty.subtitle}</Text>
          </View>
        ) : (
          <FlatList
            data={filtered}
            keyExtractor={item => item.id}
            renderItem={renderFriend}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={<Text style={[styles.emptyText, { color: theme.colors.onSurfaceVariant }]}>{s.noResults}</Text>}
          />
        )}
      </View>

      <View ref={addRef} collapsable={false} style={styles.fabWrap}>
        {selecting ? (
          <TouchableOpacity
            style={[styles.fab, { backgroundColor: theme.colors.error }, selected.length === 0 && styles.disabled]}
            onPress={() => props.onDeleteMany(selected, endSelection)}
            disabled={selected.length === 0}
            accessibilityRole="button"
          >
            <MaterialCommunityIcons name="trash-can-outline" size={22} color={theme.colors.onError} />
            <Text style={[styles.fabText, { color: theme.colors.onError }]}>{s.deleteN.replace('{n}', String(selected.length))}</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={[styles.fab, { backgroundColor: theme.colors.primary }]} onPress={props.onNew} accessibilityRole="button">
            <MaterialCommunityIcons name="account-plus-outline" size={22} color={theme.colors.onPrimary} />
            <Text style={[styles.fabText, { color: theme.colors.onPrimary }]}>{s.newFriend}</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );

  const formView = (
    <View style={styles.flex}>
      <Text style={[styles.formTitle, { color: theme.colors.onSurface }]}>{editing ? t.form.editTitle : t.form.addTitle}</Text>

      <ScrollView style={styles.flex} contentContainerStyle={styles.formContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View ref={formRef} collapsable={false}>
          <View style={styles.fields}>
            <View style={styles.avatarRow}>
              <Avatar name={form.name || form.nickname || ' '} image={form.avatar} size="large" onPress={props.onPickAvatar} />
              <View style={styles.flex}>
            <Input
              label={t.form.nameLabel}
              required={!form.nickname.trim()}
              value={form.name}
              onChangeText={name => setForm(prev => ({ ...prev, name }))}
              placeholder={t.form.namePlaceholder}
              icon="account-outline"
              success={nameState.isValid && !nameState.isChecking}
              error={
                props.submittedOnce && !form.name.trim() && !form.nickname.trim()
                  ? t.alerts.error.nameRequired
                  : !nameState.isValid && !!nameState.message && !nameState.isChecking
                    ? nameState.message
                    : undefined
              }
            />
            {nameState.isChecking ? <Text style={[styles.detail, { color: theme.colors.primary }]}>{nameState.message}</Text> : null}
              {props.warnings.map(text => (
                <View key={text} style={styles.warning}>
                  <MaterialCommunityIcons name="alert-outline" size={16} color={theme.colors.warning} />
                  <Text style={[styles.detail, styles.flex, { color: theme.colors.warning }]}>{text}</Text>
                </View>
              ))}
              </View>
            </View>
            {/* La casilla y el campo del apodo van en la misma fila */}
            <View style={styles.nickRow}>
              <TouchableOpacity
                style={styles.nickToggle}
                onPress={() => {
                  const next = !useNickname;
                  setUseNickname(next);
                  if (!next) setForm(prev => ({ ...prev, nickname: '' }));
                }}
                activeOpacity={0.6}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: useNickname }}
              >
                <MaterialCommunityIcons name={useNickname ? 'checkbox-marked' : 'checkbox-blank-outline'} size={24} color={useNickname ? theme.colors.primary : theme.colors.outline} />
                <Text style={[styles.friendName, { color: theme.colors.onSurface }]}>{s.hasNickname}</Text>
              </TouchableOpacity>
              {useNickname ? (
                <View style={styles.flex}>
                  <Input
                    value={form.nickname}
                    onChangeText={nickname => setForm(prev => ({ ...prev, nickname }))}
                    placeholder={`${s.nickname} ${t.form.optional}`}
                    icon="tag-outline"
                  />
                </View>
              ) : null}
            </View>
            {useNickname ? <Text style={[styles.detail, { color: theme.colors.onSurfaceVariant }]}>{s.nicknameHint}</Text> : null}
            <Input
              label={`${t.form.cbuLabel} ${t.form.optional}`}
              value={form.alias_cbu}
              onChangeText={alias_cbu => setForm(prev => ({ ...prev, alias_cbu }))}
              placeholder={t.form.cbuPlaceholder}
              icon="bank-outline"
            />
            <PhoneInput
              label={`${t.form.phoneLabel} ${t.form.optional}`}
              value={form.phone}
              onChange={phone => setForm(prev => ({ ...prev, phone }))}
            />
            <Input
              label={`${t.form.emailLabel} ${t.form.optional}`}
              value={form.email}
              onChangeText={text => setForm(prev => ({ ...prev, email: text.toLowerCase().replace(/\s/g, '') }))}
              placeholder={t.form.emailPlaceholder}
              icon="email-outline"
              type="email"
            />
          </View>
        </View>

        {/* Tipo de amigo y eliminar en la misma línea */}
        <View style={styles.actionsRow}>
          <TouchableOpacity
            style={[styles.visibility, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}
            onPress={() => setForm(prev => ({ ...prev, is_public: !prev.is_public }))}
            activeOpacity={0.6}
            accessibilityRole="switch"
            accessibilityState={{ checked: form.is_public }}
          >
            <MaterialCommunityIcons name={form.is_public ? 'earth' : 'lock-outline'} size={22} color={theme.colors.primary} />
            <View style={styles.flex}>
              <Text style={[styles.friendName, { color: theme.colors.onSurface }]}>
                {form.is_public ? t.form.visibilityPublic : t.form.visibilityPrivate}
              </Text>
              <Text style={[styles.detail, { color: theme.colors.onSurfaceVariant }]}>
                {form.is_public ? t.form.visibilityPublicDesc : t.form.visibilityPrivateDesc}
              </Text>
            </View>
            {/* El toque lo maneja la tarjeta: el Switch solo muestra el estado */}
            <View pointerEvents="none">
              <AppSwitch value={form.is_public} trackColor={{ false: theme.colors.outline, true: theme.colors.primary }} />
            </View>
          </TouchableOpacity>

          {editing ? (
            <TouchableOpacity
              style={[styles.deleteButton, { backgroundColor: theme.colors.surface, borderColor: theme.colors.error }]}
              onPress={() => props.onDelete(editing)}
              accessibilityRole="button"
            >
              <MaterialCommunityIcons name="trash-can-outline" size={22} color={theme.colors.error} />
              <Text style={[styles.detail, { color: theme.colors.error, fontWeight: '700' }]}>{t.buttons.delete}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </ScrollView>

      <View style={[styles.footer, { borderTopColor: theme.colors.outlineVariant }]}>
        <Button title={t.buttons.cancel} variant="outlined" onPress={props.onCloseForm} style={styles.footerButton} />
        <Button title={editing ? t.buttons.save : t.buttons.add} variant="filled" onPress={props.onSave} style={styles.footerButton} />
      </View>
    </View>
  );

  const tourSteps: TourStep[] = [
    { ref: searchRef, titleKey: 'tour.friendsModern.search.title', descKey: 'tour.friendsModern.search.desc', popupPosition: 'below' },
    { ref: listRef, titleKey: 'tour.friendsModern.list.title', descKey: 'tour.friendsModern.list.desc', popupPosition: 'center' },
    { ref: addRef, titleKey: 'tour.friendsModern.add.title', descKey: 'tour.friendsModern.add.desc', popupPosition: 'above' },
    { ref: formRef, titleKey: 'tour.friendsModern.form.title', descKey: 'tour.friendsModern.form.desc', popupPosition: 'below', onBeforeShow: props.tour.showForm, delay: 350 },
  ];

  return (
    <View style={styles.flex}>
      {props.showForm ? formView : list}
      <TutorialOverlay
        visible={props.tour.visible}
        steps={tourSteps}
        currentStep={props.tour.step}
        onNext={props.tour.onNext}
        onPrev={props.tour.onPrev}
        onClose={props.tour.onClose}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  // Debajo del "Válido" del nombre, alineado con su ícono y pegado a él
  warning: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: 2 },
  nickRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  nickToggle: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  flex: { flex: 1 },
  search: { paddingHorizontal: 16, paddingTop: 12 },
  chips: { gap: 8, paddingVertical: 10 },
  chip: { borderWidth: 1, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 7 },
  chipText: { ...type.detail, fontWeight: '700' },
  listContent: { paddingHorizontal: 16, paddingBottom: 96 },
  // Las filas forman una sola tarjeta: bordes laterales en todas y redondeo en los extremos
  friend: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderLeftWidth: 1, borderRightWidth: 1, borderBottomWidth: 1 },
  friendFirst: { borderTopWidth: 1, borderTopLeftRadius: 16, borderTopRightRadius: 16 },
  friendLast: { borderBottomLeftRadius: 16, borderBottomRightRadius: 16 },
  friendName: { ...type.body, fontWeight: '700' },
  detail: { ...type.detail, marginTop: 2 },
  empty: { alignItems: 'center', paddingHorizontal: 32, paddingTop: 48 },
  emptyTitle: { ...type.title, textAlign: 'center', marginTop: 12 },
  emptyText: { ...type.body, textAlign: 'center', marginTop: 8 },
  fabWrap: { position: 'absolute', right: 16, bottom: 16 },
  fab: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 28, paddingHorizontal: 20, paddingVertical: 14, elevation: 4 },
  fabText: { ...type.body, fontWeight: '700' },
  formTitle: { ...type.title, paddingHorizontal: 16, paddingVertical: 12 },
  formContent: { paddingTop: 8, paddingBottom: 16 },
  avatarRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  selectionBar: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingBottom: 8 },
  selectionCount: { ...type.body, flex: 1, fontWeight: '700' },
  link: { paddingVertical: 4 },
  linkText: { ...type.body, fontWeight: '700' },
  disabled: { opacity: 0.4 },
  fields: { paddingHorizontal: 16, gap: 10, marginBottom: 18 },
  actionsRow: { flexDirection: 'row', alignItems: 'stretch', gap: 10, marginHorizontal: 16 },
  visibility: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 10 },
  deleteButton: { alignItems: 'center', justifyContent: 'center', gap: 2, borderWidth: 1, borderRadius: 16, paddingHorizontal: 14, minWidth: 82 },
  footer: { flexDirection: 'row', gap: 12, padding: 16, borderTopWidth: 1 },
  footerButton: { flex: 1 },
});
