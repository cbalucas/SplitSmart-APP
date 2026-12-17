import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, Linking } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { useLanguage } from '../../../context/LanguageContext';
import { type } from '../../../design/typography';
import { formatMoney } from '../../../utils/amount';
import { SettlementItem } from '../../../components/SettlementItem';
import { Notice } from './ModernShell';
import { ModernDetailStrings } from './strings';
import { modernStrings } from '../../Home/modern/strings';
import { locationLabel, mapsUrl } from '../../../utils/mapsLink';
import { Event, Settlement } from '../../../types';

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

const BLUE = '#2196F3';
const GREEN = '#4CAF50';
const ORANGE = '#FF9800';
const RED = '#EF5350';

export interface SummaryAction {
  key: string;
  icon: IconName;
  color: string;
  label: string;
  onPress: () => void;
}

export interface TransferLine {
  id: string;
  fromParticipantName: string;
  toParticipantName: string;
  amount: number;
  paidAt?: string;
  receiptImage?: string;
}

export interface PayerGroup {
  payerId: string;
  payerName: string;
  debtors: { debtorId: string; debtorName: string; amount: number }[];
}

interface Props {
  strings: ModernDetailStrings;
  infoRef: React.RefObject<View | null>;
  actionsRef: React.RefObject<View | null>;
  settlementsRef: React.RefObject<View | null>;

  event: Event;
  status: { label: string; color: string; icon: IconName };
  shared?: { icon: IconName; color: string; title: string; text: string };
  total: number;
  participantCount: number;
  expenseCount: number;
  actions: SummaryAction[];

  /** Liquidaciones por pagar, ya ordenadas */
  pending: Settlement[];
  /** Aviso mientras las transferencias todavía pueden cambiar */
  pendingNotice?: string;
  paymentsDisabled: boolean;
  onTogglePaid: (settlementId: string, isPaid: boolean) => void;
  onUpdateReceipt: (settlementId: string, imageUri: string | null) => void;

  onConsolidate?: () => void;
  consolidation?: { showOriginal: boolean; summary: string; onToggleView: () => void; onClear: () => void };
  forgiven: TransferLine[];

  paid: TransferLine[];
  canUndo: boolean;
  undoMode: boolean;
  selectedUndoIds: Set<string>;
  onStartUndo: () => void;
  onCancelUndo: () => void;
  onToggleUndo: (id: string) => void;
  onToggleAllUndo: () => void;
  onConfirmUndo: () => void;
  onViewReceipt: (uri: string) => void;

  payerGroups: PayerGroup[];
  optimization?: { before: number; after: number };
  open: { consolidation: boolean; participants: boolean; categories: boolean };
  onToggleOpen: (section: 'consolidation' | 'participants' | 'categories') => void;
  expandedPayers: Set<string>;
  onTogglePayer: (payerId: string) => void;

  participantTotals: { id: string; name: string; total: number; percentage: number }[];
  categoryTotals: { name: string; total: number; percentage: number }[];
}

export const ModernSummaryView: React.FC<Props> = props => {
  const { theme } = useTheme();
  const { t, language } = useLanguage();
  const codeStrings = modernStrings[language] ?? modernStrings.es;
  const { strings, event, pending, paid, undoMode, selectedUndoIds } = props;
  const muted = theme.colors.onSurfaceVariant;
  const text = theme.colors.onSurface;
  const card = { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant };

  const fact = (icon: IconName, color: string, label: string) => (
    <View style={styles.fact}>
      <MaterialCommunityIcons name={icon} size={16} color={color} />
      <Text style={[styles.detail, { color: muted }]}>{label}</Text>
    </View>
  );

  const sectionTitle = (label: string, right?: React.ReactNode) => (
    <View style={styles.sectionRow}>
      <Text style={[styles.sectionText, { color: muted }]}>{label}</Text>
      {right}
    </View>
  );

  const pillButton = (icon: IconName, color: string, label: string, onPress: () => void) => (
    <TouchableOpacity style={[styles.pill, { backgroundColor: color + '1A' }]} onPress={onPress} accessibilityRole="button">
      <MaterialCommunityIcons name={icon} size={16} color={color} />
      <Text style={[styles.pillText, { color }]}>{label}</Text>
    </TouchableOpacity>
  );

  const collapsible = (
    section: 'consolidation' | 'participants' | 'categories',
    icon: IconName,
    color: string,
    title: string,
    children: React.ReactNode,
  ) => (
    <View style={[styles.card, card]}>
      <TouchableOpacity
        style={styles.collapseHeader}
        onPress={() => props.onToggleOpen(section)}
        accessibilityRole="button"
        accessibilityState={{ expanded: props.open[section] }}
      >
        <MaterialCommunityIcons name={icon} size={22} color={color} />
        <Text style={[styles.bodyBold, { color: text, flex: 1 }]}>{title}</Text>
        <MaterialCommunityIcons name={props.open[section] ? 'chevron-up' : 'chevron-down'} size={22} color={muted} />
      </TouchableOpacity>
      {props.open[section] ? <View style={styles.collapseBody}>{children}</View> : null}
    </View>
  );

  const shareRow = (key: string, name: string, percentage: number, total: number, color: string) => (
    <View key={key} style={styles.shareRow}>
      <View style={styles.shareTop}>
        <Text numberOfLines={1} style={[styles.body, { color: text, flex: 1 }]}>{name}</Text>
        <Text style={[styles.bodyBold, { color: text }]}>${formatMoney(total)}</Text>
      </View>
      <View style={styles.shareBottom}>
        <View style={[styles.track, { backgroundColor: theme.colors.outlineVariant }]}>
          <View style={[styles.fill, { backgroundColor: color, width: `${Math.min(100, Math.max(0, percentage))}%` }]} />
        </View>
        <Text style={[styles.percentage, { color: muted }]}>{percentage.toFixed(1).replace('.', ',')}%</Text>
      </View>
    </View>
  );

  const allSelected = paid.length > 0 && paid.every(p => selectedUndoIds.has(p.id));

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
      {props.shared ? (
        <View style={styles.shared}>
          <Notice icon={props.shared.icon} color={props.shared.color} title={props.shared.title} text={props.shared.text} />
        </View>
      ) : null}

      {/* Resumen del evento */}
      <View ref={props.infoRef} collapsable={false} style={[styles.card, styles.hero, card]}>
        <View style={styles.heroTop}>
          <Text style={[styles.detail, { color: muted, flex: 1 }]}>{strings.totalSpent}</Text>
          <View style={[styles.status, { backgroundColor: props.status.color + '22' }]}>
            <MaterialCommunityIcons name={props.status.icon} size={14} color={props.status.color} />
            <Text style={[styles.pillText, { color: props.status.color }]}>{props.status.label}</Text>
          </View>
        </View>
        <Text style={[styles.total, { color: text }]} numberOfLines={1} adjustsFontSizeToFit>
          ${formatMoney(props.total)} <Text style={[styles.currency, { color: muted }]}>{event.currency}</Text>
        </Text>
        <Text style={[styles.body, { color: muted }]}>
          {props.participantCount} {props.participantCount === 1 ? strings.participant : strings.participants} · {props.expenseCount} {props.expenseCount === 1 ? strings.expense : strings.expenses}
        </Text>

        <View style={[styles.separator, { backgroundColor: theme.colors.outlineVariant }]} />
        {event.description ? <Text style={[styles.body, { color: text, marginBottom: 8 }]}>{event.description}</Text> : null}
        <View style={styles.facts}>
          {fact('calendar-month-outline', BLUE, new Date(event.startDate).toLocaleDateString())}
          {event.location ? (
            <TouchableOpacity onPress={() => Linking.openURL(mapsUrl(event.location!))} accessibilityRole="link">
              {fact('map-marker-outline', RED, `${locationLabel(event.location, codeStrings.mapLink)} ↗`)}
            </TouchableOpacity>
          ) : null}
        </View>
        {event.closingComment ? (
          <View style={styles.comment}>
            <Text style={[styles.detail, { color: muted }]}>{t('events.closingComment')}</Text>
            <Text style={[styles.body, { color: text, fontStyle: 'italic' }]}>{event.closingComment}</Text>
          </View>
        ) : null}
      </View>

      {/* Acciones */}
      <View ref={props.actionsRef} collapsable={false} style={styles.actions}>
        {props.actions.map(action => (
          <TouchableOpacity key={action.key} style={[styles.action, card]} onPress={action.onPress} accessibilityRole="button">
            <View style={[styles.actionIcon, { backgroundColor: action.color + '22' }]}>
              <MaterialCommunityIcons name={action.icon} size={20} color={action.color} />
            </View>
            <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.actionText, { color: text }]}>{action.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Liquidaciones */}
      <View ref={props.settlementsRef} collapsable={false}>
        {sectionTitle(t('summary.settlements'))}

        {props.onConsolidate ? (
          <TouchableOpacity style={[styles.card, styles.entry, card]} onPress={props.onConsolidate} accessibilityRole="button">
            <View style={[styles.actionIcon, { backgroundColor: BLUE + '22' }]}>
              <MaterialCommunityIcons name="account-arrow-right-outline" size={20} color={BLUE} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.bodyBold, { color: text }]}>{strings.consolidate}</Text>
              <Text style={[styles.detail, { color: muted }]}>{strings.consolidateHint}</Text>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={22} color={muted} />
          </TouchableOpacity>
        ) : null}

        {props.consolidation ? (
          <View style={[styles.card, styles.consolidationBar, card]}>
            <Text style={[styles.detail, { color: muted }]}>{props.consolidation.summary}</Text>
            <View style={styles.pillRow}>
              {pillButton(
                props.consolidation.showOriginal ? 'eye-off-outline' : 'eye-outline',
                BLUE,
                props.consolidation.showOriginal ? t('eventDetail.viewConsolidated') : t('eventDetail.viewOriginal'),
                props.consolidation.onToggleView,
              )}
              {pillButton('close', theme.colors.error, t('eventDetail.clear'), props.consolidation.onClear)}
            </View>
          </View>
        ) : null}

        <View style={[styles.card, card]}>
          {pending.length > 0 ? (
            <>
              <Text style={[styles.cardCaption, { color: ORANGE }]}>
                {strings.pending} · {pending.length}
              </Text>
              {props.pendingNotice ? (
                <View style={[styles.pendingNotice, { backgroundColor: BLUE + '1A' }]}>
                  <MaterialCommunityIcons name="information-outline" size={18} color={BLUE} />
                  <Text style={[styles.detail, { color: text, flex: 1 }]}>{props.pendingNotice}</Text>
                </View>
              ) : null}
              {pending.map((settlement, index) => (
                <View key={`${settlement.id}_${index}`} style={[styles.ruled, { borderTopColor: theme.colors.outlineVariant }]}>
                  <SettlementItem
                    modern
                    settlement={settlement}
                    currency={event.currency || 'ARS'}
                    onTogglePaid={props.onTogglePaid}
                    onUpdateReceipt={props.onUpdateReceipt}
                    disabled={props.paymentsDisabled}
                  />
                </View>
              ))}
              {!props.paymentsDisabled ? <Text style={[styles.hint, { color: muted }]}>{strings.markHint}</Text> : null}
            </>
          ) : (
            <View style={styles.settled}>
              <View style={[styles.settledIcon, { backgroundColor: GREEN + '22' }]}>
                <MaterialCommunityIcons name="check" size={26} color={GREEN} />
              </View>
              <Text style={[styles.bodyBold, { color: text }]}>{t('eventDetail.settledTitle')}</Text>
              <Text style={[styles.detail, { color: muted }]}>{t('eventDetail.settledText')}</Text>
            </View>
          )}
        </View>

        {props.forgiven.length > 0 ? (
          <View style={[styles.card, card]}>
            <Text style={[styles.cardCaption, { color: muted }]}>{strings.forgiven}</Text>
            {props.forgiven.map((item, index) => (
              <View key={`${item.id}_${index}`} style={[styles.line, styles.ruled, { borderTopColor: theme.colors.outlineVariant }]}>
                <Text style={[styles.body, styles.struck, { color: muted, flex: 1 }]}>
                  {item.fromParticipantName} → {item.toParticipantName}
                </Text>
                <Text style={[styles.body, styles.struck, { color: muted }]}>${formatMoney(item.amount)}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {paid.length > 0 ? (
          <View style={[styles.card, card]}>
            <View style={styles.captionRow}>
              <Text style={[styles.cardCaption, { color: GREEN, flex: 1 }]}>
                {strings.paid} · {paid.length}
              </Text>
              {props.canUndo && !undoMode ? (
                <View style={styles.captionAction}>
                  {pillButton('undo-variant', muted, strings.undoPayments, props.onStartUndo)}
                </View>
              ) : null}
            </View>

            {undoMode ? (
              <TouchableOpacity
                style={[styles.line, styles.ruled, { borderTopColor: theme.colors.outlineVariant }]}
                onPress={props.onToggleAllUndo}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: allSelected }}
              >
                <MaterialCommunityIcons
                  name={allSelected ? 'checkbox-marked-circle' : selectedUndoIds.size > 0 ? 'minus-circle-outline' : 'checkbox-blank-circle-outline'}
                  size={24}
                  color={theme.colors.primary}
                />
                <Text style={[styles.bodyBold, { color: text }]}>
                  {selectedUndoIds.size > 0 ? `${selectedUndoIds.size} ${strings.selected}` : strings.selectAll}
                </Text>
              </TouchableOpacity>
            ) : null}

            {paid.map((item, index) => {
              const selected = selectedUndoIds.has(item.id);
              return (
                <TouchableOpacity
                  key={`${item.id}_${index}`}
                  style={[
                    styles.line, styles.ruled,
                    { borderTopColor: theme.colors.outlineVariant },
                    selected && { backgroundColor: theme.colors.primary + '14' },
                  ]}
                  disabled={!undoMode}
                  onPress={() => props.onToggleUndo(item.id)}
                  accessibilityRole={undoMode ? 'checkbox' : undefined}
                  accessibilityState={undoMode ? { checked: selected } : undefined}
                >
                  <MaterialCommunityIcons
                    name={!undoMode ? 'check-circle' : selected ? 'checkbox-marked-circle' : 'checkbox-blank-circle-outline'}
                    size={24}
                    color={undoMode ? theme.colors.primary : GREEN}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.body, { color: text }]}>{item.fromParticipantName} → {item.toParticipantName}</Text>
                    {item.paidAt ? (
                      <Text style={[styles.detail, { color: muted }]}>
                        {t('summary.paidOn')} {new Date(item.paidAt).toLocaleDateString()}
                      </Text>
                    ) : null}
                  </View>
                  <Text style={[styles.bodyBold, { color: GREEN }]}>${formatMoney(item.amount)}</Text>
                  {!undoMode && item.receiptImage ? (
                    <TouchableOpacity
                      onPress={() => props.onViewReceipt(item.receiptImage!)}
                      hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                      accessibilityRole="button"
                      accessibilityLabel={strings.viewReceipt}
                    >
                      <MaterialCommunityIcons name="file-image-outline" size={22} color={BLUE} />
                    </TouchableOpacity>
                  ) : null}
                </TouchableOpacity>
              );
            })}

            {undoMode ? (
              <View style={[styles.undoFooter, { borderTopColor: theme.colors.outlineVariant }]}>
                <TouchableOpacity style={[styles.button, styles.buttonCancel, { borderColor: theme.colors.outline }]} onPress={props.onCancelUndo} accessibilityRole="button">
                  <Text style={[styles.bodyBold, { color: text }]}>{strings.cancel}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.button, styles.buttonMain, { backgroundColor: theme.colors.error, opacity: selectedUndoIds.size === 0 ? 0.45 : 1 }]}
                  onPress={props.onConfirmUndo}
                  disabled={selectedUndoIds.size === 0}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: selectedUndoIds.size === 0 }}
                >
                  <Text style={[styles.bodyBold, { color: '#FFFFFF' }]}>{strings.undoSelected}</Text>
                </TouchableOpacity>
              </View>
            ) : null}
          </View>
        ) : null}
      </View>

      {/* Detalles desplegables */}
      {props.payerGroups.length > 0 ? collapsible('consolidation', 'link-variant', BLUE, t('consolidation.title'), (
        <>
          {props.payerGroups.map(group => {
            const expanded = props.expandedPayers.has(group.payerId);
            return (
              <View key={group.payerId} style={[styles.ruled, { borderTopColor: theme.colors.outlineVariant }]}>
                <TouchableOpacity style={styles.line} onPress={() => props.onTogglePayer(group.payerId)} accessibilityRole="button">
                  <Text style={[styles.bodyBold, { color: text, flex: 1 }]}>{group.payerName}</Text>
                  <Text style={[styles.detail, { color: muted }]}>
                    {group.debtors.length} {group.debtors.length === 1 ? t('consolidation.debtor') : t('consolidation.debtors')}
                  </Text>
                  <MaterialCommunityIcons name={expanded ? 'chevron-up' : 'chevron-down'} size={20} color={muted} />
                </TouchableOpacity>
                {expanded ? group.debtors.map(debtor => (
                  <View key={debtor.debtorId} style={styles.debtor}>
                    <Text style={[styles.body, { color: text, flex: 1 }]}>{debtor.debtorName}</Text>
                    {debtor.amount > 0 ? <Text style={[styles.body, { color: muted }]}>${formatMoney(debtor.amount)}</Text> : null}
                  </View>
                )) : null}
              </View>
            );
          })}
          {props.optimization ? (
            <Text style={[styles.hint, { color: GREEN }]}>
              {t('consolidation.optimization.settlements')} {props.optimization.before} → {props.optimization.after}
            </Text>
          ) : null}
        </>
      )) : null}

      {props.participantTotals.length > 0 ? collapsible(
        'participants', 'account-group-outline', BLUE, t('expenses.byParticipant'),
        props.participantTotals.map(p => shareRow(p.id, p.name, p.percentage, p.total, BLUE)),
      ) : null}

      {props.categoryTotals.length > 0 ? collapsible(
        'categories', 'tag-outline', ORANGE, t('expenses.byCategory'),
        props.categoryTotals.map(c => shareRow(c.name, c.name, c.percentage, c.total, ORANGE)),
      ) : null}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { paddingTop: 8, paddingBottom: 16 },
  shared: { marginTop: -6, marginBottom: 10 },
  card: { marginHorizontal: 16, marginBottom: 12, borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  hero: { padding: 16 },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  total: { fontSize: 30, fontWeight: '800', marginTop: 2, marginBottom: 2 },
  currency: { ...type.body, fontWeight: '600' },
  separator: { height: 1, marginVertical: 12 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 6 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  comment: { marginTop: 10 },
  actions: { flexDirection: 'row', gap: 8, marginHorizontal: 16, marginBottom: 18 },
  action: { flex: 1, alignItems: 'center', gap: 6, paddingVertical: 10, paddingHorizontal: 4, borderRadius: 16, borderWidth: 1 },
  actionIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  actionText: { ...type.detail, fontWeight: '600' },
  sectionRow: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 20, marginBottom: 8, minHeight: 32 },
  sectionText: { ...type.section, flex: 1 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, minHeight: 32, borderRadius: 16 },
  pillText: { ...type.detail, fontWeight: '700' },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  consolidationBar: { padding: 12, gap: 10 },
  cardCaption: { ...type.section, paddingHorizontal: 16, paddingVertical: 10 },
  pendingNotice: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 12, marginBottom: 8, padding: 10, borderRadius: 12 },
  entry: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  captionRow: { flexDirection: 'row', alignItems: 'center' },
  captionAction: { marginRight: 10 },
  ruled: { borderTopWidth: 1 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10, minHeight: 52 },
  struck: { textDecorationLine: 'line-through' },
  hint: { ...type.detail, paddingHorizontal: 16, paddingVertical: 10 },
  settled: { alignItems: 'center', gap: 6, padding: 20 },
  settledIcon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  undoFooter: { flexDirection: 'row', gap: 10, padding: 12, borderTopWidth: 1 },
  button: { alignItems: 'center', justifyContent: 'center', borderRadius: 24, minHeight: 48 },
  buttonCancel: { flex: 1, borderWidth: 1 },
  buttonMain: { flex: 2 },
  collapseHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 56 },
  collapseBody: { paddingBottom: 4 },
  debtor: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 32, paddingRight: 16, paddingBottom: 8 },
  shareRow: { paddingHorizontal: 16, paddingBottom: 12 },
  percentage: { ...type.detail, minWidth: 46, textAlign: 'right' },
  shareTop: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 6 },
  shareBottom: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  track: { flex: 1, height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  body: { ...type.body },
  bodyBold: { ...type.body, fontWeight: '700' },
  detail: { ...type.detail },
});
