import React from 'react';
import { View, Text, TextInput, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { useLanguage } from '../../../context/LanguageContext';
import { Input } from '../../../components';
import ReceiptImage from '../../../components/ReceiptImage';
import { CurrencySelector } from '../../../components/CurrencySelector';
import { Group, Row } from '../../../components/modern/parts';
import { DateChips } from '../../../components/modern/DateChips';
import TutorialOverlay, { TourStep } from '../../../components/TutorialOverlay';
import { type } from '../../../design/typography';
import { amountProps, formatAmount, formatMoney } from '../../../utils/amount';
import type { Participant } from '../../../types';
import type { createExpenseLanguage } from '../language';
import { CATEGORY_CONFIGS, CategoryKey, ExpenseFormData, FormErrors, MultiPayer } from '../types';
import { modernStrings } from './strings';
import { byName } from '../../../utils/sortByName';
import { displayName, matchesPerson } from '../../../utils/displayName';

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];
type SplitType = ExpenseFormData['splitType'];

/** Solo presentación: los cálculos, la validación y el guardado son los de la pantalla clásica. */
interface Props {
  labels: typeof createExpenseLanguage['es'];
  form: ExpenseFormData;
  errors: FormErrors;
  isEditing: boolean;
  onDescription: (value: string) => void;
  onAmount: (value: string) => void;
  onDate: (date: Date) => void;
  onPickDate: () => void;
  onCategory: (category: CategoryKey) => void;

  currency: string;
  eventCurrency: string;
  onCurrency: (code: string) => void;
  originalAmount: string;
  onOriginalAmount: (value: string) => void;
  rate: string;
  onRate: (value: string) => void;
  onCalculator: () => void;

  participants: Participant[];
  payerOptions: Participant[];
  onPayer: (participantId: string) => void;
  multiple: boolean;
  onToggleMultiple: (value: boolean) => void;
  multiPayers: MultiPayer[];
  onMultiToggle: (participantId: string) => void;
  onMultiAmount: (participantId: string, value: string) => void;
  multiSum: number;
  multiSumValid: boolean;

  splitParticipants: Participant[];
  onSplitType: (splitType: SplitType) => void;
  onToggleParticipant: (participantId: string) => void;
  percentageInputs: Record<string, string>;
  onPercentage: (participantId: string, value: string) => void;
  amountInputs: Record<string, string>;
  onFixedAmount: (participantId: string, value: string) => void;
  totalAmount: number;

  receipt: string | null;
  onAttachReceipt: () => void;
  onRemoveReceipt: () => void;

  canSubmit: boolean;
  onSubmit: () => void;
  onCancel: () => void;
  tour: {
    visible: boolean;
    step: number;
    onNext: () => void;
    onPrev: () => void;
    onClose: () => void;
  };
}

/** Desde esta cantidad de participantes se ofrece filtrar por nombre */
const FILTER_FROM = 6;

/** Sin mayúsculas ni acentos: "angel" encuentra a "Ángel" */
const fold = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const matches = (name: string, query: string) => fold(name).includes(fold(query));

export const ModernExpenseView: React.FC<Props> = (props) => {
  const { theme } = useTheme();
  const { language } = useLanguage();
  const s = modernStrings[language] ?? modernStrings.es;
  const { labels, form, errors, totalAmount } = props;
  const foreign = props.currency !== props.eventCurrency;

  const [payerFilter, setPayerFilter] = React.useState('');
  const [splitFilter, setSplitFilter] = React.useState('');
  const scrollRef = React.useRef<ScrollView>(null);
  const amountRef = React.useRef<View>(null);
  const payerRef = React.useRef<View>(null);
  const splitRef = React.useRef<View>(null);
  const footerRef = React.useRef<View>(null);
  const positions = React.useRef({ payer: 0, split: 0 });

  const tone = theme.isDark
    ? { blue: '#64B5F6', green: '#81C784', orange: '#FFB74D', red: '#E57373', violet: '#B39DDB', amber: '#FFD54F', grey: '#B0BEC5', teal: '#4DB6AC' }
    : { blue: '#1E88E5', green: '#2E7D32', orange: '#EF6C00', red: '#E53935', violet: '#7C3AED', amber: '#B8860B', grey: '#607D8B', teal: '#00897B' };
  const categoryColor: Record<CategoryKey, string> = {
    comida: tone.orange, transporte: tone.blue, alojamiento: tone.violet, entretenimiento: tone.green,
    compras: tone.amber, salud: tone.red, educacion: tone.teal, otros: tone.grey,
  };

  const choice = (active: boolean) => ({
    borderColor: active ? theme.colors.primary : theme.colors.outlineVariant,
    backgroundColor: active ? theme.colors.primary + '1A' : theme.colors.surface,
  });
  const inputColors = { color: theme.colors.onSurface, borderColor: theme.colors.outline };

  const selectedPayers = props.multiPayers.filter(payer => payer.isSelected);
  const payerMissing = props.multiple
    ? (selectedPayers.length < 1 || !props.multiSumValid ? s.mPayers : null)
    : (!form.payerId ? s.mPayer : null);
  const missingList = [!(totalAmount > 0) && s.mAmount, !form.description.trim() && s.mDescription, payerMissing].filter(Boolean) as string[];
  const missing = missingList.length > 1
    ? `${missingList.slice(0, -1).join(', ')} ${s.and} ${missingList[missingList.length - 1]}`
    : missingList[0];

  const percentageTotal = form.splits.reduce((sum, split) => sum + (split.percentage || 0), 0);
  const splitTotal = form.splits.reduce((sum, split) => sum + (split.amount || 0), 0);
  const splitOk = form.splitType === 'percentage'
    ? Math.abs(percentageTotal - 100) <= 0.1
    : Math.abs(splitTotal - totalAmount) <= 0.02;
  const splitMessage = splitOk
    ? labels.participantsCard.splitSumOk
    : form.splitType === 'percentage'
      ? `${labels.participantsCard.percentageSum.replace('{sum}', percentageTotal.toFixed(1))} — ${labels.participantsCard.splitSumError}`
      : `${labels.participantsCard.fixedSum.replace('{sum}', formatMoney(splitTotal))} — ${labels.participantsCard.remainingAmount.replace('{remaining}', formatMoney(Math.abs(totalAmount - splitTotal)))}`;

  const banner = (ok: boolean, message: string) => (
    <View style={[styles.banner, { backgroundColor: (ok ? tone.green : theme.colors.error) + '18' }]}>
      <MaterialCommunityIcons name={ok ? 'check-circle-outline' : 'alert-outline'} size={16} color={ok ? tone.green : theme.colors.error} />
      <Text style={[styles.detail, styles.fill, { color: ok ? tone.green : theme.colors.error }]}>{message}</Text>
    </View>
  );
  const error = (message?: string) => message ? <Text style={[styles.detail, styles.errorText, { color: theme.colors.error }]}>{message}</Text> : null;
  const check = (on: boolean) => (
    <MaterialCommunityIcons name={on ? 'checkbox-marked' : 'checkbox-blank-outline'} size={22} color={on ? theme.colors.primary : theme.colors.onSurfaceVariant} />
  );

  const splitTypes: { key: SplitType; label: string; icon: IconName }[] = [
    { key: 'equal', label: labels.participantsCard.splitTypeEqual, icon: 'equal' },
    { key: 'percentage', label: labels.participantsCard.splitTypePercentage, icon: 'percent' },
    { key: 'fixed', label: labels.participantsCard.splitTypeFixed, icon: 'cash' },
  ];

  const filterBox = (value: string, onChange: (value: string) => void) => (
    <View style={[styles.filter, { borderColor: theme.colors.outline }]}>
      <MaterialCommunityIcons name="magnify" size={20} color={theme.colors.onSurfaceVariant} />
      <TextInput
        style={[styles.body, styles.filterInput, { color: theme.colors.onSurface }]}
        value={value}
        onChangeText={onChange}
        placeholder={labels.payerCard.searchPlaceholder}
        placeholderTextColor={theme.colors.onSurfaceVariant}
        autoCorrect={false}
      />
      {value ? (
        <TouchableOpacity onPress={() => onChange('')} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} accessibilityRole="button" accessibilityLabel={s.clearFilter}>
          <MaterialCommunityIcons name="close-circle" size={18} color={theme.colors.onSurfaceVariant} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
  const noMatches = <Text style={[styles.detail, { color: theme.colors.onSurfaceVariant }]}>{s.noMatches}</Text>;

  // Al que ya está elegido como pagador se lo sigue viendo aunque no coincida
  const payerList = props.payerOptions.filter(p => matches(`${p.name} ${p.nickname || ''}`, payerFilter) || p.id === form.payerId);
  const multiList = props.participants
    .filter(p => props.multiPayers.some(item => item.participantId === p.id) && matches(`${p.name} ${p.nickname || ''}`, payerFilter))
    .sort(byName);
  const splitList = props.splitParticipants.filter(p => matches(`${p.name} ${p.nickname || ''}`, splitFilter));

  const scrollTo = (y: number) => () => scrollRef.current?.scrollTo({ y: Math.max(0, y - 16), animated: true });
  const tourSteps: TourStep[] = [
    { ref: amountRef, titleKey: 'tour.expenseModern.amount.title', descKey: 'tour.expenseModern.amount.desc', popupPosition: 'below', onBeforeShow: scrollTo(0), delay: 400 },
    { ref: payerRef, titleKey: 'tour.expenseModern.payer.title', descKey: 'tour.expenseModern.payer.desc', popupPosition: 'center', onBeforeShow: () => scrollTo(positions.current.payer)(), delay: 400 },
    { ref: splitRef, titleKey: 'tour.expenseModern.split.title', descKey: 'tour.expenseModern.split.desc', popupPosition: 'center', onBeforeShow: () => scrollTo(positions.current.split)(), delay: 400 },
    { ref: footerRef, titleKey: 'tour.expenseModern.save.title', descKey: 'tour.expenseModern.save.desc', popupPosition: 'above' },
  ];

  return (
    <View style={styles.fill}>
      <ScrollView ref={scrollRef} style={styles.fill} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View ref={amountRef} collapsable={false} style={styles.top}>
          {/* Monto: lo primero y lo más grande */}
          <View style={[styles.amountCard, { backgroundColor: theme.colors.surface, borderColor: errors.amount ? theme.colors.error : theme.colors.outlineVariant }]}>
            <View style={styles.line}>
              <CurrencySelector
                selectedCurrency={props.currency}
                onCurrencyChange={props.onCurrency}
                renderTrigger={onPress => (
                  <TouchableOpacity style={[styles.currency, { borderColor: theme.colors.outline }]} onPress={onPress} accessibilityRole="button">
                    <Text style={[styles.strong, { color: theme.colors.onSurface }]}>{props.currency}</Text>
                    <MaterialCommunityIcons name="chevron-down" size={16} color={theme.colors.onSurfaceVariant} />
                  </TouchableOpacity>
                )}
              />
              <TextInput
                style={[styles.amount, { color: theme.colors.onSurface }]}
                {...amountProps(foreign ? props.originalAmount : form.amount, foreign ? props.onOriginalAmount : props.onAmount)}
                placeholder={labels.expenseInfoCard.amountPlaceholder}
                placeholderTextColor={theme.colors.onSurfaceVariant}
                accessibilityLabel={labels.expenseInfoCard.amountLabel}
              />
              <TouchableOpacity style={[styles.calculator, { backgroundColor: theme.colors.primary + '1A' }]} onPress={props.onCalculator} accessibilityRole="button" accessibilityLabel={s.calculator}>
                <MaterialCommunityIcons name="calculator" size={22} color={theme.colors.primary} />
              </TouchableOpacity>
            </View>
            {foreign ? (
              <View style={[styles.rateLine, { borderTopColor: theme.colors.outlineVariant }]}>
                <Text style={[styles.detail, { color: theme.colors.onSurfaceVariant }]}>{s.rate}</Text>
                <TextInput style={[styles.smallInput, inputColors]} {...amountProps(props.rate, props.onRate, 6)} placeholder={labels.expenseInfoCard.conversionRatePlaceholder} placeholderTextColor={theme.colors.onSurfaceVariant} />
                <Text style={[styles.strong, styles.fill, styles.right, { color: theme.colors.onSurface }]}>= {props.eventCurrency} {formatAmount(form.amount) || '0'}</Text>
              </View>
            ) : null}
          </View>
          {error(errors.amount)}

          <Input
            label={labels.expenseInfoCard.descriptionLabel}
            placeholder={labels.expenseInfoCard.descriptionPlaceholder}
            value={form.description}
            onChangeText={props.onDescription}
            icon="file-document-outline"
            maxLength={100}
            required
            error={errors.description}
          />

          <DateChips value={form.date} labels={{ today: s.today, yesterday: s.yesterday, other: s.otherDate }} onChange={props.onDate} onPickOther={props.onPickDate} />
        </View>

        <View ref={payerRef} collapsable={false} onLayout={event => { positions.current.payer = event.nativeEvent.layout.y; }}>
          <Group title={s.whoPaid}>
            <Row icon="account-multiple-outline" label={labels.multiplePayersCard.toggleLabel} hint={labels.multiplePayersCard.toggleSubtitle} checked={props.multiple} onPress={() => props.onToggleMultiple(!props.multiple)} />
            {!props.multiple ? (
              <View style={styles.block}>
                {props.payerOptions.length >= FILTER_FROM ? filterBox(payerFilter, setPayerFilter) : null}
                {payerList.length === 0 && payerFilter ? noMatches : null}
                <View style={styles.wrap}>
                  {payerList.map(participant => {
                    const active = form.payerId === participant.id;
                    return (
                      <TouchableOpacity key={participant.id} style={[styles.person, choice(active)]} onPress={() => props.onPayer(participant.id)} accessibilityRole="button" accessibilityState={{ selected: active }}>
                        {active ? <MaterialCommunityIcons name="check" size={16} color={theme.colors.primary} /> : null}
                        <Text numberOfLines={1} style={[styles.strong, { color: theme.colors.onSurface }]}>{displayName(participant)}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                {error(errors.payerId)}
              </View>
            ) : (
              <View style={styles.block}>
                {selectedPayers.length > 0 ? banner(
                  props.multiSumValid,
                  props.multiSumValid
                    ? labels.multiplePayersCard.sumOk
                    : labels.multiplePayersCard.sumMismatch.replace('{sum}', formatMoney(props.multiSum)).replace('{remaining}', formatMoney(Math.abs(totalAmount - props.multiSum)))
                ) : null}
                {props.multiPayers.length >= FILTER_FROM ? filterBox(payerFilter, setPayerFilter) : null}
                {multiList.length === 0 && payerFilter ? noMatches : null}
                {multiList.map(participant => {
                  const payer = props.multiPayers.find(item => item.participantId === participant.id);
                  if (!payer) return null;
                  return (
                    <View key={participant.id} style={styles.personRow}>
                      <TouchableOpacity style={styles.check} onPress={() => props.onMultiToggle(participant.id)} accessibilityRole="checkbox" accessibilityState={{ checked: payer.isSelected }}>
                        {check(payer.isSelected)}
                        <Text numberOfLines={1} style={[styles.body, styles.fill, { color: theme.colors.onSurface }]}>{displayName(participant)}</Text>
                      </TouchableOpacity>
                      {payer.isSelected ? (
                        <TextInput style={[styles.smallInput, inputColors]} {...amountProps(payer.amount, value => props.onMultiAmount(participant.id, value))} editable={selectedPayers.length > 1} placeholder="0,00" placeholderTextColor={theme.colors.onSurfaceVariant} />
                      ) : null}
                    </View>
                  );
                })}
                {error(errors.payerId)}
              </View>
            )}
          </Group>
        </View>

        <View ref={splitRef} collapsable={false} onLayout={event => { positions.current.split = event.nativeEvent.layout.y; }}>
          <Group title={s.split}>
            <View style={styles.block}>
              <View style={styles.line}>
                {splitTypes.map(option => (
                  <TouchableOpacity key={option.key} style={[styles.segment, choice(form.splitType === option.key)]} onPress={() => props.onSplitType(option.key)} accessibilityRole="button" accessibilityState={{ selected: form.splitType === option.key }}>
                    <MaterialCommunityIcons name={option.icon} size={15} color={theme.colors.primary} />
                    <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.tileText, { color: theme.colors.onSurface }]}>{option.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {form.splits.length > 0 && form.splitType !== 'equal' ? banner(splitOk, splitMessage) : null}

              {props.splitParticipants.length >= FILTER_FROM ? filterBox(splitFilter, setSplitFilter) : null}
              {splitList.length === 0 && splitFilter ? noMatches : null}

              {splitList.map(participant => {
                const split = form.splits.find(item => item.participantId === participant.id);
                const secondary = !!participant.parentParticipantId;
                return (
                  <View key={participant.id} style={[styles.personRow, secondary && styles.secondary]}>
                    <TouchableOpacity style={styles.check} onPress={() => props.onToggleParticipant(participant.id)} accessibilityRole="checkbox" accessibilityState={{ checked: !!split }}>
                      {check(!!split)}
                      <Text numberOfLines={1} style={[styles.body, styles.fill, { color: split ? theme.colors.onSurface : theme.colors.onSurfaceVariant }]}>{participant.name}</Text>
                    </TouchableOpacity>
                    {!split ? (
                      <Text style={[styles.detail, { color: theme.colors.onSurfaceVariant }]}>{labels.participantsCard.excludedLabel}</Text>
                    ) : form.splitType === 'percentage' ? (
                      <>
                        <TextInput style={[styles.smallInput, inputColors]} {...amountProps(props.percentageInputs[participant.id] ?? (split.percentage || 0).toFixed(2), value => props.onPercentage(participant.id, value))} />
                        <Text style={[styles.detail, styles.share, { color: theme.colors.onSurfaceVariant }]}>% · ${formatMoney(split.amount || 0)}</Text>
                      </>
                    ) : form.splitType === 'fixed' ? (
                      <TextInput style={[styles.smallInput, inputColors]} {...amountProps(props.amountInputs[participant.id] ?? (split.amount || 0).toFixed(2), value => props.onFixedAmount(participant.id, value))} />
                    ) : (
                      <Text style={[styles.strong, { color: theme.colors.onSurface }]}>${formatMoney(split.amount || 0)}</Text>
                    )}
                  </View>
                );
              })}

              {form.splits.length === 0 ? error(labels.participantsCard.warningText) : error(errors.splits)}
              {form.splits.length > 0 ? (
                <Text style={[styles.total, { color: theme.colors.onSurface, borderTopColor: theme.colors.outlineVariant }]}>
                  {labels.summary.total}: ${formatMoney(splitTotal)} · {form.splits.length} {form.splits.length === 1 ? labels.summary.participant : labels.summary.participants}
                </Text>
              ) : null}
            </View>
          </Group>
        </View>

        <Group title={s.receipt}>
          {props.receipt ? (
            <View style={styles.block}>
              <ReceiptImage uri={props.receipt} style={styles.receipt} resizeMode="cover" />
              <View style={styles.line}>
                <TouchableOpacity style={[styles.segment, { borderColor: theme.colors.outline }]} onPress={props.onAttachReceipt} accessibilityRole="button">
                  <MaterialCommunityIcons name="image-edit-outline" size={18} color={theme.colors.primary} />
                  <Text style={[styles.strong, { color: theme.colors.onSurface }]}>{labels.receiptCard.changeButton}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.segment, { borderColor: theme.colors.error }]} onPress={props.onRemoveReceipt} accessibilityRole="button">
                  <MaterialCommunityIcons name="trash-can-outline" size={18} color={theme.colors.error} />
                  <Text style={[styles.strong, { color: theme.colors.error }]}>{labels.receiptCard.deleteButton}</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <Row icon="camera-plus-outline" label={labels.receiptCard.attachButton} onPress={props.onAttachReceipt} />
          )}
        </Group>

        <Group title={s.category}>
          <View style={[styles.block, styles.grid]}>
            {CATEGORY_CONFIGS.map(category => (
              <TouchableOpacity key={category.key} style={[styles.tile, choice(form.category === category.key)]} onPress={() => props.onCategory(category.key)} accessibilityRole="button" accessibilityState={{ selected: form.category === category.key }}>
                <MaterialCommunityIcons name={category.icon as IconName} size={22} color={categoryColor[category.key]} />
                <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.tileText, { color: theme.colors.onSurface }]}>{labels.categories[category.key]}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </Group>
      </ScrollView>

      <View ref={footerRef} collapsable={false} style={[styles.footer, { backgroundColor: theme.colors.surface, borderTopColor: theme.colors.outlineVariant }]}>
        {missing ? <Text style={[styles.detail, styles.missing, { color: theme.colors.onSurfaceVariant }]}>{s.missing} {missing}</Text> : null}
        <View style={styles.line}>
          <TouchableOpacity style={[styles.button, { borderColor: theme.colors.outline }]} onPress={props.onCancel} accessibilityRole="button">
            <Text style={[styles.buttonText, { color: theme.colors.onSurface }]}>{labels.buttons.cancel}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.button, styles.submit, { borderColor: theme.colors.primary, backgroundColor: theme.colors.primary }, !props.canSubmit && styles.disabled]}
            onPress={props.onSubmit}
            disabled={!props.canSubmit}
            accessibilityRole="button"
            accessibilityState={{ disabled: !props.canSubmit }}
          >
            <Text style={[styles.buttonText, { color: theme.colors.onPrimary }]}>{props.isEditing ? labels.buttons.update : labels.buttons.create}</Text>
          </TouchableOpacity>
        </View>
      </View>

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
  fill: { flex: 1 },
  content: { paddingTop: 16, paddingBottom: 8 },
  top: { paddingHorizontal: 16, gap: 12, marginBottom: 18 },
  amountCard: { borderWidth: 1, borderRadius: 16, padding: 12 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  currency: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 12, paddingHorizontal: 10, minHeight: 44 },
  amount: { flex: 1, fontSize: 34, fontWeight: '800', textAlign: 'center', paddingVertical: 4, minWidth: 0 },
  calculator: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  rateLine: { flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: 1, marginTop: 10, paddingTop: 10 },
  right: { textAlign: 'right' },
  body: { ...type.body },
  strong: { ...type.body, fontWeight: '700' },
  detail: { ...type.detail },
  errorText: { marginTop: 4 },
  block: { padding: 14, gap: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 0, rowGap: 8 },
  tile: { width: '23.5%', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 2 },
  tileText: { ...type.detail, fontWeight: '700', flexShrink: 1 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 20, paddingHorizontal: 14, minHeight: 40, maxWidth: '100%' },
  filter: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 22, paddingHorizontal: 12, minHeight: 44 },
  filterInput: { flex: 1, paddingVertical: 6, minWidth: 0 },
  personRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  secondary: { paddingLeft: 24 },
  check: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  smallInput: { borderWidth: 1, borderRadius: 10, width: 86, minHeight: 40, paddingHorizontal: 8, paddingVertical: 4, textAlign: 'right', ...type.body },
  share: { minWidth: 70 },
  segment: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, borderWidth: 1, borderRadius: 12, minHeight: 44, paddingHorizontal: 4 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 10, padding: 10 },
  total: { ...type.body, fontWeight: '800', textAlign: 'right', borderTopWidth: 1, paddingTop: 10 },
  receipt: { width: '100%', height: 180, borderRadius: 12 },
  footer: { borderTopWidth: 1, paddingHorizontal: 16, paddingVertical: 10 },
  missing: { textAlign: 'center', marginBottom: 8 },
  button: { flex: 1, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 24, minHeight: 48 },
  submit: { flex: 2 },
  disabled: { opacity: 0.45 },
  buttonText: { ...type.body, fontWeight: '700' },
});
