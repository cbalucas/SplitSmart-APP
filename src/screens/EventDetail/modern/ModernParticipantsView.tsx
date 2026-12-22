import React, { useState } from 'react';
import { View, Text, TextInput, ScrollView, TouchableOpacity, Image, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { useLanguage } from '../../../context/LanguageContext';
import { type } from '../../../design/typography';
import { EventMenu, MenuAction } from '../../Home/modern/EventMenu';
import { ModernDetailStrings } from './strings';
import { Participant } from '../../../types';
import { formatMoney } from '../../../utils/amount';
import { displayName, matchesPerson, shortName } from '../../../utils/displayName';

export const PARTICIPANTS_COLOR = '#2196F3';

/** Números de un titular (con sus dependientes incluidos en el saldo) */
export interface ParticipantRow {
  participant: Participant;
  paid: number;
  owed: number;
  /** Pagos de deudas ya marcados, del titular y sus dependientes: lo que devolvió y lo que cobró */
  returned: number;
  collected: number;
  /** Lo que todavía le toca, descontando lo consolidado */
  effectiveOwed: number;
  forgiven: number;
  consolidated: boolean;
  balance: number;
  /** Saldo del titular sin sus dependientes */
  ownBalance: number;
  dependents: { participant: Participant; owed: number; balance: number }[];
}

export const signedMoney = (value: number) =>
  value > 0.01 ? `+$${formatMoney(value)}` : value < -0.01 ? `-$${formatMoney(Math.abs(value))}` : `$${formatMoney(0)}`;

export const ParticipantAvatar: React.FC<{ participant: Participant; size?: number }> = ({ participant, size = 40 }) => {
  const round = { width: size, height: size, borderRadius: size / 2 };
  const initials = shortName(participant).trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();

  return (
    <View style={round}>
      {participant.avatar ? (
        <Image source={{ uri: participant.avatar }} style={round} />
      ) : (
        <View style={[styles.initials, round, { backgroundColor: PARTICIPANTS_COLOR + '22' }]}>
          <Text style={[styles.bodyBold, { color: PARTICIPANTS_COLOR, fontSize: size * 0.36 }]}>{initials}</Text>
        </View>
      )}
      {participant.participantType === 'friend' ? (
        <View style={styles.badge}>
          <MaterialCommunityIcons name="heart" size={10} color="#FFFFFF" />
        </View>
      ) : null}
    </View>
  );
};

interface Props {
  strings: ModernDetailStrings;
  barRef: React.RefObject<View | null>;
  listRef: React.RefObject<View | null>;
  /** Los que pasan la búsqueda */
  rows: ParticipantRow[];
  /** Total de titulares, sin filtrar */
  total: number;
  manageable: boolean;
  search: string;
  onSearch: (value: string) => void;

  selectMode: boolean;
  selectedIds: Set<string>;
  onStartSelect: (participantId: string) => void;
  onCancelSelect: () => void;
  onToggleSelect: (participantId: string) => void;
  onToggleAll: () => void;
  onDeleteSelected: () => void;
  /** Quien ya puso plata no se puede eliminar */
  onCannotDelete: (participant: Participant) => void;

  onAdd: () => void;
  onInfo: (row: ParticipantRow) => void;
  onEdit: (participant: Participant) => void;
  onDelete: (participant: Participant) => void;
  onAddDependent: (participant: Participant) => void;
  onRenameDependent: (participant: Participant) => void;
  onDeleteDependent: (participant: Participant) => void;
}

export const ModernParticipantsView: React.FC<Props> = props => {
  const { theme } = useTheme();
  const { t } = useLanguage();
  const { strings, rows, total, manageable, selectMode, selectedIds } = props;
  const [menuRow, setMenuRow] = useState<ParticipantRow | null>(null);
  const [menuDependent, setMenuDependent] = useState<Participant | null>(null);
  const muted = theme.colors.onSurfaceVariant;
  const text = theme.colors.onSurface;
  const line = theme.colors.outlineVariant;
  const card = { backgroundColor: theme.colors.surface, borderColor: line };
  const selectable = rows.filter(row => row.paid <= 0).map(row => row.participant.id);
  const allSelected = selectable.length > 0 && selectable.every(id => selectedIds.has(id));

  const balanceColor = (value: number) => (value > 0.01 ? theme.colors.success : value < -0.01 ? theme.colors.error : muted);
  const balanceLabel = (value: number) =>
    t(value > 0.01 ? 'participants.owes' : value < -0.01 ? 'participants.shouldPay' : 'participants.balanced');

  // Primero se cierra el menú y después se abre el popup o el aviso
  const later = (action: () => void) => setTimeout(action, 250);

  const rowActions = (row: ParticipantRow): MenuAction[] => {
    const { participant } = row;
    return [
      { icon: 'information-outline', color: PARTICIPANTS_COLOR, label: strings.viewInfo, onPress: () => later(() => props.onInfo(row)) },
      // En un amigo, "Editar" avisa que se hace desde Mis Amigos y ofrece ir
      { icon: 'pencil-outline', color: '#FF9800', label: strings.editParticipant, onPress: () => later(() => props.onEdit(participant)) },
      { icon: 'account-plus-outline', color: '#4CAF50', label: strings.addDependent, hint: strings.addDependentHint, onPress: () => props.onAddDependent(participant) },
      { icon: 'checkbox-multiple-marked-outline', color: '#7E57C2', label: strings.selectSeveral, onPress: () => props.onStartSelect(row.paid > 0 ? '' : participant.id) },
      {
        icon: 'trash-can-outline', color: theme.colors.error, label: strings.removeParticipant,
        hint: row.paid > 0 ? strings.hasPayments : undefined, disabled: row.paid > 0,
        onPress: () => later(() => props.onDelete(participant)),
      },
    ];
  };

  const check = (on: boolean, locked = false) => (
    <MaterialCommunityIcons
      name={locked ? 'lock-outline' : on ? 'checkbox-marked-circle' : 'checkbox-blank-circle-outline'}
      size={24}
      color={on ? PARTICIPANTS_COLOR : muted}
    />
  );

  return (
    <View style={styles.container}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View ref={props.listRef} collapsable={false}>
          {total > 0 ? (
            <View style={[styles.search, card]}>
              <MaterialCommunityIcons name="magnify" size={20} color={muted} />
              <TextInput
                style={[styles.body, styles.searchInput, { color: text }]}
                value={props.search}
                onChangeText={props.onSearch}
                placeholder={t('participants.search')}
                placeholderTextColor={muted}
              />
              {props.search ? (
                <TouchableOpacity onPress={() => props.onSearch('')} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} accessibilityRole="button" accessibilityLabel={strings.clearSearch}>
                  <MaterialCommunityIcons name="close-circle" size={18} color={muted} />
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}

          {selectMode ? (
            <TouchableOpacity style={[styles.card, styles.selectAll, card]} onPress={props.onToggleAll} accessibilityRole="checkbox" accessibilityState={{ checked: allSelected }}>
              <MaterialCommunityIcons
                name={allSelected ? 'checkbox-marked-circle' : selectedIds.size > 0 ? 'minus-circle-outline' : 'checkbox-blank-circle-outline'}
                size={24}
                color={PARTICIPANTS_COLOR}
              />
              <Text style={[styles.bodyBold, { color: text }]}>
                {selectedIds.size > 0
                  ? t('participants.selectedCount', { count: selectedIds.size, plural: selectedIds.size !== 1 ? 's' : '' })
                  : t('participants.selectAll')}
              </Text>
            </TouchableOpacity>
          ) : total > 0 ? (
            <View style={styles.caption}>
              <Text style={[styles.section, { color: muted }]}>
                {t('participants.title')} · {rows.length !== total ? `${rows.length} / ${total}` : total}
              </Text>
              <Text style={[styles.detail, { color: muted }]}>{strings.participantHint}</Text>
            </View>
          ) : null}

          {rows.length === 0 ? (
            <View style={[styles.card, styles.empty, card]}>
              <MaterialCommunityIcons name="account-group-outline" size={32} color={muted} />
              <Text style={[styles.body, styles.centered, { color: text }]}>
                {total === 0 ? t('participants.noParticipants') : strings.noMatches}
              </Text>
              {total === 0 ? <Text style={[styles.detail, styles.centered, { color: muted }]}>{t('participants.noParticipantsDesc')}</Text> : null}
            </View>
          ) : rows.map(row => {
            const { participant } = row;
            const locked = row.paid > 0;
            const selected = selectedIds.has(participant.id);
            return (
              <View key={participant.id} style={[styles.card, card, selectMode && selected && { borderColor: PARTICIPANTS_COLOR }]}>
                <TouchableOpacity
                  style={[styles.item, selectMode && locked && styles.locked]}
                  activeOpacity={0.7}
                  onPress={() => {
                    if (!selectMode) props.onInfo(row);
                    else if (locked) props.onCannotDelete(participant);
                    else props.onToggleSelect(participant.id);
                  }}
                  onLongPress={() => { if (manageable && !selectMode && !locked) props.onStartSelect(participant.id); }}
                  accessibilityRole={selectMode ? 'checkbox' : 'button'}
                  accessibilityState={selectMode ? { checked: selected, disabled: locked } : undefined}
                >
                  {selectMode ? check(selected, locked) : null}
                  <ParticipantAvatar participant={participant} />
                  <View style={styles.itemText}>
                    <Text numberOfLines={2} style={[styles.bodyBold, { color: text }]}>{displayName(participant)}</Text>
                    <View style={styles.amountLine}>
                      <MaterialCommunityIcons name="cash" size={16} color={theme.colors.success} />
                      <Text style={[styles.detail, { color: muted }]}>{strings.paidAmount} ${formatMoney(row.paid)}</Text>
                    </View>
                    <View style={styles.amountLine}>
                      <MaterialCommunityIcons name="account-outline" size={16} color={PARTICIPANTS_COLOR} />
                      <Text style={[styles.detail, { color: muted }]}>{strings.perPerson} ${formatMoney(row.effectiveOwed)}</Text>
                    </View>
                    {row.returned > 0 ? (
                      <View style={styles.amountLine}>
                        <MaterialCommunityIcons name="arrow-up-circle-outline" size={16} color={theme.colors.error} />
                        <Text style={[styles.detail, { color: muted }]}>{strings.returned} ${formatMoney(row.returned)}</Text>
                      </View>
                    ) : null}
                    {row.collected > 0 ? (
                      <View style={styles.amountLine}>
                        <MaterialCommunityIcons name="arrow-down-circle-outline" size={16} color={theme.colors.success} />
                        <Text style={[styles.detail, { color: muted }]}>{strings.collected} ${formatMoney(row.collected)}</Text>
                      </View>
                    ) : null}
                    {participant.alias_cbu ? (
                      <Text numberOfLines={1} style={[styles.detail, { color: muted }]}>{strings.alias}: {participant.alias_cbu}</Text>
                    ) : null}
                    {row.consolidated ? (
                      <Text style={[styles.detail, { color: '#FF9800', fontWeight: '700' }]}>
                        {row.forgiven > 0 ? `${strings.forgivenDebt} ($${formatMoney(row.forgiven)})` : strings.paidByOther}
                      </Text>
                    ) : null}
                  </View>
                  <View style={styles.balance}>
                    <Text style={[styles.bodyBold, { color: balanceColor(row.balance) }]}>{signedMoney(row.balance)}</Text>
                    <Text style={[styles.detail, { color: balanceColor(row.balance) }]}>{balanceLabel(row.balance)}</Text>
                  </View>
                  {manageable && !selectMode ? (
                    <TouchableOpacity onPress={() => setMenuRow(row)} hitSlop={{ top: 12, bottom: 12, left: 8, right: 12 }} accessibilityRole="button" accessibilityLabel={strings.options}>
                      <MaterialCommunityIcons name="dots-vertical" size={22} color={muted} />
                    </TouchableOpacity>
                  ) : null}
                </TouchableOpacity>

                {row.dependents.map(({ participant: dependent, balance }) => {
                  const on = selectedIds.has(dependent.id);
                  return (
                    <TouchableOpacity
                      key={dependent.id}
                      style={[styles.dependent, { borderTopColor: line }]}
                      disabled={!manageable}
                      onPress={() => (selectMode ? props.onToggleSelect(dependent.id) : setMenuDependent(dependent))}
                      accessibilityRole={selectMode ? 'checkbox' : 'button'}
                      accessibilityState={selectMode ? { checked: on } : undefined}
                    >
                      {selectMode ? check(on) : <MaterialCommunityIcons name="account-child-outline" size={20} color={muted} />}
                      <Text numberOfLines={1} style={[styles.body, styles.flex, { color: text }]}>{dependent.name}</Text>
                      <Text style={[styles.detail, { color: balanceColor(balance) }]}>{signedMoney(balance)}</Text>
                      {manageable && !selectMode ? <MaterialCommunityIcons name="dots-vertical" size={20} color={muted} /> : null}
                    </TouchableOpacity>
                  );
                })}
              </View>
            );
          })}
        </View>
      </ScrollView>

      {manageable ? (
        <View ref={props.barRef} collapsable={false} style={styles.bar}>
          {selectMode ? (
            <>
              <TouchableOpacity style={[styles.button, styles.buttonSide, { borderColor: theme.colors.outline }]} onPress={props.onCancelSelect} accessibilityRole="button">
                <Text style={[styles.bodyBold, { color: text }]}>{strings.cancel}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.button, styles.buttonMain, { backgroundColor: theme.colors.error, opacity: selectedIds.size === 0 ? 0.45 : 1 }]}
                onPress={props.onDeleteSelected}
                disabled={selectedIds.size === 0}
                accessibilityRole="button"
                accessibilityState={{ disabled: selectedIds.size === 0 }}
              >
                <MaterialCommunityIcons name="trash-can-outline" size={20} color="#FFFFFF" />
                <Text style={[styles.bodyBold, { color: '#FFFFFF' }]}>{t('common.delete')}</Text>
              </TouchableOpacity>
            </>
          ) : (
            <TouchableOpacity style={[styles.button, styles.buttonMain, { backgroundColor: PARTICIPANTS_COLOR }]} onPress={props.onAdd} accessibilityRole="button">
              <MaterialCommunityIcons name="account-plus-outline" size={20} color="#FFFFFF" />
              <Text style={[styles.bodyBold, { color: '#FFFFFF' }]}>{strings.addParticipant}</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : null}

      <EventMenu
        visible={menuRow !== null}
        title={(menuRow ? displayName(menuRow.participant) : undefined) ?? ''}
        subtitle={menuRow ? `${balanceLabel(menuRow.balance)} ${signedMoney(menuRow.balance)}` : ''}
        closeLabel={strings.cancel}
        actions={menuRow ? rowActions(menuRow) : []}
        onClose={() => setMenuRow(null)}
      />
      <EventMenu
        visible={menuDependent !== null}
        title={menuDependent?.name ?? ''}
        subtitle={strings.dependent}
        closeLabel={strings.cancel}
        actions={menuDependent ? [
          { icon: 'pencil-outline', color: '#FF9800', label: strings.rename, onPress: () => later(() => props.onRenameDependent(menuDependent)) },
          { icon: 'trash-can-outline', color: theme.colors.error, label: strings.removeParticipant, onPress: () => later(() => props.onDeleteDependent(menuDependent)) },
        ] : []}
        onClose={() => setMenuDependent(null)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { flex: 1 },
  content: { paddingTop: 8, paddingBottom: 12 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginBottom: 10, paddingHorizontal: 14, borderRadius: 24, borderWidth: 1, minHeight: 48 },
  searchInput: { flex: 1, paddingVertical: 8 },
  caption: { marginHorizontal: 20, marginBottom: 8, gap: 2 },
  card: { marginHorizontal: 16, marginBottom: 10, borderRadius: 16, borderWidth: 1 },
  selectAll: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 52 },
  empty: { alignItems: 'center', gap: 8, padding: 24 },
  centered: { textAlign: 'center' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  locked: { opacity: 0.5 },
  initials: { alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', right: -2, bottom: -2, width: 16, height: 16, borderRadius: 8, backgroundColor: '#E91E63', alignItems: 'center', justifyContent: 'center' },
  itemText: { flex: 1, gap: 2 },
  amountLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  balance: { alignItems: 'flex-end' },
  dependent: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, paddingLeft: 40, paddingRight: 14, minHeight: 48 },
  flex: { flex: 1 },
  bar: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 8 },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 24, minHeight: 48, paddingHorizontal: 8 },
  buttonSide: { flex: 1, borderWidth: 1 },
  buttonMain: { flex: 2 },
  section: { ...type.section },
  body: { ...type.body },
  bodyBold: { ...type.body, fontWeight: '700' },
  detail: { ...type.detail },
});
