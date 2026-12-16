import React, { useState } from 'react';
import { View, Text, TextInput, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { useLanguage } from '../../../context/LanguageContext';
import { type } from '../../../design/typography';
import { EventMenu } from '../../Home/modern/EventMenu';
import { ModernDetailStrings } from './strings';
import { Expense } from '../../../types';
import { formatMoney } from '../../../utils/amount';
import { categoryColor } from '../../CreateExpense/types';
import type { ActivityIconName } from '../../../constants/activityIcons';

export const EXPENSES_COLOR = '#FF9800';

interface Props {
  strings: ModernDetailStrings;
  barRef: React.RefObject<View | null>;
  listRef: React.RefObject<View | null>;
  /** Los que pasan la búsqueda */
  expenses: Expense[];
  /** Total de gastos del evento, sin filtrar */
  total: number;
  currency: string;
  editable: boolean;
  hasParticipants: boolean;
  nameOf: (participantId: string) => string | undefined;
  iconOf: (expense: Expense) => ActivityIconName;
  /** Entre cuántos se divide y quiénes quedaron afuera */
  splitOf: (expenseId: string) => { count: number; excluded: string[] };
  search: string;
  onSearch: (value: string) => void;

  selectMode: boolean;
  selectedIds: Set<string>;
  onStartSelect: (expenseId: string) => void;
  onCancelSelect: () => void;
  onToggleSelect: (expenseId: string) => void;
  onToggleAll: () => void;
  onDeleteSelected: () => void;

  onAdd: () => void;
  /** Sin actividades en Organización no se ofrece */
  onFromOrganization?: () => void;
  onGoToParticipants: () => void;
  onDetail: (expense: Expense) => void;
  onReceipt: (uri: string) => void;
  onEdit: (expense: Expense) => void;
  onDelete: (expense: Expense) => void;
}

export const ModernExpensesView: React.FC<Props> = props => {
  const { theme } = useTheme();
  const { t } = useLanguage();
  const { strings, expenses, total, currency, editable, selectMode, selectedIds } = props;
  const [menuExpense, setMenuExpense] = useState<Expense | null>(null);
  const muted = theme.colors.onSurfaceVariant;
  const text = theme.colors.onSurface;
  const card = { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant };
  const allSelected = expenses.length > 0 && expenses.every(e => selectedIds.has(e.id));

  const payerNames = (expense: Expense) =>
    expense.payers && expense.payers.length > 1
      ? expense.payers.map(p => props.nameOf(p.participantId) || p.participantName || '?')
      : [props.nameOf(expense.payerId) || '?'];

  const paidBy = (expense: Expense) => {
    const names = payerNames(expense);
    const shown = names.length > 2 ? `${names.slice(0, 2).join(', ')} +${names.length - 2}` : names.join(', ');
    return `${t('expenses.paidBy')}: ${shown}`;
  };

  // Primero se cierra el menú y después se abre el popup o el aviso
  const fromMenu = (action: (expense: Expense) => void) => {
    const expense = menuExpense;
    if (expense) setTimeout(() => action(expense), 250);
  };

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
                placeholder={t('expenses.search')}
                placeholderTextColor={muted}
                returnKeyType="search"
              />
              {props.search ? (
                <TouchableOpacity
                  onPress={() => props.onSearch('')}
                  hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                  accessibilityRole="button"
                  accessibilityLabel={strings.clearSearch}
                >
                  <MaterialCommunityIcons name="close-circle" size={18} color={muted} />
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}

          {selectMode ? (
            <TouchableOpacity
              style={[styles.card, styles.selectAll, card]}
              onPress={props.onToggleAll}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: allSelected }}
            >
              <MaterialCommunityIcons
                name={allSelected ? 'checkbox-marked-circle' : selectedIds.size > 0 ? 'minus-circle-outline' : 'checkbox-blank-circle-outline'}
                size={24}
                color={EXPENSES_COLOR}
              />
              <Text style={[styles.bodyBold, { color: text }]}>
                {selectedIds.size > 0
                  ? t('expenses.selectedCount', { count: selectedIds.size, plural: selectedIds.size !== 1 ? 's' : '' })
                  : t('expenses.selectAll')}
              </Text>
            </TouchableOpacity>
          ) : total > 0 ? (
            <View style={styles.caption}>
              <Text style={[styles.section, { color: muted }]}>
                {t('expenses.title')} · {expenses.length !== total ? `${expenses.length} / ${total}` : total}
              </Text>
              <Text style={[styles.detail, { color: muted }]}>{strings.expenseHint}</Text>
            </View>
          ) : null}

          {total === 0 ? (
            <View style={[styles.card, styles.empty, card]}>
              <View style={[styles.emptyIcon, { backgroundColor: EXPENSES_COLOR + '22' }]}>
                <MaterialCommunityIcons name="receipt" size={28} color={EXPENSES_COLOR} />
              </View>
              <Text style={[styles.body, styles.centered, { color: text }]}>{t('expenses.noExpenses')}</Text>
              {props.hasParticipants ? (
                <Text style={[styles.detail, styles.centered, { color: muted }]}>{t('expenses.noExpensesDesc')}</Text>
              ) : (
                <TouchableOpacity onPress={props.onGoToParticipants} style={styles.link} accessibilityRole="button">
                  <Text style={[styles.body, styles.centered, { color: theme.colors.primary, fontWeight: '700' }]}>
                    {t('expenses.noParticipantsForExpenses')}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          ) : expenses.length === 0 ? (
            <View style={[styles.card, styles.empty, card]}>
              <MaterialCommunityIcons name="filter-remove-outline" size={32} color={muted} />
              <Text style={[styles.body, styles.centered, { color: text }]}>{t('expenses.noResults')}</Text>
              <Text style={[styles.detail, styles.centered, { color: muted }]}>{t('expenses.noResultsDesc')}</Text>
            </View>
          ) : expenses.map(expense => {
            const selected = selectedIds.has(expense.id);
            const color = categoryColor(expense.category);
            const { count, excluded } = props.splitOf(expense.id);
            return (
              <TouchableOpacity
                key={expense.id}
                style={[styles.card, styles.item, card, selectMode && selected && { borderColor: EXPENSES_COLOR }]}
                activeOpacity={0.7}
                onPress={() => (selectMode ? props.onToggleSelect(expense.id) : props.onDetail(expense))}
                onLongPress={() => { if (editable && !selectMode) props.onStartSelect(expense.id); }}
                accessibilityRole={selectMode ? 'checkbox' : 'button'}
                accessibilityState={selectMode ? { checked: selected } : undefined}
              >
                {selectMode ? (
                  <MaterialCommunityIcons
                    name={selected ? 'checkbox-marked-circle' : 'checkbox-blank-circle-outline'}
                    size={24}
                    color={selected ? EXPENSES_COLOR : muted}
                  />
                ) : null}
                <View style={[styles.itemIcon, { backgroundColor: color }]}>
                  <MaterialCommunityIcons name={props.iconOf(expense)} size={20} color="#1F1F1F" />
                </View>
                <View style={styles.itemText}>
                  <View style={styles.row}>
                    <Text numberOfLines={2} style={[styles.bodyBold, styles.flex, { color: text }]}>{expense.description}</Text>
                    <Text style={[styles.bodyBold, { color: expense.amount > 0 ? text : EXPENSES_COLOR }]}>
                      {expense.amount > 0 ? `$${formatMoney(expense.amount)}` : strings.missingAmount}
                    </Text>
                  </View>
                  <Text numberOfLines={1} style={[styles.detail, { color: muted }]}>{paidBy(expense)}</Text>
                  <View style={styles.row}>
                    <Text style={[styles.detail, styles.flex, { color: muted }]}>
                      {excluded.length === 0 ? strings.splitEveryone : strings.splitAmong.replace('{n}', String(count))}
                    </Text>
                    {expense.originalAmount != null && expense.currency !== currency ? (
                      <Text style={[styles.detail, { color: muted }]}>{expense.currency} {formatMoney(expense.originalAmount)}</Text>
                    ) : null}
                    {expense.receiptImage && !selectMode ? (
                      <TouchableOpacity
                        onPress={() => props.onReceipt(expense.receiptImage!)}
                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                        accessibilityRole="button"
                        accessibilityLabel={strings.viewReceipt}
                      >
                        <MaterialCommunityIcons name="camera-outline" size={18} color="#2196F3" />
                      </TouchableOpacity>
                    ) : null}
                  </View>
                  {excluded.length > 0 ? (
                    <View style={styles.excluded}>
                      <MaterialCommunityIcons name="account-off-outline" size={14} color={theme.colors.error} />
                      <Text style={[styles.detail, styles.flex, { color: theme.colors.error }]}>
                        {strings.notIncluded.replace('{names}', excluded.join(', '))}
                      </Text>
                    </View>
                  ) : null}
                </View>
                {editable && !selectMode ? (
                  <TouchableOpacity
                    onPress={() => setMenuExpense(expense)}
                    hitSlop={{ top: 12, bottom: 12, left: 8, right: 12 }}
                    accessibilityRole="button"
                    accessibilityLabel={strings.options}
                  >
                    <MaterialCommunityIcons name="dots-vertical" size={22} color={muted} />
                  </TouchableOpacity>
                ) : null}
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>

      {editable ? (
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
            <>
            {props.onFromOrganization && props.hasParticipants ? (
              <TouchableOpacity style={[styles.button, styles.buttonSide, { borderColor: theme.colors.outline }]} onPress={props.onFromOrganization} accessibilityRole="button">
                <MaterialCommunityIcons name="clipboard-arrow-down-outline" size={20} color={EXPENSES_COLOR} />
                <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.bodyBold, styles.shrink, { color: text }]}>{strings.fromOrganization}</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity
              style={[styles.button, styles.buttonMain, { backgroundColor: EXPENSES_COLOR, opacity: props.hasParticipants ? 1 : 0.45 }]}
              onPress={props.onAdd}
              disabled={!props.hasParticipants}
              accessibilityRole="button"
              accessibilityState={{ disabled: !props.hasParticipants }}
            >
              <MaterialCommunityIcons name="plus" size={20} color="#1F1F1F" />
              <Text numberOfLines={1} style={[styles.bodyBold, { color: '#1F1F1F' }]}>{strings.addExpense}</Text>
            </TouchableOpacity>
            </>
          )}
        </View>
      ) : null}

      <EventMenu
        visible={menuExpense !== null}
        title={menuExpense?.description ?? ''}
        subtitle={menuExpense ? `$${formatMoney(menuExpense.amount)} ${currency}` : ''}
        closeLabel={strings.cancel}
        actions={[
          { icon: 'eye-outline', color: '#2196F3', label: strings.viewDetail, onPress: () => fromMenu(props.onDetail) },
          { icon: 'pencil-outline', color: EXPENSES_COLOR, label: strings.editExpense, onPress: () => fromMenu(props.onEdit) },
          { icon: 'checkbox-multiple-marked-outline', color: '#7E57C2', label: strings.selectSeveral, onPress: () => menuExpense && props.onStartSelect(menuExpense.id) },
          { icon: 'trash-can-outline', color: theme.colors.error, label: strings.deleteExpense, onPress: () => fromMenu(props.onDelete) },
        ]}
        onClose={() => setMenuExpense(null)}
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
  emptyIcon: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  link: { paddingVertical: 6 },
  centered: { textAlign: 'center' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  itemIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  itemText: { flex: 1, gap: 3 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  excluded: { flexDirection: 'row', alignItems: 'flex-start', gap: 4 },
  bar: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 8 },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 24, minHeight: 48, paddingHorizontal: 8 },
  buttonSide: { flex: 1, borderWidth: 1 },
  buttonMain: { flex: 1.3 },
  shrink: { flexShrink: 1 },
  section: { ...type.section },
  body: { ...type.body },
  bodyBold: { ...type.body, fontWeight: '700' },
  detail: { ...type.detail },
});
