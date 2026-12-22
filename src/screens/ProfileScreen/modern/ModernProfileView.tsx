import React, { useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Image, Platform, BackHandler, StyleSheet, LayoutChangeEvent } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { useLanguage } from '../../../context/LanguageContext';
import { Button, SyncStatusIndicator } from '../../../components';
import { getLanguageDisplayName, getUserInitials } from '../language';
import { UserProfileData, ProfileStats } from '../types';
import { Group, Row, OptionSheet } from '../../../components/modern/parts';
import TutorialOverlay, { TourStep } from '../../../components/TutorialOverlay';
import { type } from '../../../design/typography';
import { modernStrings } from './strings';
import { getSplittyImage } from '../../../constants/splitty';
import { COMING_SOON } from './comingSoon';
import { formatPhone } from '../../../utils/phone';

type AutoLogout = UserProfileData['autoLogout'];
type Currency = UserProfileData['preferredCurrency'];

export interface ErrorScreen {
  key: string;
  title: string;
  icon: string;
  color: string;
  errors: { title: string; desc: string; level?: 'ok' | 'warning' | 'error'; icon?: string }[];
}

/** Solo presentación: el estado y las acciones son los mismos del diseño clásico. */
interface Props {
  profile: UserProfileData;
  avatar?: string | null;
  stats: ProfileStats;
  appVersion: string;
  /** Versión vigente publicada; sin dato si no se pudo consultar */
  publishedVersion?: string;
  versionChecked: boolean;
  updateAvailable: boolean;
  onUpdate: () => void;
  errorScreens: ErrorScreen[];
  autoLogoutOptions: { value: AutoLogout; label: string }[];
  autoAddSelf: boolean;
  chatModeAdvanced: boolean;
  biometricEnabled: boolean;
  autoLogin: boolean;
  skipPassword: boolean;
  onChangeAvatar: () => void;
  onEditProfile: () => void;
  onCurrencyChange: (currency: Currency) => void;
  onAutoLogoutChange: (value: AutoLogout) => void;
  onToggleAutoAddSelf: () => void;
  onToggleChatMode: () => void;
  onTogglePaymentNotice: () => void;
  onToggleBiometric: () => void;
  onToggleAutoLogin: () => void;
  onToggleSkipPassword: () => void;
  onChangePassword: () => void;
  onExport: () => void;
  onImport: () => void;
  onCheckIntegrity: () => void;
  onDatabaseStats: () => void;
  onDataCharts: () => void;
  onClearData: () => void;
  onDeleteAccount: () => void;
  onSupport: () => void;
  onAbout: () => void;
  onChangelog: () => void;
  onTerms: () => void;
  onPrivacy: () => void;
  onErrorScreen: (screen: ErrorScreen) => void;
  onLogout: () => void;
  tour: {
    visible: boolean;
    step: number;
    onNext: () => void;
    onPrev: () => void;
    onClose: () => void;
  };
}

const CURRENCIES: { value: Currency; label: string }[] = [
  { value: 'ARS', label: '🇦🇷  ARS · Peso Argentino' },
  { value: 'USD', label: '🇺🇸  USD · Dólar Estadounidense' },
  { value: 'BRL', label: '🇧🇷  BRL · Real Brasileiro' },
  { value: 'EUR', label: '🇪🇺  EUR · Euro' },
];

const LANGUAGES = [
  { value: 'es', label: '🇦🇷  Español' },
  { value: 'en', label: '🇺🇸  English' },
  { value: 'pt', label: '🇧🇷  Português' },
];

export const ModernProfileView: React.FC<Props> = (props) => {
  const { theme, toggleTheme, isDarkMode } = useTheme();
  const { language, setLanguage, t } = useLanguage();
  const s = modernStrings[language] ?? modernStrings.es;
  const [page, setPage] = useState<'main' | 'data' | 'help' | 'soon'>('main');
  const [sheet, setSheet] = useState<'theme' | 'language' | 'currency' | 'autoLogout' | null>(null);
  const closeSheet = () => setSheet(null);
  const [openStat, setOpenStat] = useState<'friends' | 'events' | null>(null);

  // En Android, "atrás" dentro de una subpantalla vuelve a la principal
  useEffect(() => {
    if (page === 'main') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setPage('main');
      return true;
    });
    return () => sub.remove();
  }, [page]);

  const { profile, stats } = props;

  // ── Tour guiado ──
  const scrollRef = useRef<ScrollView>(null);
  const heroRef = useRef<View>(null);
  const statsRef = useRef<View>(null);
  const statusRef = useRef<View>(null);
  const preferencesRef = useRef<View>(null);
  const securityRef = useRef<View>(null);
  const moreRef = useRef<View>(null);
  const sectionY = useRef<Record<string, number>>({});
  const trackY = (key: string) => (e: LayoutChangeEvent) => { sectionY.current[key] = e.nativeEvent.layout.y; };
  /** `room` es el espacio que se deja arriba del elemento para el cartel del tour */
  const scrollTo = (key: string, room: number) => () => {
    scrollRef.current?.scrollTo({ y: Math.max(0, (sectionY.current[key] ?? 0) - room), animated: false });
  };

  // El tour recorre la pantalla principal
  useEffect(() => {
    if (props.tour.visible) setPage('main');
  }, [props.tour.visible]);

  const tourStep = (
    ref: React.RefObject<View | null>,
    key: string,
    section: string,
    popupPosition: 'above' | 'below',
  ): TourStep => ({
    ref,
    titleKey: `tour.profileModern.${key}.title`,
    descKey: `tour.profileModern.${key}.desc`,
    popupPosition,
    onBeforeShow: scrollTo(section, popupPosition === 'above' ? 260 : 12),
  });

  const tourSteps: TourStep[] = [
    tourStep(heroRef, 'card', 'hero', 'below'),
    tourStep(statsRef, 'stats', 'hero', 'below'),
    tourStep(statusRef, 'status', 'status', 'below'),
    tourStep(preferencesRef, 'preferences', 'preferences', 'above'),
    tourStep(securityRef, 'security', 'security', 'above'),
    tourStep(moreRef, 'more', 'more', 'above'),
  ];

  const subpageHeader = (title: string) => (
    <Text style={[styles.pageTitle, { color: theme.colors.onSurface }]}>{title}</Text>
  );
  // Además del botón "atrás" de Android (y para web, que no lo tiene)
  const backButton = (
    <Button title={s.back} variant="outlined" onPress={() => setPage('main')} style={styles.back} />
  );

  if (page === 'data') {
    return (
      <ScrollView key="data" contentContainerStyle={styles.content}>
        {subpageHeader(s.data)}
        <Group>
          <Row icon="database-export" label={t('profile.exportData')} onPress={props.onExport} />
          <Row icon="database-import" label={t('profile.importData')} onPress={props.onImport} />
          <Row icon="shield-check-outline" label={t('profile.integrityCheck')} onPress={props.onCheckIntegrity} />
          <Row icon="chart-bar" label={t('profile.dataStats')} onPress={props.onDatabaseStats} />
          <Row icon="chart-line" label={t('profile.dataCharts')} onPress={props.onDataCharts} />
        </Group>
        <Group title={s.dangerZone} danger>
          <Row icon="delete-alert" label={t('profile.deleteAllData')} danger onPress={props.onClearData} />
          <Row icon="account-remove" label={t('profile.deleteAccount')} danger onPress={props.onDeleteAccount} />
        </Group>
        {backButton}
      </ScrollView>
    );
  }

  if (page === 'help') {
    return (
      <ScrollView key="help" contentContainerStyle={styles.content}>
        {subpageHeader(s.help)}
        <Group>
          <Row icon="headset" label={t('profile.contactSupport')} hint="Email · WhatsApp" onPress={props.onSupport} />
          <Row icon="information-outline" label={t('profile.aboutApp')} onPress={props.onAbout} />
          <Row icon="tag-outline" label={t('profile.appVersion')} value={`v${props.appVersion}`} onPress={props.onChangelog} />
          <Row icon="file-document-outline" label={t('profile.termsOfService')} onPress={props.onTerms} />
          <Row icon="shield-check" label={t('profile.privacyPolicy')} onPress={props.onPrivacy} />
        </Group>
        <Group title={s.errorGuide}>
          {props.errorScreens.map(screen => (
            <Row
              key={screen.key}
              icon={screen.icon as React.ComponentProps<typeof Row>['icon']}
              label={screen.title}
              value={`${screen.errors.length} ${s.errorCount}`}
              onPress={() => props.onErrorScreen(screen)}
            />
          ))}
        </Group>
        {backButton}
      </ScrollView>
    );
  }

  if (page === 'soon') {
    return (
      <ScrollView key="soon" contentContainerStyle={styles.content}>
        {subpageHeader(t('profile.comingSoon'))}
        <Group>
          {COMING_SOON.map(item => (
            <View key={item.titleKey} style={styles.soonRow}>
              <MaterialCommunityIcons name={item.icon} size={22} color={theme.colors.primary} />
              <View style={{ flex: 1 }}>
                <Text style={{ ...type.body, color: theme.colors.onSurface }}>{t(item.titleKey)}</Text>
                <Text style={{ ...type.detail, marginTop: 2, color: theme.colors.onSurfaceVariant }}>{t(item.descKey)}</Text>
              </View>
            </View>
          ))}
        </Group>
        {backButton}
      </ScrollView>
    );
  }

  // Estado de la versión instalada frente a la publicada
  const versionState = !props.versionChecked
    ? { label: s.checking, color: theme.colors.onSurfaceVariant }
    : !props.publishedVersion
      ? { label: s.unverified, color: theme.colors.onSurfaceVariant }
      : props.updateAvailable
        ? { label: s.newVersion, color: theme.colors.error }
        : { label: s.upToDate, color: theme.colors.success };

  const statGroups = [
    {
      key: 'friends' as const,
      label: s.friends,
      value: stats.friendsCount,
      detail: [
        { label: s.publicFriends, value: stats.publicFriends, icon: 'earth' as const },
        { label: s.privateFriends, value: stats.privateFriends, icon: 'lock-outline' as const },
      ],
    },
    {
      key: 'events' as const,
      label: s.events,
      value: stats.totalEvents,
      detail: [
        { label: s.active, value: stats.activeEvents, icon: 'play-circle-outline' as const },
        { label: s.locked, value: stats.lockedEvents, icon: 'lock-outline' as const },
        { label: s.closed, value: stats.closedEvents, icon: 'archive-outline' as const },
      ],
    },
  ];
  const openGroup = statGroups.find(group => group.key === openStat);

  return (
    <>
      <ScrollView key="main" ref={scrollRef} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View ref={heroRef} collapsable={false} onLayout={trackY('hero')}>
        {/* Tarjeta de perfil con estadísticas */}
        <View style={[styles.hero, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}>
          <View style={styles.heroTop}>
            <TouchableOpacity onPress={props.onChangeAvatar}>
              {props.avatar ? (
                <Image source={{ uri: props.avatar }} style={styles.avatar} />
              ) : (
                <View style={[styles.avatar, styles.avatarEmpty, { backgroundColor: theme.colors.primary }]}>
                  <Text style={[styles.avatarText, { color: theme.colors.onPrimary }]}>{getUserInitials(profile.name)}</Text>
                </View>
              )}
              <View style={[styles.camera, { backgroundColor: theme.colors.primary }]}>
                <MaterialCommunityIcons name="camera" size={12} color={theme.colors.onPrimary} />
              </View>
            </TouchableOpacity>
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={[styles.name, { color: theme.colors.onSurface }]}>{profile.name || '—'}</Text>
              {profile.username ? <Text numberOfLines={1} style={{ color: theme.colors.primary }}>@{profile.username}</Text> : null}
              {([
                ['email-outline', profile.email],
                ['phone-outline', profile.phone ? formatPhone(profile.phone) : ''],
                ['bank-outline', profile.alias_cbu],
              ] as const).map(([icon, value]) => value ? (
                <View key={icon} style={styles.detailRow}>
                  <MaterialCommunityIcons name={icon} size={14} color={theme.colors.onSurfaceVariant} />
                  <Text numberOfLines={1} style={[styles.detail, { color: theme.colors.onSurfaceVariant }]}>{value}</Text>
                </View>
              ) : null)}
            </View>
            <TouchableOpacity onPress={props.onEditProfile} style={styles.editButton} accessibilityLabel={t('profile.personalInfo')}>
              <MaterialCommunityIcons name="pencil" size={22} color={theme.colors.primary} />
            </TouchableOpacity>
          </View>
          <View ref={statsRef} collapsable={false} style={[styles.stats, { borderTopColor: theme.colors.outlineVariant }]}>
            {statGroups.map(group => (
              <TouchableOpacity
                key={group.key}
                style={styles.stat}
                onPress={() => setOpenStat(openStat === group.key ? null : group.key)}
                accessibilityRole="button"
                accessibilityState={{ expanded: openStat === group.key }}
              >
                <Text style={[styles.statNumber, { color: openStat === group.key ? theme.colors.primary : theme.colors.onSurface }]}>{group.value}</Text>
                <View style={styles.statCaption}>
                  <Text style={[styles.statLabel, { color: theme.colors.onSurfaceVariant }]}>{group.label}</Text>
                  <MaterialCommunityIcons name={openStat === group.key ? 'chevron-up' : 'chevron-down'} size={16} color={theme.colors.onSurfaceVariant} />
                </View>
              </TouchableOpacity>
            ))}
          </View>
          {openGroup ? (
            <View style={[styles.stats, { borderTopColor: theme.colors.outlineVariant }]}>
              {openGroup.detail.map(item => (
                <View key={item.label} style={styles.stat}>
                  <View style={styles.statCaption}>
                    <MaterialCommunityIcons name={item.icon} size={16} color={theme.colors.primary} />
                    <Text style={[styles.detailNumber, { color: theme.colors.onSurface }]}>{item.value}</Text>
                  </View>
                  <Text numberOfLines={1} style={[styles.statLabel, { color: theme.colors.onSurfaceVariant }]}>{item.label}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>

        </View>

        <View ref={statusRef} collapsable={false} onLayout={trackY('status')}>
        {/* Estado en una fila: versión (tocar abre las novedades) y sincronización */}
        <View
          style={[
            styles.statusCard,
            { backgroundColor: theme.colors.surface, borderColor: props.updateAvailable ? theme.colors.error : theme.colors.outlineVariant },
          ]}
        >
          {/* Todo el recuadro abre el historial; con actualización, el chip la descarga */}
          <TouchableOpacity style={styles.versionCell} onPress={props.onChangelog} accessibilityRole="button">
            <Text style={{ ...type.body, fontWeight: '700', color: theme.colors.onSurface }}>
              {s.version} {props.appVersion}
              {props.updateAvailable ? ` → ${props.publishedVersion}` : ''}
            </Text>
            {/* Sin actualización el chip no responde y el toque pasa al recuadro */}
            <View pointerEvents={props.updateAvailable ? 'auto' : 'none'}>
              <TouchableOpacity
                style={[styles.versionChip, { borderColor: versionState.color }]}
                onPress={props.onUpdate}
                accessibilityRole={props.updateAvailable ? 'link' : 'text'}
              >
                <Text style={{ ...type.detail, flexShrink: 1, fontWeight: '800', color: versionState.color }}>{versionState.label}</Text>
                {props.updateAvailable ? <MaterialCommunityIcons name="download" size={14} color={versionState.color} /> : null}
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
          {/* Sin sincronización (usuario local) no dibuja nada y la versión ocupa la fila */}
          <SyncStatusIndicator variant="full" style={{ ...styles.syncCell, borderColor: theme.colors.outlineVariant }} />
        </View>

        </View>

        <View ref={preferencesRef} collapsable={false} onLayout={trackY('preferences')}>
        <Group title={t('profile.preferences')}>
          <Row
            icon={isDarkMode ? 'weather-night' : 'weather-sunny'}
            label={t('profile.theme')}
            value={isDarkMode ? t('profile.themeDark') : t('profile.themeLight')}
            onPress={() => setSheet('theme')}
          />
          <Row icon="translate" label={t('profile.language')} value={getLanguageDisplayName(language)} onPress={() => setSheet('language')} />
          <Row icon="currency-usd" label={t('profile.currency')} value={profile.preferredCurrency} onPress={() => setSheet('currency')} />
          <Row icon="account-check" label={t('profile.autoAddSelf')} hint={s.autoAddSelfHint} checked={props.autoAddSelf} onPress={props.onToggleAutoAddSelf} />
          <Row image={getSplittyImage(language)} label={t('profile.chatModeAdvanced')} hint={s.chatHint} checked={props.chatModeAdvanced} onPress={props.onToggleChatMode} />
          <Row icon="cash-check" label={t('notifications.paymentReceived')} hint={t('notifications.paymentReceivedDesc')} checked={profile.notifications.paymentReceived} onPress={props.onTogglePaymentNotice} />
        </Group>

        </View>

        <View ref={securityRef} collapsable={false} onLayout={trackY('security')}>
        <Group title={t('profile.security')}>
          <Row icon="lock-reset" label={t('profile.changePassword')} onPress={props.onChangePassword} />
          {Platform.OS !== 'web' ? (
            <Row icon="fingerprint" label={t('profile.biometricLogin')} hint={s.biometricHint} checked={props.biometricEnabled} onPress={props.onToggleBiometric} />
          ) : null}
          <Row
            icon="timer-outline"
            label={t('profile.autoLogout')}
            value={props.autoLogoutOptions.find(o => o.value === profile.autoLogout)?.label}
            onPress={() => setSheet('autoLogout')}
          />
          <Row icon="account-key" label={t('profile.autoLogin')} hint={s.autoLoginHint} checked={props.autoLogin} onPress={props.onToggleAutoLogin} />
          <Row icon="login-variant" label={t('profile.skipPassword')} hint={s.skipPasswordHint} checked={props.skipPassword} onPress={props.onToggleSkipPassword} />
        </Group>

        </View>

        <View ref={moreRef} collapsable={false} onLayout={trackY('more')}>
        <Group title={s.more}>
          <Row icon="database" label={s.data} onPress={() => setPage('data')} />
          <Row icon="help-circle-outline" label={s.help} onPress={() => setPage('help')} />
          {COMING_SOON.length > 0 ? (
            <Row icon="rocket-launch-outline" label={t('profile.comingSoon')} onPress={() => setPage('soon')} />
          ) : null}
        </Group>

        </View>

        <TouchableOpacity style={styles.logout} onPress={props.onLogout}>
          <MaterialCommunityIcons name="logout" size={20} color={theme.colors.error} />
          <Text style={{ color: theme.colors.error, fontWeight: '700' }}>{s.logout}</Text>
        </TouchableOpacity>
      </ScrollView>

      <TutorialOverlay
        visible={props.tour.visible && page === 'main'}
        steps={tourSteps}
        currentStep={props.tour.step}
        onNext={props.tour.onNext}
        onPrev={props.tour.onPrev}
        onClose={props.tour.onClose}
      />

      <OptionSheet
        visible={sheet === 'theme'}
        icon="theme-light-dark"
        title={t('profile.theme')}
        options={[
          { value: 'light', label: t('profile.themeLight') },
          { value: 'dark', label: t('profile.themeDark') },
        ]}
        selected={isDarkMode ? 'dark' : 'light'}
        onSelect={value => { if ((value === 'dark') !== isDarkMode) toggleTheme(); }}
        onClose={closeSheet}
      />
      <OptionSheet
        visible={sheet === 'language'}
        icon="translate"
        title={t('message.selectLanguage')}
        options={LANGUAGES}
        selected={language}
        onSelect={value => setLanguage(value as 'es' | 'en' | 'pt')}
        onClose={closeSheet}
      />
      <OptionSheet
        visible={sheet === 'currency'}
        icon="currency-usd"
        title={t('profile.selectCurrency')}
        options={CURRENCIES}
        selected={profile.preferredCurrency}
        onSelect={value => props.onCurrencyChange(value as Currency)}
        onClose={closeSheet}
      />
      <OptionSheet
        visible={sheet === 'autoLogout'}
        icon="timer-outline"
        title={t('profile.autoLogout')}
        options={props.autoLogoutOptions}
        selected={profile.autoLogout}
        onSelect={value => props.onAutoLogoutChange(value as AutoLogout)}
        onClose={closeSheet}
      />
    </>
  );
};

const styles = StyleSheet.create({
  content: { paddingTop: 12, paddingBottom: 32 },
  pageTitle: { ...type.title, paddingHorizontal: 16, paddingVertical: 8, marginBottom: 8 },
  back: { marginHorizontal: 16 },
  statusCard: { flexDirection: 'row', alignItems: 'stretch', borderWidth: 1, borderRadius: 16, marginHorizontal: 16, marginBottom: 18, overflow: 'hidden' },
  versionCell: { flex: 1, justifyContent: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 10 },
  syncCell: { flex: 1.15, borderWidth: 0, borderLeftWidth: 1, borderRadius: 0, backgroundColor: 'transparent', paddingHorizontal: 12, paddingVertical: 10 },
  versionChip: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 20, paddingHorizontal: 8, paddingVertical: 3 },
  soonRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 12 },
  hero: { marginHorizontal: 16, borderRadius: 20, borderWidth: 1, marginBottom: 10 },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 },
  avatar: { width: 64, height: 64, borderRadius: 32 },
  avatarEmpty: { alignItems: 'center', justifyContent: 'center' },
  avatarText: { ...type.title },
  camera: { position: 'absolute', right: -2, bottom: -2, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  name: { ...type.title },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  detail: { ...type.detail, flexShrink: 1 },
  editButton: { padding: 8 },
  stats: { flexDirection: 'row', borderTopWidth: 1, paddingVertical: 10, paddingHorizontal: 4 },
  stat: { flex: 1, alignItems: 'center' },
  statNumber: { ...type.highlight },
  statLabel: { ...type.detail },
  statCaption: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  detailNumber: { ...type.body, fontWeight: '700' },
  logout: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, padding: 14 },
});
