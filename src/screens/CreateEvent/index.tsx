import React, { useState, useEffect, useRef } from 'react';
import { suggestEventCategory } from '../../utils/suggestEventCategory';
import { mapsUrl, joinLocation, needsPlace, splitLocation } from '../../utils/mapsLink';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ViewStyle,
  TextStyle,
  BackHandler,
  Platform,
  KeyboardAvoidingView,
  Linking
} from 'react-native';
import TutorialOverlay from '../../components/TutorialOverlay';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useDesign } from '../../design/designFlag';
import { ModernEventFormView } from './modern/ModernEventFormView';
import DateTimePicker from '@react-native-community/datetimepicker';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation, useRoute, useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets, SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { showAlert } from '../../services/alertService';
import { 
  Input,
  Button,
  Card,
  HeaderBar
} from '../../components';
import { EventFormData, EventFormErrors, RouteParams } from './types';
import { createEventLanguage } from './language';
import { createStyles } from './styles';
import { generateId } from '../../utils/uuid';
import { selfParticipantId } from '../../utils/selfParticipant';

const CreateEventScreen: React.FC = () => {
  const navigation = useNavigation();
  const route = useRoute();
  const { theme } = useTheme();
  const { language } = useLanguage();
  const { user } = useAuth();
  const { addEvent, updateEvent, events, getUserProfile, addParticipantToEvent, getParticipantByUserId, getUserPreference } = useData();
  const insets = useSafeAreaInsets();
  const styles = createStyles(theme, insets);
  const isModern = useDesign('create');
  
  // Get translations
  const t = createEventLanguage[language] || createEventLanguage.es;
  
  // Detectar si estamos editando o creando
  const routeParams = route.params as RouteParams;
  const isEditing = routeParams?.mode === 'edit';
  const editingEventId = routeParams?.eventId;

  // Estados del formulario
  const [formData, setFormData] = useState<EventFormData>({
    name: '',
    description: '',
    startDate: null,
    location: '',
    city: '',
    country: '',
    currency: 'ARS',
    eventType: 'public',
    category: 'evento'
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [submittedOnce, setSubmittedOnce] = useState(false);
  const [isConfigExpanded, setIsConfigExpanded] = useState(false);
  const [addSelfAsParticipant, setAddSelfAsParticipant] = useState(true);

  // Cambiar a true cuando la funcionalidad de compartir esté lista
  const SHOW_SHARE_CARD = false;

  // ── Tour guiado ───────────────────────────────────────────
  const [cevTourVisible, setCevTourVisible] = useState(false);
  const [cevTourStep, setCevTourStep] = useState(0);
  const cevScrollRef    = useRef<ScrollView>(null);
  const cevBasicRef     = useRef<View | null>(null);
  const cevDatesRef     = useRef<View | null>(null);

  const cevScrollTo = (ref: React.RefObject<View | null>) => {
    if (ref.current && cevScrollRef.current) {
      ref.current.measureLayout(
        cevScrollRef.current as any,
        (_x: number, y: number) => {
          cevScrollRef.current?.scrollTo({ y: Math.max(0, y - 16), animated: true });
        },
        () => {}
      );
    }
  };

  useEffect(() => {
    if (!isModern) return;
    AsyncStorage.getItem('splitsmart_createevent_tour_modern_seen')
      .then(seen => {
        if (seen) return;
        setCevTourStep(0);
        setCevTourVisible(true);
        return AsyncStorage.setItem('splitsmart_createevent_tour_modern_seen', 'true');
      })
      .catch(() => {});
  }, [isModern]);

  // Cargar datos del evento si estamos editando - cada vez que la pantalla se enfoca
  // Cargar moneda preferida del usuario para eventos nuevos
  const loadUserPreferredCurrency = async () => {
    if (!user?.id) {
      console.log('No user ID available for loading preferred currency');
      return;
    }
    
    try {
      console.log('Loading user preferred currency...');
      const userProfile = await getUserProfile(user.id);
      if (userProfile?.preferred_currency) {
        console.log('User preferred currency found:', userProfile.preferred_currency);
        setFormData(prev => ({
          ...prev,
          currency: userProfile.preferred_currency as 'ARS' | 'USD' | 'EUR' | 'BRL'
        }));
      } else {
        console.log('No preferred currency found in profile, using ARS default');
      }
    } catch (error) {
      console.log('Could not load user preferred currency:', error);
      // Mantener ARS como fallback
    }
  };

  const resetFormToDefaults = async () => {
    try {
      const userProfile = user?.id ? await getUserProfile(user.id) : null;
      const preferredCurrency = userProfile?.preferred_currency || 'ARS';
      
      setFormData({
        name: '',
        description: '',
        startDate: null,
        location: '',
        city: '',
        country: '',
        currency: preferredCurrency as 'ARS' | 'USD' | 'EUR' | 'BRL',
        eventType: 'public',
        category: 'evento'
      });
      console.log('Form reset with preferred currency:', preferredCurrency);
    } catch (error) {
      console.log('Error resetting form:', error);
    }
  };

  // Cargar moneda preferida al inicio si es evento nuevo
  useEffect(() => {
    if (!isEditing && user?.id) {
      console.log('Initial load: Loading user preferred currency for new event...');
      loadUserPreferredCurrency();
      // Cargar preferencia de auto-agregarse como participante (default: activado)
      (async () => {
        try {
          const pref = await getUserPreference(user.id, 'auto_add_self_participant');
          setAddSelfAsParticipant(pref === null ? true : pref === '1');
        } catch {}
      })();
    }
  }, [user?.id, isEditing]);

  useFocusEffect(
    React.useCallback(() => {
      console.log('CreateEvent focused. isEditing:', isEditing, 'eventId:', editingEventId);
      if (isEditing && editingEventId && events.length > 0) {
        console.log('Loading event data for editing...');
        loadEventData();
      } else if (isEditing && editingEventId && events.length === 0) {
        console.warn('No events loaded yet');
      }
    }, [isEditing, editingEventId, events])
  );

  const loadEventData = async () => {
    if (!editingEventId) return;
    
    setLoading(true);
    try {
      // Buscar el evento en la lista de eventos (ya disponible desde useData)
      console.log('Searching for event:', editingEventId);
      console.log('Available events:', events.length);
      const eventToEdit = events.find(e => e.id === editingEventId);
      
      if (eventToEdit) {
        console.log('Event found:', eventToEdit.name);
        setFormData({
          name: eventToEdit.name,
          description: eventToEdit.description || '',
          startDate: eventToEdit.startDate ? new Date(eventToEdit.startDate) : null,
          location: splitLocation(eventToEdit.location).address,
          city: splitLocation(eventToEdit.location).city,
          country: splitLocation(eventToEdit.location).country,
          currency: eventToEdit.currency as 'ARS' | 'USD' | 'EUR' | 'BRL',
          eventType: eventToEdit.type as 'public' | 'private',
          category: eventToEdit.category as 'viaje' | 'casa' | 'cena' | 'trabajo' | 'evento' | 'otro'
        });
        categoryChosen.current = true;
        console.log('Form data loaded successfully');
      } else {
        console.error('Event not found in events list');
        showAlert({ type: 'error', title: t.actions.error, message: t.validation.eventNotFound });
      }
    } catch (error) {
      console.error('Error loading event data:', error);
      showAlert({ type: 'error', title: t.actions.error, message: t.validation.loadEventDataError });
    }
    setLoading(false);
  };

  const backRef = useRef<() => void>(() => {});

  // Manejar botÃ³n back de Android
  useEffect(() => {
    const backAction = () => {
      backRef.current();
      return true; // Prevent default behavior
    };

    const backHandler = BackHandler.addEventListener(
      'hardwareBackPress',
      backAction,
    );

    return () => backHandler.remove();
  }, []); // Sin dependencias para que solo se registre una vez

  // ValidaciÃ³n del formulario
  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!formData.name.trim()) {
      newErrors.name = t.validation.nameRequired;
    } else if (formData.name.length > 50) {
      newErrors.name = t.validation.nameMaxLength;
    }

    if (!formData.startDate) {
      newErrors.startDate = t.validation.dateRequired;
    }

    if (formData.description.length > 200) {
      newErrors.description = t.validation.descriptionMaxLength;
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const isFormValid = (): boolean => {
    const place = needsPlace({ address: formData.location, city: formData.city, country: formData.country });
    return formData.name.trim().length > 0 && formData.startDate !== null && !place.city && !place.country;
  };

  // Handlers
  // El tipo se sugiere según el nombre hasta que el usuario lo elige; al editar se respeta el guardado
  const categoryChosen = useRef(false);

  const handleInputChange = (field: keyof EventFormData, value: any) => {
    if (field === 'category') categoryChosen.current = true;
    const automatic = field === 'name' && !categoryChosen.current ? { category: suggestEventCategory(String(value)) } : null;
    setFormData(prev => ({ ...prev, [field]: value, ...automatic }));
    
    // Limpiar error del campo cuando el usuario empiece a escribir
    if (errors[field.toString()]) {
      const newErrors = { ...errors };
      delete newErrors[field.toString()];
      setErrors(newErrors);
    }
  };

  const handleBack = () => {
    const hasChanges = formData.name.trim().length > 0 || 
                      formData.description.trim().length > 0 || 
                      formData.location.trim().length > 0 ||
                      formData.startDate !== null;

    if (hasChanges) {
      showAlert({ type: 'destructive', title: t.actions.discardChanges, message: t.actions.discardMessage, buttons: [
        { text: t.actions.cancel, style: 'cancel' },
        { text: t.actions.exit, style: 'destructive', onPress: () => (navigation as any).goBack() }
      ] });
    } else {
      (navigation as any).goBack();
    }
  };

  backRef.current = handleBack;

  const handleCreateEvent = async () => {
    setSubmittedOnce(true);
    if (!validateForm()) {
      return;
    }

    try {
      let newEventId: string | null = null;

      if (isEditing && editingEventId) {
        // Actualizar evento existente
        const eventUpdates = {
          // Vacío se manda como texto vacío: con undefined la base no lo toca y vuelve el valor anterior
          name: formData.name.trim(),
          description: formData.description.trim(),
          startDate: formData.startDate!.toISOString(),
          location: joinLocation({ address: formData.location, city: formData.city, country: formData.country }),
          currency: formData.currency,
          category: formData.category,
          type: formData.eventType,
          updatedAt: new Date().toISOString()
          // Nota: No actualizamos creatorId en ediciones para preservar el creador original
        };

        console.log('Updating event in SQLite:', eventUpdates);
        await updateEvent(editingEventId, eventUpdates);
      } else {
        // Crear evento nuevo
        newEventId = generateId();
        const eventData = {
          id: newEventId,
          name: formData.name.trim(),
          description: formData.description.trim() || undefined,
          startDate: formData.startDate!.toISOString(),
          location: joinLocation({ address: formData.location, city: formData.city, country: formData.country }) || undefined,
          currency: formData.currency,
          category: formData.category,
          type: formData.eventType,
          status: 'active' as const,
          creatorId: user?.id || 'anonymous'
        };

        console.log('Creating event in SQLite:', eventData);
        await addEvent(eventData);

        // Auto-agregar al usuario como participante si está activado y hay usuario
        if (addSelfAsParticipant && user?.id) {
          try {
            let selfParticipant = await getParticipantByUserId(user.id);
            if (!selfParticipant) {
              const nowIso = new Date().toISOString();
              selfParticipant = {
                id: selfParticipantId(user.supabaseUserId || user.id),
                name: user.name || 'Yo',
                email: user.email || undefined,
                isActive: true,
                participantType: 'friend',
                userId: user.id,
                createdByUserId: user.id,
                isPublic: false,
                createdAt: nowIso,
                updatedAt: nowIso,
              };
            }
            await addParticipantToEvent(newEventId, selfParticipant);
          } catch (selfErr) {
            console.warn('No se pudo auto-agregar al usuario como participante:', selfErr);
          }
        }
      }
      
      showAlert({ type: 'success', title: isEditing ? t.actions.eventUpdated : t.actions.eventCreated, message: isEditing ? t.actions.eventUpdatedSuccess : t.actions.eventCreatedSuccess, buttons: [
          { 
            text: t.actions.ok, 
            onPress: () => {
              if (isEditing) {
                (navigation as any).navigate('Home');
              } else {
                resetFormToDefaults();
                (navigation as any).replace('EventDetail', { eventId: newEventId });
              }
            }
          }
        ] });
    } catch (error) {
      console.error('Error creating event:', error);
      showAlert({ type: 'error', title: t.actions.error, message: t.validation.createEventError });
    }
  };

  const formatDate = (date: Date): string => {
    return date.toLocaleDateString('es-AR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
  };

  const getCurrencySymbol = (currency: string): string => {
    const symbols = { ARS: '$', USD: '$', EUR: '€', BRL: 'R$' };
    return symbols[currency as keyof typeof symbols] || '$';
  };

  const getCurrencyFlag = (currency: string): string => {
    const flags = { 
      ARS: '🇦🇷', 
      USD: '🇺🇸', 
      EUR: '🇪🇺', 
      BRL: '🇧🇷' 
    };
    return flags[currency as keyof typeof flags] || '💰';
  };

  const getCategoryIcon = (category: string): string => {
    const icons = {
      viaje: 'airplane',
      casa: 'home',
      cena: 'food',
      trabajo: 'briefcase',
      evento: 'calendar',
      otro: 'dots-horizontal'
    };
    return icons[category as keyof typeof icons] || 'calendar';
  };

  const getCategoryLabel = (category: string): string => {
    const labels: Record<string, string> = {
      viaje: t.form.categories.travel,
      casa: t.form.categories.home,
      cena: t.form.categories.dinner,
      trabajo: t.form.categories.work,
      evento: t.form.categories.event,
      otro: t.form.categories.other,
    };
    return labels[category] || category;
  };

  const getCategoryColor = (category: string, isActive: boolean = false): string => {
    const colors = {
      viaje: '#2196F3', // Azul para viajes
      casa: '#4CAF50',  // Verde para casa
      cena: '#FF9800',  // Naranja para cena
      trabajo: theme.colors.violet, // Morado para trabajo
      evento: '#F44336',  // Rojo para eventos
      otro: theme.colors.slate     // Gris azulado para otros
    };
    const baseColor = colors[category as keyof typeof colors] || theme.colors.slate;
    return isActive ? theme.colors.primary : baseColor;
  };

  const handleDatePress = () => {
    setShowDatePicker(true);
  };

  const onDateChange = (event: any, selectedDate?: Date) => {
    setShowDatePicker(Platform.OS === 'ios');
    if (selectedDate) {
      handleInputChange('startDate', selectedDate);
    }
  };

  const handleOpenMaps = (address: string) => {
    Linking.openURL(mapsUrl(address));
  };





  return (
    <View style={styles.container}>
      {/* HeaderBar genérico con controles de tema e idioma */}
      <HeaderBar 
        title={isEditing ? t.header.editEvent : t.header.createEvent}
        showThemeToggle={true}
        showLanguageSelector={true}
        showHelp={true}
        showLogout={true}
        useDynamicColors={true}
        titleAlignment="left"
        showBackButton={!isModern && Platform.OS === 'web'}
        onLeftPress={!isModern && Platform.OS === 'web' ? () => navigation.goBack() : undefined}
        onHelpPress={() => { cevScrollRef.current?.scrollTo({ y: 0, animated: false }); setCevTourStep(0); setCevTourVisible(true); }}
      />

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <SafeAreaView style={styles.safeContent} edges={['bottom', 'left', 'right']}>
        {isModern ? (
          <ModernEventFormView
            labels={t}
            form={formData}
            errors={errors}
            isEditing={isEditing}
            onChange={handleInputChange}
            onPickDate={handleDatePress}
            onOpenMaps={handleOpenMaps}
            addSelf={addSelfAsParticipant}
            onToggleSelf={() => setAddSelfAsParticipant(prev => !prev)}
            canSubmit={isFormValid()}
            onSubmit={handleCreateEvent}
            onCancel={handleBack}
            tour={{
              visible: cevTourVisible,
              step: cevTourStep,
              onNext: () => setCevTourStep(p => p + 1),
              onPrev: () => setCevTourStep(p => p - 1),
              onClose: () => { setCevTourVisible(false); setCevTourStep(0); },
            }}
          />
        ) : (
          <>
          <ScrollView 
            ref={cevScrollRef}
            style={styles.scrollView} 
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollViewContent}
            keyboardShouldPersistTaps="handled"
          >
          {/* Card 1 — Información del Evento */}
          <View ref={cevBasicRef} collapsable={false}>
          <Card style={styles.cardInfo}>
            <View style={styles.cardHeaderRow}>
              <MaterialCommunityIcons name="calendar-edit" size={20} color="#2196F3" />
              <Text style={styles.cardHeaderTitle}>{t.form.basicInformation}</Text>
            </View>

            <Input
              label={t.form.eventName}
              placeholder={t.form.eventNamePlaceholder}
              value={formData.name}
              onChangeText={(text) => handleInputChange('name', text)}
              icon="pencil"
              maxLength={50}
              required={true}
              error={errors.name}
              containerStyle={styles.input}
            />

            <TouchableOpacity
              style={styles.dateInput}
              onPress={handleDatePress}
            >
              <View style={styles.inputWrapper}>
                <MaterialCommunityIcons
                  name="calendar-outline"
                  size={20}
                  color={theme.colors.onSurfaceVariant}
                  style={styles.inputIcon}
                />
                <View style={styles.inputContent}>
                  <Text style={[styles.inputLabel, submittedOnce && !formData.startDate && styles.inputLabelError]}>
                    {t.form.startDate}<Text style={styles.requiredStar}> *</Text>
                  </Text>
                  <Text style={[
                    styles.inputValue,
                    !formData.startDate && styles.placeholder
                  ]}>
                    {formData.startDate ? formatDate(formData.startDate) : t.form.selectDate}
                  </Text>
                </View>
              </View>
              {errors.startDate && (
                <Text style={styles.errorText}>{errors.startDate}</Text>
              )}
            </TouchableOpacity>

            <Input
              label={t.form.location}
              placeholder={t.form.locationPlaceholder}
              value={formData.location}
              onChangeText={(text) => handleInputChange('location', text)}
              icon="map-marker-outline"
              rightIcon={formData.location.trim() ? 'map-search-outline' : undefined}
              onRightIconPress={() => handleOpenMaps(formData.location)}
              containerStyle={styles.input}
            />

            <Input
              label={t.form.description}
              placeholder={t.form.descriptionPlaceholder}
              value={formData.description}
              onChangeText={(text) => handleInputChange('description', text)}
              multiline
              numberOfLines={3}
              maxLength={200}
              error={errors.description}
              containerStyle={styles.input}
            />
          </Card>
          </View>

          {/* Card 2 — Configuración */}
          <View ref={cevDatesRef} collapsable={false}>
          <Card style={styles.cardConfig}>
            {/* Header colapsable */}
            <TouchableOpacity
              style={[styles.cardHeaderRow, { marginBottom: isConfigExpanded ? 0 : 4 }]}
              onPress={() => setIsConfigExpanded(p => !p)}
              activeOpacity={0.7}
            >
              <MaterialCommunityIcons name="cog-outline" size={20} color="#2196F3" />
              <Text style={styles.cardHeaderTitle}>{t.form.financialConfiguration}</Text>
              <MaterialCommunityIcons
                name={isConfigExpanded ? 'chevron-up' : 'chevron-down'}
                size={20}
                color={theme.colors.onSurfaceVariant}
              />
            </TouchableOpacity>

            {/* Resumen contraído */}
            {!isConfigExpanded && (
              <View style={styles.configSummaryRow}>
                <View style={styles.configSummaryChip}>
                  <Text style={styles.configSummaryFlag}>{getCurrencyFlag(formData.currency)}</Text>
                  <Text style={styles.configSummaryText}>{formData.currency}</Text>
                </View>
                <View style={styles.configSummaryChip}>
                  <MaterialCommunityIcons
                    name={formData.eventType === 'public' ? 'earth' : 'lock'}
                    size={16}
                    color={formData.eventType === 'public' ? '#2196F3' : '#FFC107'}
                  />
                  <Text style={[styles.configSummaryText, { color: formData.eventType === 'public' ? '#2196F3' : '#F44336' }]}>
                    {formData.eventType === 'public' ? t.form.publicEvent.replace(/^\S+\s/, '') : t.form.privateEvent.replace(/^\S+\s/, '')}
                  </Text>
                </View>
                {SHOW_SHARE_CARD && (
                  <View style={styles.configSummaryChip}>
                    <MaterialCommunityIcons name="share-variant" size={16} color={theme.colors.slate} />
                    <Text style={[styles.configSummaryText, { color: theme.colors.slate }]}>Compartir</Text>
                  </View>
                )}
                <View style={styles.configSummaryChip}>
                  <MaterialCommunityIcons
                    name={getCategoryIcon(formData.category) as any}
                    size={16}
                    color={getCategoryColor(formData.category)}
                  />
                  <Text style={[styles.configSummaryText, { color: getCategoryColor(formData.category) }]}>
                    {getCategoryLabel(formData.category)}
                  </Text>
                </View>
              </View>
            )}

            {/* Contenido expandido */}
            {isConfigExpanded && (
              <>
                {/* Moneda + Tipo (+ Compartir oculto) — cards cíclicas */}
                <View style={styles.prefGrid}>
                  {/* Card Moneda — cicla al presionar */}
                  <View style={{ flex: 1, height: 82 }}>
                    <TouchableOpacity
                      style={[styles.prefCard, { borderTopColor: '#2196F3' }]}
                      onPress={() => {
                        const currencies = ['ARS', 'USD', 'EUR', 'BRL'] as const;
                        const nextIdx = (currencies.indexOf(formData.currency) + 1) % currencies.length;
                        handleInputChange('currency', currencies[nextIdx]);
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                        <Text style={{ fontSize: 18 }}>{getCurrencyFlag(formData.currency)}</Text>
                        <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: '700', color: '#2196F3' }}>
                          {formData.currency}
                        </Text>
                      </View>
                      <Text numberOfLines={1} style={styles.prefCardTitle}>{t.form.currency.replace(' *', '')}</Text>
                    </TouchableOpacity>
                  </View>

                  {/* Card Tipo — alterna al presionar */}
                  <View style={{ flex: 1, height: 82 }}>
                    <TouchableOpacity
                      style={[styles.prefCard, { borderTopColor: formData.eventType === 'public' ? '#2196F3' : '#F44336' }]}
                      onPress={() => handleInputChange('eventType', formData.eventType === 'public' ? 'private' : 'public')}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                        <MaterialCommunityIcons
                          name={formData.eventType === 'public' ? 'earth' : 'lock'}
                          size={18}
                          color={formData.eventType === 'public' ? '#2196F3' : '#FFC107'}
                        />
                        <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: '700', color: formData.eventType === 'public' ? '#2196F3' : '#F44336' }}>
                          {formData.eventType === 'public' ? t.form.publicEvent.replace(/^\S+\s/, '') : t.form.privateEvent.replace(/^\S+\s/, '')}
                        </Text>
                      </View>
                      <Text numberOfLines={1} style={styles.prefCardTitle}>{t.form.eventType}</Text>
                    </TouchableOpacity>
                  </View>

                  {/* Card Compartir — OCULTA hasta que la funcionalidad esté lista */}
                  {SHOW_SHARE_CARD && (
                    <View style={{ flex: 1, height: 82 }}>
                      <TouchableOpacity
                        style={[styles.prefCard, { borderTopColor: theme.colors.slate }]}
                        onPress={() => {}}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                          <MaterialCommunityIcons name="share-variant-outline" size={18} color={theme.colors.slate} />
                        </View>
                        <Text numberOfLines={1} style={styles.prefCardTitle}>Compartir</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>

                {/* Categoría — debajo */}
                <View style={styles.categoryRow}>
                  <Text style={styles.inputLabel}>{t.form.category}</Text>
                  <View style={styles.categoryButtons}>
                    {([
                      { key: 'viaje', label: t.form.categories.travel, icon: 'airplane' },
                      { key: 'casa', label: t.form.categories.home, icon: 'home' },
                      { key: 'cena', label: t.form.categories.dinner, icon: 'food' },
                      { key: 'trabajo', label: t.form.categories.work, icon: 'briefcase' },
                      { key: 'evento', label: t.form.categories.event, icon: 'calendar' },
                      { key: 'otro', label: t.form.categories.other, icon: 'dots-horizontal' }
                    ] as const).map((cat) => (
                      <TouchableOpacity
                        key={cat.key}
                        style={[
                          styles.categoryButton,
                          formData.category === cat.key && styles.categoryButtonActive
                        ]}
                        onPress={() => handleInputChange('category', cat.key)}
                      >
                        <MaterialCommunityIcons
                          name={cat.icon as any}
                          size={16}
                          color={getCategoryColor(cat.key, formData.category === cat.key)}
                        />
                        <Text style={[
                          styles.categoryButtonText,
                          formData.category === cat.key && styles.categoryButtonTextActive
                        ]}>
                          {cat.label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>

                {/* Auto-agregarme como participante (solo al crear) */}
                {!isEditing && (
                  <TouchableOpacity
                    style={styles.selfParticipantRow}
                    onPress={() => setAddSelfAsParticipant(prev => !prev)}
                    activeOpacity={0.7}
                  >
                    <MaterialCommunityIcons
                      name={addSelfAsParticipant ? 'checkbox-marked' : 'checkbox-blank-outline'}
                      size={24}
                      color={addSelfAsParticipant ? theme.colors.primary : theme.colors.onSurfaceVariant}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.selfParticipantTitle}>{t.form.addSelfParticipant}</Text>
                      <Text style={styles.selfParticipantDesc}>{t.form.addSelfParticipantDesc}</Text>
                    </View>
                  </TouchableOpacity>
                )}
              </>
            )}
          </Card>
          </View>

          {/* Espacio para los botones footer */}
          <View style={styles.footerSpace} />
          </ScrollView>
          {/* Botones Footer Sticky */}
        <View style={styles.footer}>
          <Button
            title={t.actions.cancel}
            variant="outlined"
            onPress={handleBack}
            style={StyleSheet.flatten([styles.cancelButton])}
          />
          <Button
            title={isEditing ? t.actions.updateEvent : t.actions.createEvent}
            variant="filled"
            onPress={handleCreateEvent}
            disabled={!isFormValid()}
            style={StyleSheet.flatten([styles.createButton])}
          />
          </View>
          </>
        )}

        {/* DateTimePicker */}
        {showDatePicker && (
          <DateTimePicker
            value={formData.startDate || new Date()}
            mode="date"
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            minimumDate={new Date(new Date().setMonth(new Date().getMonth() - 3))}
            maximumDate={new Date(new Date().setFullYear(new Date().getFullYear() + 2))}
            onChange={onDateChange}
          />
        )}

      </SafeAreaView>
      </KeyboardAvoidingView>

      <TutorialOverlay
        visible={cevTourVisible && !isModern}
        steps={[
          { ref: cevBasicRef,  titleKey: 'tour.createEvent.basic.title',   descKey: 'tour.createEvent.basic.desc',   popupPosition: 'below' },
          { ref: cevDatesRef,  titleKey: 'tour.createEvent.finance.title', descKey: 'tour.createEvent.finance.desc', popupPosition: 'above', onBeforeShow: () => cevScrollTo(cevDatesRef), delay: 500 },
        ]}
        currentStep={cevTourStep}
        onNext={() => setCevTourStep(p => p + 1)}
        onPrev={() => setCevTourStep(p => p - 1)}
        onClose={() => { setCevTourVisible(false); setCevTourStep(0); }}
      />
    </View>
  );
};

export default CreateEventScreen;
