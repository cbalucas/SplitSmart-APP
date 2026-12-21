import React from 'react';
import { View, Text, FlatList, ScrollView, RefreshControl, TouchableOpacity, Image, StyleSheet, Linking } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { useLanguage } from '../../../context/LanguageContext';
import { UserAvatar } from '../../../components';
import SearchBar from '../../../components/SearchBar';
import TutorialOverlay, { TourStep } from '../../../components/TutorialOverlay';
import { type } from '../../../design/typography';
import { getSplittyImage } from '../../../constants/splitty';
import type { EventData } from '../../../components/EventCard';
import { modernStrings } from './strings';
import { EventMenu, MenuAction } from './EventMenu';
import { locationLabel, mapsUrl } from '../../../utils/mapsLink';
import { ShareCodeDialog } from './ShareCodeDialog';
import type { EventShareCodes } from '../../../utils/shareCodes';

export type StatusFilter = 'active' | 'locked' | 'archived' | null;

/** Solo presentación: los datos y las acciones son los de la pantalla clásica. */
interface Props {
  events: EventData[];
  /** Códigos vigentes por id de evento. */
  shareCodes: Record<string, EventShareCodes>;
  onStopSharing: (eventId: string, roles: ('editor' | 'viewer')[]) => Promise<void>;
  counts: { all: number; active: number; locked: number; archived: number };
  labels: { searchPlaceholder: string; active: string; locked: string; archived: string; noEvents: string; noResults: string; createFirst: string; tryOther: string };
  searchQuery: string;
  onSearch: (value: string) => void;
  filter: StatusFilter;
  onFilter: (value: StatusFilter) => void;
  refreshing: boolean;
  onRefresh: () => void;
  onOpen: (event: EventData) => void;
  onEdit: (event: EventData) => void;
  onDelete: (event: EventData) => void;
  onCreate: () => void;
  onExpress: () => void;
  onProfile: () => void;
  tour: {
    headerRef: React.RefObject<View | null>;
    visible: boolean;
    step: number;
    onNext: () => void;
    onPrev: () => void;
    onClose: () => void;
  };
}

const statusColor = (event: EventData) => {
  if (event.status === 'active') return event.isLocked ? '#FF9800' : '#4CAF50';
  return '#9E9E9E';
};

const money = (amount: number, currency: string) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency, minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(amount);

const shortDate = (value: string) =>
  new Date(value).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' });

export const ModernHomeView: React.FC<Props> = (props) => {
  const { theme } = useTheme();
  const { language, t } = useLanguage();
  const s = modernStrings[language] ?? modernStrings.es;
  const { labels, counts } = props;
  const tone = theme.isDark
    ? { blue: '#64B5F6', green: '#81C784', orange: '#FFB74D', red: '#E57373', violet: '#B39DDB', amber: '#FFD54F', grey: '#B0BEC5' }
    : { blue: '#1E88E5', green: '#2E7D32', orange: '#EF6C00', red: '#E53935', violet: '#7C3AED', amber: '#F9A825', grey: '#607D8B' };

  const searchRef = React.useRef<View>(null);
  const listRef = React.useRef<View>(null);
  const barRef = React.useRef<View>(null);

  const chips: { key: StatusFilter; label: string; count: number }[] = [
    { key: null, label: s.all, count: counts.all },
    { key: 'active', label: labels.active, count: counts.active },
    { key: 'locked', label: labels.locked, count: counts.locked },
    { key: 'archived', label: labels.archived, count: counts.archived },
  ];

  // Solo se puede eliminar un evento vacío (mismo criterio que la tarjeta clásica)
  // Con gastos no se elimina (se perdería plata registrada); los participantes se quitan junto con el evento
  const canDelete = (event: EventData) => event.expenseCount === 0;

  const [menuEvent, setMenuEvent] = React.useState<EventData | null>(null);
  const openMenu = setMenuEvent;
  const [codeEvent, setCodeEvent] = React.useState<EventData | null>(null);

  const menuActions = (event: EventData): MenuAction[] => [
    { icon: 'open-in-new', color: tone.blue, label: s.open, onPress: () => props.onOpen(event) },
    { icon: 'pencil-outline', color: tone.violet, label: s.edit, onPress: () => props.onEdit(event) },
    ...(props.shareCodes[event.id]
      ? [{ icon: 'qrcode' as const, color: tone.green, label: s.shareCode, onPress: () => setCodeEvent(event) }]
      : []),
    {
      icon: 'trash-can-outline',
      color: tone.red,
      label: s.delete,
      hint: canDelete(event) ? undefined : s.cannotDelete,
      disabled: !canDelete(event),
      onPress: () => props.onDelete(event),
    },
  ];

  const meta = (icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'], color: string, text: string, shrink?: boolean) => (
    <View style={[styles.meta, shrink && styles.shrink]}>
      <MaterialCommunityIcons name={icon} size={17} color={color} />
      <Text numberOfLines={1} style={[styles.detail, shrink && styles.shrink, { color: theme.colors.onSurfaceVariant }]}>{text}</Text>
    </View>
  );

  const renderEvent = ({ item }: { item: EventData }) => {
    const pending = item.pendingSettlementAmount ?? 0;
    const settlements = item.settlementCount ?? 0;
    const codes = props.shareCodes[item.id];
    return (
      <TouchableOpacity
        style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}
        onPress={() => props.onOpen(item)}
        onLongPress={() => openMenu(item)}
        activeOpacity={0.7}
      >
        <View style={[styles.status, { backgroundColor: statusColor(item) }]} />
        <View style={styles.cardBody}>
          <View style={styles.row}>
            {item.isExpress ? <Image source={getSplittyImage(language)} style={styles.express} /> : null}
            <Text numberOfLines={1} style={[styles.name, { color: theme.colors.onSurface }]}>{item.name}</Text>
            <MaterialCommunityIcons
              name={item.type === 'private' ? 'lock-outline' : 'earth'}
              size={18}
              color={item.type === 'private' ? tone.amber : tone.blue}
            />
            <TouchableOpacity onPress={() => openMenu(item)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityLabel={s.options}>
              <MaterialCommunityIcons name="dots-vertical" size={22} color={theme.colors.onSurfaceVariant} />
            </TouchableOpacity>
          </View>

          <View style={styles.row}>
            <View style={styles.metaRow}>
              {meta('calendar-month-outline', tone.blue, shortDate(item.startDate))}
              {item.location ? (
                <TouchableOpacity
                  style={styles.shrink}
                  onPress={() => Linking.openURL(mapsUrl(item.location!))}
                  hitSlop={{ top: 8, bottom: 8 }}
                  accessibilityRole="link"
                  accessibilityLabel={s.mapLink}
                >
                  {meta('map-marker-outline', tone.red, locationLabel(item.location, s.mapLink), true)}
                </TouchableOpacity>
              ) : null}
            </View>
            <Text style={[styles.total, { color: theme.colors.onSurface }]}>{money(item.totalAmount, item.currency)}</Text>
          </View>

          {item.description ? meta('text-box-outline', tone.grey, item.description, true) : null}

          <View style={styles.row}>
            <View style={styles.metaRow}>
              {meta('account-group-outline', tone.violet, String(item.participantCount))}
              {meta('cash-multiple', tone.green, String(item.expenseCount))}
              {settlements > 0
                ? meta('scale-balance', item.paidSettlementCount === settlements ? tone.green : tone.orange, `${item.paidSettlementCount ?? 0}/${settlements}`)
                : null}
              {codes ? (
                <TouchableOpacity
                  style={[styles.codeBadge, { borderColor: tone.green }]}
                  onPress={() => setCodeEvent(item)}
                  hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
                  accessibilityRole="button"
                  accessibilityLabel={s.shareCode}
                >
                  <MaterialCommunityIcons name="qrcode" size={14} color={tone.green} />
                  {codes.viewer ? <MaterialCommunityIcons name="eye-outline" size={14} color={tone.green} /> : null}
                  {codes.editor ? <MaterialCommunityIcons name="pencil-outline" size={14} color={tone.green} /> : null}
                </TouchableOpacity>
              ) : null}
              {item.isShared ? (
                <Text style={[styles.badge, { color: theme.colors.violet, borderColor: theme.colors.violet }]}>
                  {item.sharedRole === 'editor' ? s.editor : s.viewer}
                </Text>
              ) : null}
            </View>
            {pending > 0 ? <Text style={[styles.pending, { color: theme.colors.warning }]}>{s.pending} {money(pending, item.currency)}</Text> : null}
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const searching = !!props.searchQuery || props.filter !== null;

  const tourSteps: TourStep[] = [
    { ref: props.tour.headerRef, titleKey: 'tour.home.header.title', descKey: 'tour.home.header.desc', popupPosition: 'below' },
    { ref: searchRef, titleKey: 'tour.homeModern.search.title', descKey: 'tour.homeModern.search.desc', popupPosition: 'below' },
    { ref: listRef, titleKey: 'tour.homeModern.events.title', descKey: 'tour.homeModern.events.desc', popupPosition: 'center' },
    { ref: barRef, titleKey: 'tour.homeModern.bar.title', descKey: 'tour.homeModern.bar.desc', popupPosition: 'above' },
  ];

  return (
    <View style={styles.flex}>
      <View ref={searchRef} collapsable={false} style={styles.search}>
        <SearchBar value={props.searchQuery} onChangeText={props.onSearch} placeholder={labels.searchPlaceholder} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {chips.map(chip => {
            const active = props.filter === chip.key;
            return (
              <TouchableOpacity
                key={chip.label}
                style={[styles.chip, { borderColor: active ? theme.colors.primary : theme.colors.outlineVariant, backgroundColor: active ? theme.colors.primary : theme.colors.surface }]}
                onPress={() => props.onFilter(chip.key)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.chipText, { color: active ? theme.colors.onPrimary : theme.colors.onSurface }]}>{chip.label} {chip.count}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      <View ref={listRef} collapsable={false} style={styles.flex}>
        <FlatList
          data={props.events}
          keyExtractor={item => item.id}
          renderItem={renderEvent}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={props.refreshing} onRefresh={props.onRefresh} colors={[theme.colors.primary]} tintColor={theme.colors.primary} />}
          ListEmptyComponent={
            <View style={styles.empty}>
              <MaterialCommunityIcons name="calendar-blank-outline" size={64} color={theme.colors.onSurfaceVariant} />
              <Text style={[styles.emptyTitle, { color: theme.colors.onSurface }]}>{searching ? labels.noResults : labels.noEvents}</Text>
              <Text style={[styles.emptyText, { color: theme.colors.onSurfaceVariant }]}>{searching ? labels.tryOther : labels.createFirst}</Text>
            </View>
          }
        />
      </View>

      {/* Barra de acciones fija: Mi perfil | Splitty | Nuevo evento */}
      <View ref={barRef} collapsable={false} style={[styles.bar, { backgroundColor: theme.colors.surface, borderTopColor: theme.colors.outlineVariant }]}>
        <TouchableOpacity style={styles.barItem} onPress={props.onProfile} accessibilityRole="button">
          <UserAvatar size={32} onPress={props.onProfile} />
          <Text style={[styles.detail, { color: theme.colors.onSurface }]}>{s.myProfile}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.barItem} onPress={props.onExpress} accessibilityRole="button">
          <Image source={getSplittyImage(language)} style={styles.barImage} />
          <Text style={[styles.detail, { color: theme.colors.onSurface }]}>Splitty</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.barItem} onPress={props.onCreate} accessibilityRole="button">
          <View style={[styles.createIcon, { backgroundColor: theme.colors.primary }]}>
            <MaterialCommunityIcons name="plus" size={22} color={theme.colors.onPrimary} />
          </View>
          <Text style={[styles.detail, styles.createText, { color: theme.colors.primary }]}>{s.newEvent}</Text>
        </TouchableOpacity>
      </View>

      <EventMenu
        visible={!!menuEvent}
        title={menuEvent?.name ?? ''}
        subtitle={menuEvent ? [shortDate(menuEvent.startDate), locationLabel(menuEvent.location ?? '', s.mapLink), money(menuEvent.totalAmount, menuEvent.currency)].filter(Boolean).join(' · ') : ''}
        closeLabel={s.cancel}
        actions={menuEvent ? menuActions(menuEvent) : []}
        onClose={() => setMenuEvent(null)}
      />

      <ShareCodeDialog
        visible={!!codeEvent}
        eventName={codeEvent?.name ?? ''}
        codes={codeEvent ? props.shareCodes[codeEvent.id] : undefined}
        onClose={() => setCodeEvent(null)}
        onStopSharing={roles => props.onStopSharing(codeEvent!.id, roles)}
      />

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
  flex: { flex: 1 },
  search: { paddingHorizontal: 16, paddingTop: 12 },
  chips: { gap: 8, paddingVertical: 10 },
  chip: { borderWidth: 1, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 7 },
  chipText: { ...type.detail, fontWeight: '700' },
  list: { paddingHorizontal: 16, paddingBottom: 12, flexGrow: 1 },
  card: { flexDirection: 'row', borderWidth: 1, borderRadius: 16, overflow: 'hidden', marginBottom: 10 },
  status: { width: 5 },
  cardBody: { flex: 1, paddingHorizontal: 12, paddingVertical: 10, gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  express: { width: 26, height: 26, resizeMode: 'contain' },
  name: { ...type.body, flex: 1, fontWeight: '700' },
  metaRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  detail: { ...type.detail },
  shrink: { flexShrink: 1 },
  total: { ...type.highlight },
  codeBadge: { flexDirection: 'row', alignItems: 'center', gap: 3, borderWidth: 1, borderRadius: 6, paddingHorizontal: 5, paddingVertical: 2 },
  badge: { ...type.detail, fontWeight: '700', borderWidth: 1, borderRadius: 6, paddingHorizontal: 6 },
  pending: { ...type.detail, fontWeight: '700' },
  empty: { alignItems: 'center', paddingHorizontal: 32, paddingTop: 48 },
  emptyTitle: { ...type.title, textAlign: 'center', marginTop: 12 },
  emptyText: { ...type.body, textAlign: 'center', marginTop: 8 },
  bar: { flexDirection: 'row', alignItems: 'flex-end', borderTopWidth: 1, paddingHorizontal: 8, paddingVertical: 8 },
  barItem: { flex: 1, alignItems: 'center', gap: 3 },
  barImage: { width: 42, height: 42, resizeMode: 'contain' },
  createIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  createText: { fontWeight: '700' },
});
