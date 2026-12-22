import React, { useState, useEffect, useRef } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, Modal, TextInput, Image, Pressable, Linking, KeyboardAvoidingView, Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { useLanguage } from '../../context/LanguageContext';
import { getSplittyImage } from '../../constants/splitty';
import { databaseService } from '../../services/DatabaseFactory';
import { Card, Button, Input, LanguageSelector, CurrencySelector, ThemeToggle, HeaderBar, SyncStatusIndicator } from '../../components';
import { 
  UserProfileData, 
  ProfileSectionProps, 
  SettingItemProps, 
  ProfileStats,
  NotificationKey,
  PrivacyKey
} from './types';
import { createStyles } from './styles';
import { PROFILE_KEYS, NOTIFICATION_KEYS, getLanguageDisplayName, getUserInitials } from './language';
import { showAlert } from '../../services/alertService';
import { selfParticipantId } from '../../utils/selfParticipant';
import { linkSelfParticipant } from '../../utils/linkSelfParticipant';
import { fetchVersionInfo, isNewerVersion, RemoteVersionInfo } from '../../services/UpdateService';
import AsyncStorage from '@react-native-async-storage/async-storage';
import TutorialOverlay from '../../components/TutorialOverlay';
import { useDesign } from '../../design/designFlag';
import { ChangelogDialog } from './modern/ChangelogDialog';
import { PopupDialog, PopupBlock, PopupText, PopupRow } from '../../components/modern/PopupDialog';
import { UserStatsCharts, UserDataStats } from '../../components/modern/UserStatsCharts';
import { useUserStats } from '../../hooks/useUserStats';
import { DeveloperSection } from '../../components/DeveloperSection';
import { ModernProfileView } from './modern/ModernProfileView';

import Constants from 'expo-constants';
import { PhoneInput } from '../../components/PhoneInput';
import { AppSwitch } from '../../components/AppSwitch';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const appVersion: string = require('../../../app.json').expo?.version ?? require('../../../app.json').version ?? '0.0.0';

const ProfileSection: React.FC<ProfileSectionProps> = ({ title, icon, children, onPress, rightAction, collapsible, isOpen, onToggle }) => {
  const { theme } = useTheme();
  const { t } = useLanguage();
  const styles = createStyles(theme);

  // Si recibe control externo (isOpen/onToggle), úsalo; si no, maneja estado interno
  const [internalCollapsed, setInternalCollapsed] = useState(collapsible === true);
  const isControlled = isOpen !== undefined && onToggle !== undefined;
  const collapsed = isControlled ? !isOpen : internalCollapsed;

  // Special handling for logout section
  const isLogout = title === t('logout');
  const iconColor = isLogout ? '#F44336' : theme.colors.primary;

  const handleHeaderPress = () => {
    if (collapsible) {
      if (isControlled) {
        onToggle!();
      } else {
        setInternalCollapsed(prev => !prev);
      }
    }
    onPress?.();
  };

  return (
    <Card style={styles.card} onPress={collapsible ? undefined : onPress}>
      <TouchableOpacity
        style={[styles.sectionHeader, collapsed && { marginBottom: 0 }]}
        onPress={handleHeaderPress}
        activeOpacity={collapsible ? 0.6 : 1}
        disabled={!collapsible && !onPress}
      >
        <View style={styles.sectionHeaderLeft}>
          <MaterialCommunityIcons
            name={icon as any}
            size={20}
            color={iconColor}
          />
          <Text style={[styles.sectionTitle, isLogout && { color: '#F44336' }]}>{title}</Text>
        </View>
        <View style={styles.sectionHeaderRight}>
          {rightAction}
          {collapsible && (
            <MaterialCommunityIcons
              name={collapsed ? 'chevron-down' : 'chevron-up'}
              size={20}
              color={theme.colors.onSurfaceVariant}
            />
          )}
        </View>
      </TouchableOpacity>
      {!collapsed && children}
    </Card>
  );
};

const SettingItem: React.FC<SettingItemProps> = ({ 
  title, 
  subtitle, 
  icon, 
  value, 
  type, 
  onPress, 
  onValueChange 
}) => {
  const { theme } = useTheme();
  const styles = createStyles(theme);

  return (
    <TouchableOpacity 
      style={styles.settingItem}
      onPress={onPress}
      disabled={type === 'switch'}
    >
      <View style={styles.settingIcon}>
        <MaterialCommunityIcons
          name={icon as any}
          size={20}
          color={theme.colors.onSurfaceVariant}
        />
      </View>
      <View style={styles.settingContent}>
        <Text style={styles.settingTitle}>{title}</Text>
        {subtitle && (
          <Text style={styles.settingSubtitle}>{subtitle}</Text>
        )}
      </View>
      <View style={styles.settingAction}>
        {type === 'switch' && (
          <AppSwitch
            value={value as boolean}
            onValueChange={onValueChange}
            trackColor={{ false: theme.colors.outline, true: theme.colors.primary }}
            thumbColor={theme.colors.surface}
          />
        )}
        {type === 'value' && (
          <Text style={styles.settingValue}>{value as string}</Text>
        )}
        {type === 'navigation' && (
          <MaterialCommunityIcons
            name="chevron-right"
            size={20}
            color={theme.colors.onSurfaceVariant}
          />
        )}
      </View>
    </TouchableOpacity>
  );
};

const ProfileScreen: React.FC = () => {
  const navigation = useNavigation();
  const { theme, toggleTheme, isDarkMode } = useTheme();
  const { user, logout, deleteCloudAccount, isOnlineUser, refreshUser, initializeAuth, toggleAutoLogin, toggleChatMode, toggleBiometric } = useAuth();
  const { language, setLanguage, t } = useLanguage();

  // Helper function to get auto-logout options
  const getAutoLogoutOptions = () => [
    { value: 'never' as const, label: t('profile.autoLogoutNever') },
    { value: '5min' as const, label: t('profile.autoLogout5min') },
    { value: '15min' as const, label: t('profile.autoLogout15min') },
    { value: '30min' as const, label: t('profile.autoLogout30min') },
  ];
  const { 
    events, 
    participants, 
    expenses, 
    clearAllData, 
    resetDatabase,
    nukeDatabase, 
    exportData,
    importData,
    getUserProfile,
    updateUserProfile,
    updateUserPassword,
    verifyUserPassword,
    updateUserNotifications,
    updateUserPrivacy,
    getParticipantByUserId,
    getEventParticipants,
    getUserPreference,
    setUserPreference
  } = useData();  const styles = createStyles(theme);

  const [profileData, setProfileData] = useState<UserProfileData>({
    name: user?.name || 'Usuario Demo',
    username: '', // NUEVO CAMPO
    email: user?.email || 'demo@splitsmart.com',
    phone: '',
    alias_cbu: '',
    preferredCurrency: 'ARS',
    autoLogout: 'never',
    notifications: {
      paymentReceived: false, // Por defecto desactivado
    },
    privacy: {
      shareEvent: true, // NUEVO CAMPO
      allowInvitations: true, // NUEVO CAMPO
    }
  });

  const [isEditing, setIsEditing] = useState(false);
  const isModern = useDesign('profile');
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [openSection, setOpenSection] = useState<string | null>(null);

  const toggleSection = (id: string) => {
    setOpenSection(prev => (prev === id ? null : id));
  };
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPasswordVis, setShowConfirmPasswordVis] = useState(false);
  const [submittedOnce, setSubmittedOnce] = useState(false);
  const [skipPassword, setSkipPassword] = useState(false);
  const [autoLogin, setAutoLogin] = useState(false);
  const [chatModeAdvanced, setChatModeAdvanced] = useState(false);
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [autoAddSelfParticipant, setAutoAddSelfParticipant] = useState(true);
  const [showAutoLogoutOptions, setShowAutoLogoutOptions] = useState(false);
  const [showChangelogModal, setShowChangelogModal] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);
  const [showSupportModal, setShowSupportModal] = useState(false);
  const [showAboutModal, setShowAboutModal] = useState(false);
  const [showDatabaseStatsModal, setShowDatabaseStatsModal] = useState(false);
  const [showUserStatsModal, setShowUserStatsModal] = useState(false);
  const [showChartsModal, setShowChartsModal] = useState(false);
  const [showErrorGuideModal, setShowErrorGuideModal] = useState(false);
  const [showDeleteDataModal, setShowDeleteDataModal] = useState(false);
  const [deleteIncludeUsers, setDeleteIncludeUsers] = useState(false);
  const [selectedErrorScreen, setSelectedErrorScreen] = useState<{ title: string; icon: string; color: string; errors: { title: string; desc: string; level?: ErrorLevel; icon?: string }[]; key?: string } | null>(null);
  const [versionInfo, setVersionInfo] = useState<RemoteVersionInfo | null>(null);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [versionChecked, setVersionChecked] = useState(false);
  const [databaseStats, setDatabaseStats] = useState<{
    tables: { [tableName: string]: number };
    totalRecords: number;
    databaseSize: string;
  } | null>(null);
  const [deviceStorage, setDeviceStorage] = useState<{
    free: string;
    total: string;
    freePercent: number;
  } | null>(null);
  const [stats, setStats] = useState<ProfileStats>({
    totalEvents: 0,
    activeEvents: 0,
    lockedEvents: 0,
    closedEvents: 0,
    friendsCount: 0,
    publicFriends: 0,
    privateFriends: 0
  });
  const autoLogoutDropdownRef = useRef<View>(null);
  const [pfTourVisible, setPfTourVisible] = useState(false);
  const [pfTourStep, setPfTourStep] = useState(0);
  const pfHeaderRef = useRef<View>(null);
  const pfCardRef = useRef<View>(null);
  const pfStatsRef = useRef<View>(null);
  const pfSettingsRef = useRef<View>(null);
  const pfInfoRef = useRef<View>(null);
  const pfBannerRef = useRef<View>(null);
  const pfScrollRef = useRef<ScrollView>(null);
  const pfPersonalInfoRef = useRef<View>(null);
  const pfPreferencesRef = useRef<View>(null);
  const pfDataBackupRef = useRef<View>(null);
  const pfErrorGuideRef = useRef<View>(null);
  const pfComingSoonRef = useRef<View>(null);
  const [pfSectionY, setPfSectionY] = useState({ banner: 0, card: 0, stats: 0, personalInfo: 0, settings: 0, preferences: 0, dataBackup: 0, info: 0, errorGuide: 0, comingSoon: 0 });

  /** Devuelve un callback onBeforeShow que scrollea al Y precalculado de cada sección */
  const scrollToSection = (key: keyof typeof pfSectionY) => () => {
    pfScrollRef.current?.scrollTo({ y: Math.max(0, pfSectionY[key] - 90), animated: false });
  };

  // Estadísticas y gráficos: se calculan solo mientras alguno de los dos popups está abierto
  const userStatsData = useUserStats(showChartsModal || showUserStatsModal, showUserStatsModal);

  useEffect(() => {
    calculateStats();
    loadUserProfile();
  }, [events, expenses, participants]);

  // Al entrar al perfil, verificar si existe un amigo vinculado
  useEffect(() => {
    if (!user?.id) return;
    const checkLinkedFriend = async () => {
      try {
        const linked = await linkSelfParticipant(databaseService as any, user);
        if (!linked) {
          showAlert({
            type: 'info',
            title: 'Amigo vinculado',
            message: 'No tenés un amigo vinculado a tu perfil. ¿Querés crear uno con tus datos para que otros puedan agregarte a eventos?',
            buttons: [
              {
                text: 'Crear amigo',
                icon: 'account-plus',
                onPress: async () => {
                  if (!user?.id) return;
                  try {
                    await databaseService.createParticipant({
                      id: selfParticipantId(user.supabaseUserId || user.id),
                      name: user.name || profileData.name,
                      email: user.email || profileData.email || undefined,
                      phone: profileData.phone || undefined,
                      alias_cbu: profileData.alias_cbu || undefined,
                      avatar: user.avatar || undefined,
                      isActive: true,
                      participantType: 'friend',
                      userId: user.id,
                      createdByUserId: user.id,
                      isPublic: false,
                      createdAt: new Date().toISOString(),
                      updatedAt: new Date().toISOString(),
                    });
                    showAlert({ type: 'success', title: 'Amigo creado', message: 'Ahora aparecerás como amigo al agregar participantes.' });
                  } catch {
                    showAlert({ type: 'error', title: 'Error', message: 'No se pudo crear el amigo vinculado.' });
                  }
                }
              },
              { text: 'Ahora no', style: 'cancel' as const }
            ]
          });
        }
      } catch {}
    };
    checkLinkedFriend();
  }, [user?.id]);

  // Chequeo de versión disponible en Play Store
  useEffect(() => {
    fetchVersionInfo().then(info => {
      if (info) {
        setVersionInfo(info);
        setUpdateAvailable(isNewerVersion(appVersion, info.version));
      }
      setVersionChecked(true);
    });
  }, []);

  // Efecto para sincronizar el estado del auto-login con el AuthContext
  useEffect(() => {
    if (user?.autoLogin !== undefined) {
      setAutoLogin(user.autoLogin);
    }
  }, [user?.autoLogin]);

  // Función para cerrar dropdown cuando se toca fuera
  const closeAutoLogoutDropdown = () => {
    if (showAutoLogoutOptions) {
      setShowAutoLogoutOptions(false);
    }
  };

  const handlePfTourNext = () => setPfTourStep(s => s + 1);
  const handlePfTourPrev = () => { if (pfTourStep > 0) setPfTourStep(s => s - 1); };
  const handlePfTourClose = () => { setPfTourVisible(false); setPfTourStep(0); };

  useEffect(() => {
    const checkPfTour = async () => {
      try {
        const seen = await AsyncStorage.getItem('splitsmart_profile_tour_seen');
        if (!seen) {
          setPfTourVisible(true);
          await AsyncStorage.setItem('splitsmart_profile_tour_seen', 'true');
        }
      } catch {}
    };
    checkPfTour();
  }, []);

  // El diseño nuevo tiene su propio tour: se muestra solo la primera vez
  useEffect(() => {
    if (!isModern) return;
    AsyncStorage.getItem('splitsmart_profile_tour_modern_seen')
      .then(seen => {
        if (seen) return;
        setPfTourStep(0);
        setPfTourVisible(true);
        return AsyncStorage.setItem('splitsmart_profile_tour_modern_seen', 'true');
      })
      .catch(() => {});
  }, [isModern]);

  const calculatePasswordStrength = (password: string): { score: number; label: string; color: string } => {
    if (!password) return { score: 0, label: '', color: theme.colors.onSurfaceVariant };
    let score = 0;
    if (password.length >= 6) score++;
    if (password.length >= 8) score++;
    if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
    if (/\d/.test(password)) score++;
    if (/[^a-zA-Z0-9]/.test(password)) score++;
    const levels: Record<number, { label: string; color: string }> = {
      0: { label: t('profile.passwordStrength.veryWeak'),  color: '#FF5252' },
      1: { label: t('profile.passwordStrength.weak'),      color: '#FF9800' },
      2: { label: t('profile.passwordStrength.fair'),      color: '#FFC107' },
      3: { label: t('profile.passwordStrength.good'),      color: '#4CAF50' },
      4: { label: t('profile.passwordStrength.strong'),    color: '#2E7D32' },
      5: { label: t('profile.passwordStrength.veryStrong'),color: '#1B5E20' },
    };
    return { score, ...(levels[score] ?? levels[0]) };
  };

  const loadUserProfile = async () => {
    if (!user?.id) {
      console.log('?? No user ID available for profile loading');
      return;
    }

    try {
      console.log('?? Loading profile for user ID:', user.id);
      const profile = await getUserProfile(user.id);
      if (profile) {
        console.log('?? Loading profile for user:', user.id);
        console.log('?? Profile notifications_payment_received:', profile.notifications_payment_received);
        
        setProfileData({
          name: profile.name || user.name || 'Usuario Demo',
          username: profile.username || '', // NUEVO CAMPO
          email: profile.email || user.email || 'demo@splitsmart.com',
          phone: profile.phone || '',
          alias_cbu: profile.alias_cbu || '',
          preferredCurrency: profile.preferred_currency || 'ARS',
          autoLogout: (profile.auto_logout as 'never' | '5min' | '15min' | '30min') || 'never',
          notifications: {
            paymentReceived: profile.notifications_payment_received === 1,
          },
          privacy: {
            shareEvent: profile.privacy_share_event === 1 || true,
            allowInvitations: profile.privacy_allow_invitations === 1 || true,
          }
        });
        setSkipPassword(profile.skip_password === 1);
        setAutoLogin(profile.auto_login === 1);
        setChatModeAdvanced(profile.chat_mode_advanced === 1);
        setBiometricEnabled(profile.biometric_enabled === 1);
      }
      // Preferencia: agregar automáticamente al usuario como participante al crear eventos.
      // Por defecto activado (null → true).
      try {
        const pref = await getUserPreference(user.id, 'auto_add_self_participant');
        setAutoAddSelfParticipant(pref === null ? true : pref === '1');
      } catch {}
    } catch (error) {
      console.error('Error loading user profile:', error);
    }
  };

  const calculateStats = () => {
    const totalEvents = events.length;
    const activeEvents = events.filter(e => e.status === 'active' && !e.isLocked).length;
    const lockedEvents = events.filter(e => e.status === 'active' && e.isLocked).length;
    const closedEvents = events.filter(e => e.status === 'archived' || e.status === 'closed').length;
    // Mismo criterio que la pantalla de Amigos: propios (con id local o de la nube) y públicos
    const friends = participants.filter(p =>
      p.participantType === 'friend' &&
      (!p.createdByUserId || p.isPublic || p.createdByUserId === user?.id || p.createdByUserId === user?.supabaseUserId)
    );
    const friendsCount = friends.length;
    const publicFriends = friends.filter(p => p.isPublic).length;

    setStats({
      totalEvents,
      activeEvents,
      lockedEvents,
      closedEvents,
      friendsCount,
      publicFriends,
      privateFriends: friendsCount - publicFriends
    });
  };

  const handleSaveProfile = async () => {
    setSubmittedOnce(true);
    if (!user?.id) {
      showAlert({ type: 'error', title: 'Error', message: 'No se pudo identificar el usuario' });
      return;
    }

    // Validar campos requeridos
    const requiredFields = [
      { field: profileData.name?.trim(), name: 'Nombre' },
      { field: profileData.username?.trim(), name: 'Usuario' },
      { field: profileData.email?.trim(), name: 'Email' },
    ];

    const emptyFields = requiredFields.filter(item => !item.field);
    
    if (emptyFields.length > 0) {
      showAlert({ type: 'error', title: 'Campos Requeridos', message: `Los siguientes campos son obligatorios:\n\n${emptyFields.map(f => `• ${f.name}`).join('\n')}`, buttons: [{ text: 'Entendido' }] });
      return;
    }

    // Validar formato de email
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(profileData.email)) {
      showAlert({ type: 'error', title: t('error'), message: t('profile.message.emailInvalid') });
      return;
    }

    // Validar formato de teléfono (si fue ingresado)
    if (profileData.phone?.trim() && !/^\+?\d{1,16}$/.test(profileData.phone.trim())) {
      showAlert({ type: 'error', title: t('error'), message: t('profile.message.phoneInvalid') });
      return;
    }

    try {
      await updateUserProfile(user.id, {
        name: profileData.name,
        username: profileData.username || undefined,
        email: profileData.email,
        phone: profileData.phone || undefined,
        alias_cbu: profileData.alias_cbu || undefined,
        preferred_currency: profileData.preferredCurrency
      });

      // Guardar notificaciones
      await updateUserNotifications(user.id, {
        paymentReceived: profileData.notifications.paymentReceived,
      });

      // Guardar privacidad
      await updateUserPrivacy(user.id, {
        // shareEmail: profileData.privacy.shareEmail, // ELIMINADO
        // sharePhone: profileData.privacy.sharePhone, // ELIMINADO
        shareEvent: profileData.privacy.shareEvent, // NUEVO CAMPO
      });

      showAlert({ type: 'success', title: `✅ ${t('success')}`, message: t('profile.message.profileSaved') });
      setIsEditing(false);
      await refreshUser();
    } catch (error) {
      showAlert({ type: 'error', title: t('error'), message: t('profile.message.profileSaveError') });
    }
  };

  const closePasswordModal = () => {
    setShowPasswordModal(false);
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setShowCurrentPassword(false);
    setShowNewPassword(false);
    setShowConfirmPasswordVis(false);
  };

  const handleChangePassword = async () => {
    if (!user?.id) {
      showAlert({ type: 'error', title: t('error'), message: t('profile.message.userNotFound') });
      return;
    }
    if (newPassword.length < 6) {
      showAlert({ type: 'error', title: t('error'), message: t('profile.message.passwordTooShort') });
      return;
    }
    if (newPassword !== confirmPassword) {
      showAlert({ type: 'error', title: t('error'), message: t('profile.message.passwordMismatch') });
      return;
    }
    const isValid = await verifyUserPassword(user.id, currentPassword);
    if (!isValid) {
      showAlert({ type: 'error', title: t('error'), message: t('profile.message.passwordIncorrect') });
      return;
    }
    try {
      await updateUserPassword(user.id, newPassword);
      await refreshUser();
      closePasswordModal();
      showAlert({ type: 'success', title: `✅ ${t('profile.passwordUpdated')}`, message: t('profile.passwordUpdateSuccess') });
    } catch (error) {
      showAlert({ type: 'error', title: t('error'), message: t('profile.message.passwordChangeError') });
    }
  };

  const cancelEdit = () => {
    closeAutoLogoutDropdown();
    setIsEditing(false);
    setSubmittedOnce(false);
    // Recargar datos originales
    loadUserProfile();
  };

  const renderProfileFields = () => (
    <View>
      <Input
        label={`${t('profile.name')}`}
        value={profileData.name}
        onChangeText={(value) => setProfileData(prev => ({ ...prev, name: value }))}
        containerStyle={styles.editInput}
        required={true}
        error={submittedOnce && !profileData.name?.trim() ? t('profile.name') : ''}
      />
      <Input
        label={`${t('profile.username')}`}
        value={profileData.username}
        onChangeText={(value) => setProfileData(prev => ({ ...prev, username: value }))}
        containerStyle={styles.editInput}
        required={true}
        error={submittedOnce && !profileData.username?.trim() ? t('profile.username') : ''}
      />
      <Input
        label={`${t('profile.email')}`}
        value={profileData.email}
        onChangeText={(value) => setProfileData(prev => ({ ...prev, email: value.toLowerCase().replace(/\s/g, '') }))}
        keyboardType="email-address"
        containerStyle={styles.editInput}
        required={true}
        error={submittedOnce && !profileData.email?.trim() ? t('profile.email') : ''}
      />
      <PhoneInput
        label={`${t('profile.phone')} (${t('optional')})`}
        value={profileData.phone}
        onChange={phone => setProfileData(prev => ({ ...prev, phone }))}
        containerStyle={styles.editInput}
      />
      <Input
        label={`${t('profile.cbu')} (${t('optional')})`}
        value={profileData.alias_cbu}
        onChangeText={(value) => setProfileData(prev => ({ ...prev, alias_cbu: value }))}
        containerStyle={styles.editInput}
      />
    </View>
  );

  const pickImageFromGallery = async () => {
    try {
      // Android Photo Picker (API 33+) no requiere permisos READ_MEDIA_IMAGES
      // expo-image-picker v17 lo usa automáticamente sin necesidad de solicitarlos
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
      });

      if (!result.canceled && result.assets[0]) {
        await updateAvatar(result.assets[0].uri);
      }
    } catch (error) {
      console.error('? Error picking image:', error);
      showAlert({ type: 'error', title: t('error'), message: t('profile.message.pickImageError') });
    }
  };

  // Abre la cámara real en web usando input[capture]
  const takePhotoWeb = (): Promise<string | null> =>
    new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.capture = 'environment';
      input.onchange = () => {
        const file = input.files?.[0];
        if (file) resolve(URL.createObjectURL(file));
        else resolve(null);
      };
      input.click();
    });

  const takePhoto = async () => {
    try {
      if (Platform.OS === 'web') {
        const uri = await takePhotoWeb();
        if (uri) await updateAvatar(uri);
        return;
      }
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        showAlert({ type: 'error', title: t('profile.message.permissionRequired'), message: t('profile.message.cameraPermission') });
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
      });

      if (!result.canceled && result.assets[0]) {
        await updateAvatar(result.assets[0].uri);
      }
    } catch (error) {
      console.error('? Error taking photo:', error);
      showAlert({ type: 'error', title: t('error'), message: t('profile.message.takePhotoError') });
    }
  };

  const updateAvatar = async (uri: string) => {
    if (!user?.id) return;
    
    try {
      console.log('?? Updating avatar with URI:', uri);
      await updateUserProfile(user.id, {
        avatar: uri
      });
      console.log('? Avatar updated in database, refreshing user...');
      await refreshUser();
      console.log('? User refreshed, new avatar:', user?.avatar);
      showAlert({ type: 'success', title: `✅ ${t('success')}`, message: t('profile.message.updateAvatarSuccess') });
    } catch (error) {
      console.error('? Error updating avatar:', error);
      showAlert({ type: 'error', title: t('error'), message: t('profile.message.updateAvatarError') });
    }
  };

  const handleChangeAvatar = () => {
    showAlert({
      type: 'info',
      title: t('profile.message.changeAvatarTitle'),
      message: t('profile.message.chooseOption'),
      buttons: [
        ...(Platform.OS !== 'web' ? [{ text: 'Foto', icon: 'camera', onPress: takePhoto }] : []),
        { text: 'Galería', icon: 'image-multiple', onPress: pickImageFromGallery },
        ...(user?.avatar ? [{
          text: 'Eliminar',
          icon: 'trash-can-outline',
          style: 'destructive' as const,
          onPress: async () => {
            if (user?.id) {
              await updateUserProfile(user.id, { avatar: null });
              await refreshUser();
            }
          }
        }] : []),
        { text: t('cancel'), style: 'cancel' as const },
      ],
    });
  };

  const saveExportFile = async (jsonData: string) => {
    try {
      const now = new Date();
      const timestamp = now.toISOString().replace(/[:.]/g, '-').replace('T', '_').split('.')[0];
      const fileName = `SplitSmart_Export_${timestamp}.json`;

      // En web no hay sistema de archivos: se descarga desde el navegador
      if (Platform.OS === 'web') {
        const url = URL.createObjectURL(new Blob([jsonData], { type: 'application/json' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        return true;
      }

      // Create temporary file
      const fileUri = `${FileSystem.documentDirectory}${fileName}`;
      await FileSystem.writeAsStringAsync(fileUri, jsonData, {
        encoding: 'utf8',
      });

      console.log('?? File created at:', fileUri);

      // Check if sharing is available
      const isAvailable = await Sharing.isAvailableAsync();
      
      if (isAvailable) {
        // Share file (user can choose where to save)
        await Sharing.shareAsync(fileUri, {
          mimeType: 'application/json',
          dialogTitle: t('profile.message.exportSaveDialog'),
          UTI: 'public.json'
        });
        
        console.log('? File shared successfully');
        
        // Clean up temporary file after sharing
        try {
          await FileSystem.deleteAsync(fileUri);
          console.log('??? Temporary file cleaned up');
        } catch (cleanupError) {
          console.warn('?? Could not clean up temporary file:', cleanupError);
        }
        
        return true;
      } else {
        // Fallback: show file location (keep file since user needs to access it)
        showAlert({ type: 'success', title: `✅ ${t('success')}`, message: t('profile.message.exportFileSaved', { uri: fileUri }) });
        return true;
      }
    } catch (error) {
      console.error('? Error saving file:', error);
      throw error;
    }
  };

  const handleShowDatabaseStats = async () => {
    try {
      console.log('📊 Loading database statistics...');
      await databaseService.diagnoseTables();
      const dbStats = await databaseService.getDatabaseStats();
      setDatabaseStats(dbStats);

      // Espacio en el dispositivo
      try {
        const [freeBytes, totalBytes] = await Promise.all([
          FileSystem.getFreeDiskStorageAsync(),
          FileSystem.getTotalDiskCapacityAsync()
        ]);
        const fmtBytes = (bytes: number): string => {
          if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(0)} MB`;
          return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
        };
        setDeviceStorage({
          free: fmtBytes(freeBytes),
          total: fmtBytes(totalBytes),
          freePercent: Math.round((freeBytes / totalBytes) * 100)
        });
      } catch (storageErr) {
        console.warn('⚠️ No se pudo leer espacio del dispositivo:', storageErr);
        setDeviceStorage(null);
      }

      setShowDatabaseStatsModal(true);
    } catch (error) {
      console.error('❌ Error loading database stats:', error);
      showAlert({ type: 'error', title: t('error'), message: 'No se pudieron cargar las estadísticas de la base de datos' });
    }
  };

  const handleExportData = async () => {
    try {
      showAlert({ type: 'confirm', title: t('profile.message.exportDataTitle'), message: t('profile.message.exportConfirmMessage'), buttons: [
          { text: t('cancel'), style: 'cancel' },
          { 
            text: t('profile.message.exportNow'), 
            onPress: async () => {
              try {
                console.log('?? Starting complete data export...');
                
                // Generate export data
                const data = await exportData();
                console.log('? Export data generated, size:', data.length, 'characters');
                
                // Parse the exported data to get record counts
                const exportedData = JSON.parse(data);
                const recordCounts = {
                  users: exportedData.data?.users?.length || 0,
                  events: exportedData.data?.events?.length || 0,
                  participants: exportedData.data?.participants?.length || 0,
                  expenses: exportedData.data?.expenses?.length || 0,
                  settlements: exportedData.data?.settlements?.length || 0,
                  consolidations: exportedData.data?.consolidations?.length || 0,
                  payments: exportedData.data?.payments?.length || 0,
                  eventParticipants: exportedData.data?.event_participants?.length || 0,
                  splits: exportedData.data?.splits?.length || 0
                };
                
                const totalRecords = Object.values(recordCounts).reduce((sum, count) => sum + count, 0);
                
                // Save file and let user choose location
                const success = await saveExportFile(data);
                
                if (success) {
                  showAlert({ type: 'success', title: `✅ ${t('success')}`, message: `${t('profile.message.exportSuccess')}\n\n${t('profile.message.exportFileSaved', { uri: '' })}` });
                }
              } catch (error) {
                console.error('❌ Export error:', error);
                showAlert({ type: 'error', title: t('error'), message: `${t('profile.message.exportError')}\n\nDetalle: ${error instanceof Error ? error.message : 'Error desconocido'}` });
              }
            }
          }
        ] });
    } catch (error) {
      showAlert({ type: 'error', title: t('error'), message: t('profile.message.exportError') });
    }
  };

  const handleCheckIntegrity = async () => {
    try {
      const { IntegrityService } = await import('../../services/integrity/IntegrityService');
      const { summarizeReport } = await import('../../services/integrity/checkIntegrity');
      const report = await IntegrityService.check(databaseService as any);
      if (report.issues.length === 0) {
        showAlert({ type: 'success', title: t('profile.integrityCheck'), message: t('profile.integrityOk').replace('{n}', String(report.checkedEvents)), buttons: [{ text: 'OK' }] });
        return;
      }
      const message = `${t('profile.integrityFound').replace('{e}', String(report.errors)).replace('{w}', String(report.warnings))}\n\n${summarizeReport(report, 12, language)}`;
      const buttons: any[] = [{ text: 'OK', style: 'cancel' }];
      if (report.fixable > 0) {
        buttons.push({
          text: t('profile.integrityRepair'),
          onPress: async () => {
            try {
              const n = await IntegrityService.repair(databaseService as any, report.issues);
              showAlert({ type: 'success', title: t('profile.integrityCheck'), message: t('profile.integrityRepaired').replace('{n}', String(n)), buttons: [{ text: 'OK' }] });
            } catch (e: any) {
              showAlert({ type: 'error', title: t('error'), message: `${t('profile.integrityFailed')}: ${e?.message || e}`, buttons: [{ text: 'OK' }] });
            }
          },
        });
      }
      showAlert({ type: 'warning', title: t('profile.integrityCheck'), message, buttons });
    } catch (e: any) {
      showAlert({ type: 'error', title: t('error'), message: `${t('profile.integrityFailed')}: ${e?.message || e}`, buttons: [{ text: 'OK' }] });
    }
  };

  const handleImportData = async () => {
    try {
      // La importación escribe en SQLite: en web fallaría después de haber borrado los datos
      if (Platform.OS === 'web') {
        showAlert({ type: 'info', title: t('profile.importData'), message: language === 'en'
          ? 'Importing is only available in the mobile app.'
          : language === 'pt'
            ? 'A importação está disponível apenas no app do celular.'
            : 'La importación está disponible solo en la app del celular.' });
        return;
      }

      console.log('?? Starting data import process...');
      
      // Open file picker
      const result = await DocumentPicker.getDocumentAsync({
        // Sin filtro por tipo: al pasar por WhatsApp o Drive el .json suele quedar marcado
        // como otro tipo y el selector no deja elegirlo. El contenido se valida abajo.
        type: '*/*',
        copyToCacheDirectory: true,
      });

      if (result.canceled) {
        console.log('?? Import cancelled by user');
        return;
      }

      console.log('?? File selected:', result.assets[0].name);

      // Read the selected file
      const fileUri = result.assets[0].uri;
      const fileContent = await FileSystem.readAsStringAsync(fileUri, { encoding: 'utf8' });

      console.log('?? File content read, size:', fileContent.length, 'characters');

      // Parse and validate the import data
      let importData;
      try {
        importData = JSON.parse(fileContent);
        console.log('?? File parsed successfully');
        console.log('?? Import data keys:', Object.keys(importData));
        console.log('?? Metadata:', importData.metadata);
      } catch (parseError) {
        console.error('? Parse error:', parseError);
        showAlert({ type: 'error', title: t('error'), message: t('profile.message.importInvalidJson') });
        return;
      }

      // Validate SplitSmart export format - check multiple possible locations
      const isValidSplitSmart = 
        (importData.metadata?.exportedBy === 'SplitSmart') ||
        (importData.exportedBy === 'SplitSmart') ||
        (importData.version && importData.data) || // Has version and data structure
        (importData.appVersion && importData.data); // Has appVersion and data structure

      if (!isValidSplitSmart) {
        console.log('? Validation failed');
        console.log('? Metadata:', importData.metadata);
        console.log('? Version:', importData.version);
        console.log('? Data keys:', importData.data ? Object.keys(importData.data) : 'No data');
        showAlert({ type: 'error', title: t('error'), message: `${t('profile.message.importInvalidFormat')}\n\nDetalles técnicos:\n• Metadata: ${JSON.stringify(importData.metadata)}\n• Version: ${importData.version}\n• Estructura: ${importData.data ? 'OK' : 'Missing data'}` });
        return;
      }

      // Analyze import data
      const data = importData.data || {};
      const importCounts = {
        users: data.users?.length || 0,
        events: data.events?.length || 0,
        participants: data.participants?.length || 0,
        expenses: data.expenses?.length || 0,
        settlements: data.settlements?.length || 0,
        consolidations: data.consolidations?.length || 0,
        payments: data.payments?.length || 0, // Legacy format
        eventParticipants: data.event_participants?.length || 0,
        splits: data.splits?.length || 0
      };

      const totalRecords = Object.values(importCounts).reduce((sum, count) => sum + count, 0);
      
      // Get current data counts for comparison
      const currentCounts = {
        users: 1, // Always at least the demo user
        events: events.length,
        participants: participants.length,
        expenses: expenses.length,
        settlements: 0, // We'll get this from database
        consolidations: 0, // We'll get this from database
        payments: 0, // Legacy format - calculated from settlements
        eventParticipants: 0, // We'll calculate this
        splits: 0 // We'll get this from context if available
      };
      
      const currentTotal = Object.values(currentCounts).reduce((sum, count) => sum + count, 0);
      
      // Show confirmation dialog with current vs import comparison
      showAlert({ type: 'destructive', title: t('profile.message.importConfirmTitle'), message: `COMPARACIÓN DE DATOS:\n\n📊 DATOS ACTUALES (${currentTotal} total):\n• ${currentCounts.users} Usuario${currentCounts.users !== 1 ? 's' : ''} ? ${importCounts.users} Usuario${importCounts.users !== 1 ? 's' : ''}\n• ${currentCounts.events} Evento${currentCounts.events !== 1 ? 's' : ''} ? ${importCounts.events} Evento${importCounts.events !== 1 ? 's' : ''}\n• ${currentCounts.participants} Participante${currentCounts.participants !== 1 ? 's' : ''} ? ${importCounts.participants} Participante${importCounts.participants !== 1 ? 's' : ''}\n• ${currentCounts.expenses} Gasto${currentCounts.expenses !== 1 ? 's' : ''} ? ${importCounts.expenses} Gasto${importCounts.expenses !== 1 ? 's' : ''}\n• ${currentCounts.payments} Pago${currentCounts.payments !== 1 ? 's' : ''} ? ${importCounts.payments} Pago${importCounts.payments !== 1 ? 's' : ''}\n• ${currentCounts.eventParticipants} Relación${currentCounts.eventParticipants !== 1 ? 'es' : ''} ? ${importCounts.eventParticipants} Relación${importCounts.eventParticipants !== 1 ? 'es' : ''}\n• ${currentCounts.splits} División${currentCounts.splits !== 1 ? 'es' : ''} ? ${importCounts.splits} División${importCounts.splits !== 1 ? 'es' : ''}\n• ${currentCounts.settlements} Liquidación${currentCounts.settlements !== 1 ? 'es' : ''} ? ${importCounts.settlements} Liquidación${importCounts.settlements !== 1 ? 'es' : ''}\n\n📊 TOTAL A IMPORTAR: ${totalRecords} registros\n\n⚠️ IMPORTANTE:\n• Se ELIMINARÁ toda la información (${currentTotal} registros)\n• Las contraseñas NO se importan (acceso directo sin contraseña)\n• Las imágenes NO se importan (avatares y comprobantes)\n\n¿Deseas REEMPLAZAR los datos actuales?`, buttons: [
          { text: t('cancel'), style: 'cancel' },
          {
            text: t('profile.message.importAction'),
            style: 'destructive',
            onPress: () => performImport(importData, importCounts, totalRecords)
          }
        ] });

    } catch (error) {
      console.error('? Import error:', error);
      showAlert({ type: 'error', title: t('error'), message: `${t('profile.message.importError')}:\n\n${error instanceof Error ? error.message : 'Error desconocido'}` });
    }
  };

  const performImport = async (importDataPayload: any, importCounts: any, totalRecords: number) => {
    try {
      console.log('?? Starting database import...');

      // 1. Destruir y recrear la base de datos limpia
      await nukeDatabase();
      console.log('?? Database nuked and recreated');

      // 2. Importar todos los datos
      const success = await importData(importDataPayload);
      if (!success) throw new Error(t('profile.message.importErrorProcess'));

      // 3. Reinicializar sesión y UI de forma secuencial (sin setTimeout)
      await initializeAuth();
      await refreshUser();
      await loadUserProfile();

      showAlert({ type: 'success', title: `✅ ${t('success')}`, message: `${t('profile.message.importCompleted')}\n\n✅ ${totalRecords} registros importados:\n• ${importCounts.events} Eventos\n• ${importCounts.participants} Participantes\n• ${importCounts.expenses} Gastos\n• ${importCounts.settlements} Liquidaciones\n• ${importCounts.splits} Divisiones` });
    } catch (error) {
      console.error('? Import execution error:', error);
      showAlert({ type: 'error', title: t('error'), message: `${t('profile.message.importError')}:\n\n${error instanceof Error ? error.message : 'Error desconocido'}` });
    }
  };

  // Function to import data to database using DataContext
  const importDataToDatabase = async (importDataPayload: any): Promise<boolean> => {
    try {
      console.log('?? Importing data to database...', Object.keys(importDataPayload.data || {}));
      
      // Use DataContext import function
      const success = await importData(importDataPayload);
      return success;
    } catch (error) {
      console.error('? Import to database failed:', error);
      throw error;
    }
  };

  const handleClearData = () => {
    setDeleteIncludeUsers(false);
    setShowDeleteDataModal(true);
  };

  const handleConfirmDeleteData = async () => {
    setShowDeleteDataModal(false);
    try {
      if (deleteIncludeUsers) {
        await nukeDatabase();
        logout();
      } else {
        await clearAllData(false);
        await refreshUser();
        await loadUserProfile();
        showAlert({ type: 'success', title: t('success'), message: t('profile.message.deleteDataOnlyCompleted') });
      }
    } catch (error) {
      console.error('❌ Error during delete:', error);
      showAlert({ type: 'error', title: t('error'), message: t('profile.message.deleteError') });
    }
  };

  const handleDeleteAccount = () => {
    showAlert({ type: 'destructive', title: t('profile.deleteAccount'), message: t('profile.deleteAccountMsg'), buttons: [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('profile.deleteAccountConfirm'),
        style: 'destructive',
        onPress: async () => {
          try {
            // 1) Nube primero: si falla no se toca nada local y el usuario puede reintentar
            await deleteCloudAccount();
            // 2) Datos locales
            await nukeDatabase();
            showAlert({ type: 'success', title: t('profile.deleteAccountDoneTitle'), message: t('profile.deleteAccountDone') });
            logout();
            navigation.reset({ index: 0, routes: [{ name: 'Home' as never }] });
          } catch (error) {
            console.error('❌ Error deleting account:', error);
            showAlert({ type: 'error', title: t('error'), message: t('profile.deleteAccountError') });
          }
        }
      }
    ] });
  };

  const handleLogout = () => {
    showAlert({ type: 'destructive', title: t('profile.message.logoutTitle'), message: t('profile.message.logoutMessage'), buttons: [
        { text: t('cancel'), style: 'cancel' },
        {
          text: t('logout'),
          style: 'destructive',
          onPress: () => {
            logout();
            navigation.reset({
              index: 0,
              routes: [{ name: 'Home' as never }],
            });
          }
        }
      ] });
  };

  const updateNotificationSetting = async (key: keyof UserProfileData['notifications'], value: boolean) => {
    closeAutoLogoutDropdown();
    console.log('?? Updating notification:', key, 'to', value, 'for user:', user?.id);
    
    setProfileData(prev => ({
      ...prev,
      notifications: {
        ...prev.notifications,
        [key]: value
      }
    }));

    if (user?.id) {
      try {
        await updateUserNotifications(user.id, {
          [key]: value
        });
        console.log('? Notification setting updated successfully in DB');
      } catch (error) {
        console.error('? Error updating notification setting:', error);
      }
    } else {
      console.error('?? No user ID found for notification update');
    }
  };

  const updatePrivacySetting = async (key: keyof UserProfileData['privacy'], value: boolean) => {
    closeAutoLogoutDropdown();
    setProfileData(prev => ({
      ...prev,
      privacy: {
        ...prev.privacy,
        [key]: value
      }
    }));

    if (user?.id) {
      try {
        await updateUserPrivacy(user.id, {
          [key]: value
        });
      } catch (error) {
        console.error('Error updating privacy setting:', error);
      }
    }
  };



  // OK / advertencia / error: ícono (las nubes del indicador de sincronización) y color de cada título de la guía
  type ErrorLevel = 'ok' | 'warning' | 'error';
  type LevelLook = Record<ErrorLevel, { icon: string; color: 'success' | 'warning' | 'error'; label: string }>;
  const ERROR_LEVELS: LevelLook = {
    ok: { icon: 'check-circle', color: 'success', label: 'Correcto' },
    warning: { icon: 'alert', color: 'warning', label: 'Advertencia' },
    error: { icon: 'close-circle', color: 'error', label: 'Error' },
  };
  const CLOUD_LEVELS: LevelLook = {
    ok: { icon: 'cloud-check-outline', color: 'success', label: 'Correcto' },
    warning: { icon: 'cloud-off-outline', color: 'warning', label: 'Advertencia' },
    error: { icon: 'cloud-alert-outline', color: 'error', label: 'Error' },
  };

  const ERROR_SCREENS: { key: string; title: string; icon: string; color: string; errors: { title: string; desc: string; level?: ErrorLevel; icon?: string }[] }[] = [
    { key: 'login', title: 'Inicio de Sesión', icon: 'login', color: '#E91E63', errors: [
      { level: 'warning', title: 'Credencial requerida', desc: 'No ingresaste usuario o email antes de tocar Ingresar.' },
      { level: 'error', title: 'Credenciales inválidas', desc: 'El usuario/email o contraseña no coinciden con ninguna cuenta.' },
    ]},
    { key: 'register', title: 'Registro', icon: 'account-plus', color: '#4CAF50', errors: [
      { level: 'warning', title: 'Campos requeridos', desc: 'Hay campos obligatorios vacíos en el formulario de registro.' },
      { level: 'warning', title: 'Usuario ya existe', desc: 'El nombre de usuario ingresado ya está en uso por otra cuenta.' },
      { level: 'warning', title: 'Email ya existe', desc: 'El email ingresado ya está registrado en otra cuenta.' },
      { level: 'error', title: 'Error al crear cuenta', desc: 'Fallo interno al guardar el nuevo usuario en la base de datos.' },
    ]},
    { key: 'recover', title: 'Recuperar Contraseña', icon: 'lock-reset', color: '#FF9800', errors: [
      { level: 'warning', title: 'Credencial requerida', desc: 'No ingresaste usuario o email antes de buscar la cuenta.' },
      { level: 'error', title: 'Usuario no encontrado', desc: 'No existe ninguna cuenta con ese usuario o email.' },
    ]},
    { key: 'profile', title: 'Mi Perfil', icon: 'account-circle', color: '#2196F3', errors: [
      { level: 'warning', title: 'Campos requeridos', desc: 'Falta completar campos obligatorios del perfil (nombre, etc.).' },
      { level: 'warning', title: 'Email inválido', desc: 'El formato del email ingresado no es válido (ej: sin @).' },
      { level: 'warning', title: 'Teléfono inválido', desc: 'El teléfono debe tener hasta 16 dígitos con + opcional al inicio.' },
      { level: 'warning', title: 'Permiso de cámara requerido', desc: 'Se denegó el permiso de acceso a la cámara del dispositivo.' },
      { level: 'error', title: 'Error al guardar perfil', desc: 'No se pudo escribir el perfil actualizado en la base de datos.' },
      { level: 'error', title: 'Error al exportar datos', desc: 'Fallo al generar o guardar el archivo de copia de seguridad.' },
      { level: 'error', title: 'Formato de importación inválido', desc: 'El archivo seleccionado no es una exportación válida de SplitSmart.' },
      { level: 'error', title: 'Error al eliminar datos', desc: 'Fallo al limpiar la base de datos local del dispositivo.' },
      { level: 'error', title: 'Contraseña incorrecta', desc: 'La contraseña actual ingresada no coincide con la guardada.' },
      { level: 'warning', title: 'Contraseña muy corta', desc: 'La nueva contraseña debe tener al menos 6 caracteres.' },
    ]},
    { key: 'eventDetail', title: 'Detalle de Evento', icon: 'calendar-check', color: theme.colors.violet, errors: [
      { level: 'warning', title: 'Evento no editable', desc: 'Solo se pueden agregar/editar/eliminar gastos y participantes en eventos activos.' },
      { level: 'warning', title: 'Nombre requerido', desc: 'Se intentó guardar un participante sin ingresar nombre.' },
      { level: 'error', title: 'Error al eliminar gasto', desc: 'No se pudo eliminar el gasto seleccionado de la base de datos.' },
      { level: 'error', title: 'Error al actualizar participante', desc: 'No se pudo guardar el nombre editado del participante.' },
      { level: 'error', title: 'Error al eliminar participante', desc: 'No se pudo quitar el participante del evento.' },
      { level: 'error', title: 'Consolidación no encontrada', desc: 'Se intentó aplicar una consolidación que ya no existe.' },
      { level: 'error', title: 'Error al cambiar estado de pago', desc: 'No se pudo registrar el pago/deuda del participante.' },
      { level: 'warning', title: 'Compartir no disponible', desc: 'WhatsApp no está instalado; el resumen se copió al portapapeles.' },
    ]},
    { key: 'addParticipants', title: 'Agregar Participantes', icon: 'account-group', color: theme.colors.slate, errors: [
      { level: 'warning', title: 'Seleccionar al menos uno', desc: 'En la pestaña Amigos, debés seleccionar al menos un amigo antes de agregar.' },
      { level: 'warning', title: 'Nombre duplicado en evento', desc: 'Ya existe un participante con ese nombre en este evento.' },
      { level: 'warning', title: 'Nombre duplicado en amigos', desc: 'Ya existe un amigo guardado con ese nombre exacto.' },
      { level: 'warning', title: 'Teléfono inválido', desc: 'El teléfono ingresado no tiene el formato correcto (hasta 16 dígitos).' },
      { level: 'warning', title: 'Email inválido', desc: 'El email ingresado no tiene el formato correcto.' },
      { level: 'warning', title: 'Rango numérico inválido', desc: 'La cantidad de participantes genéricos debe ser entre 1 y 50.' },
      { level: 'warning', title: 'Modo masivo restringido', desc: 'El evento tiene gastos registrados; no se pueden agregar participantes en forma masiva.' },
    ]},
    { key: 'createExpense', title: 'Crear Gasto', icon: 'cash-plus', color: '#3F51B5', errors: [
      { level: 'warning', title: 'Evento cerrado', desc: 'No se pueden agregar gastos en eventos con estado cerrado o completado.' },
      { level: 'warning', title: 'Permiso de cámara denegado', desc: 'Se denegó el permiso para usar la cámara al querer adjuntar un comprobante.' },
      { level: 'error', title: 'Error al seleccionar imagen', desc: 'No se pudo acceder a la galería del dispositivo.' },
      { level: 'error', title: 'Error al tomar foto', desc: 'Falló la captura de imagen desde la cámara.' },
    ]},
    { key: 'consolidation', title: 'Consolidación', icon: 'bank-transfer', color: '#00BCD4', errors: [
      { level: 'warning', title: 'Sin consolidaciones seleccionadas', desc: 'Debés asignar al menos un pagador antes de aplicar la consolidación.' },
    ]},
    // Estados del ícono de la nube (barra superior) y errores de sincronización y de unirse a eventos
    { key: 'connection', title: 'Conexión', icon: 'cloud-alert-outline', color: '#009688', errors: [
      { level: 'ok', title: 'Sincronizado', desc: 'Todo lo que tenés en el dispositivo ya está guardado en la nube. Debajo del estado se ve cuándo fue la última sincronización.' },
      { level: 'ok', icon: 'cloud-sync-outline', title: 'Sincronizando… / Enviando cambios…', desc: 'La app está subiendo tus cambios o bajando los de otros dispositivos. Esperá a que termine; no hace falta cerrar la app.' },
      { level: 'warning', icon: 'cloud-upload-outline', title: 'Cambios sin enviar', desc: 'Guardaste datos en el dispositivo pero todavía no llegaron a la nube. No se pierden: se envían solos cuando hay conexión, aunque cierres la app. Tocá el ícono para enviarlos ya.' },
      { level: 'warning', title: 'Sin conexión', desc: 'No hay internet o no se llega al servidor. La app sigue funcionando y guarda todo en el dispositivo. Reintenta sola a los 10 s, 30 s, 1 min y 2 min; también podés tocar el ícono y elegir Reintentar ahora.' },
      { level: 'warning', title: 'No hay conexión con el servidor', desc: 'Mensaje de Sin conexión: se cortó o venció la comunicación. Revisá el Wi-Fi o los datos móviles; se reintenta automáticamente.' },
      { level: 'error', title: 'Error de sincronización', desc: 'La conexión funciona pero la nube rechazó algún dato. Tocá el ícono para ver el motivo exacto y reintentar. Si se repite, anotá el mensaje para pedir ayuda desde Soporte.' },
      { level: 'warning', title: 'Reintentos agotados', desc: 'Después de 4 intentos automáticos la app deja de reintentar sola para no gastar batería. Tocá el ícono de la nube para volver a intentar.' },
      { level: 'error', title: 'Tu sesión con la nube venció', desc: 'Pasó mucho tiempo o se cambió la cuenta y la nube ya no te reconoce. Cerrá sesión y volvé a ingresar con tu cuenta de Google. Lo guardado en el dispositivo no se pierde.' },
      { level: 'warning', title: 'Sin sesión en la nube', desc: 'Entraste con una cuenta local o la sesión de Google no estaba lista. Iniciá sesión online para que tus cambios se suban.' },
      { level: 'error', title: 'Sin permiso para guardar algunos datos', desc: 'La nube no te deja modificar un dato, por ejemplo de un evento compartido en modo Solo ver, o que su dueño dejó de compartir.' },
      { level: 'error', title: 'No se pueden subir los cambios de un evento', desc: 'El evento ya no está en la nube (lo borraron desde otro dispositivo) o ya no tenés permiso para editarlo. Los demás eventos siguen sincronizando con normalidad.' },
      { level: 'warning', title: 'Algunos datos dependen de otros', desc: 'Se intentó subir un dato antes que otro del que depende (por ejemplo un gasto antes que su evento). Se reintenta solo y suele resolverse en la próxima sincronización.' },
      { level: 'error', title: 'Conflicto con datos ya existentes', desc: 'Ya existe en la nube un registro igual (por ejemplo, duplicado desde otro dispositivo). Sincronizá de nuevo; si persiste, revisá que no haya datos repetidos.' },
      { level: 'warning', title: 'Solo con cuenta de Google', desc: 'Unirte a un evento con QR o código consulta la nube, por eso solo se habilita si iniciaste sesión con Google. Con cuenta local o Demo no está disponible.' },
      { level: 'error', title: 'QR o código no disponible', desc: 'El QR ya no está disponible, el código es inválido, venció o el dueño dejó de compartir el evento. Pedile uno nuevo.' },
      { level: 'error', title: 'QR inválido', desc: 'La cámara leyó un código que no es una invitación de SplitSmart. Escaneá el QR del evento.' },
      { level: 'warning', title: 'Este evento ya es tuyo', desc: 'Intentaste unirte a un evento que ya creaste en este dispositivo; no hace falta unirse.' },
      { level: 'error', title: 'Error al importar el evento', desc: 'Falló algún paso al traer el evento (se ve cuál en el detalle del avance). Revisá la conexión y probá de nuevo.' },
      { level: 'warning', title: 'Ingreso con Google cancelado', desc: 'Cerraste la ventana de Google antes de terminar. No se cambió nada; volvé a tocar Ingresar con Google.' },
    ]},
  ];

  // Acciones compartidas por el diseño clásico y el nuevo.
  // `silent` evita el cartel de éxito (el nuevo muestra el estado en el interruptor).
  const handleToggleSkipPassword = async (silent = false) => {
    try {
      if (!user?.id) {
        showAlert({ type: 'error', title: 'Error', message: 'No se pudo identificar el usuario' });
        return;
      }
      const newValue = !skipPassword;
      await updateUserProfile(user.id, { skipPassword: newValue });
      setSkipPassword(newValue);
      await refreshUser();
      if (!silent) showAlert({ type: 'success', title: `✅ ${t('profile.skipPasswordUpdated')}`, message: newValue
          ? t('profile.skipPasswordEnabled')
          : t('profile.skipPasswordDisabled') });
    } catch (error) {
      showAlert({ type: 'error', title: t('error'), message: t('profile.message.settingUpdateError') });
    }
  };

  const handleToggleBiometric = async (silent = false) => {
    try {
      if (!user?.id) {
        showAlert({ type: 'error', title: 'Error', message: 'No se pudo identificar el usuario' });
        return;
      }
      const newValue = !biometricEnabled;
      await toggleBiometric(newValue);
      setBiometricEnabled(newValue);
      if (!silent) showAlert({
        type: 'success',
        title: `✅ ${t('profile.biometricLogin')}`,
        message: newValue
          ? t('profile.biometricEnabled')
          : t('profile.biometricDisabled'),
      });
    } catch (error) {
      showAlert({ type: 'error', title: t('error'), message: t('profile.message.settingUpdateError') });
    }
  };

  const handleToggleAutoLogin = async (silent = false) => {
    try {
      if (!user?.id) {
        showAlert({ type: 'error', title: 'Error', message: 'No se pudo identificar el usuario' });
        return;
      }
      const newValue = !autoLogin;
      await toggleAutoLogin(newValue);
      setAutoLogin(newValue);
      await refreshUser();
      await loadUserProfile();
      if (!silent) showAlert({ type: 'success', title: `✅ ${t('profile.autoLoginUpdated')}`, message: newValue ? t('profile.autoLoginEnabled') : t('profile.autoLoginDisabled') });
    } catch (error) {
      showAlert({ type: 'error', title: t('error'), message: t('profile.message.settingUpdateError') });
    }
  };

  const handleToggleChatMode = async (silent = false) => {
    try {
      if (!user?.id) return;
      const newValue = !chatModeAdvanced;
      await toggleChatMode(newValue);
      setChatModeAdvanced(newValue);
      if (!silent) showAlert({ type: 'success', title: `✅ ${t('profile.chatModeAdvancedUpdated')}`, message: newValue ? t('profile.chatModeAdvancedOn') : t('profile.chatModeAdvancedOff') });
    } catch (error) {
      showAlert({ type: 'error', title: t('error'), message: t('profile.message.settingUpdateError') });
    }
  };

  const handleToggleAutoAddSelf = async (silent = false) => {
    try {
      if (!user?.id) return;
      const newValue = !autoAddSelfParticipant;
      setAutoAddSelfParticipant(newValue);
      await setUserPreference(user.id, 'auto_add_self_participant', newValue ? '1' : '0');
      if (!silent) showAlert({ type: 'success', title: `✅ ${t('profile.autoAddSelf')}`, message: newValue ? t('profile.autoAddSelfDesc') : t('profile.autoAddSelfOff') });
    } catch (error) {
      showAlert({ type: 'error', title: t('error'), message: t('profile.message.settingUpdateError') });
    }
  };

  const openPasswordModal = () => {
    closeAutoLogoutDropdown();
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setShowCurrentPassword(false);
    setShowNewPassword(false);
    setShowConfirmPasswordVis(false);
    setShowPasswordModal(true);
  };

  const handleCurrencyChange = async (currency: string) => {
    const validCurrency = currency as UserProfileData['preferredCurrency'];
    setProfileData(prev => ({ ...prev, preferredCurrency: validCurrency }));
    try {
      await updateUserProfile(user!.id, { preferred_currency: validCurrency });
    } catch (error) {
      console.error('Error updating currency preference:', error);
    }
  };

  const handleAutoLogoutChange = async (value: UserProfileData['autoLogout']) => {
    setProfileData(prev => ({ ...prev, autoLogout: value }));
    try {
      await updateUserProfile(user!.id, { auto_logout: value });
      await refreshUser();
    } catch (error) {
      console.error('Error updating auto-logout preference:', error);
    }
  };

  const handleCycleAutoLogout = () => {
    const options = getAutoLogoutOptions();
    const currentIndex = options.findIndex(o => o.value === profileData.autoLogout);
    handleAutoLogoutChange(options[(currentIndex + 1) % options.length].value);
  };

  return (
    <SafeAreaView style={styles.container} edges={['bottom', 'left', 'right']}>
      <View ref={pfHeaderRef} collapsable={false}>
      <HeaderBar
        title={t('profile.title')}
        titleAlignment="left"
        showThemeToggle={true}
        showLanguageSelector={true}
        showHelp={true}
        showLogout={true}
        useDynamicColors={true}
        showBackButton={Platform.OS === 'web'}
        onLeftPress={Platform.OS === 'web' ? () => navigation.goBack() : undefined}
        onHelpPress={() => { setPfTourStep(0); setPfTourVisible(true); }}
      />
      </View>

      <DeveloperSection onDatabaseStats={handleShowDatabaseStats} />

      {isModern ? (
        <ModernProfileView
          profile={profileData}
          avatar={user?.avatar}
          stats={stats}
          appVersion={appVersion}
          publishedVersion={versionInfo?.version}
          versionChecked={versionChecked}
          updateAvailable={updateAvailable}
          onUpdate={() => { if (versionInfo) Linking.openURL(versionInfo.playStoreUrl); }}
          errorScreens={ERROR_SCREENS}
          autoLogoutOptions={getAutoLogoutOptions()}
          autoAddSelf={autoAddSelfParticipant}
          onTogglePaymentNotice={() => updateNotificationSetting('paymentReceived', !profileData.notifications.paymentReceived)}
          chatModeAdvanced={chatModeAdvanced}
          biometricEnabled={biometricEnabled}
          autoLogin={autoLogin}
          skipPassword={skipPassword}
          onChangeAvatar={handleChangeAvatar}
          onEditProfile={() => setIsEditing(true)}
          onCurrencyChange={handleCurrencyChange}
          onAutoLogoutChange={handleAutoLogoutChange}
          onToggleAutoAddSelf={() => handleToggleAutoAddSelf(true)}
          onToggleChatMode={() => handleToggleChatMode(true)}
          onToggleBiometric={() => handleToggleBiometric(true)}
          onToggleAutoLogin={() => handleToggleAutoLogin(true)}
          onToggleSkipPassword={() => handleToggleSkipPassword(true)}
          onChangePassword={openPasswordModal}
          onExport={handleExportData}
          onImport={handleImportData}
          onCheckIntegrity={handleCheckIntegrity}
          onDatabaseStats={() => setShowUserStatsModal(true)}
          onDataCharts={() => setShowChartsModal(true)}
          onClearData={handleClearData}
          onDeleteAccount={handleDeleteAccount}
          onSupport={() => setShowSupportModal(true)}
          onAbout={() => setShowAboutModal(true)}
          onChangelog={() => setShowChangelogModal(true)}
          onTerms={() => setShowTermsModal(true)}
          onPrivacy={() => setShowPrivacyModal(true)}
          onErrorScreen={(screen) => { setSelectedErrorScreen(screen); setShowErrorGuideModal(true); }}
          onLogout={handleLogout}
          tour={{
            visible: pfTourVisible,
            step: pfTourStep,
            onNext: handlePfTourNext,
            onPrev: handlePfTourPrev,
            onClose: handlePfTourClose,
          }}
        />
      ) : (
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView
        ref={pfScrollRef}
        style={styles.scrollView}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollViewContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* Banner de versión + sincronización */}
        <View ref={pfBannerRef} collapsable={false}
          onLayout={(e) => { const y = e.nativeEvent.layout.y; setPfSectionY(p => ({ ...p, banner: y })); }}>
        <View style={{ flexDirection: 'column', gap: 8, marginHorizontal: 16, marginBottom: 8 }}>
        <TouchableOpacity
          activeOpacity={updateAvailable ? 0.7 : 1}
          onPress={updateAvailable && versionInfo ? () => Linking.openURL(versionInfo.playStoreUrl) : undefined}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: 14,
            paddingVertical: 10,
            borderRadius: 12,
            backgroundColor: updateAvailable
              ? theme.colors.errorContainer ?? '#FDECEA'
              : theme.colors.primaryContainer ?? theme.colors.surface,
            borderWidth: 1,
            borderColor: updateAvailable ? theme.colors.error : theme.colors.primary + '40',
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <MaterialCommunityIcons
              name={updateAvailable ? 'update' : 'check-circle-outline'}
              size={18}
              color={updateAvailable ? theme.colors.error : theme.colors.primary}
            />
            <Text style={{ ...theme.typography.bodySmall, color: updateAvailable ? theme.colors.error : theme.colors.primary, fontWeight: '600' }}>
              {updateAvailable
                ? `Actualización disponible (v${versionInfo?.version})`
                : `Última versión (v${appVersion})`}
            </Text>
          </View>
          {updateAvailable && (
            <MaterialCommunityIcons name="download-circle-outline" size={22} color={theme.colors.error} />
          )}
        </TouchableOpacity>
        <SyncStatusIndicator variant="full" />
        </View>
        </View>

        {/* Perfil del Usuario */}
        <View ref={pfCardRef} collapsable={false}
          onLayout={(e) => { const y = e.nativeEvent.layout.y; setPfSectionY(p => ({ ...p, card: y })); }}>
        <Card style={styles.profileCard} onPress={closeAutoLogoutDropdown}>
          <View style={styles.profileHeader}>
            <TouchableOpacity 
              style={styles.avatarContainer}
              onPress={handleChangeAvatar}
            >
              <View style={styles.avatarRing}>
                {user?.avatar ? (
                  <Image 
                    source={{ uri: user.avatar }} 
                    style={styles.avatarImage}
                  />
                ) : (
                  <View style={[styles.avatar, { backgroundColor: '#4ECDC4' }]}>
                    <Text style={styles.avatarText}>
                      {getUserInitials(profileData.name)}
                    </Text>
                  </View>
                )}
              </View>
              <View style={styles.avatarEditOverlay}>
                <MaterialCommunityIcons name="camera" size={14} color="#FFFFFF" />
              </View>
            </TouchableOpacity>
            <View style={styles.profileInfo}>
              <Text style={styles.profileName}>{profileData.name || 'Usuario Sin Nombre'}</Text>
              {profileData.username ? (
                <View style={styles.profileDetailRow}>
                  <MaterialCommunityIcons name="at" size={13} color={theme.colors.primary} />
                  <Text style={styles.profileUsername}>{profileData.username}</Text>
                </View>
              ) : null}
              <View style={styles.profileDetailRow}>
                <MaterialCommunityIcons name="email-outline" size={13} color={theme.colors.onSurfaceVariant} />
                <Text style={styles.profileEmail}>{profileData.email || 'Sin email configurado'}</Text>
              </View>
              {profileData.phone ? (
                <View style={styles.profileDetailRow}>
                  <MaterialCommunityIcons name="phone-outline" size={13} color={theme.colors.onSurfaceVariant} />
                  <Text style={styles.profileEmail}>{profileData.phone}</Text>
                </View>
              ) : null}
            </View>
          </View>
        </Card>
        </View>

        {/* Estadísticas */}
        {!isEditing && (
        <View ref={pfStatsRef} collapsable={false}
          onLayout={(e) => { const y = e.nativeEvent.layout.y; setPfSectionY(p => ({ ...p, stats: y })); }}>
        <ProfileSection title={t('profile.stats')} icon="chart-line" onPress={closeAutoLogoutDropdown}>
          {/* Fila superior: Amigos + Total */}
          <View style={styles.statsTopRow}>
            <View style={[styles.statCardWide, { borderLeftColor: '#E91E63' }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <MaterialCommunityIcons name="account-group-outline" size={22} color="#E91E63" />
                <Text style={[styles.statCardNumber, { color: '#E91E63' }]}>{stats.friendsCount}</Text>
              </View>
              <Text style={[styles.statCardLabel, { color: theme.colors.onSurfaceVariant }]}>{t('profile.friendsCount')}</Text>
            </View>
            <View style={[styles.statCardWide, { borderLeftColor: theme.colors.primary }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <MaterialCommunityIcons name="calendar-multiple" size={22} color={theme.colors.primary} />
                <Text style={[styles.statCardNumber, { color: theme.colors.primary }]}>{stats.totalEvents}</Text>
              </View>
              <Text style={[styles.statCardLabel, { color: theme.colors.onSurfaceVariant }]}>{t('profile.totalEvents')}</Text>
            </View>
          </View>
          {/* Fila inferior: Activos / Bloqueados / Cerrados */}
          <View style={styles.statsGrid}>
            <View style={[styles.statCard, { borderTopColor: '#4CAF50' }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <MaterialCommunityIcons name="play-circle-outline" size={18} color="#4CAF50" />
                <Text style={[styles.statCardNumber, { color: '#4CAF50' }]}>{stats.activeEvents}</Text>
              </View>
              <Text style={[styles.statCardLabel, { color: theme.colors.onSurfaceVariant }]}>{t('profile.activeEvents')}</Text>
            </View>
            <View style={[styles.statCard, { borderTopColor: '#FF9800' }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <MaterialCommunityIcons name="lock-outline" size={18} color="#FF9800" />
                <Text style={[styles.statCardNumber, { color: '#FF9800' }]}>{stats.lockedEvents}</Text>
              </View>
              <Text style={[styles.statCardLabel, { color: theme.colors.onSurfaceVariant }]}>{t('profile.lockedEvents')}</Text>
            </View>
            <View style={[styles.statCard, { borderTopColor: theme.colors.slate }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <MaterialCommunityIcons name="archive-outline" size={18} color={theme.colors.slate} />
                <Text style={[styles.statCardNumber, { color: theme.colors.slate }]}>{stats.closedEvents}</Text>
              </View>
              <Text style={[styles.statCardLabel, { color: theme.colors.onSurfaceVariant }]}>{t('profile.closedEvents')}</Text>
            </View>
          </View>
        </ProfileSection>
        </View>
        )}

        {/* Información Personal */}
        {isEditing ? (
            <ProfileSection 
              title={t('profile.personalInfo')} 
              icon="account-edit" 
              onPress={closeAutoLogoutDropdown}
            >
              {renderProfileFields()}
              
              {/* Botones de acción en el pie */}
              <View style={styles.editButtonsContainer}>
                <Button
                  title={t('cancel')}
                  variant="outlined"
                  size="medium"
                  onPress={cancelEdit}
                  style={styles.cancelButton}
                  textStyle={styles.cancelButtonText}
                />
                <Button
                  title={t('profile.saveChanges')}
                  variant="filled"
                  size="medium"
                  onPress={handleSaveProfile}
                  style={styles.saveButton}
                  textStyle={styles.saveButtonText}
                />
              </View>
            </ProfileSection>
        ) : (
          <View ref={pfPersonalInfoRef} collapsable={false}
            onLayout={(e) => { const y = e.nativeEvent.layout.y; setPfSectionY(p => ({ ...p, personalInfo: y })); }}>
          <ProfileSection 
            title={t('profile.personalInfo')} 
            icon="account" 
            onPress={closeAutoLogoutDropdown}
            rightAction={
              <TouchableOpacity
                style={styles.editIconButton}
                onPress={() => {
                  closeAutoLogoutDropdown();
                  setIsEditing(true);
                }}
              >
                <MaterialCommunityIcons
                  name="pencil"
                  size={20}
                  color={theme.colors.primary}
                />
              </TouchableOpacity>
            }
          >
            {/* Fila: Nombre + Usuario */}
            <View style={[styles.statsGrid, { marginBottom: 10 }]}>
              <View style={[styles.infoNavCard, { borderTopColor: '#4CAF50' }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <MaterialCommunityIcons name="account" size={20} color="#4CAF50" />
                  <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '700', color: '#4CAF50' }}>
                    {profileData.name || '—'}
                  </Text>
                </View>
                <Text style={styles.infoNavCardTitle}>{t('profile.name')}</Text>
              </View>
              <View style={[styles.infoNavCard, { borderTopColor: '#2196F3' }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <MaterialCommunityIcons name="at" size={20} color="#2196F3" />
                  <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '700', color: '#2196F3' }}>
                    {profileData.username ? `@${profileData.username}` : '—'}
                  </Text>
                </View>
                <Text style={styles.infoNavCardTitle}>{t('profile.username')}</Text>
              </View>
            </View>
            {/* Email - ancho completo */}
            <View style={[styles.statCardWide, { borderLeftColor: '#FF9800', marginBottom: 10 }]}>
              <MaterialCommunityIcons name="email-outline" size={24} color="#FF9800" />
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={[styles.statCardNumber, { color: theme.colors.onSurface, fontSize: 13 }]}>{profileData.email || '—'}</Text>
                <Text style={[styles.statCardLabel, { color: theme.colors.onSurfaceVariant, textAlign: 'left' }]}>{t('profile.email')}</Text>
              </View>
            </View>
            {/* Teléfono - condicional */}
            {profileData.phone && (
              <View style={[styles.statCardWide, { borderLeftColor: theme.colors.violet }]}>
                <MaterialCommunityIcons name="phone-outline" size={24} color={theme.colors.violet} />
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={[styles.statCardNumber, { color: theme.colors.onSurface, fontSize: 13 }]}>{profileData.phone}</Text>
                  <Text style={[styles.statCardLabel, { color: theme.colors.onSurfaceVariant, textAlign: 'left' }]}>{t('profile.phone')}</Text>
                </View>
              </View>
            )}
          </ProfileSection>
          </View>
        )}
        {!isEditing && (
        <View ref={pfSettingsRef} collapsable={false}
          onLayout={(e) => { const y = e.nativeEvent.layout.y; setPfSectionY(p => ({ ...p, settings: y })); }}>
        <ProfileSection title={t('profile.security')} icon="lock" onPress={closeAutoLogoutDropdown} collapsible isOpen={openSection === 'security'} onToggle={() => toggleSection('security')}>
          {/* Fila: Cambiar Contraseña + Omitir Contraseña */}
          <View style={styles.statsGrid}>
            {/* Cambiar Contraseña */}
            <TouchableOpacity
              style={[styles.infoNavCard, { borderTopColor: '#E91E63' }]}
              onPress={openPasswordModal}
            >
              <MaterialCommunityIcons name="lock-reset" size={22} color="#E91E63" />
              <Text numberOfLines={1} style={styles.infoNavCardTitle}>{t('profile.changePassword')}</Text>
            </TouchableOpacity>
            {/* Omitir Contraseña */}
            <TouchableOpacity
              style={[styles.infoNavCard, { borderTopColor: skipPassword ? theme.colors.primary : theme.colors.outline }]}
              onPress={() => handleToggleSkipPassword()}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <MaterialCommunityIcons name="login-variant" size={20} color={skipPassword ? theme.colors.primary : theme.colors.onSurfaceVariant} />
                <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: '700', color: skipPassword ? theme.colors.primary : theme.colors.onSurfaceVariant }}>
                  {skipPassword ? 'ACTIVO' : 'DESACTIVADO'}
                </Text>
              </View>
              <Text numberOfLines={1} style={styles.infoNavCardTitle}>{t('profile.skipPassword')}</Text>
            </TouchableOpacity>
          </View>
          {/* Fila: Huella / Face ID (solo nativo) */}
          {Platform.OS !== 'web' && (
            <View style={[styles.statsGrid, { marginTop: 10 }]}>
              <TouchableOpacity
                style={[styles.infoNavCard, { borderTopColor: biometricEnabled ? theme.colors.violet : theme.colors.outline }]}
                onPress={() => handleToggleBiometric()}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <MaterialCommunityIcons name="fingerprint" size={20} color={biometricEnabled ? theme.colors.violet : theme.colors.onSurfaceVariant} />
                  <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: '700', color: biometricEnabled ? theme.colors.violet : theme.colors.onSurfaceVariant }}>
                    {biometricEnabled ? t('profile.biometricActive') : t('profile.biometricInactive')}
                  </Text>
                </View>
                <Text numberOfLines={1} style={styles.infoNavCardTitle}>{t('profile.biometricLogin')}</Text>
              </TouchableOpacity>
            </View>
          )}
        </ProfileSection>

        {/* Preferencias */}
        <View ref={pfPreferencesRef} collapsable={false}
          onLayout={(e) => { const y = e.nativeEvent.layout.y; setPfSectionY(p => ({ ...p, preferences: y })); }}>
        <ProfileSection title={t('profile.preferences')} icon="cog" collapsible isOpen={openSection === 'preferences'} onToggle={() => toggleSection('preferences')}>
          {/* Fila 1: Tema + Idioma */}
          <View style={[styles.statsGrid, { marginBottom: 10 }]}>
            <View style={{ flex: 1, height: 82 }}>
              <TouchableOpacity
                style={[styles.infoNavCard, { borderTopColor: '#E91E63' }]}
                onPress={toggleTheme}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <MaterialCommunityIcons name={isDarkMode ? 'weather-night' : 'weather-sunny'} size={20} color="#E91E63" />
                  <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '700', color: '#E91E63' }}>
                    {isDarkMode ? t('profile.themeDark') : t('profile.themeLight')}
                  </Text>
                </View>
                <Text style={styles.infoNavCardTitle}>{t('profile.theme')}</Text>
              </TouchableOpacity>
            </View>
            <View style={{ flex: 1, height: 82 }}>
              <LanguageSelector
                size={20}
                color={theme.colors.onSurfaceVariant}
                renderTrigger={(onPress) => (
                  <TouchableOpacity
                    style={[styles.infoNavCard, { borderTopColor: '#2196F3' }]}
                    onPress={() => { closeAutoLogoutDropdown(); onPress(); }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      <MaterialCommunityIcons name="translate" size={20} color="#2196F3" />
                      <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '700', color: '#2196F3' }}>
                        {getLanguageDisplayName(language)}
                      </Text>
                    </View>
                    <Text style={styles.infoNavCardTitle}>{t('profile.language')}</Text>
                  </TouchableOpacity>
                )}
              />
            </View>
          </View>
          {/* Fila 2: Moneda + Auto Cierre */}
          <View style={[styles.statsGrid, { marginBottom: 10 }]}>
            <View style={{ flex: 1, height: 82 }}>
              <CurrencySelector
                selectedCurrency={profileData.preferredCurrency}
                onCurrencyChange={handleCurrencyChange}
                renderTrigger={(onPress) => (
                  <TouchableOpacity
                    style={[styles.infoNavCard, { borderTopColor: '#FF9800' }]}
                    onPress={onPress}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      <MaterialCommunityIcons name="currency-usd" size={20} color="#FF9800" />
                      <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '700', color: '#FF9800' }}>
                        {profileData.preferredCurrency}
                      </Text>
                    </View>
                    <Text style={styles.infoNavCardTitle}>{t('profile.currency')}</Text>
                  </TouchableOpacity>
                )}
              />
            </View>
            <View style={{ flex: 1, height: 82 }}>
            <TouchableOpacity
              style={[styles.infoNavCard, { borderTopColor: theme.colors.slate }]}
              onPress={() => handleCycleAutoLogout()}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <MaterialCommunityIcons name="timer-outline" size={20} color={theme.colors.slate} />
                <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '700', color: theme.colors.slate }}>
                  {getAutoLogoutOptions().find(o => o.value === profileData.autoLogout)?.label}
                </Text>
              </View>
              <Text style={styles.infoNavCardTitle}>{t('profile.autoLogout')}</Text>
            </TouchableOpacity>
            </View>
          </View>
          {/* Fila 3: Inicio automático + Chat avanzado */}
          <View style={[styles.statsGrid, { marginBottom: 10 }]}>
            <View style={{ flex: 1, height: 82 }}>
              <TouchableOpacity
                style={[styles.infoNavCard, { borderTopColor: autoLogin ? theme.colors.success : theme.colors.outline }]}
                onPress={() => handleToggleAutoLogin()}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <MaterialCommunityIcons name="account-key" size={20} color={autoLogin ? theme.colors.success : theme.colors.slate} />
                  <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '700', color: autoLogin ? theme.colors.success : theme.colors.slate }}>
                    {autoLogin ? t('profile.stateOn') : t('profile.stateOff')}
                  </Text>
                </View>
                <Text numberOfLines={2} style={styles.infoNavCardTitle}>{t('profile.autoLogin')}</Text>
              </TouchableOpacity>
            </View>
            <View style={{ flex: 1, height: 82 }}>
              <TouchableOpacity
                style={[styles.infoNavCard, { borderTopColor: chatModeAdvanced ? theme.colors.violet : theme.colors.outline }]}
                onPress={() => handleToggleChatMode()}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <Image
                    source={getSplittyImage(language)}
                    style={{ width: 22, height: 22, resizeMode: 'contain', opacity: chatModeAdvanced ? 1 : 0.4 }}
                  />
                  <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '700', color: chatModeAdvanced ? theme.colors.violet : theme.colors.slate }}>
                    {chatModeAdvanced ? t('profile.stateOn') : t('profile.stateOff')}
                  </Text>
                </View>
                <Text numberOfLines={2} style={styles.infoNavCardTitle}>{t('profile.chatModeAdvanced')}</Text>
              </TouchableOpacity>
            </View>
          </View>
          {/* Fila 4: Agregarme a mis eventos (el espacio vacío mantiene el mismo ancho) */}
          <View style={styles.statsGrid}>
            <View style={{ flex: 1, height: 82 }}>
              <TouchableOpacity
                style={[styles.infoNavCard, { borderTopColor: autoAddSelfParticipant ? theme.colors.primary : theme.colors.outline }]}
                onPress={() => handleToggleAutoAddSelf()}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <MaterialCommunityIcons name="account-check" size={20} color={autoAddSelfParticipant ? theme.colors.primary : theme.colors.slate} />
                  <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '700', color: autoAddSelfParticipant ? theme.colors.primary : theme.colors.slate }}>
                    {autoAddSelfParticipant ? t('profile.stateOn') : t('profile.stateOff')}
                  </Text>
                </View>
                <Text numberOfLines={2} style={styles.infoNavCardTitle}>{t('profile.autoAddSelf')}</Text>
              </TouchableOpacity>
            </View>
            <View style={{ flex: 1, height: 82 }}>
              <TouchableOpacity
                style={[styles.infoNavCard, { borderTopColor: profileData.notifications.paymentReceived ? theme.colors.primary : theme.colors.outline }]}
                onPress={() => updateNotificationSetting('paymentReceived', !profileData.notifications.paymentReceived)}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <MaterialCommunityIcons name="cash-check" size={20} color={profileData.notifications.paymentReceived ? theme.colors.primary : theme.colors.slate} />
                  <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '700', color: profileData.notifications.paymentReceived ? theme.colors.primary : theme.colors.slate }}>
                    {profileData.notifications.paymentReceived ? t('profile.stateOn') : t('profile.stateOff')}
                  </Text>
                </View>
                <Text numberOfLines={2} style={styles.infoNavCardTitle}>{t('notifications.paymentReceived')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ProfileSection>
        </View>
        </View>
        )}





        {/* Datos y Respaldo */}
        {!isEditing && (
        <View ref={pfDataBackupRef} collapsable={false}
          onLayout={(e) => { const y = e.nativeEvent.layout.y; setPfSectionY(p => ({ ...p, dataBackup: y })); }}>
        <ProfileSection title={t('profile.dataBackup')} icon="database" onPress={closeAutoLogoutDropdown} collapsible isOpen={openSection === 'dataBackup'} onToggle={() => toggleSection('dataBackup')}>
          {/* Fila 1: Estadísticas + Eliminar */}
          <View style={[styles.statsGrid, { marginBottom: 10 }]}>
            <TouchableOpacity style={[styles.infoNavCard, { borderTopColor: theme.colors.slate }]} onPress={() => setShowUserStatsModal(true)}>
              <MaterialCommunityIcons name="chart-bar" size={22} color={theme.colors.slate} />
              <Text style={styles.infoNavCardTitle}>{t('profile.dataStats')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.infoNavCard, { borderTopColor: theme.colors.primary }]} onPress={() => setShowChartsModal(true)}>
              <MaterialCommunityIcons name="chart-line" size={22} color={theme.colors.primary} />
              <Text style={styles.infoNavCardTitle}>{t('profile.dataCharts')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.infoNavCard, { borderTopColor: '#F44336' }]} onPress={handleClearData}>
              <MaterialCommunityIcons name="delete-alert" size={22} color="#F44336" />
              <Text style={styles.infoNavCardTitle}>{t('profile.deleteAllData')}</Text>
            </TouchableOpacity>
          </View>
          {/* Fila 2: Exportar + Importar */}
          <View style={[styles.statsGrid]}>
            <TouchableOpacity style={[styles.infoNavCard, { borderTopColor: theme.colors.primary }]} onPress={handleExportData}>
              <MaterialCommunityIcons name="database-export" size={22} color={theme.colors.primary} />
              <Text style={styles.infoNavCardTitle}>{t('profile.exportData')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.infoNavCard, { borderTopColor: '#4CAF50' }]} onPress={handleImportData}>
              <MaterialCommunityIcons name="database-import" size={22} color="#4CAF50" />
              <Text style={styles.infoNavCardTitle}>{t('profile.importData')}</Text>
            </TouchableOpacity>
          </View>
          {/* Fila 3: Verificar integridad */}
          <View style={[styles.statsGrid, { marginTop: 10 }]}>
            <TouchableOpacity style={[styles.infoNavCard, { borderTopColor: '#FF9800' }]} onPress={handleCheckIntegrity}>
              <MaterialCommunityIcons name="shield-check-outline" size={22} color="#FF9800" />
              <Text style={styles.infoNavCardTitle}>{t('profile.integrityCheck')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.infoNavCard, { borderTopColor: '#B71C1C' }]} onPress={handleDeleteAccount}>
              <MaterialCommunityIcons name="account-remove" size={22} color="#B71C1C" />
              <Text style={styles.infoNavCardTitle}>{t('profile.deleteAccount')}</Text>
            </TouchableOpacity>
          </View>
        </ProfileSection>
        </View>
        )}
        {!isEditing && (
        <View ref={pfInfoRef} collapsable={false}
          onLayout={(e) => { const y = e.nativeEvent.layout.y; setPfSectionY(p => ({ ...p, info: y })); }}>
        <ProfileSection title={t('profile.information')} icon="information" onPress={closeAutoLogoutDropdown} collapsible isOpen={openSection === 'information'} onToggle={() => toggleSection('information')}>
          {/* Fila 1: Versión + Acerca de */}
          <View style={[styles.statsGrid, { marginBottom: 10 }]}>
            <TouchableOpacity style={[styles.infoNavCard, { borderTopColor: theme.colors.primary }]} onPress={() => setShowChangelogModal(true)}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <MaterialCommunityIcons name="tag-outline" size={22} color={theme.colors.primary} />
                <Text style={[styles.versionBadgeText, { fontSize: 13 }]}>v{appVersion}</Text>
              </View>
              <Text style={styles.infoNavCardTitle}>{t('profile.appVersion')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.infoNavCard, { borderTopColor: theme.colors.primary }]} onPress={() => setShowAboutModal(true)}>
              <MaterialCommunityIcons name="information" size={22} color={theme.colors.primary} />
              <Text style={styles.infoNavCardTitle}>{t('profile.aboutApp')}</Text>
            </TouchableOpacity>
          </View>
          {/* Fila 2: Términos + Privacidad */}
          <View style={[styles.statsGrid, { marginBottom: 10 }]}>
            <TouchableOpacity style={[styles.infoNavCard, { borderTopColor: '#2196F3' }]} onPress={() => setShowTermsModal(true)}>
              <MaterialCommunityIcons name="file-document" size={22} color="#2196F3" />
              <Text style={styles.infoNavCardTitle}>{t('profile.termsOfService')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.infoNavCard, { borderTopColor: '#4CAF50' }]} onPress={() => setShowPrivacyModal(true)}>
              <MaterialCommunityIcons name="shield-check" size={22} color="#4CAF50" />
              <Text style={styles.infoNavCardTitle}>{t('profile.privacyPolicy')}</Text>
            </TouchableOpacity>
          </View>
          {/* Fila 3: Soporte (ancho completo) */}
          <TouchableOpacity style={[styles.statCardWide, { borderLeftColor: '#FF9800' }]} onPress={() => setShowSupportModal(true)}>
            <MaterialCommunityIcons name="headset" size={24} color="#FF9800" />
            <View style={{ flex: 1 }}>
              <Text style={[styles.statCardNumber, { color: '#FF9800', fontSize: 15 }]}>{t('profile.contactSupport')}</Text>
              <Text style={[styles.statCardLabel, { color: theme.colors.onSurfaceVariant, textAlign: 'left' }]}>Email · WhatsApp</Text>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={20} color={theme.colors.onSurfaceVariant} />
          </TouchableOpacity>
        </ProfileSection>
        </View>
        )}

        {/* Guía de Errores */}
        {!isEditing && (
        <View ref={pfErrorGuideRef} collapsable={false}
          onLayout={(e) => { const y = e.nativeEvent.layout.y; setPfSectionY(p => ({ ...p, errorGuide: y })); }}>
        <ProfileSection title="Guía de Errores" icon="alert-circle-outline" onPress={closeAutoLogoutDropdown} collapsible isOpen={openSection === 'errorGuide'} onToggle={() => toggleSection('errorGuide')}>
          {/* Fila 1 */}
          <View style={[styles.statsGrid, { marginBottom: 10 }]}>
            {ERROR_SCREENS.slice(0, 2).map(screen => (
              <View key={screen.key} style={{ flex: 1, height: 82 }}>
                <TouchableOpacity
                  style={[styles.infoNavCard, { borderTopColor: screen.color }]}
                  onPress={() => { setSelectedErrorScreen(screen); setShowErrorGuideModal(true); }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                    <MaterialCommunityIcons name={screen.icon as any} size={20} color={screen.color} />
                    <Text style={{ fontSize: 11, fontWeight: '700', color: screen.color }}>{screen.errors.length} errores</Text>
                  </View>
                  <Text numberOfLines={1} style={styles.infoNavCardTitle}>{screen.title}</Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>
          {/* Fila 2 */}
          <View style={[styles.statsGrid, { marginBottom: 10 }]}>
            {ERROR_SCREENS.slice(2, 4).map(screen => (
              <View key={screen.key} style={{ flex: 1, height: 82 }}>
                <TouchableOpacity
                  style={[styles.infoNavCard, { borderTopColor: screen.color }]}
                  onPress={() => { setSelectedErrorScreen(screen); setShowErrorGuideModal(true); }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                    <MaterialCommunityIcons name={screen.icon as any} size={20} color={screen.color} />
                    <Text style={{ fontSize: 11, fontWeight: '700', color: screen.color }}>{screen.errors.length} errores</Text>
                  </View>
                  <Text numberOfLines={1} style={styles.infoNavCardTitle}>{screen.title}</Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>
          {/* Fila 3 */}
          <View style={[styles.statsGrid, { marginBottom: 10 }]}>
            {ERROR_SCREENS.slice(4, 6).map(screen => (
              <View key={screen.key} style={{ flex: 1, height: 82 }}>
                <TouchableOpacity
                  style={[styles.infoNavCard, { borderTopColor: screen.color }]}
                  onPress={() => { setSelectedErrorScreen(screen); setShowErrorGuideModal(true); }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                    <MaterialCommunityIcons name={screen.icon as any} size={20} color={screen.color} />
                    <Text style={{ fontSize: 11, fontWeight: '700', color: screen.color }}>{screen.errors.length} errores</Text>
                  </View>
                  <Text numberOfLines={1} style={styles.infoNavCardTitle}>{screen.title}</Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>
          {/* Fila 4 */}
          <View style={styles.statsGrid}>
            {ERROR_SCREENS.slice(6, 8).map(screen => (
              <View key={screen.key} style={{ flex: 1, height: 82 }}>
                <TouchableOpacity
                  style={[styles.infoNavCard, { borderTopColor: screen.color }]}
                  onPress={() => { setSelectedErrorScreen(screen); setShowErrorGuideModal(true); }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                    <MaterialCommunityIcons name={screen.icon as any} size={20} color={screen.color} />
                    <Text style={{ fontSize: 11, fontWeight: '700', color: screen.color }}>{screen.errors.length} errores</Text>
                  </View>
                  <Text numberOfLines={1} style={styles.infoNavCardTitle}>{screen.title}</Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>
        </ProfileSection>
        </View>
        )}

      </ScrollView>
      </KeyboardAvoidingView>
      )}

      {/* Modal de Cambio de Contraseña */}
      <PopupDialog
        visible={showPasswordModal}
        title={t('profile.changePassword')}
        icon="lock-reset"
        onClose={closePasswordModal}
        closeLabel={t('cancel')}
        confirm={{
          label: t('profile.update'),
          disabled: confirmPassword.length > 0 && newPassword !== confirmPassword,
          onPress: handleChangePassword,
        }}
      >
        <View>
          <Input type="password" label={t('profile.currentPassword')} value={currentPassword} onChangeText={setCurrentPassword} autoFocus />
          <Input type="password" label={t('profile.newPassword')} value={newPassword} onChangeText={setNewPassword} />
          {newPassword.length > 0 ? (() => {
            const ps = calculatePasswordStrength(newPassword);
            return (
              <View style={styles.passwordStrengthContainer}>
                <View style={styles.passwordStrengthBar}>
                  <View style={[styles.passwordStrengthFill, { width: `${(ps.score / 5) * 100}%` as any, backgroundColor: ps.color }]} />
                </View>
                <Text style={[styles.passwordStrengthText, { color: ps.color }]}>{ps.label}</Text>
              </View>
            );
          })() : null}
          <Input
            type="password"
            label={t('profile.confirmPassword')}
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            containerStyle={{ marginTop: 12, marginBottom: 0 }}
            error={confirmPassword.length > 0 && newPassword !== confirmPassword ? t('profile.message.passwordMismatch') : ''}
          />
        </View>
      </PopupDialog>

      {/* Edición de datos personales (el diseño clásico edita dentro de la pantalla) */}
      <PopupDialog
        visible={isModern && isEditing}
        title={t('profile.personalInfo')}
        icon="account-edit"
        onClose={cancelEdit}
        closeLabel={t('cancel')}
        confirm={{ label: t('profile.saveChanges'), onPress: handleSaveProfile }}
      >
        {isModern && isEditing ? renderProfileFields() : null}
      </PopupDialog>

      <ChangelogDialog visible={showChangelogModal} appVersion={appVersion} onClose={() => setShowChangelogModal(false)} />

      {/* Modal Acerca de */}
      <PopupDialog visible={showAboutModal} title={t('profile.about.title')} icon="information-outline" onClose={() => setShowAboutModal(false)}>
        <PopupBlock title={`SplitSmart v${appVersion}`}>
          <PopupText>{t('profile.about.appDescription')}</PopupText>
        </PopupBlock>
        <PopupBlock title={t('profile.about.keyFeatures')}>
          {[1, 2, 3, 4, 5, 6, 7, 8].map(n => <PopupText key={n}>{t(`profile.about.feature${n}`)}</PopupText>)}
        </PopupBlock>
        <PopupBlock title={t('profile.about.techSpecs')}>
          {['platform', 'database', 'languages'].map(k => <PopupText key={k}>{t(`profile.about.${k}`)}</PopupText>)}
        </PopupBlock>
        <PopupBlock title={t('profile.about.contact')}>
          <PopupRow icon="email-outline" label="cbalucas@gmail.com" />
          <PopupRow icon="whatsapp" label={`+54 351 617-5809 ${t('profile.about.whatsappNote')}`} />
          <PopupRow icon="clock-outline" label={`${t('profile.about.hours')} ${t('profile.about.hoursValue')}`} />
        </PopupBlock>
        <PopupText muted>{t('profile.about.copyright')}{`\n`}{t('profile.about.madeWith')}</PopupText>
      </PopupDialog>

      {/* Estadísticas del usuario */}
      <PopupDialog visible={showUserStatsModal} title={t('profile.dataStats')} icon="chart-bar" onClose={() => setShowUserStatsModal(false)}>
        {userStatsData.data ? <UserDataStats data={userStatsData.data} friends={stats.friendsCount} /> : null}
      </PopupDialog>

      {/* Gráficos de datos */}
      <PopupDialog visible={showChartsModal} title={t('profile.dataCharts')} icon="chart-line" onClose={() => setShowChartsModal(false)}>
        {userStatsData.stats ? <UserStatsCharts stats={userStatsData.stats} top={userStatsData.top} categories={userStatsData.categories} /> : null}
      </PopupDialog>

      {/* Modal Estadísticas de la Base de Datos (solo desarrollo) */}
      <PopupDialog visible={showDatabaseStatsModal} title="Base de datos local" icon="database" onClose={() => setShowDatabaseStatsModal(false)}>
        {databaseStats ? (
          <>
            <PopupText muted>Datos guardados: lo sincronizado con la nube más lo que existe local.</PopupText>
            <PopupBlock>
              <PopupRow icon="format-list-numbered" label="Registros" value={databaseStats.totalRecords.toLocaleString()} />
              <PopupRow icon="database" label="Tamaño de la base de datos" value={databaseStats.databaseSize} />
              <PopupRow
                icon="harddisk"
                label={deviceStorage ? `Libres de ${deviceStorage.total} (${deviceStorage.freePercent}%)` : 'Espacio en dispositivo'}
                value={deviceStorage ? deviceStorage.free : 'No disponible'}
              />
            </PopupBlock>
            <PopupBlock title="Registros por tabla">
              {Object.entries(databaseStats.tables).map(([table, count]) => (
                <PopupRow key={table} icon="table" label={table} value={String(count)} />
              ))}
            </PopupBlock>
          </>
        ) : <PopupText muted>Cargando estadísticas...</PopupText>}
      </PopupDialog>

      {/* Modal Términos de Servicio */}
      <PopupDialog visible={showTermsModal} title={t('profile.terms.title')} icon="file-document-outline" onClose={() => setShowTermsModal(false)}>
        <PopupBlock title={t('profile.terms.acceptance')}>
          <PopupText>{t('profile.terms.acceptanceText')}</PopupText>
        </PopupBlock>
        <PopupBlock title={t('profile.terms.appDescription')}>
          <PopupText>{t('profile.terms.appDescriptionText')}</PopupText>
        </PopupBlock>
        <PopupBlock title={t('profile.terms.userResponsibilities')}>
          <PopupText>{t('profile.terms.userResponsibilitiesText')}</PopupText>
        </PopupBlock>
        <PopupBlock title={t('profile.terms.dataPrivacy')}>
          <PopupText>{t('profile.terms.dataPrivacyText')}</PopupText>
        </PopupBlock>
        <PopupBlock title={t('profile.terms.limitations')}>
          <PopupText>{t('profile.terms.limitationsText')}</PopupText>
        </PopupBlock>
        <PopupBlock title={t('profile.terms.modifications')}>
          <PopupText>{t('profile.terms.modificationsText')}</PopupText>
        </PopupBlock>
        <PopupBlock title={t('profile.terms.contact')}>
          <PopupText>{t('profile.terms.contactText')}</PopupText>
        </PopupBlock>
      </PopupDialog>

      {/* Modal Política de Privacidad */}
      <PopupDialog visible={showPrivacyModal} title={t('profile.privacy.title')} icon="shield-lock-outline" onClose={() => setShowPrivacyModal(false)}>
        <PopupBlock title={t('profile.privacy.introduction')}>
          <PopupText>{t('profile.privacy.introductionText')}</PopupText>
        </PopupBlock>
        <PopupBlock title={t('profile.privacy.dataStorage')}>
          <PopupText>{t('profile.privacy.dataStorageText')}</PopupText>
        </PopupBlock>
        <PopupBlock title={t('profile.privacy.dataCollection')}>
          <PopupText>{t('profile.privacy.dataCollectionText')}</PopupText>
        </PopupBlock>
        <PopupBlock title={t('profile.privacy.dataUse')}>
          <PopupText>{t('profile.privacy.dataUseText')}</PopupText>
        </PopupBlock>
        <PopupBlock title={t('profile.privacy.dataSharing')}>
          <PopupText>{t('profile.privacy.dataSharingText')}</PopupText>
        </PopupBlock>
        <PopupBlock title={t('profile.privacy.dataSecurity')}>
          <PopupText>{t('profile.privacy.dataSecurityText')}</PopupText>
        </PopupBlock>
        <PopupBlock title={t('profile.privacy.userRights')}>
          <PopupText>{t('profile.privacy.userRightsText')}</PopupText>
        </PopupBlock>
        <PopupBlock title={t('profile.privacy.contact')}>
          <PopupText>{t('profile.privacy.contactText')}</PopupText>
        </PopupBlock>
      </PopupDialog>

      {/* Modal Contactar Soporte */}
      <PopupDialog visible={showSupportModal} title={t('profile.support.title')} icon="headset" onClose={() => setShowSupportModal(false)}>
        <PopupBlock title={t('profile.support.contactMethods')}>
          <PopupRow icon="email-outline" label="cbalucas@gmail.com" onPress={() => showAlert({ type: 'error', title: 'Email', message: 'cbalucas@gmail.com' })} />
          <PopupRow
            icon="whatsapp"
            label={`+54 351 617-5809 ${t('profile.support.whatsappNote')}`}
            onPress={() => {
              const message = encodeURIComponent("Hola! Necesito ayuda con SplitSmart");
              Linking.openURL(`whatsapp://send?phone=5493516175809&text=${message}`);
            }}
          />
        </PopupBlock>
        <PopupBlock title={t('profile.support.reportIssue')}>
          {['reportIssueText', 'reportItem1', 'reportItem2', 'reportItem3', 'reportItem4'].map(k => <PopupText key={k}>{t(`profile.support.${k}`)}</PopupText>)}
        </PopupBlock>
        <PopupBlock title={t('profile.support.responseTime')}>
          <PopupText>{t('profile.support.responseTimeText')}</PopupText>
        </PopupBlock>
        <PopupBlock title={t('profile.support.beforeContact')}>
          {['beforeContactText', 'beforeItem1', 'beforeItem2', 'beforeItem3', 'beforeItem4'].map(k => <PopupText key={k}>{t(`profile.support.${k}`)}</PopupText>)}
        </PopupBlock>
      </PopupDialog>

      {/* Modal Guía de Errores */}
      <PopupDialog
        visible={showErrorGuideModal}
        title={selectedErrorScreen?.title ?? ''}
        icon={(selectedErrorScreen?.icon ?? 'alert-circle') as any}
        color={selectedErrorScreen?.color}
        onClose={() => setShowErrorGuideModal(false)}
      >
        {(() => {
          const looks = selectedErrorScreen?.key === 'connection' ? CLOUD_LEVELS : ERROR_LEVELS;
          const present = (Object.keys(looks) as ErrorLevel[]).filter(level => selectedErrorScreen?.errors.some(error => error.level === level));
          return (
            <>
              {present.length > 0 ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
                  {present.map(level => (
                    <View key={level} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      <MaterialCommunityIcons name={looks[level].icon as any} size={16} color={theme.colors[looks[level].color]} />
                      <Text style={{ fontSize: 12, fontWeight: '700', color: theme.colors[looks[level].color] }}>{looks[level].label}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
              {selectedErrorScreen?.errors.map(({ title, desc, level, icon }, idx) => {
                const look = level ? looks[level] : null;
                const tone = look ? theme.colors[look.color] : undefined;
                return (
                  <PopupBlock key={idx} title={look ? undefined : title}>
                    {look ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <MaterialCommunityIcons name={(icon ?? look.icon) as any} size={20} color={tone} />
                        <Text style={{ flex: 1, fontSize: 14, fontWeight: '700', color: tone }}>{title}</Text>
                      </View>
                    ) : null}
                    <PopupText>{desc}</PopupText>
                  </PopupBlock>
                );
              })}
            </>
          );
        })()}
      </PopupDialog>

      {/* Modal Eliminar Datos */}
      <PopupDialog
        visible={showDeleteDataModal}
        title={t('profile.message.deleteAllDataTitle')}
        icon="delete-alert"
        color={theme.colors.error}
        onClose={() => setShowDeleteDataModal(false)}
        closeLabel={t('cancel')}
        confirm={{ label: t('profile.message.deleteConfirm'), onPress: handleConfirmDeleteData, danger: true }}
      >
        <PopupText>
          {deleteIncludeUsers ? t('profile.message.deleteWithUsersDesc') : t('profile.message.deleteDataOnlyDesc')}
        </PopupText>
        <PopupBlock>
          <TouchableOpacity
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}
            activeOpacity={0.6}
            onPress={() => setDeleteIncludeUsers(v => !v)}
            accessibilityRole="switch"
            accessibilityState={{ checked: deleteIncludeUsers }}
          >
            <View style={{ flex: 1 }}>
              <PopupText>{t('profile.message.deleteIncludeUsers')}</PopupText>
              <PopupText muted>{t('profile.message.deleteIncludeUsersDesc')}</PopupText>
            </View>
            {/* El toque lo maneja la fila: el Switch solo muestra el estado */}
            <View pointerEvents="none">
              <AppSwitch value={deleteIncludeUsers} trackColor={{ false: theme.colors.outline, true: theme.colors.error }} />
            </View>
          </TouchableOpacity>
        </PopupBlock>
      </PopupDialog>

      <TutorialOverlay
        visible={pfTourVisible && !isModern}
        steps={[
          { ref: pfBannerRef,       titleKey: 'tour.profile.banner.title',       descKey: 'tour.profile.banner.desc',       popupPosition: 'below', onBeforeShow: scrollToSection('banner') },
          { ref: pfCardRef,         titleKey: 'tour.profile.card.title',         descKey: 'tour.profile.card.desc',         popupPosition: 'below', onBeforeShow: scrollToSection('card') },
          { ref: pfStatsRef,        titleKey: 'tour.profile.stats.title',        descKey: 'tour.profile.stats.desc',        popupPosition: 'below', onBeforeShow: scrollToSection('stats') },
          { ref: pfPersonalInfoRef, titleKey: 'tour.profile.personalInfo.title', descKey: 'tour.profile.personalInfo.desc', popupPosition: 'below', onBeforeShow: scrollToSection('personalInfo') },
          { ref: pfSettingsRef,     titleKey: 'tour.profile.settings.title',     descKey: 'tour.profile.settings.desc',     popupPosition: 'below', onBeforeShow: scrollToSection('settings') },
          { ref: pfPreferencesRef,  titleKey: 'tour.profile.preferences.title',  descKey: 'tour.profile.preferences.desc',  popupPosition: 'above', onBeforeShow: scrollToSection('preferences') },
          { ref: pfDataBackupRef,   titleKey: 'tour.profile.dataBackup.title',   descKey: 'tour.profile.dataBackup.desc',   popupPosition: 'above', onBeforeShow: scrollToSection('dataBackup') },
          { ref: pfInfoRef,         titleKey: 'tour.profile.info.title',         descKey: 'tour.profile.info.desc',         popupPosition: 'above', onBeforeShow: scrollToSection('info') },
          { ref: pfErrorGuideRef,   titleKey: 'tour.profile.errorGuide.title',   descKey: 'tour.profile.errorGuide.desc',   popupPosition: 'above', onBeforeShow: scrollToSection('errorGuide') },
        ]}
        currentStep={pfTourStep}
        onNext={handlePfTourNext}
        onPrev={handlePfTourPrev}
        onClose={handlePfTourClose}
      />
    </SafeAreaView>
  );
};

export default ProfileScreen;