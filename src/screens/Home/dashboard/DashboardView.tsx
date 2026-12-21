/** Inicio con resumen (en prueba, flag "newDesign"): saldos, eventos activos, pagos pendientes y accesos rápidos. */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Image, RefreshControl, StyleSheet, Linking, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../../../context/AuthContext';
import { useData } from '../../../context/DataContext';
import { useTheme } from '../../../context/ThemeContext';
import { useLanguage } from '../../../context/LanguageContext';
import { databaseService } from '../../../services/DatabaseFactory';
import { showAlert } from '../../../services/alertService';
import { type } from '../../../design/typography';
import { getSplittyImage } from '../../../constants/splitty';
import { isCurrentUser, whatsappNumber } from '../../../utils/phone';
import { linkSelfParticipant } from '../../../utils/linkSelfParticipant';
import { AssociateDialog } from './AssociateDialog';
import { buildSummary, canEdit, eventDateLabel, Debt, Summary } from './summary';
import { dashboardStrings } from './strings';
import { EventTitle } from './EventTitle';
import { PendingPayments } from './PendingPayments';
import TutorialOverlay, { TourStep } from '../../../components/TutorialOverlay';
import { PopupDialog, PopupBlock, PopupText } from '../../../components/modern/PopupDialog';
import { AppSwitch } from '../../../components/AppSwitch';

export const LAST_EVENT_KEY = 'splitsmart_last_event';
const TOUR_SEEN_KEY = 'splitsmart_home_tour_dashboard_seen';

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

interface Props {
  /** Eventos visibles, con los totales ya calculados por la pantalla */
  events: any[];
  refreshing: boolean;
  onRefresh: () => void;
  openDirect: boolean;
  onOpenDirect: (value: boolean) => void;
  onShowActive: () => void;
  onOpen: (eventId: string) => void;
  onAddExpense: (eventId: string) => void;
  onCreate: () => void;
  onExpress: () => void;
  onFriends: () => void;
  onJoin: () => void;
  onProfile: () => void;
  /** Sube cada vez que se pide ver el recorrido (botón de ayuda) */
  tourRequest: number;
}

const money = (amount: number, currency: string) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency, minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(amount);

const fill = (text: string, values: Record<string, string | number>) =>
  Object.entries(values).reduce((result, [key, value]) => result.replace(`{${key}}`, String(value)), text);

export const DashboardView: React.FC<Props> = (props) => {
  const { user } = useAuth();
  const { theme } = useTheme();
  const { language } = useLanguage();
  const { getEventParticipants, getExpensesByEvent, getActivitiesByEvent, getUserProfile } = useData();
  const s = dashboardStrings[language] ?? dashboardStrings.es;
  const [summary, setSummary] = useState<Summary | null>(null);
  /** Última vez que se tocó cada evento o algo suyo */
  const [changedAt, setChangedAt] = useState<Record<string, string>>({});

  const { events } = props;
  const [unlinked, setUnlinked] = useState(false);
  const [associating, setAssociating] = useState(false);
  const [reload, setReload] = useState(0);
  const [detail, setDetail] = useState<'owedToMe' | 'iOwe' | null>(null);

  // Recorrido guiado: una vez al estrenar la pantalla y cuando se toca la ayuda
  const scrollRef = useRef<ScrollView>(null);
  const brandRef = useRef<View>(null);
  const heroRef = useRef<View>(null);
  const profileRef = useRef<View>(null);
  const directRef = useRef<View>(null);
  const eventsRef = useRef<View>(null);
  const paymentsRef = useRef<View>(null);
  const barRef = useRef<View>(null);
  const [tourVisible, setTourVisible] = useState(false);
  const [tourStep, setTourStep] = useState(0);

  const startTour = () => { setTourStep(0); setTourVisible(true); };
  const closeTour = () => {
    setTourVisible(false);
    setTourStep(0);
    AsyncStorage.setItem(TOUR_SEEN_KEY, 'true').catch(() => {});
  };

  useEffect(() => {
    AsyncStorage.getItem(TOUR_SEEN_KEY)
      .then(seen => { if (!seen) setTimeout(startTour, 800); })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (props.tourRequest > 0) startTour();
  }, [props.tourRequest]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      const load = async () => {
        if (!user) return;
        const profile = (await getUserProfile(user.id).catch(() => null)) ?? user;
        const ids = [user.id, user.supabaseUserId].filter(Boolean) as string[];
        const linked = await linkSelfParticipant(databaseService as any, user).catch(() => undefined);
        if (!cancelled) setUnlinked(linked === null);
        const snapshots = [];
        // En serie: SQLite no admite bien las consultas en paralelo
        for (const event of events) {
          try {
            snapshots.push({
              event,
              participants: await getEventParticipants(event.id),
              expenses: await getExpensesByEvent(event.id),
              settlements: await databaseService.getSettlementsByEvent(event.id),
              assignments: await databaseService.getConsolidationAssignments(event.id),
              activities: await getActivitiesByEvent(event.id),
            });
          } catch (error) {
            console.warn(`⚠️ Resumen: no se pudo leer el evento ${event.id}:`, error);
          }
        }
        if (cancelled) return;
        const changes: Record<string, string> = {};
        for (const { event, expenses, activities } of snapshots) {
          changes[event.id] = [event, ...expenses, ...activities]
            .map((item: any) => String(item.updatedAt || item.createdAt || ''))
            .reduce((last, value) => (value > last ? value : last), '');
        }
        setChangedAt(changes);
        setSummary(buildSummary(snapshots as any, participant => ids.some(id => isCurrentUser(participant, id, profile)), linked?.id));
      };
      load();
      return () => { cancelled = true; };
    }, [user, events, getEventParticipants, getExpensesByEvent, getActivitiesByEvent, getUserProfile, reload])
  );

  // Activos sin bloquear, el último modificado primero
  const changed = (event: any) => changedAt[event.id] || String(event.updatedAt || event.createdAt || '');
  const active = events
    .filter(e => e.status === 'active' && !e.isLocked)
    .sort((a, b) => changed(b).localeCompare(changed(a)));

  // Lo que me deben menos lo que debo en ese evento
  const balanceOf = (eventId: string) => {
    const sum = (debts: Debt[]) => debts.filter(d => d.eventId === eventId).reduce((total, d) => total + d.amount, 0);
    return summary ? sum(summary.debtsToMe) - sum(summary.myDebts) : 0;
  };

  // Posición de cada sección dentro del desplazamiento, para llevarla a la vista antes de que el recorrido la mida
  const positions = useRef<Record<string, number>>({});
  const place = (key: string) => (event: { nativeEvent: { layout: { y: number } } }) => { positions.current[key] = event.nativeEvent.layout.y; };
  const scrollTo = (key: string) => () => scrollRef.current?.scrollTo({ y: Math.max(0, (positions.current[key] ?? 0) - 8), animated: false });

  const withEvents = events.length > 0;
  const tourSteps: TourStep[] = [
    { ref: brandRef, titleKey: 'tour.dashboard.logo.title', descKey: 'tour.dashboard.logo.desc', popupPosition: 'below', onBeforeShow: scrollTo('brand') },
    { ref: profileRef, titleKey: 'tour.dashboard.profile.title', descKey: 'tour.dashboard.profile.desc', popupPosition: 'below', onBeforeShow: scrollTo('hero') },
    ...(withEvents ? [{ ref: heroRef, titleKey: 'tour.dashboard.balances.title', descKey: 'tour.dashboard.balances.desc', popupPosition: 'below' as const, onBeforeShow: scrollTo('hero') }] : []),
    { ref: directRef, titleKey: 'tour.dashboard.direct.title', descKey: 'tour.dashboard.direct.desc', popupPosition: 'below', onBeforeShow: scrollTo('direct') },
    ...(withEvents ? [{ ref: eventsRef, titleKey: 'tour.dashboard.events.title', descKey: 'tour.dashboard.events.desc', popupPosition: 'below' as const, onBeforeShow: scrollTo('events') }] : []),
    ...(withEvents && summary ? [{ ref: paymentsRef, titleKey: 'tour.dashboard.payments.title', descKey: 'tour.dashboard.payments.desc', popupPosition: 'above' as const, onBeforeShow: scrollTo('payments') }] : []),
    { ref: barRef, titleKey: 'tour.dashboard.actions.title', descKey: 'tour.dashboard.actions.desc', popupPosition: 'above' },
  ];

  const totals = (values: Record<string, number>) => {
    const entries = Object.entries(values);
    return entries.length === 0 ? [money(0, events[0]?.currency ?? 'ARS')] : entries.map(([currency, amount]) => money(amount, currency));
  };

  const hasPending = !!summary && (Object.keys(summary.owedToMe).length > 0 || Object.keys(summary.iOwe).length > 0);
  const message = !summary ? '' : hasPending ? s.pending : s.allClear;

  const remind = async (debt: Debt) => {
    const date = eventDateLabel(debt.eventDate, language);
    let text = fill(s.reminder, { name: debt.name, amount: money(debt.amount, debt.currency), event: date ? `${debt.eventName} (${date})` : debt.eventName });
    const myAlias = (await getUserProfile(user!.id).catch(() => null))?.alias_cbu;
    if (myAlias) text += fill(s.reminderAlias, { alias: myAlias });
    const number = debt.phone ? whatsappNumber(debt.phone) : '';
    Linking.openURL(`https://wa.me/${number}?text=${encodeURIComponent(text)}`)
      .catch(() => showAlert({ type: 'warning', title: 'WhatsApp', message: text }));
  };

  const card = [styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }];
  const primaryText = { color: theme.colors.onSurface };
  const secondaryText = { color: theme.colors.onSurfaceVariant };

  const todo = (key: string, icon: IconName, color: string, text: string, event: { eventName: string; eventDate?: string; alias?: string }, onPress: () => void, whatsapp?: () => void) => (
    <TouchableOpacity key={key} style={styles.todo} onPress={onPress} accessibilityRole="button">
      <MaterialCommunityIcons name={icon} size={20} color={color} />
      <View style={styles.flex}>
        <Text style={[styles.body, primaryText]}>{text}</Text>
        <EventTitle name={event.eventName} date={event.eventDate} extra={event.alias} style={[styles.detail, secondaryText]} dateStyle={[styles.detail, secondaryText]} />
      </View>
      {whatsapp ? (
        <TouchableOpacity onPress={whatsapp} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} accessibilityRole="button" accessibilityLabel={s.remind}>
          <MaterialCommunityIcons name="whatsapp" size={24} color={theme.colors.success} />
        </TouchableOpacity>
      ) : (
        <MaterialCommunityIcons name="chevron-right" size={20} color={theme.colors.onSurfaceVariant} />
      )}
    </TouchableOpacity>
  );

  const closeAnd = (eventId: string) => () => { setDetail(null); props.onOpen(eventId); };

  const debts = !summary || !detail ? [] : detail === 'owedToMe'
    ? summary.debtsToMe.map((d, i) => todo(`in${i}`, 'arrow-down-circle-outline', theme.colors.success,
        fill(s.owesYou, { name: d.name, amount: money(d.amount, d.currency) }), { eventName: d.eventName, eventDate: d.eventDate }, closeAnd(d.eventId), () => remind(d)))
    : summary.myDebts.map((d, i) => todo(`out${i}`, 'arrow-up-circle-outline', theme.colors.warning,
        fill(s.youOwe, { name: d.name, amount: money(d.amount, d.currency) }), d, closeAnd(d.eventId)));

  const tasks = summary ? [
    ...summary.withoutAmount.map(t => todo(`na${t.eventId}`, 'cash-remove', theme.colors.info,
      fill(s.noAmount, { n: t.count }), t, closeAnd(t.eventId))),
    ...summary.unassigned.map(t => todo(`ua${t.eventId}`, 'account-question-outline', theme.colors.violet,
      fill(s.unassigned, { n: t.count }), t, closeAnd(t.eventId))),
  ] : [];

  const action = (icon: IconName, label: string, onPress: () => void) => (
    <TouchableOpacity style={[styles.action, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]} onPress={onPress} accessibilityRole="button">
      <MaterialCommunityIcons name={icon} size={24} color={theme.colors.primary} />
      <Text numberOfLines={1} style={[styles.detail, primaryText]}>{label}</Text>
    </TouchableOpacity>
  );

  const button = (label: string, onPress: () => void, filled?: boolean) => (
    <TouchableOpacity
      style={[styles.button, { borderColor: theme.colors.primary, backgroundColor: filled ? theme.colors.primary : 'transparent' }]}
      onPress={onPress}
      accessibilityRole="button"
    >
      <Text style={[styles.buttonText, { color: filled ? theme.colors.onPrimary : theme.colors.primary }]}>{label}</Text>
    </TouchableOpacity>
  );

  const name = (user?.name || user?.username || '').split(' ')[0];
  const initials = (user?.name || user?.username || '?').split(' ').filter(Boolean).slice(0, 2).map(word => word[0]).join('').toUpperCase();

  const eventRow = (event: any) => {
    const balance = balanceOf(event.id);
    return (
      <View key={event.id} style={styles.todo}>
        <TouchableOpacity style={[styles.flex, styles.row]} onPress={() => props.onOpen(event.id)} accessibilityRole="button">
          <View style={styles.flex}>
            <EventTitle name={event.name} date={event.startDate} style={[styles.body, styles.bold, primaryText]} dateStyle={[styles.detail, secondaryText]} />
            <Text numberOfLines={1} style={[styles.detail, secondaryText]}>
              {fill(s.people, { n: event.participantCount })}
            </Text>
          </View>
          <View style={styles.right}>
            <Text style={[styles.body, styles.bold, primaryText]}>{money(event.totalAmount, event.currency)}</Text>
            {balance ? (
              <Text style={[styles.detail, styles.bold, { color: balance > 0 ? theme.colors.success : theme.colors.warning }]}>
                {balance > 0 ? '+' : '−'}{money(Math.abs(balance), event.currency)}
              </Text>
            ) : null}
          </View>
        </TouchableOpacity>
        {canEdit(event) ? (
          <TouchableOpacity onPress={() => props.onAddExpense(event.id)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityRole="button" accessibilityLabel={s.addExpense}>
            <MaterialCommunityIcons name="plus-circle" size={28} color={theme.colors.primary} />
          </TouchableOpacity>
        ) : null}
      </View>
    );
  };

  return (
    <View style={styles.flex}>
    <ScrollView
      ref={scrollRef}
      style={styles.flex}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={props.refreshing} onRefresh={props.onRefresh} colors={[theme.colors.primary]} tintColor={theme.colors.primary} />}
    >
      {/* Sin fondo: el borde oscuro de las letras hace que se lea en claro y en oscuro */}
      <View ref={brandRef} collapsable={false} onLayout={place('brand')} style={styles.brand}>
        <Image source={require('../../../../assets/splitsmart/logo-home-960.png')} style={styles.logo} accessibilityLabel="SplitSmart" />
      </View>

      {/* Saludo y saldos */}
      <View ref={heroRef} collapsable={false} onLayout={place('hero')} style={[styles.hero, { backgroundColor: theme.colors.primary }]}>
        <View style={styles.row}>
          <Image source={getSplittyImage(language)} style={styles.splitty} />
          <View style={styles.flex}>
            <Text style={[styles.title, { color: theme.colors.onPrimary }]}>{s.hello}{name ? `, ${name}` : ''}</Text>
            <Text style={[styles.body, { color: theme.colors.onPrimary }]}>{events.length === 0 ? s.welcome : message}</Text>
          </View>
          <View ref={profileRef} collapsable={false}>
          <TouchableOpacity onPress={props.onProfile} accessibilityRole="button">
            {user?.avatar ? (
              <Image source={{ uri: user.avatar }} style={styles.avatar} />
            ) : (
              <View style={[styles.avatar, styles.avatarEmpty, { backgroundColor: theme.colors.surface }]}>
                <Text style={[styles.body, styles.bold, { color: theme.colors.primary }]}>{initials}</Text>
              </View>
            )}
          </TouchableOpacity>
          </View>
        </View>
        {events.length > 0 ? (
          <View style={styles.balances}>
            {[
              { key: 'owedToMe' as const, label: s.owedMe, values: summary?.owedToMe, count: summary?.debtsToMe.length, color: theme.colors.success },
              { key: 'iOwe' as const, label: s.iOwe, values: summary?.iOwe, count: summary?.myDebts.length, color: theme.colors.warning },
            ].map(box => (
              <TouchableOpacity key={box.label} style={[styles.balance, { backgroundColor: theme.colors.surface }]} onPress={() => setDetail(box.key)} accessibilityRole="button">
                <Text numberOfLines={1} style={[styles.detail, secondaryText]}>{box.count ? `${box.label} · ${fill(s.fromPeople, { n: box.count })}` : box.label}</Text>
                {box.values
                  ? totals(box.values).map(text => <Text key={text} numberOfLines={1} adjustsFontSizeToFit style={[styles.amount, { color: box.color }]}>{text}</Text>)
                  : <Text style={[styles.amount, secondaryText]}>…</Text>}
              </TouchableOpacity>
            ))}
          </View>
        ) : null}
        {summary && summary.unknownMe > 0 ? (
          <Text style={[styles.detail, { color: theme.colors.onPrimary }]}>{fill(s.unknownMe, { n: summary.unknownMe })}</Text>
        ) : null}
      </View>

      {unlinked ? <View style={styles.row}>{button(s.associateButton, () => setAssociating(true))}</View> : null}
      <AssociateDialog
        visible={associating}
        onClose={() => setAssociating(false)}
        onLinked={() => { setReload(n => n + 1); props.onRefresh(); }}
      />

      {events.length === 0 ? (
        <View style={styles.welcome}>
          {button(s.createFirst, props.onCreate, true)}
          {button(s.joinEvent, props.onJoin)}
        </View>
      ) : null}

      <View ref={directRef} collapsable={false} onLayout={place('direct')} style={card}>
        <View style={styles.row}>
          <Text style={[styles.body, styles.flex, primaryText]}>{s.openDirect}</Text>
          <AppSwitch value={props.openDirect} onValueChange={props.onOpenDirect} accessibilityLabel={s.openDirect} />
        </View>
        {events.length > 0 ? <View style={styles.row}>{button(s.seeAllEvents, props.onShowActive, true)}</View> : null}
      </View>

      {events.length > 0 ? (
        <View ref={eventsRef} collapsable={false} onLayout={place('events')} style={card}>
          <Text style={[styles.section, secondaryText]}>{s.activeEvents}</Text>
          {active.length > 0 ? active.slice(0, 3).map(eventRow) : <Text style={[styles.detail, secondaryText]}>{s.noActive}</Text>}
        </View>
      ) : null}

      {summary && events.length > 0 ? (
        <View ref={paymentsRef} collapsable={false} onLayout={place('payments')}>
          <PendingPayments payments={summary.payments} money={money} onOpen={props.onOpen} />
        </View>
      ) : null}

      <PopupDialog
        visible={!!detail}
        title={detail === 'iOwe' ? s.iOwe : s.owedMe}
        icon={detail === 'iOwe' ? 'arrow-up-circle-outline' : 'arrow-down-circle-outline'}
        onClose={() => setDetail(null)}
      >
        {debts.length > 0 ? <View>{debts}</View> : <PopupText muted>{s.nothing}</PopupText>}
        {tasks.length > 0 ? <PopupBlock title={s.todo}>{tasks}</PopupBlock> : null}
      </PopupDialog>
    </ScrollView>
      <View ref={barRef} collapsable={false} style={[styles.actions, { backgroundColor: theme.colors.background, borderTopColor: theme.colors.outlineVariant }]}>
        {action('account-group-outline', s.friends, props.onFriends)}
        {action('qrcode-scan', s.join, props.onJoin)}
        {action('lightning-bolt-outline', s.express, props.onExpress)}
        {action('plus-circle-outline', s.newEvent, props.onCreate)}
      </View>

      <TutorialOverlay
        visible={tourVisible}
        steps={tourSteps}
        currentStep={tourStep}
        onNext={() => setTourStep(step => step + 1)}
        onPrev={() => setTourStep(step => step - 1)}
        onClose={closeTour}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: 12, gap: 8 },
  brand: { alignItems: 'center', paddingVertical: 4 },
  // En la web la pantalla es mucho más ancha: el logo tiene que acompañar
  logo: { width: Platform.OS === 'web' ? '100%' : '75%', maxWidth: Platform.OS === 'web' ? 520 : 280, height: undefined, aspectRatio: 4, resizeMode: 'contain' },
  hero: { borderRadius: 16, padding: 10, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  splitty: { width: 40, height: 40, resizeMode: 'contain' },
  avatar: { width: 40, height: 40, borderRadius: 20 },
  avatarEmpty: { alignItems: 'center', justifyContent: 'center' },
  balances: { flexDirection: 'row', gap: 8 },
  balance: { flex: 1, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6 },
  card: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, gap: 4 },
  todo: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  actions: { flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingVertical: 8, borderTopWidth: 1 },
  action: { flex: 1, alignItems: 'center', gap: 2, borderWidth: 1, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 2 },
  button: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 24, minHeight: 44, paddingHorizontal: 12 },
  buttonText: { ...type.body, fontWeight: '700' },
  welcome: { gap: 10 },
  title: { ...type.title },
  section: { ...type.section },
  body: { ...type.body },
  detail: { ...type.detail },
  bold: { fontWeight: '700' },
  right: { alignItems: 'flex-end' },
  amount: { fontSize: 18, fontWeight: '800' },
});
