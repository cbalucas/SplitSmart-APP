/** Detalle de un gasto en un popup centrado. Solo presentación. */
import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, Modal, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { useLanguage } from '../../../context/LanguageContext';
import { type } from '../../../design/typography';
import ReceiptImage from '../../../components/ReceiptImage';
import { Activity, Expense, Participant, Split } from '../../../types';
import { formatMoney } from '../../../utils/amount';
import { categoryColor } from '../../CreateExpense/types';
import { expenseIcon } from '../../../utils/expenseFromActivity';
import { createExpenseLanguage } from '../../CreateExpense/language';
import { EXPENSES_COLOR } from './ModernExpensesView';
import { ModernDetailStrings } from './strings';
import { displayName, matchesPerson } from '../../../utils/displayName';

interface Props {
  strings: ModernDetailStrings;
  visible: boolean;
  detail: { expense: Expense; splits: Split[]; excludedParticipants: Participant[] } | null;
  participants: Participant[];
  activities: Activity[];
  currency: string;
  editable: boolean;
  onEdit: (expense: Expense) => void;
  onReceipt: (uri: string) => void;
  onClose: () => void;
}

export const ExpenseDetailDialog: React.FC<Props> = ({ strings, visible, detail, participants, activities, currency, editable, onEdit, onReceipt, onClose }) => {
  const { theme } = useTheme();
  const { t, language } = useLanguage();
  if (!detail) return null;

  const { expense, splits, excludedParticipants } = detail;
  const muted = theme.colors.onSurfaceVariant;
  const text = theme.colors.onSurface;
  const line = theme.colors.outlineVariant;
  const categories: Record<string, string> = createExpenseLanguage[language].categories;
  const byId = new Map(participants.map(p => [p.id, p]));
  const nameOf = (id: string) => byId.get(id)?.name || '?';
  const converted = expense.originalAmount != null && expense.currency !== currency;

  const payers = expense.payers && expense.payers.length > 1
    ? expense.payers.map(p => ({ id: p.participantId, name: (byId.has(p.participantId) ? displayName(byId.get(p.participantId)!) : '') || p.participantName || '?', amount: p.amount }))
    : [{ id: expense.payerId, name: nameOf(expense.payerId), amount: expense.amount }];

  // Cada titular seguido de sus dependientes
  const byName = (a: Split, b: Split) => nameOf(a.participantId).localeCompare(nameOf(b.participantId));
  const parentOf = (split: Split) => byId.get(split.participantId)?.parentParticipantId;
  const main = splits.filter(s => !parentOf(s)).sort(byName);
  const ordered = participants
    .filter(p => !p.parentParticipantId)
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap(p => [
      ...splits.filter(s => s.participantId === p.id),
      ...splits.filter(s => parentOf(s) === p.id).sort(byName),
    ]);
  // Si algún titular ya no está en el evento, sus partes se muestran igual al final
  const rest = splits.filter(s => !ordered.includes(s));

  const heading = (label: string) => <Text style={[styles.section, { color: muted }]}>{label}</Text>;

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: line }]}>
          <View style={styles.header}>
            <View style={[styles.icon, { backgroundColor: categoryColor(expense.category) }]}>
              <MaterialCommunityIcons name={expenseIcon(expense, activities)} size={22} color="#1F1F1F" />
            </View>
            <View style={styles.flex}>
              <Text numberOfLines={2} style={[styles.title, { color: text }]}>{expense.description}</Text>
              <Text style={[styles.detail, { color: muted }]}>
                {(expense.category && categories[expense.category]) || t('expenses.noCategory')} · {new Date(expense.date).toLocaleDateString()}
              </Text>
            </View>
          </View>

          <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
            <View>
              <Text style={[styles.amount, { color: text }]}>${formatMoney(expense.amount)} {currency}</Text>
              {converted ? (
                <Text style={[styles.detail, { color: muted }]}>
                  {expense.currency} {formatMoney(expense.originalAmount!)} × {formatMoney(expense.conversionRate ?? 1)}
                </Text>
              ) : null}
            </View>

            <View style={[styles.group, { borderTopColor: line }]}>
              {heading(t('expenses.paidBy'))}
              {payers.map(payer => (
                <View key={payer.id} style={styles.row}>
                  <Text style={[styles.body, styles.flex, { color: text }]}>{payer.name}</Text>
                  <Text style={[styles.bodyBold, { color: text }]}>${formatMoney(payer.amount)}</Text>
                </View>
              ))}
            </View>

            <View style={[styles.group, { borderTopColor: line }]}>
              {heading(`${t('expenses.expenseDivision')} · ${main.length}`)}
              {[...ordered, ...rest].map(split => {
                const dependent = !!parentOf(split);
                return (
                  <View key={split.id} style={[styles.row, dependent && styles.dependent]}>
                    <Text style={[dependent ? styles.detail : styles.body, styles.flex, { color: dependent ? muted : text }]}>
                      {dependent ? '↳ ' : ''}{nameOf(split.participantId)}
                    </Text>
                    <Text style={[dependent ? styles.detail : styles.body, { color: dependent ? muted : text }]}>${formatMoney(split.amount)}</Text>
                  </View>
                );
              })}
            </View>

            {excludedParticipants.length > 0 ? (
              <View style={[styles.group, { borderTopColor: line }]}>
                {heading(t('expenses.excludedParticipants'))}
                <Text style={[styles.body, { color: muted }]}>{excludedParticipants.map(p => displayName(p)).join(', ')}</Text>
              </View>
            ) : null}

            {expense.receiptImage ? (
              <View style={[styles.group, { borderTopColor: line }]}>
                {heading(t('expenses.receipt'))}
                <TouchableOpacity onPress={() => onReceipt(expense.receiptImage!)} accessibilityRole="button" accessibilityLabel={strings.viewReceipt}>
                  <ReceiptImage uri={expense.receiptImage} style={styles.receipt} resizeMode="cover" />
                </TouchableOpacity>
              </View>
            ) : null}
          </ScrollView>

          <View style={styles.footer}>
            <TouchableOpacity style={[styles.button, styles.buttonSide, { borderColor: theme.colors.outline }]} onPress={onClose} accessibilityRole="button">
              <Text style={[styles.bodyBold, { color: text }]}>{strings.close}</Text>
            </TouchableOpacity>
            {editable ? (
              <TouchableOpacity style={[styles.button, styles.buttonMain, { backgroundColor: EXPENSES_COLOR }]} onPress={() => onEdit(expense)} accessibilityRole="button">
                <MaterialCommunityIcons name="pencil-outline" size={20} color="#1F1F1F" />
                <Text style={[styles.bodyBold, { color: '#1F1F1F' }]}>{strings.editExpense}</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: { width: '100%', maxWidth: 420, maxHeight: '90%', borderRadius: 24, borderWidth: 1, padding: 18, gap: 14 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  content: { gap: 14 },
  group: { borderTopWidth: 1, paddingTop: 10, gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dependent: { paddingLeft: 16 },
  receipt: { width: '100%', height: 140, borderRadius: 12 },
  footer: { flexDirection: 'row', gap: 10 },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 24, minHeight: 48, paddingHorizontal: 8 },
  buttonSide: { flex: 1, borderWidth: 1 },
  buttonMain: { flex: 2 },
  title: { ...type.title },
  section: { ...type.section },
  body: { ...type.body },
  bodyBold: { ...type.body, fontWeight: '700' },
  detail: { ...type.detail },
  amount: { ...type.highlight },
});
