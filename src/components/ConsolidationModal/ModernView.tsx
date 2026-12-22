/** Consolidar pagos, diseño nuevo: popup centrado. Solo presentación; la lógica está en ./index. */
import React from 'react';
import { View, Text, TextInput, ScrollView, TouchableOpacity, Modal, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { type } from '../../design/typography';
import { formatMoney } from '../../utils/amount';
import { Settlement, ConsolidationAssignment } from '../../types';
import { displayName, matchesPerson } from '../../utils/displayName';

const ACCENT = '#2196F3';

const strings = {
  es: { help: 'Elegí quién se hace cargo de la deuda de otra persona. Las transferencias se recalculan al aplicar.', search: 'Buscar deudor', debtors: 'Deudores', none: 'No hay deudas para consolidar.', unassigned: 'Sin asignar', willPay: 'Paga', paysFor: 'Ya paga por', who: '¿Quién paga por', owes: 'Le debe a', done: 'Consolidadas', all: 'Todas', paidBy: 'Paga', undo: 'Se deshace', cancel: 'Cancelar', apply: 'Aplicar' },
  en: { help: 'Choose who takes on someone else’s debt. Transfers are recalculated when you apply.', search: 'Search debtor', debtors: 'Debtors', none: 'There are no debts to consolidate.', unassigned: 'Unassigned', willPay: 'Paid by', paysFor: 'Already pays for', who: 'Who pays for', owes: 'Owes', done: 'Consolidated', all: 'All', paidBy: 'Paid by', undo: 'Will be undone', cancel: 'Cancel', apply: 'Apply' },
  pt: { help: 'Escolha quem assume a dívida de outra pessoa. As transferências são recalculadas ao aplicar.', search: 'Buscar devedor', debtors: 'Devedores', none: 'Não há dívidas para consolidar.', unassigned: 'Sem atribuir', willPay: 'Paga', paysFor: 'Já paga por', who: 'Quem paga por', owes: 'Deve a', done: 'Consolidadas', all: 'Todas', paidBy: 'Paga', undo: 'Será desfeita', cancel: 'Cancelar', apply: 'Aplicar' },
};

export interface ModernDebtor {
  id: string;
  name: string;
  total: number;
  settlements: Settlement[];
  /** Ya paga por otro: no se le puede asignar pagador */
  paysFor?: string;
  payerId?: string;
  payerName?: string;
  candidates: { id: string; name: string }[];
}

interface Props {
  visible: boolean;
  onClose: () => void;
  debtors: ModernDebtor[];
  showSearch: boolean;
  search: string;
  onSearch: (value: string) => void;
  expandedId: string | null;
  onPressDebtor: (debtor: ModernDebtor) => void;
  onAssign: (payerId: string, debtorId: string) => void;
  confirmed: ConsolidationAssignment[];
  selectedToUndo: Set<string>;
  onToggleUndo: (debtorId: string) => void;
  onToggleAll: () => void;
  canApply: boolean;
  onApply: () => void;
}

export const ModernConsolidationView: React.FC<Props> = props => {
  const { theme } = useTheme();
  const { t, language } = useLanguage();
  const s = strings[language as keyof typeof strings] ?? strings.es;
  const muted = theme.colors.onSurfaceVariant;
  const text = theme.colors.onSurface;
  const ruled = { borderTopColor: theme.colors.outlineVariant };
  const allSelected = props.confirmed.length > 0 && props.selectedToUndo.size === props.confirmed.length;

  return (
    <Modal visible={props.visible} transparent animationType="fade" statusBarTranslucent onRequestClose={props.onClose}>
      <View style={styles.overlay}>
        <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}>
          <Text style={[styles.title, { color: text }]}>{t('consolidationModal.title')}</Text>
          <Text style={[styles.detail, { color: muted }]}>{s.help}</Text>

          {props.showSearch ? (
            <TextInput
              style={[styles.input, { color: text, borderColor: theme.colors.outline }]}
              value={props.search}
              onChangeText={props.onSearch}
              placeholder={s.search}
              placeholderTextColor={muted}
            />
          ) : null}

          <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled">
            <Text style={[styles.section, { color: muted }]}>{s.debtors} · {props.debtors.length}</Text>
            {props.debtors.length === 0 ? (
              <Text style={[styles.body, styles.empty, { color: muted }]}>{s.none}</Text>
            ) : props.debtors.map(debtor => {
              const blocked = !!debtor.paysFor;
              const expanded = props.expandedId === debtor.id && !blocked;
              return (
                <View key={debtor.id} style={[styles.ruled, ruled]}>
                  <TouchableOpacity
                    style={styles.line}
                    onPress={() => props.onPressDebtor(debtor)}
                    accessibilityRole="button"
                    accessibilityState={{ expanded }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.bodyBold, { color: blocked ? muted : text }]}>{debtor.name}</Text>
                      <Text style={[styles.detail, { color: debtor.payerName ? ACCENT : muted }]}>
                        {blocked ? `${s.paysFor} ${debtor.paysFor}` : debtor.payerName ? `${s.willPay} ${debtor.payerName}` : s.unassigned}
                      </Text>
                    </View>
                    <Text style={[styles.bodyBold, { color: theme.colors.error }]}>${formatMoney(debtor.total)}</Text>
                    <MaterialCommunityIcons name={blocked ? 'lock-outline' : expanded ? 'chevron-up' : 'chevron-down'} size={20} color={muted} />
                  </TouchableOpacity>

                  {expanded ? (
                    <View style={styles.expanded}>
                      <Text style={[styles.detail, { color: text }]}>{s.who} {debtor.name}?</Text>
                      <View style={styles.chips}>
                        {debtor.candidates.map(person => {
                          const selected = debtor.payerId === person.id;
                          return (
                            <TouchableOpacity
                              key={person.id}
                              style={[styles.chip, { borderColor: selected ? ACCENT : theme.colors.outline, backgroundColor: selected ? ACCENT : 'transparent' }]}
                              onPress={() => props.onAssign(person.id, debtor.id)}
                              accessibilityRole="button"
                              accessibilityState={{ selected }}
                            >
                              <Text style={[styles.body, { color: selected ? '#FFFFFF' : text }]}>{displayName(person)}</Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                      {debtor.settlements.map((settlement, index) => (
                        <View key={`${settlement.id}_${index}`} style={styles.owes}>
                          <Text style={[styles.detail, { color: muted, flex: 1 }]}>{s.owes} {settlement.toParticipantName}</Text>
                          <Text style={[styles.detail, { color: muted }]}>${formatMoney(settlement.amount)}</Text>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </View>
              );
            })}

            {props.confirmed.length > 0 ? (
              <>
                <View style={styles.confirmedHeader}>
                  <Text style={[styles.section, styles.confirmedTitle, { color: muted }]}>{s.done} · {props.confirmed.length}</Text>
                  <TouchableOpacity style={styles.allButton} onPress={props.onToggleAll} accessibilityRole="checkbox" accessibilityState={{ checked: allSelected }}>
                    <MaterialCommunityIcons
                      name={allSelected ? 'checkbox-marked-circle' : props.selectedToUndo.size > 0 ? 'minus-circle-outline' : 'checkbox-blank-circle-outline'}
                      size={20}
                      color={ACCENT}
                    />
                    <Text style={[styles.detail, { color: ACCENT, fontWeight: '700' }]}>{s.all}</Text>
                  </TouchableOpacity>
                </View>
                {props.confirmed.map((item, index) => {
                  const selected = props.selectedToUndo.has(item.debtorId);
                  return (
                    <TouchableOpacity
                      key={`${item.debtorId}_${index}`}
                      style={[styles.line, styles.ruled, ruled]}
                      onPress={() => props.onToggleUndo(item.debtorId)}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: selected }}
                    >
                      <MaterialCommunityIcons
                        name={selected ? 'checkbox-marked-circle' : 'checkbox-blank-circle-outline'}
                        size={22}
                        color={ACCENT}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.bodyBold, { color: selected ? muted : text, textDecorationLine: selected ? 'line-through' : 'none' }]}>{item.debtorName}</Text>
                        <Text style={[styles.detail, { color: selected ? theme.colors.error : muted }]}>
                          {selected ? s.undo : `${s.paidBy} ${item.payerName}`}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </>
            ) : null}
          </ScrollView>

          <View style={styles.footer}>
            <TouchableOpacity style={[styles.button, styles.buttonSide, { borderColor: theme.colors.outline }]} onPress={props.onClose} accessibilityRole="button">
              <Text style={[styles.bodyBold, { color: text }]}>{s.cancel}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.button, styles.buttonMain, { backgroundColor: ACCENT, opacity: props.canApply ? 1 : 0.45 }]}
              onPress={props.onApply}
              disabled={!props.canApply}
              accessibilityRole="button"
              accessibilityState={{ disabled: !props.canApply }}
            >
              <Text style={[styles.bodyBold, { color: '#FFFFFF' }]}>{s.apply}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  card: { width: '100%', maxWidth: 420, maxHeight: '90%', borderRadius: 20, borderWidth: 1, padding: 16, gap: 10 },
  title: { ...type.title },
  input: { ...type.body, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, minHeight: 44 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  section: { ...type.section, paddingVertical: 6 },
  empty: { paddingVertical: 12 },
  ruled: { borderTopWidth: 1 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, paddingVertical: 6 },
  expanded: { paddingBottom: 10, gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1, justifyContent: 'center' },
  owes: { flexDirection: 'row', gap: 8 },
  confirmedHeader: { flexDirection: 'row', alignItems: 'center', marginTop: 12 },
  confirmedTitle: { flex: 1 },
  allButton: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32 },
  footer: { flexDirection: 'row', gap: 10 },
  button: { alignItems: 'center', justifyContent: 'center', borderRadius: 24, minHeight: 48 },
  buttonSide: { flex: 1, borderWidth: 1 },
  buttonMain: { flex: 2 },
  body: { ...type.body },
  bodyBold: { ...type.body, fontWeight: '700' },
  detail: { ...type.detail },
});
