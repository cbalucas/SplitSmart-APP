/** Pagos sin saldar entre todos los participantes, agrupados por quien paga o por evento. */
import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Linking } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { showAlert } from '../../../services/alertService';
import { whatsappNumber } from '../../../utils/phone';
import { useTheme } from '../../../context/ThemeContext';
import { useLanguage } from '../../../context/LanguageContext';
import { type } from '../../../design/typography';
import { debtsMessage, eventMessage, groupByEvent, groupByPayer, EventGroup, PayerGroup, Payment } from './summary';
import { dashboardStrings } from './strings';
import { EventTitle } from './EventTitle';

interface Props {
  payments: Payment[];
  money: (amount: number, currency: string) => string;
  onOpen: (eventId: string) => void;
}

export const PendingPayments: React.FC<Props> = ({ payments, money, onOpen }) => {
  const { theme } = useTheme();
  const { language } = useLanguage();
  const s = dashboardStrings[language] ?? dashboardStrings.es;
  const [byEvent, setByEvent] = useState(false);

  const primary = { color: theme.colors.onSurface };
  const secondary = { color: theme.colors.onSurfaceVariant };

  // Sin número, WhatsApp deja elegir el contacto o el grupo
  const send = (text: string, phone?: string) => {
    const number = phone ? whatsappNumber(phone) : '';
    Linking.openURL(`https://wa.me/${number}?text=${encodeURIComponent(text)}`)
      .catch(() => showAlert({ type: 'warning', title: 'WhatsApp', message: text }));
  };
  const sendPerson = (group: PayerGroup) =>
    send(debtsMessage(group, { intro: s.allIntro, line: s.allLine, alias: s.allAlias, total: s.allTotal }, money, language), group.phone);
  const sendEvent = (group: EventGroup) =>
    send(eventMessage(group, { intro: s.eventIntro, line: s.eventLine, alias: s.allAlias, total: s.allTotal }, money, language));

  const groupHeader = (title: React.ReactNode, totals: Record<string, number>, label: string, onSend: () => void) => (
    <View style={styles.row}>
      <View style={[styles.flex, styles.pair]}>
        <View style={styles.shrink}>{title}</View>
        <Text style={[styles.body, styles.bold, { color: theme.colors.warning }]}>
          {Object.entries(totals).map(([currency, total]) => money(total, currency)).join(' + ')}
        </Text>
      </View>
      <TouchableOpacity onPress={onSend} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityRole="button" accessibilityLabel={label}>
        <MaterialCommunityIcons name="whatsapp" size={24} color={theme.colors.success} />
      </TouchableOpacity>
    </View>
  );

  // Último nivel: quien cobra y cuánto
  const line = (payment: Payment, key: string) => (
    <TouchableOpacity key={key} style={styles.item} onPress={() => onOpen(payment.eventId)} accessibilityRole="button">
      <Text numberOfLines={1} style={[styles.body, styles.shrink, primary]}>→ {payment.to}</Text>
      <Text style={[styles.body, styles.bold, primary]}>{money(payment.amount, payment.currency)}</Text>
    </TouchableOpacity>
  );

  return (
    <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}>
      <View style={styles.row}>
        <Text style={[styles.section, styles.flex, secondary]}>{s.pendingPayments} ({payments.length})</Text>
        {payments.length > 0 ? (
          <TouchableOpacity style={[styles.toggle, { borderColor: theme.colors.primary }]} onPress={() => setByEvent(value => !value)} accessibilityRole="button">
            <MaterialCommunityIcons name="swap-horizontal" size={18} color={theme.colors.primary} />
            <Text style={[styles.detail, styles.bold, { color: theme.colors.primary }]}>{byEvent ? s.groupByEvent : s.groupByPerson}</Text>
          </TouchableOpacity>
        ) : null}
      </View>
      <Text style={[styles.detail, secondary]}>{s.onlyFinal}</Text>
      {payments.length === 0 ? <Text style={[styles.detail, secondary]}>{s.noPayments}</Text> : null}

      {!byEvent ? groupByPayer(payments).map(group => (
        <View key={group.name} style={[styles.group, { borderTopColor: theme.colors.outlineVariant }]}>
          {groupHeader(
            <Text numberOfLines={1} style={[styles.body, styles.bold, primary]}>{group.name}</Text>,
            group.totals,
            `${s.remind}: ${group.name}`,
            () => sendPerson(group),
          )}
          {groupByEvent(group.payments).map(event => (
            <View key={event.eventId}>
              <View style={styles.sub}>
                <EventTitle name={event.eventName} date={event.eventDate} style={[styles.detail, styles.bold, secondary]} dateStyle={[styles.detail, secondary]} />
              </View>
              {event.payments.map((p, i) => line(p, `${event.eventId}${i}`))}
            </View>
          ))}
        </View>
      )) : groupByEvent(payments).map(group => (
        <View key={group.eventId} style={[styles.group, { borderTopColor: theme.colors.outlineVariant }]}>
          {groupHeader(
            <EventTitle name={group.eventName} date={group.eventDate} style={[styles.body, styles.bold, primary]} dateStyle={[styles.detail, secondary]} />,
            group.totals,
            `${s.remind}: ${group.eventName}`,
            () => sendEvent(group),
          )}
          {groupByPayer(group.payments).map(payer => (
            <View key={payer.name}>
              <Text numberOfLines={1} style={[styles.sub, styles.detail, styles.bold, secondary]}>{payer.name}</Text>
              {payer.payments.map((p, i) => line(p, `${payer.name}${i}`))}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 32 },
  sub: { paddingLeft: 8, paddingTop: 2 },
  item: { flexDirection: 'row', alignItems: 'baseline', gap: 8, paddingVertical: 2, paddingLeft: 20 },
  pair: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  shrink: { flexShrink: 1 },
  group: { borderTopWidth: 1, paddingTop: 2 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 16, paddingHorizontal: 10, paddingVertical: 5 },
  section: { ...type.section },
  body: { ...type.body },
  detail: { ...type.detail },
  bold: { fontWeight: '700' },
});
