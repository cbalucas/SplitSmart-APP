import React, { useState, useEffect, useCallback, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, FlatList, Linking, Clipboard, Modal, TextInput, Image, BackHandler, ActivityIndicator, Platform } from 'react-native';
import QRCodeView from '../../components/QRCodeView';
import { useNavigation, useRoute, useFocusEffect } from '@react-navigation/native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets, SafeAreaView } from 'react-native-safe-area-context';
import { useData } from '../../context/DataContext';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { usePlanLimit } from '../../hooks/usePlanLimit';
import { useLanguage } from '../../context/LanguageContext';
import { Event, Expense, Participant, EventParticipant, Split, Payment, Settlement, Activity, ActivityTemplate } from '../../types';
import { AppColors } from '../../constants/colors';
import Card from '../../components/Card';
import Button from '../../components/Button';
import Avatar from '../../components/Avatar';
import AddParticipantModal from '../../components/AddParticipantModal';
import HeaderBar from '../../components/HeaderBar';
import SearchBar from '../../components/SearchBar';
import { LanguageSelector, ThemeToggle, SettlementItem, ConsolidationModal } from '../../components';
import { useCalculations } from '../../hooks/useCalculations';
import { databaseService } from '../../services/DatabaseFactory';
import { ConsolidationService } from '../../services/ConsolidationService';
import { showAlert, dismissAlert } from '../../services/alertService';
import { generateId } from '../../utils/uuid';
import * as ImagePicker from 'expo-image-picker';
import ReceiptImage from '../../components/ReceiptImage';
import { createStyles } from './styles';
import TutorialOverlay from '../../components/TutorialOverlay';
import { useDesign } from '../../design/designFlag';
import { EventMenu } from '../Home/modern/EventMenu';
import { ModernTabBar, Notice, StatusNotice } from './modern/ModernShell';
import { ModernExpensesView } from './modern/ModernExpensesView';
import { ExpenseDetailDialog } from './modern/ExpenseDetailDialog';
import { ModernParticipantsView, ParticipantRow } from './modern/ModernParticipantsView';
import { ParticipantDialogs } from './modern/ParticipantDialogs';
import { ActivityExpensesDialog, ActivitySelection } from './modern/ActivityExpensesDialog';
import { expenseFromActivity, expenseIcon } from '../../utils/expenseFromActivity';
import { PLAY_STORE_URL } from '../../services/UpdateService';
import { paymentLink } from '../../utils/paymentLink';
import { ModernSummaryView, SummaryAction } from './modern/ModernSummaryView';
import { modernStrings } from './modern/strings';
import { ModernOrganizationView } from './modern/ModernOrganizationView';
import { ActivityDialogs } from './modern/ActivityDialogs';
import { ShareDialog, ShareSelection } from './modern/ShareDialog';
import { MembersDialog } from './modern/MembersDialog';
import { SummaryDialogs } from './modern/SummaryDialogs';
import { ShareCodeDialog } from '../Home/modern/ShareCodeDialog';
import type { EventShareCodes } from '../../utils/shareCodes';
import { PhoneInput } from '../../components/PhoneInput';
import { AppSwitch } from '../../components/AppSwitch';
import { displayName, matchesPerson, shortName, sameIdentity } from '../../utils/displayName';

export default function EventDetailScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const { theme } = useTheme();
  const { t, language } = useLanguage();
  const planAllows = usePlanLimit();
  const styles = createStyles(theme);
  const isModern = useDesign('eventDetail');
  const ms = modernStrings[language] ?? modernStrings.es;
  
    const { 
    events, 
    expenses,
    syncNow,
    getExpensesByEvent, 
    getEventParticipants, 
    getSplitsByEvent,
    addExpense,
    deleteExpense,
    deleteEvent,
    updateEvent,
    addParticipantToEvent, 
    addExistingParticipantToEvent,
    removeParticipantFromEvent,
    addSecondaryParticipant,
    removeSecondaryParticipant,
    updateParticipant,
    participants,
    getPaymentsByEvent,
    createPayment,
    notifyPaymentReceived,
    updatePayment,
    createShareLink,
    getMyShareCodes,
    stopSharingEvent,
    refreshShareLink,
    getActivitiesByEvent,
    addActivity,
    updateActivity,
    deleteActivity,
    setActivityAssignees,
    getActivityTemplates,
    addActivityTemplate,
    updateActivityTemplate,
    deleteActivityTemplate,
  } = useData();
  const { user, isOnlineUser } = useAuth();
  const insets = useSafeAreaInsets();
  
  const eventId = (route.params as any)?.eventId as string;
  const [event, setEvent] = useState<Event | null>(null);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [eventExpenses, setEventExpenses] = useState<Expense[]>([]);
  const [eventParticipants, setEventParticipants] = useState<(Participant & { role: EventParticipant['role']; balance: number; joinedAt: string })[]>([]);
  const [eventSplits, setEventSplits] = useState<Split[]>([]);
  const [eventPayments, setEventPayments] = useState<Payment[]>([]);
  const [dbSettlements, setDbSettlements] = useState<Settlement[]>([]);
  const [activeTab, setActiveTab] = useState('resumen');
  const [showAddParticipantModal, setShowAddParticipantModal] = useState(false);

  // Estados para la tab Organización (actividades)
  const [eventActivities, setEventActivities] = useState<Activity[]>([]);
  const [showActivityModal, setShowActivityModal] = useState(false);
  const [editingActivity, setEditingActivity] = useState<Activity | null>(null);
  const [activityTitleInput, setActivityTitleInput] = useState('');
  const [activityDescInput, setActivityDescInput] = useState('');
  const [activityIconInput, setActivityIconInput] = useState(''); // vacío = automático
  const [activityAssigneeIds, setActivityAssigneeIds] = useState<Set<string>>(new Set());
  const [isSavingActivity, setIsSavingActivity] = useState(false);
  // Modal de asignación de participantes (al presionar la card)
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assignActivity, setAssignActivity] = useState<Activity | null>(null);
  const [isSavingAssign, setIsSavingAssign] = useState(false);
  // Selección múltiple de tareas
  const [isActivitySelectMode, setIsActivitySelectMode] = useState(false);
  const [selectedActivityIds, setSelectedActivityIds] = useState<Set<string>>(new Set());
  // Plantillas
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [customTemplates, setCustomTemplates] = useState<ActivityTemplate[]>([]);
  const [applyingTemplate, setApplyingTemplate] = useState(false);
  const [showSaveTemplateModal, setShowSaveTemplateModal] = useState(false);
  const [newTemplateName, setNewTemplateName] = useState('');
  // Editor de plantillas (crear/editar tareas de una plantilla)
  const [showTemplateEditor, setShowTemplateEditor] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<ActivityTemplate | null>(null);
  const [templateEditorName, setTemplateEditorName] = useState('');
  const [templateEditorTasks, setTemplateEditorTasks] = useState<string[]>([]);
  const [templateEditorNewTask, setTemplateEditorNewTask] = useState('');
  const [isSavingTemplate, setIsSavingTemplate] = useState(false);

  // Tour guiado
  const [edTourVisible, setEdTourVisible] = useState(false);
  const [edTourStep, setEdTourStep] = useState(0);
  const edHeaderRef = useRef<View>(null);
  const edInfoRef = useRef<View>(null);
  const edSettlementsRef = useRef<View>(null);
  const edParticipantsRef = useRef<View>(null);
  const edExpenseFiltersRef = useRef<View>(null);
  const edExpensesRef = useRef<View>(null);
  const edExpenseBarRef = useRef<View>(null);
  const [showActivityExpenses, setShowActivityExpenses] = useState(false);
  const [isAddingFromActivities, setIsAddingFromActivities] = useState(false);
  const edParticipantActionsRef = useRef<View>(null);
  const edEventActionsRef = useRef<View>(null);
  const edOrgBarRef = useRef<View>(null);
  const edOrgListRef = useRef<View>(null);

  const [editingParticipant, setEditingParticipant] = useState<Participant | null>(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [settlementsSearchQuery, setSettlementsSearchQuery] = useState('');
  const [participantInfoModalVisible, setParticipantInfoModalVisible] = useState(false);
  const [selectedParticipantForInfo, setSelectedParticipantForInfo] = useState<Participant | null>(null);
  // Estados para selección múltiple de participantes
  const [isParticipantSelectMode, setIsParticipantSelectMode] = useState(false);
  const [selectedParticipantIds, setSelectedParticipantIds] = useState<Set<string>>(new Set());

  // Estados para agregar participante secundario
  const [addSecondaryForPrimary, setAddSecondaryForPrimary] = useState<Participant | null>(null);
  const [secondaryNameInput, setSecondaryNameInput] = useState('');
  const [isAddingSecondary, setIsAddingSecondary] = useState(false);

  // Estado para colapsar/expandir lista de secundarios por primario
  const [expandedSecondaries, setExpandedSecondaries] = useState<Set<string>>(new Set());

  // Estados para editar nombre de participante secundario
  const [editingSecondaryId, setEditingSecondaryId] = useState<string | null>(null);
  const [editingSecondaryName, setEditingSecondaryName] = useState('');

  // Estados para selección múltiple de gastos
  const [isExpenseSelectMode, setIsExpenseSelectMode] = useState(false);
  const [selectedExpenseIds, setSelectedExpenseIds] = useState<Set<string>>(new Set());
  
  // Estados de filtros y búsqueda
  const [searchQuery, setSearchQuery] = useState('');
  const [participantSearchQuery, setParticipantSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<string>('todos');
  const [filterPayer, setFilterPayer] = useState<string>('todos');
  const [sortBy, setSortBy] = useState<'date' | 'amount' | 'description'>('date');
  const [showFilters, setShowFilters] = useState(false);
  const [showImageModal, setShowImageModal] = useState(false);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [allowUndoPayments, setAllowUndoPayments] = useState(false);
  const [selectedUndoIds, setSelectedUndoIds] = useState<Set<string>>(new Set());
  const [isOptimizationExpanded, setIsOptimizationExpanded] = useState(false);
  const [isConsolidationSectionExpanded, setIsConsolidationSectionExpanded] = useState(false);
  const [isParticipantStatsExpanded, setIsParticipantStatsExpanded] = useState(false);
  const [isCategoryStatsExpanded, setIsCategoryStatsExpanded] = useState(false);
  const [showExpenseDetailModal, setShowExpenseDetailModal] = useState(false);
  const [selectedExpenseForDetail, setSelectedExpenseForDetail] = useState<any>(null);
  // Estado para manejar qué listas de pagadores están expandidas (inicia contraído por defecto)
  const [expandedPayerLists, setExpandedPayerLists] = useState<Set<string>>(new Set());

  // Orden congelado de liquidaciones: se recalcula solo cuando cambia la composición de la lista
  // (no cuando cambia isPaid), así los ítems no saltan al marcarse como pagados
  const [frozenSettlementOrder, setFrozenSettlementOrder] = useState<string[]>([]);

  // Estados para consolidación
  const [showConsolidationModal, setShowConsolidationModal] = useState(false);
  const [consolidationAssignments, setConsolidationAssignments] = useState<any[]>([]);
  const [showOriginalView, setShowOriginalView] = useState(false);
  const [consolidatedSettlements, setConsolidatedSettlements] = useState<any[]>([]);

  // ── Modal: cerrar evento con liquidaciones pendientes ──────
  const [showCloseWithPendingModal, setShowCloseWithPendingModal] = useState(false);
  const [closeComment, setCloseComment] = useState('');

  // ── Modal: QR de invitación ────────────────────────────────
  const [showQRModal, setShowQRModal] = useState(false);
  const [showShareMenu, setShowShareMenu] = useState(false);
  const [qrPermission, setQrPermission] = useState<'editor' | 'viewer'>('viewer');
  const [shareId, setShareId] = useState<string | null>(event?.shareId || null);
  const [shortCode, setShortCode] = useState<string | null>(null);
  // Traduce los errores del flujo de compartir (evento no sincronizado, sin conexión, etc.)
  const shareErrorMessage = (err: any): string => {
    if (err?.code === 'EVENT_NOT_SYNCED') {
      const d: string | undefined = err.detail;
      let detail = '';
      if (d === 'NO_SYNC') detail = t('eventDetail.qrNotSyncedNoSync');
      else if (d === 'NOT_IN_CLOUD') detail = t('eventDetail.qrNotSyncedMissing');
      else if (d?.startsWith('PENDING:')) detail = t('eventDetail.qrNotSyncedPending').replace('{n}', d.split(':')[1]);
      else if (d) detail = d;
      return detail ? `${t('eventDetail.qrNotSynced')}\n(${detail})` : t('eventDetail.qrNotSynced');
    }
    if (err?.message === 'REQUIRES_ONLINE') return t('eventDetail.qrRequiresOnlineDesc');
    return err?.message ? `${t('eventDetail.qrGenerateError')}\n\n${err.message}` : t('eventDetail.qrGenerateError');
  };

  const [shareLoading, setShareLoading] = useState(false);

  // Use calculations hook for balance and settlement calculations  
  const { balances, settlements, eventStats } = useCalculations(
    eventParticipants,
    eventExpenses,
    eventSplits,
    eventPayments, // Payments (para compatibilidad legacy)
    dbSettlements,
    (event?.status || 'active') as 'active' | 'archived'
  );

  // --- Variables de permisos de estado ---
  const isLocked = event?.isLocked === true;
  const isClosed = event?.status === 'archived';
  const isSharedEvent = event?.isShared === true;
  const sharedRole = event?.sharedRole;
  // Evento propio (no importado por QR): el dueño tiene control total
  const isOwnerEvent = !isSharedEvent;
  // Rol viewer (solo lectura): todo bloqueado (editar, eliminar, cargar)
  const isViewerReadOnly = isSharedEvent && sharedRole === 'viewer';
  // Rol editor: puede editar gastos y organización, pero NO gestionar participantes ni ajustes del evento
  const isSharedEditor = isSharedEvent && sharedRole === 'editor';
  // isEditable: edición de gastos/actividades (dueño + editor)
  const isEditable = event?.status === 'active' && !isLocked && !isViewerReadOnly;
  // Gestión de participantes: SOLO el dueño del evento.
  // (RLS en Supabase: únicamente el creador del evento puede insertar/editar/eliminar
  //  participants y event_participants; un editor no podría sincronizar esos cambios.)
  const canManageParticipants = isEditable && isOwnerEvent;
  // Administración del evento (editar ajustes, bloquear/desbloquear, cerrar/reactivar, eliminar): SOLO el dueño
  const canManageEvent = isOwnerEvent;

  // Crear un objeto indexable para balances
  const balancesById = balances.reduce((acc: Record<string, number>, balance) => {
    acc[balance.participantId] = balance.balance;
    return acc;
  }, {});

  // Debug log para ver por qué no se generan settlements
  console.log('🔍 Calculation inputs:', {
    participants: eventParticipants.length,
    expenses: eventExpenses.length,
    splits: eventSplits.length,
    payments: eventPayments.length,
    dbSettlements: dbSettlements.length,
    settlementsCalculated: settlements.length
  });

  // Tour handlers
  const handleEdTourNext = () => setEdTourStep(p => p + 1);
  const handleEdTourPrev = () => {
    const prev = edTourStep - 1;
    // Al retroceder del paso 3 (participantActions) al 2 (settlements) → volver a resumen
    if (edTourStep === 3) setActiveTab('resumen');
    // Al retroceder del paso 5 (expenseFilters) al 4 (participants) → volver a participantes
    if (edTourStep === 5) setActiveTab('participantes');
    setEdTourStep(prev);
  };
  const handleEdTourClose = async () => {
    await AsyncStorage.setItem('splitsmart_eventdetail_tour_seen', 'true');
    setEdTourVisible(false);
    setEdTourStep(0);
    setActiveTab('resumen');
  };

  useEffect(() => {
    AsyncStorage.getItem('splitsmart_eventdetail_tour_seen').then(seen => {
      if (!seen) { setEdTourStep(0); setEdTourVisible(true); }
    }).catch(() => {});
  }, []);

  // El diseño nuevo tiene su propio tour: se muestra solo la primera vez
  const [modernTourStep, setModernTourStep] = useState<number | null>(null);
  useEffect(() => {
    if (!isModern) return;
    AsyncStorage.getItem('splitsmart_eventdetail_tour_modern_seen')
      .then(seen => {
        if (seen) return;
        setModernTourStep(0);
        return AsyncStorage.setItem('splitsmart_eventdetail_tour_modern_seen', 'true');
      })
      .catch(() => {});
  }, [isModern]);

  const loadEventData = useCallback(async () => {
    if (!eventId) return;
    
    try {
      // Consultar el evento directamente desde la base de datos para obtener el estado más reciente
      const foundEvent = await databaseService.getEventById(eventId);
      setEvent(foundEvent);
      
      if (foundEvent) {
        // Load expenses, participants, splits, payments, settlements and consolidations from SQLite
        // NOTE: Sequential (not Promise.all) to avoid concurrent SQLite statement handle collisions
        const expensesData = await getExpensesByEvent(eventId).catch(() => []);
        const participantsData = await getEventParticipants(eventId).catch(() => []);
        const splitsData = await getSplitsByEvent(eventId).catch(() => []);
        const paymentsData = await getPaymentsByEvent(eventId).catch(() => []);
        const settlementsData = await databaseService.getSettlementsByEvent(eventId).catch(() => []);
        const consolidationData = await databaseService.getConsolidationAssignments(eventId).catch(() => []);
        const activitiesData = await getActivitiesByEvent(eventId).catch(() => []);
        
        setEventExpenses(expensesData);
        setEventParticipants(participantsData);
        setEventSplits(splitsData);
        setEventPayments(paymentsData);
        setEventActivities(activitiesData);
        
        // Debug: Log settlements cargados de DB
        console.log('📊 Settlements cargados de DB:', settlementsData.map(s => ({
          from: s.fromParticipantName,
          to: s.toParticipantName,
          isPaid: s.isPaid,
          amount: s.amount,
          id: s.id
        })));
        
        setDbSettlements(settlementsData);
        
        // Cargar y aplicar consolidaciones si existen
        console.log('🔄 Consolidaciones cargadas desde BD:', consolidationData);
        if (consolidationData.length > 0) {
          setConsolidationAssignments(consolidationData);
          
          // Aplicar las consolidaciones a los settlements
          const consolidated = ConsolidationService.applyConsolidations(settlementsData, consolidationData);
          setConsolidatedSettlements(consolidated);
          
          console.log('✅ Consolidaciones aplicadas:', consolidated.length, 'settlements consolidados');
        } else {
          // No hay consolidaciones, limpiar estado
          setConsolidationAssignments([]);
          setConsolidatedSettlements([]);
        }
      } else {
        // If event not found, set empty arrays
        setEventExpenses([]);
        setEventParticipants([]);
        setEventSplits([]);
        setEventPayments([]);
        setDbSettlements([]);
        setConsolidationAssignments([]);
        setConsolidatedSettlements([]);
        setEventActivities([]);
      }
    } catch (error) {
      console.error('Error in loadEventData:', error);
      setEvent(null);
      setEventExpenses([]);
      setEventParticipants([]);
      setEventSplits([]);
      setEventPayments([]);
      setDbSettlements([]);
      setConsolidationAssignments([]);
      setConsolidatedSettlements([]);
      setEventActivities([]);
    } finally {
      setIsInitialLoading(false);
    }
  }, [eventId, getExpensesByEvent, getEventParticipants, getSplitsByEvent, getPaymentsByEvent]);

  // Sincronizar liquidaciones calculadas con la BD
  const syncSettlementsToDb = useCallback(async () => {
    if (!eventId || !event) {
      console.log('❌ Sync cancelled: missing eventId or event', { eventId, event: !!event });
      return;
    }
    if (isClosed) {
      console.log('❌ Sync cancelled: event is closed/archived');
      return;
    }

    try {
      console.log('💾 Starting settlement sync for event:', eventId);
      console.log('  📊 Calculated settlements:', settlements.length);
      
      // Obtener liquidaciones actuales de la BD para limpiar si es necesario
      const currentDbSettlements = await databaseService.getSettlementsByEvent(eventId);
      const unpaidSettlements = currentDbSettlements.filter((s: Settlement) => !s.isPaid);
      
      // Si no hay settlements calculados pero hay settlements no pagados en DB, limpiarlos
      if (settlements.length === 0 && unpaidSettlements.length > 0) {
        console.log('🧹 Cleaning obsolete unpaid settlements from DB:', unpaidSettlements.length);
        for (const settlement of unpaidSettlements) {
          await databaseService.deleteSettlement(settlement.id);
        }
        console.log('✅ Settlement cleanup completed');
        return;
      }
      
      if (settlements.length === 0) {
        console.log('✅ No settlements needed - balances are settled');
        return;
      }
      // Crear un mapa de las liquidaciones existentes por clave compuesta
      // Solo considerar settlements NO pagados para actualización, los pagados no deben modificarse
      const existingSettlementsMap = new Map(
        currentDbSettlements
          .filter((s: Settlement) => !s.isPaid) // Solo settlements no pagados son actualizables
          .map((s: Settlement) => [`${s.fromParticipantId}_${s.toParticipantId}`, s])
      );

      // Settlements pagados se mantienen sin cambios
      const paidSettlements = currentDbSettlements.filter((s: Settlement) => s.isPaid);
      console.log(`  ✅ Paid settlements (untouchable): ${paidSettlements.length}`);

      console.log('  💾 Existing settlements in DB:', currentDbSettlements.length);
      
      let created = 0, updated = 0, deleted = 0;
      
      // Procesar cada liquidación calculada
      for (const calculatedSettlement of settlements) {
        const key = `${calculatedSettlement.fromParticipantId}_${calculatedSettlement.toParticipantId}`;
        
        const existingSettlement = existingSettlementsMap.get(key);
        
        if (existingSettlement) {
          const amountDiff = Math.abs(existingSettlement.amount - calculatedSettlement.amount);
          
          // Actualizar monto si cambió (solo settlements no pagados)
          if (amountDiff > 0.01) {
            await databaseService.updateSettlement(existingSettlement.id, {
              amount: calculatedSettlement.amount,
              updatedAt: new Date().toISOString()
            });
            updated++;
          }
          existingSettlementsMap.delete(key); // Marcar como procesada
        } else {
          // Crear nueva liquidación
          const newSettlement = {
            id: generateId(),
            eventId,
            fromParticipantId: calculatedSettlement.fromParticipantId,
            fromParticipantName: calculatedSettlement.fromParticipantName,
            toParticipantId: calculatedSettlement.toParticipantId,
            toParticipantName: calculatedSettlement.toParticipantName,
            amount: calculatedSettlement.amount,
            isPaid: false,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          };
          await databaseService.createSettlement(newSettlement);
          created++;
        }
      }

      // Eliminar liquidaciones NO PAGADAS que ya no existen en los cálculos
      // NUNCA eliminar settlements pagados
      for (const [key, settlement] of existingSettlementsMap.entries()) {
        if (!settlement.isPaid) {
          await databaseService.deleteSettlement(settlement.id);
          deleted++;
          console.log(`  ➖ Deleted obsolete unpaid settlement: ${settlement.fromParticipantName} → ${settlement.toParticipantName} $${settlement.amount}`);
        }
      }
      
      console.log(`✅ Settlement sync completed - Created: ${created}, Updated: ${updated}, Deleted: ${deleted}`);

      // Solo recargar liquidaciones si realmente hubo cambios
      if (created > 0 || updated > 0 || deleted > 0) {
        const updatedSettlements = await databaseService.getSettlementsByEvent(eventId);
        setDbSettlements(updatedSettlements);
      }
    } catch (error) {
      console.error('Error syncing settlements:', error);
    }
  }, [eventId, event, settlements]);

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('es-AR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(amount);
  };

  useEffect(() => {
    loadEventData();
  }, [loadEventData]);

  // Refrescar datos al cambiar al tab de participantes o gastos (garantiza balances frescos)
  useEffect(() => {
    if (activeTab === 'participantes' || activeTab === 'gastos') {
      loadEventData();
    }
    // Al salir del tab participantes, resetear modo selección múltiple
    if (activeTab !== 'participantes') {
      setIsParticipantSelectMode(false);
      setSelectedParticipantIds(new Set());
      setParticipantSearchQuery('');
    }
    // Al salir del tab gastos, resetear modo selección múltiple
    if (activeTab !== 'gastos') {
      setIsExpenseSelectMode(false);
      setSelectedExpenseIds(new Set());
    }
  }, [activeTab]);

  // Sincronizar liquidaciones cuando cambien los cálculos
  // Usar referencia para evitar bucles infinitos
  const previousSettlementsRef = useRef<string>('');
  useEffect(() => {
    if (!eventId || !event || isClosed) return;
    
    // Crear una "huella" de las settlements calculadas para comparar cambios reales
    const settlementsSignature = JSON.stringify(
      settlements
        .sort((a, b) => `${a.fromParticipantId}_${a.toParticipantId}`.localeCompare(`${b.fromParticipantId}_${b.toParticipantId}`))
        .map(s => ({
          from: s.fromParticipantId,
          to: s.toParticipantId,
          amount: Math.round(s.amount * 100) // Redondear centavos para evitar diferencias mínimas
        }))
    );
    
    // Solo sincronizar si realmente cambió la estructura de settlements O si tenemos datos válidos
    // Y SOLO si el evento está en estado ACTIVO
    const shouldSync = settlementsSignature !== previousSettlementsRef.current && 
                      (eventExpenses.length > 0 && eventParticipants.length > 1) &&
                      event?.status === 'active' && !isLocked;
    
    // 🔍 DEBUG: Ver por qué la sincronización puede no ejecutarse
    console.log('🔍 Sync conditions check:', {
      signatureChanged: settlementsSignature !== previousSettlementsRef.current,
      previousSignature: previousSettlementsRef.current,
      currentSignature: settlementsSignature,
      hasExpenses: eventExpenses.length > 0,
      expenseCount: eventExpenses.length,
      hasMultipleParticipants: eventParticipants.length > 1,
      participantCount: eventParticipants.length,
      isActive: event?.status === 'active',
      eventStatus: event?.status,
      shouldSync,
      settlementsCalculated: settlements.length,
      dbSettlements: dbSettlements.length
    });
    
    // 🔍 DEBUG: Log detailed settlements info
    console.log('🔍 Current calculated settlements:', settlements.map(s => ({
      from: s.fromParticipantName,
      to: s.toParticipantName,
      amount: s.amount
    })));
    
    if (shouldSync) {
      console.log('🔄 Syncing settlements to DB after calculations change');
      console.log('  📊 Settlements to sync:', settlements.length);
      console.log('  🆔 Event ID:', eventId);
      console.log('  📝 Event status:', event?.status);
      previousSettlementsRef.current = settlementsSignature;
      
      const syncTimeout = setTimeout(() => {
        console.log('⏰ Executing delayed settlement sync...');
        syncSettlementsToDb();
      }, 300); // Delay reducido para mejor responsividad
      
      return () => clearTimeout(syncTimeout);
    } else {
      console.log('❌ Sync skipped due to conditions not met');
    }
  }, [eventId, event, settlements, eventExpenses, eventParticipants, syncSettlementsToDb]);

  // Efecto para auto-generar settlements cuando hay datos iniciales
  useEffect(() => {
    if (!eventId || !event || !isEditable) return;
    
    // Auto-generar settlements si hay participantes y gastos pero no hay settlements
    const hasParticipants = eventParticipants.length > 0;
    const hasExpenses = eventExpenses.length > 0;
    const hasCalculatedSettlements = settlements.length > 0;
    const hasDbSettlements = dbSettlements.length > 0;
    
    if (hasParticipants && hasExpenses && hasCalculatedSettlements && !hasDbSettlements) {
      console.log('🔄 Auto-generating settlements for loaded data');
      console.log('  👥 Participants:', eventParticipants.length);
      console.log('  💰 Expenses:', eventExpenses.length);
      console.log('  ⚖️ Calculated settlements:', settlements.length);
      
      // Delay para asegurar que todos los datos estén listos
      const autoSyncTimeout = setTimeout(() => {
        syncSettlementsToDb();
      }, 500);
      
      return () => clearTimeout(autoSyncTimeout);
    }
  }, [eventId, event, eventParticipants.length, eventExpenses.length, settlements.length, dbSettlements.length, syncSettlementsToDb]);

  // Efecto para detectar cambios pasivos en datos globales que afecten este evento
  const lastGlobalDataRef = useRef<string>('');
  useEffect(() => {
    if (!eventId) return;
    
    // Crear signature de datos globales para este evento
    const currentEventExpenses = expenses.filter(e => e.eventId === eventId);
    const currentEventParticipants = participants.filter(p => 
      p.eventIds && p.eventIds.includes(eventId)
    );
    
    const globalDataSignature = JSON.stringify({
      expenses: currentEventExpenses.length,
      participants: currentEventParticipants.length,
      expenseAmounts: currentEventExpenses.map(e => `${e.id}:${e.amount}:${e.payerId}`)
    });

    // Solo refrescar si realmente cambió la data global
    if (globalDataSignature !== lastGlobalDataRef.current && lastGlobalDataRef.current !== '') {
      console.log('🔄 Detectado cambio pasivo en datos del evento, refrescando...');
      lastGlobalDataRef.current = globalDataSignature;
      loadEventData();
    } else {
      lastGlobalDataRef.current = globalDataSignature;
    }
  }, [expenses, participants, eventId, loadEventData]);

  // Congela el orden de las liquidaciones en pantalla.
  // Recalcular consolidaciones en tiempo real cuando cambian los settlements calculados
  // (útil en eventos activos: cada nuevo gasto actualiza la vista consolidada sin esperar reload)
  useEffect(() => {
    if (consolidationAssignments.length > 0 && settlements.length > 0 && isEditable) {
      const recalculated = ConsolidationService.applyConsolidations(settlements as unknown as Settlement[], consolidationAssignments);
      setConsolidatedSettlements(recalculated);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settlements, consolidationAssignments]);

  // Congela el orden de las liquidaciones en pantalla.
  // Se recalcula SOLO cuando cambia la cantidad/composición (o la vista activa),
  // pero NO cuando cambia isPaid → el ítem no salta al marcarse como pagado.
  useEffect(() => {
    const base = (consolidationAssignments.length > 0 && !showOriginalView)
      ? consolidatedSettlements
      : dbSettlements.map(s => ({
          ...s,
          fromParticipantName: s.fromParticipantName || 'Unknown',
          toParticipantName:   s.toParticipantName   || 'Unknown',
        }));
    if (base.length === 0) return;
    const sorted = [...base].sort((a: any, b: any) => {
      const aIsPaid = a.isPaid || false;
      const bIsPaid = b.isPaid || false;
      if (aIsPaid !== bIsPaid) return aIsPaid ? 1 : -1;
      const d = (a.fromParticipantName || '').localeCompare(b.fromParticipantName || '');
      if (d !== 0) return d;
      const m = (b.amount || 0) - (a.amount || 0);
      if (m !== 0) return m;
      return (a.toParticipantName || '').localeCompare(b.toParticipantName || '');
    });
    setFrozenSettlementOrder(sorted.map((s: any) => s.id));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dbSettlements.length, consolidatedSettlements.length, showOriginalView, consolidationAssignments.length]);

  // Refrescar datos cuando regresamos a la pantalla (ej: después de crear/editar gastos)
  useFocusEffect(
    useCallback(() => {
      console.log('🎯 EventDetail enfocado, refrescando datos...');
      loadEventData();
    }, [loadEventData])
  );

  const handleAddExpense = () => {
    if (!isEditable) {
      showAlert(isViewerReadOnly
        ? { type: 'warning', title: t('message.sharedViewerReadOnly'), message: t('message.sharedViewerReadOnlyDesc') }
        : { type: 'warning', title: t('message.eventNotEditable'), message: t('message.canOnlyAddExpensesActive') });
      return;
    }
    (navigation as any).navigate('CreateExpense', { eventId });
  };

  const handleEditExpense = (expense: Expense) => {
    if (!isEditable) {
      showAlert(isViewerReadOnly
        ? { type: 'warning', title: t('message.sharedViewerReadOnly'), message: t('message.sharedViewerReadOnlyDesc') }
        : { type: 'warning', title: t('message.eventNotEditable'), message: t('message.canOnlyEditExpensesActive') });
      return;
    }
    (navigation as any).navigate('CreateExpense', { 
      eventId,
      expenseId: expense.id,
      isEditing: true 
    });
  };

  const handleDeleteExpense = (expense: Expense) => {
    if (!isEditable) {
      showAlert(isViewerReadOnly
        ? { type: 'warning', title: t('message.sharedViewerReadOnly'), message: t('message.sharedViewerReadOnlyDesc') }
        : { type: 'warning', title: t('message.eventNotEditable'), message: t('message.canOnlyDeleteExpensesActive') });
      return;
    }
    showAlert({ type: 'destructive', title: t('message.deleteExpenseTitle'), message: t('message.deleteExpenseMessage', { name: expense.description }), buttons: [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteExpense(expense.id);
              await loadEventData();
              showAlert({ type: 'success', title: t('common.success'), message: t('message.expenseDeletedSuccess') });
            } catch (error) {
              showAlert({ type: 'error', title: t('common.error'), message: t('message.expenseDeletedError') });
            }
          },
        },
      ] });
  };

  const handleEditParticipant = (participant: Participant) => {
    if (!canManageParticipants) {
      showAlert(isSharedEditor
        ? { type: 'warning', title: t('message.sharedEditorRole'), message: t('message.sharedEditorNoParticipants') }
        : isViewerReadOnly
          ? { type: 'warning', title: t('message.sharedViewerReadOnly'), message: t('message.sharedViewerReadOnlyDesc') }
          : { type: 'warning', title: t('message.eventNotEditable'), message: t('message.canOnlyEditParticipantsActive') });
      return;
    }
    if (participant.participantType === 'temporary') {
      setEditingParticipant(participant);
      setShowEditModal(true);
    } else if (participant.participantType === 'friend') {
      showAlert({ type: 'confirm', title: t('message.editFriendTitle'), message: `"${displayName(participant)}" ${t('message.editFriendMessage')}`, buttons: [
          { text: t('common.cancel'), style: 'cancel' },
          { text: t('message.goToFriends'), onPress: () => (navigation as any).navigate('ManageFriends') }
        ] });
    }
  };

  const handleSaveEditedParticipant = async (name: string, email?: string, phone?: string, aliasCbu?: string, convertToFriend?: boolean) => {
    if (!canManageParticipants) {
      showAlert(isSharedEditor
        ? { type: 'warning', title: t('message.sharedEditorRole'), message: t('message.sharedEditorNoParticipants') }
        : { type: 'warning', title: t('message.eventNotEditable'), message: t('message.canOnlyEditParticipantsActive') });
      return;
    }
    if (!editingParticipant || !name.trim()) {
      showAlert({ type: 'error', title: t('common.error'), message: t('message.nameRequired') });
      return;
    }

    // Verificar si hay un amigo existente con el mismo nombre al convertir
    if (convertToFriend) {
      const existingFriend = participants.find(
        p => p.participantType === 'friend' &&
          p.id !== editingParticipant.id &&
          sameIdentity(p, name)
      );

      if (existingFriend) {
        showAlert({ type: 'confirm', title: t('eventDetail.convertDuplicateTitle'), message: t('eventDetail.convertDuplicateMessage', { name: existingFriend.name }), buttons: [
            { text: t('common.cancel'), style: 'cancel' },
            {
              text: t('eventDetail.replaceWithExisting'),
              onPress: async () => {
                try {
                  await removeParticipantFromEvent(event!.id, editingParticipant.id);
                  await addExistingParticipantToEvent(event!.id, existingFriend);
                  await loadEventData();
                  setShowEditModal(false);
                  setEditingParticipant(null);
                  showAlert({ type: 'success', title: '✅', message: t('eventDetail.replacedSuccess', { name: existingFriend.name }) });
                } catch {
                  showAlert({ type: 'error', title: t('common.error'), message: t('message.participantUpdatedError') });
                }
              }
            }
          ] });
        return;
      }
    }

    try {
      const updates: any = {
        name: name.trim(),
        email: email?.trim() || undefined,
        phone: phone?.trim() || undefined,
        alias_cbu: aliasCbu?.trim() || undefined,
        updatedAt: new Date().toISOString()
      };

      // Si se debe convertir a amigo
      if (convertToFriend) {
        updates.participantType = 'friend';
      }

      await updateParticipant(editingParticipant.id, updates);

      await loadEventData();
      setShowEditModal(false);
      setEditingParticipant(null);
      
      if (convertToFriend) {
        showAlert({ type: 'success', title: `✅ ${t('message.convertedToFriend')}`, message: `${name} ${t('message.nowPermanentFriend')}` });
      } else {
        showAlert({ type: 'success', title: `✅ ${t('message.updated')}`, message: t('message.participantUpdatedSuccess') });
      }
    } catch (error) {
      showAlert({ type: 'error', title: t('common.error'), message: t('message.participantUpdatedError') });
    }
  };

  const handleRemoveParticipant = (participant: any) => {
    if (!canManageParticipants) {
      showAlert(isSharedEditor
        ? { type: 'warning', title: t('message.sharedEditorRole'), message: t('message.sharedEditorNoParticipants') }
        : isViewerReadOnly
          ? { type: 'warning', title: t('message.sharedViewerReadOnly'), message: t('message.sharedViewerReadOnlyDesc') }
          : { type: 'warning', title: t('message.eventNotEditable'), message: t('message.canOnlyDeleteParticipantsActive') });
      return;
    }
    showAlert({ type: 'destructive', title: t('message.removeParticipantTitle'), message: t('message.removeParticipantMessage', { name: displayName(participant) }), buttons: [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            try {
              await removeParticipantFromEvent(event?.id || '', participant.id);
              await loadEventData();
              showAlert({ type: 'success', title: t('common.success'), message: t('message.participantDeletedSuccess') });
            } catch (error: any) {
              console.error('Error removing participant:', error);
              showAlert({ type: 'error', title: t('common.error'), message: error.message || t('message.participantDeletedError') });
            }
          },
        },
      ] });
  };

  const handleRemoveSelectedParticipants = () => {
    if (!canManageParticipants) {
      showAlert(isSharedEditor
        ? { type: 'warning', title: t('message.sharedEditorRole'), message: t('message.sharedEditorNoParticipants') }
        : { type: 'warning', title: t('message.eventNotEditable'), message: t('message.canOnlyDeleteParticipantsActive') });
      return;
    }
    if (selectedParticipantIds.size === 0) return;
    const count = selectedParticipantIds.size;
    showAlert({ type: 'destructive', title: t('message.removeParticipantTitle'), message: t('participants.confirmDeleteSelected', { count, plural: count !== 1 ? 's' : '' }), buttons: [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            showAlert({ type: 'warning', isLoading: true, title: t('common.processing') });
            try {
              for (const participantId of selectedParticipantIds) {
                await removeParticipantFromEvent(event?.id || '', participantId);
              }
              await loadEventData();
              setIsParticipantSelectMode(false);
              setSelectedParticipantIds(new Set());
              setParticipantSearchQuery('');
              dismissAlert();
              showAlert({ type: 'success', title: t('common.success'), message: t('participants.deletedSelected', { count, plural: count !== 1 ? 's' : '' }) });
            } catch (error: any) {
              console.error('Error removing participants:', error);
              dismissAlert();
              showAlert({ type: 'error', title: t('common.error'), message: error.message || t('message.participantDeletedError') });
            }
          },
        },
      ] });
  };

  const handleAddSecondaryParticipant = async (primaryParticipant: Participant, name: string) => {
    if (!eventId) return;
    if (!canManageParticipants) {
      showAlert(isSharedEditor
        ? { type: 'warning', title: t('message.sharedEditorRole'), message: t('message.sharedEditorNoParticipants') }
        : { type: 'warning', title: t('message.eventNotEditable'), message: t('message.canOnlyEditParticipantsActive') });
      return;
    }
    try {
      await addSecondaryParticipant(eventId, primaryParticipant.id, name);
      await loadEventData();
    } catch (error: any) {
      showAlert({ type: 'error', title: t('common.error'), message: error.message || t('message.participantDeletedError') });
    }
  };

  const handleSaveSecondaryName = async (secondary: Participant) => {
    if (!canManageParticipants) {
      setEditingSecondaryId(null);
      return;
    }
    const newName = editingSecondaryName.trim();
    if (!newName || newName === secondary.name) {
      setEditingSecondaryId(null);
      return;
    }
    try {
      await updateParticipant(secondary.id, { name: newName });
      await loadEventData();
    } catch (error: any) {
      showAlert({ type: 'error', title: t('common.error'), message: error.message || t('message.participantDeletedError') });
    } finally {
      setEditingSecondaryId(null);
    }
  };

  const handleRemoveSecondaryParticipant = (secondary: Participant) => {
    if (!canManageParticipants) {
      showAlert(isSharedEditor
        ? { type: 'warning', title: t('message.sharedEditorRole'), message: t('message.sharedEditorNoParticipants') }
        : { type: 'warning', title: t('message.eventNotEditable'), message: t('message.canOnlyDeleteParticipantsActive') });
      return;
    }
    showAlert({ type: 'destructive', title: t('participants.removeSecondary'), message: t('participants.confirmRemoveSecondary', { name: secondary.name }), buttons: [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            try {
              await removeSecondaryParticipant(eventId, secondary.id);
              await loadEventData();
            } catch (error: any) {
              showAlert({ type: 'error', title: t('common.error'), message: error.message || t('message.participantDeletedError') });
            }
          }
        }
      ] });
  };

  const handleRemoveSelectedExpenses = () => {
    const count = selectedExpenseIds.size;
    showAlert({ type: 'destructive', title: t('message.deleteExpenseTitle'), message: t('expenses.confirmDeleteSelected', { count, plural: count !== 1 ? 's' : '' }), buttons: [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            showAlert({ type: 'warning', isLoading: true, title: t('common.processing') });
            try {
              for (const expenseId of selectedExpenseIds) {
                await deleteExpense(expenseId);
              }
              await loadEventData();
              setIsExpenseSelectMode(false);
              setSelectedExpenseIds(new Set());
              setSearchQuery('');
              dismissAlert();
              showAlert({ type: 'success', title: t('common.success'), message: t('expenses.deletedSelected', { count, plural: count !== 1 ? 's' : '' }) });
            } catch (error: any) {
              console.error('Error removing expenses:', error);
              dismissAlert();
              showAlert({ type: 'error', title: t('common.error'), message: error.message || t('message.expenseDeletedError') });
            }
          },
        },
      ] });
  };

  // Settlement handlers - SIMPLIFICADO
  const handleToggleSettlementPaid = async (settlementId: string, isPaid: boolean, skipConfirmation = false) => {
    // Viewer (QR solo lectura): RLS rechaza la escritura → bloquear en la UI
    if (isViewerReadOnly) {
      showAlert({ type: 'warning', title: t('message.sharedViewerReadOnly'), message: t('message.sharedViewerReadOnlyDesc') });
      return;
    }
    // Solo permitir marcar pagos si el evento no está cerrado (tanto activo como bloqueado)
    if (isClosed) {
      showAlert({ type: 'error', title: t('message.actionNotAllowed'), message: t('message.onlyMarkPaymentsCompleted') });
      return;
    }

    try {
      console.log(`💰 ${isPaid ? 'Marcando' : 'Desmarcando'} settlement como pagado:`, settlementId);
      console.log('🔍 SettlementId type check:', {
        id: settlementId,
        startsWithCalc: settlementId.startsWith('calc_'),
        startsWithConsolidated: settlementId.startsWith('consolidated_'),
        isConsolidation: settlementId.startsWith('calc_') || settlementId.startsWith('consolidated_')
      });

      // CASO ESPECIAL: Consolidaciones (ID calculado o consolidado)
      if (settlementId.startsWith('calc_') || settlementId.startsWith('consolidated_')) {
      // CASO ESPECIAL: Consolidaciones (ID calculado o consolidado)
      if (settlementId.startsWith('calc_') || settlementId.startsWith('consolidated_')) {
        console.log('🔀 Procesando pago de consolidación:', settlementId);
        
        // Encontrar la consolidación en la lista de displaySettlements
        const displaySettlements = getDisplaySettlements();
        const consolidationSettlement = displaySettlements.find(s => s.id === settlementId);
        
        if (!consolidationSettlement) {
          showAlert({ type: 'error', title: t('common.error'), message: t('message.consolidationNotFound') });
          return;
        }
        
        console.log('🔍 Consolidation settlement encontrada:', {
          id: consolidationSettlement.id,
          from: consolidationSettlement.fromParticipantName,
          to: consolidationSettlement.toParticipantName,
          amount: consolidationSettlement.amount,
          hasOriginalSettlements: consolidationSettlement.originalSettlements?.length || 0
        });
        
        // Verificar si tiene originalSettlements
        if (consolidationSettlement.originalSettlements && consolidationSettlement.originalSettlements.length > 0) {
          console.log(`🎯 Usando originalSettlements: ${consolidationSettlement.originalSettlements.length} settlements`);
          
          // Usar los settlements originales de la consolidación
          for (const originalSettlement of consolidationSettlement.originalSettlements) {
            // Buscar el settlement correspondiente en dbSettlements
            const dbSettlement = dbSettlements.find(db => 
              db.fromParticipantId === originalSettlement.fromParticipantId && 
              db.toParticipantId === originalSettlement.toParticipantId &&
              Math.abs(db.amount - originalSettlement.amount) < 0.01 // Comparación de números flotantes
            );
            
            if (dbSettlement) {
              console.log(`✅ Actualizando settlement original: ${dbSettlement.fromParticipantName} → ${dbSettlement.toParticipantName} ${dbSettlement.amount}`);
              await databaseService.updateSettlement(dbSettlement.id, {
                isPaid,
                paidAt: isPaid ? new Date().toISOString() : null
              });
            } else {
              console.warn(`⚠️ No se encontró en DB el settlement original: ${originalSettlement.fromParticipantName} → ${originalSettlement.toParticipantName} ${originalSettlement.amount}`);
            }
          }
        } else {
          console.log('🔍 No originalSettlements, buscando por participantes...');
          // Fallback: buscar por participantes (método anterior)
          const matchingDbSettlements = dbSettlements.filter(db => 
            db.fromParticipantId === consolidationSettlement.fromParticipantId && 
            db.toParticipantId === consolidationSettlement.toParticipantId
          );
          
          if (matchingDbSettlements.length === 0) {
            showAlert({ type: 'error', title: t('common.error'), message: t('message.consolidationOriginalNotFound') });
            return;
          }
          
          console.log(`🎯 Actualizando ${matchingDbSettlements.length} settlements originales para consolidación (fallback)`);
          
          // Actualizar todos los settlements originales que representa esta consolidación
          for (const dbSettlement of matchingDbSettlements) {
            await databaseService.updateSettlement(dbSettlement.id, {
              isPaid,
              paidAt: isPaid ? new Date().toISOString() : null
            });
          }
        }
        }
        
        await loadEventData();
        syncNow();
        const notice = isPaid ? getDisplaySettlements().find(s => s.id === settlementId) : undefined;
        if (notice) await notifyPaymentReceived({ ...notice, eventId });
        return;
      }

      // CASO NORMAL: Settlement regular con ID de DB válido
      // Si se desmarca un pago, mostrar advertencia (salvo que se omita la confirmación para bulk undo)
      if (!isPaid && !skipConfirmation) {
        showAlert({ type: 'confirm', title: t('message.unmarkPaymentTitle'), message: t('message.unmarkPaymentMessage'), buttons: [
            { text: t('common.cancel'), style: 'cancel' },
            {
              text: t('message.continue'),
              onPress: async () => {
                await databaseService.updateSettlement(settlementId, {
                  isPaid: false,
                  paidAt: null
                });
                await loadEventData();
                syncNow();
              }
            }
          ] });
        return;
      }

      // Actualizar liquidación directamente
      await databaseService.updateSettlement(settlementId, {
        isPaid,
        paidAt: isPaid ? new Date().toISOString() : null
      });
      
      await loadEventData();
      syncNow();
      const paid = isPaid ? dbSettlements.find(s => s.id === settlementId) : undefined;
      if (paid) await notifyPaymentReceived({ ...paid, eventId });
    } catch (error) {
      console.error('Error toggling settlement paid:', error);
      showAlert({ type: 'error', title: t('common.error'), message: t('message.paymentStateError') });
    }
  };

  const handleUpdateSettlementReceipt = async (settlementId: string, imageUri: string | null) => {
    // Viewer (QR solo lectura): RLS rechaza la escritura → bloquear en la UI
    if (isViewerReadOnly) {
      showAlert({ type: 'warning', title: t('message.sharedViewerReadOnly'), message: t('message.sharedViewerReadOnlyDesc') });
      return;
    }
    // Solo permitir agregar comprobantes si el evento no está cerrado
    if (isClosed) {
      showAlert({ type: 'error', title: t('message.actionNotAllowed'), message: t('message.onlyReceiptsCompleted') });
      return;
    }

    try {
      await databaseService.updateSettlement(settlementId, {
        receiptImage: imageUri
      });
      await loadEventData();
      syncNow();
      showAlert({ type: 'success', title: '✅', message: imageUri ? t('message.receiptAdded') : t('message.receiptRemoved') });
    } catch (error) {
      console.error('Error updating settlement receipt:', error);
      showAlert({ type: 'error', title: t('common.error'), message: t('message.receiptError') });
    }
  };

  const handleToggleLock = useCallback(async () => {
    if (!event) return;
    if (!canManageEvent) {
      showAlert({ type: 'warning', title: t('message.sharedEditorRole'), message: t('message.sharedEditorNoEventSettings') });
      return;
    }

    const willLock = !isLocked;
    if (!planAllows(willLock ? 'blocked' : 'active')) return;
    if (willLock) {
      showAlert({ type: 'warning', title: `🔒 ${t('message.lockEvent')}`, message: t('message.lockEventDesc'), buttons: [
          { text: t('common.cancel'), style: 'cancel' },
          {
            text: t('events.lock'),
            onPress: async () => {
              try {
                await syncSettlementsToDb();
                await updateEvent(eventId, { isLocked: true });
                await loadEventData();
                showAlert({ type: 'success', title: `🔒 ${t('message.eventLocked')}`, message: t('message.eventLockedDesc') });
              } catch (error) {
                console.error('Error locking event:', error);
                showAlert({ type: 'error', title: t('common.error'), message: t('message.eventStateChangeError') });
              }
            }
          }
        ] });
    } else {
      showAlert({ type: 'confirm', title: `🔓 ${t('message.unlockEvent')}`, message: t('message.unlockEventDesc'), buttons: [
          { text: t('common.cancel'), style: 'cancel' },
          {
            text: t('events.unlock'),
            onPress: async () => {
              try {
                await updateEvent(eventId, { isLocked: false });
                await loadEventData();
                showAlert({ type: 'success', title: `🔓 ${t('message.eventUnlocked')}`, message: t('message.eventUnlockedDesc') });
              } catch (error) {
                console.error('Error unlocking event:', error);
                showAlert({ type: 'error', title: t('common.error'), message: t('message.eventStateChangeError') });
              }
            }
          }
        ] });
    }
  }, [event, isLocked, eventId, t, updateEvent, loadEventData, syncSettlementsToDb, planAllows]);

  const handleReactivateEvent = useCallback(async () => {
    if (!event) return;
    if (!canManageEvent) {
      showAlert({ type: 'warning', title: t('message.sharedEditorRole'), message: t('message.sharedEditorNoEventSettings') });
      return;
    }
    if (!planAllows('active')) return;

    showAlert({ type: 'warning', title: `⚠️ ${t('message.reactivateEvent')}`, message: t('message.reactivateWarningMessage'), buttons: [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('events.reactivate'),
          onPress: async () => {
            try {
              await databaseService.resetSettlementsPayments(eventId);
              await updateEvent(eventId, { status: 'active', isLocked: false });
              await databaseService.updateSettlementsEventStatus(eventId, 'active');
              await loadEventData();
              showAlert({ type: 'success', title: `✅ ${t('message.eventReactivated')}`, message: t('message.reactivatedClearedPayments') });
            } catch (error) {
              console.error('Error reactivating event:', error);
              showAlert({ type: 'error', title: t('common.error'), message: t('message.eventStateChangeError') });
            }
          }
        }
      ] });
  }, [event, eventId, t, updateEvent, loadEventData, planAllows]);

  const handleCloseEvent = useCallback(async () => {
    if (!event) return;
    if (!canManageEvent) {
      showAlert({ type: 'warning', title: t('message.sharedEditorRole'), message: t('message.sharedEditorNoEventSettings') });
      return;
    }
    if (!planAllows('closed')) return;

    const pendingCount = dbSettlements.filter((s: any) => !s.isPaid).length;

    if (pendingCount > 0) {
      // Hay liquidaciones pendientes: pedir comentario antes de cerrar
      setCloseComment(event.closingComment || '');
      setShowCloseWithPendingModal(true);
    } else {
      // Sin pendientes: flujo normal
      showAlert({ type: 'confirm', title: `📁 ${t('message.archiveEvent')}`, message: t('message.archiveEventDesc'), buttons: [
          { text: t('common.cancel'), style: 'cancel' },
          {
            text: t('events.close'),
            onPress: async () => {
              try {
                await updateEvent(eventId, { status: 'archived', isLocked: false });
                await databaseService.updateSettlementsEventStatus(eventId, 'archived');
                showAlert({ type: 'success', title: `✅ ${t('message.eventArchived')}`, message: t('message.eventArchivedDesc'), buttons: [{ text: 'OK', onPress: () => navigation.goBack() }] });
              } catch (error) {
                console.error('Error closing event:', error);
                showAlert({ type: 'error', title: t('common.error'), message: t('message.eventArchivedError') });
              }
            }
          }
        ] });
    }
  }, [event, eventId, dbSettlements, updateEvent, navigation, t, planAllows]);

  const confirmCloseWithPending = async () => {
    try {
      await updateEvent(eventId, {
        status: 'archived',
        isLocked: false,
        closingComment: closeComment.trim() || undefined
      });
      await databaseService.updateSettlementsEventStatus(eventId, 'archived');
      setShowCloseWithPendingModal(false);
      showAlert({
        type: 'success',
        title: `✅ ${t('message.eventArchived')}`,
        message: t('message.eventArchivedDesc'),
        buttons: [{ text: 'OK', onPress: () => navigation.goBack() }]
      });
    } catch (error) {
      console.error('Error closing event with pending:', error);
      showAlert({ type: 'error', title: t('common.error'), message: t('message.eventArchivedError') });
    }
  };

  /** Abre WhatsApp con el texto; si no se puede, lo deja en el portapapeles */
  const sendToWhatsApp = (body: string, label: string) => {
    if (!body) return;
    const message = `${body}\n*${t('eventDetail.shareSignature')}*\n_${t('eventDetail.shareDownload')}_\n${PLAY_STORE_URL}`;

    const encodedMessage = encodeURIComponent(message);
    const whatsappUrl = Platform.OS === 'web'
      ? `https://web.whatsapp.com/send?text=${encodedMessage}`
      : `whatsapp://send?text=${encodedMessage}`;

    if (Platform.OS === 'web') {
      Linking.openURL(whatsappUrl);
      return;
    }

    const copyInstead = (title: string) => {
      Clipboard.setString(message);
      showAlert({ type: 'warning', title, message: `${label} ${t('message.copiedToClipboard')}`, buttons: [{ text: t('ok') }] });
    };
    Linking.canOpenURL(whatsappUrl)
      .then((supported) => {
        if (supported) return Linking.openURL(whatsappUrl);
        copyInstead(t('message.whatsappNotAvailable'));
      })
      .catch((err) => {
        console.error('Error opening WhatsApp:', err);
        copyInstead(t('message.whatsappError'));
      });
  };

  const handleShareSummary = () => sendToWhatsApp(buildSummaryMessage(), t('summary.title'));
  const handleShareOrganization = () => sendToWhatsApp(buildOrganizationMessage(), t('organization.title'));
  const handleShareEvent = () => sendToWhatsApp(buildEventMessage(), t('events.title'));

  /** Diseño nuevo: las cuentas y la organización pueden ir juntas en un solo mensaje */
  const handleShareSelection = ({ account, organization }: ShareSelection) => {
    const accountMessage = account === 'summary' ? buildSummaryMessage() : account === 'detail' ? buildEventMessage() : '';
    const label = account === 'summary' ? t('summary.title') : account === 'detail' ? t('events.title') : t('organization.title');
    sendToWhatsApp([accountMessage, organization ? buildOrganizationMessage() : ''].filter(Boolean).join('\n\n'), label);
  };

  /** Un link de pago va solo en su renglón y sin formato, para que se pueda tocar */
  const paymentLine = (alias: string): string => {
    const url = paymentLink(alias);
    return url ? `💳 ${t('eventDetail.sharePayLink')}:\n${url}\n` : `💳 Alias => *${alias}*\n`;
  };

  const buildSummaryMessage = (): string => {
    if (!event) return '';

    const totalAmount = calculateTotalExpenses();
    const primaryParticipants = eventParticipants.filter((p: any) => !p.parentParticipantId);
    const participantCount = primaryParticipants.length;
    
    // Usar los settlements que se están mostrando actualmente (originales o consolidados)
    const currentSettlements = getDisplaySettlements();
    
    let message = `📊 *${t('eventDetail.shareSummaryLabel')} - ${event.name}*\n`;
    message += `━━━━━━━\n`;
    
    // Agregar advertencia si el evento está editable (activo+no bloqueado)
    if (isEditable) {
      message += `${t('eventDetail.shareWarning')}\n`;
      message += `━━━━━━━\n`;
    }
    
    message += `💰 *${t('eventDetail.shareTotalSpent')}:* ${event.currency} $${formatCurrency(totalAmount)}\n`;
    message += `👥 *${t('eventDetail.shareParticipantsLabel')}:* ${participantCount}\n`;
    message += `━━━━━━━\n`;

    // Representados: antes de las liquidaciones, formato resumido (nombre => cantidad)
    const secondaries = eventParticipants.filter((p: any) => p.parentParticipantId);
    if (secondaries.length > 0) {
      message += `👨‍👦 *${t('eventDetail.shareRepresented')}*\n`;
      primaryParticipants.forEach(primary => {
        const mySecondaries = secondaries.filter((s: any) => s.parentParticipantId === primary.id);
        if (mySecondaries.length > 0) {
          message += `  _${primary.name}_ => ${mySecondaries.length}\n`;
        }
      });
      message += `━━━━━━━\n`;
    }

    // Mostrar información de consolidación antes de las liquidaciones
    if (consolidationAssignments.length > 0 && !showOriginalView) {
      message += `👤 *${t('eventDetail.shareAssignments')}*\n`;
      consolidationAssignments.forEach(assignment => {
        message += `• ${assignment.payerName} ${t('eventDetail.sharePaysWith')} ${assignment.debtorName}\n`;
      });
      message += `━━━━━━━\n`;
    }

    message += `💸 ${t('eventDetail.shareSettlementsLabel')}\n\n`;
    if (currentSettlements.length > 0) {
      // Agrupar liquidaciones por destinatario (quien recibe el dinero)
      const settlementsByRecipient = currentSettlements.reduce((acc, settlement) => {
        const toParticipantName = settlement.toParticipantName;
        if (!acc[toParticipantName]) {
          acc[toParticipantName] = [];
        }
        acc[toParticipantName].push(settlement);
        return acc;
      }, {} as Record<string, Settlement[]>);

      // Generar mensaje agrupado por destinatario
      const recipientEntries = Object.entries(settlementsByRecipient);
      recipientEntries.forEach(([recipientName, settlementsForRecipient], index) => {
        const recipient = eventParticipants.find(p => displayName(p) === recipientName || p.name === recipientName);
        const cbuAlias = recipient?.alias_cbu || t('eventDetail.shareNoCbu');
        
        message += `_${recipientName}_\n`;
        message += paymentLine(cbuAlias);
        (settlementsForRecipient as Settlement[]).forEach((settlement: Settlement) => {
          const paymentStatus = settlement.isPaid ? ' ✅' : ' ⏳';
          const receiptIcon = settlement.receiptImage ? ' 📎' : '';
          message += `  • ${settlement.fromParticipantName}: $${formatCurrency(settlement.amount)}${paymentStatus}${receiptIcon}\n`;
        });
        if (index < recipientEntries.length - 1) {
          message += `\n`;
        }
      });
      message += `━━━━━━━\n`;
    } else {
      message += `${t('eventDetail.shareSettled')}\n`;
      message += `━━━━━━━\n`;
    }

    return message;
  };

  // Compartir la organización (tareas + participantes) por WhatsApp
  const buildOrganizationMessage = (): string => {
    if (!event) return '';

    const activities = eventActivities.map((activity) => {
      const names = (activity.assignedParticipantIds || [])
        .map((pid) => getParticipantById(pid)?.name)
        .filter(Boolean)
        .join(', ');
      const line = `👉 *${activity.title}* -> 👤 ${names || t('organization.unassigned')}`;
      return activity.description ? `${line}\n_${activity.description}_` : line;
    });

    let message = `✅ *${t('organization.shareTitle')} - ${event.name}*\n`;
    message += `━━━━━━━\n`;
    message += `📝 ${t('organization.shareActivities')}\n\n`;
    message += `${activities.join('\n\n') || t('organization.empty')}\n`;
    message += `━━━━━━━\n`;
    return message;
  };

  const buildEventMessage = (): string => {
    if (!event) return '';

    const totalAmount = calculateTotalExpenses();
    
    // Usar los settlements que se están mostrando actualmente (originales o consolidados)
    const currentSettlements = getDisplaySettlements();
    
    let message = `🎉 *${t('eventDetail.shareEventLabel')} - ${event.name}*\n`;
    message += `━━━━━━━\n`;
    
    // Agregar advertencia si el evento está editable
    if (isEditable) {
      message += `${t('eventDetail.shareWarning')}\n`;
      message += `━━━━━━━\n`;
    }
    
    message += `📅 ${new Date(event.startDate).toLocaleDateString(language)}\n`;
    message += `💵 $${formatCurrency(totalAmount)} ${event.currency}\n`;
    message += `📊 ${t('eventDetail.shareStatusLabel')} ${isClosed ? t('events.archived') : isLocked ? t('events.locked') : t('events.active')}\n`;
    message += `━━━━━━━\n`;
    const primaryParticipantsFull = eventParticipants.filter((p: any) => !p.parentParticipantId);
    message += `👥 ${t('eventDetail.shareParticipantsLabel')} (${primaryParticipantsFull.length}):\n`;
    primaryParticipantsFull.forEach((p) => {
      message += `* ${displayName(p)}\n`;
    });
    message += `━━━━━━━\n`;

    // Representados: después de participantes, formato lista con viñetas
    const secondariesFull = eventParticipants.filter((p: any) => p.parentParticipantId);
    if (secondariesFull.length > 0) {
      message += `👨‍👦 *${t('eventDetail.shareRepresented')}*\n`;
      primaryParticipantsFull.forEach(primary => {
        const mySecondariesFull = secondariesFull.filter((s: any) => s.parentParticipantId === primary.id);
        if (mySecondariesFull.length > 0) {
          message += `  _${primary.name}_:\n`;
          mySecondariesFull.forEach((s: any) => {
            message += `    * ${s.name}\n`;
          });
        }
      });
      message += `━━━━━━━\n`;
    }

    // Mostrar información de consolidación antes de las liquidaciones
    if (consolidationAssignments.length > 0 && !showOriginalView) {
      message += `👤 ${t('eventDetail.shareAssignments')}\n`;
      consolidationAssignments.forEach(assignment => {
        message += `• ${assignment.payerName} ${t('eventDetail.sharePaysWith')} ${assignment.debtorName}\n`;
      });
      message += `━━━━━━━\n`;
    }

    message += `💸 ${t('eventDetail.shareSettlementLabel')}\n\n`;
    
    if (currentSettlements.length > 0) {
      // Agrupar liquidaciones por destinatario (quien recibe el dinero)
      const settlementsByRecipient = currentSettlements.reduce((acc, settlement) => {
        const toParticipantName = settlement.toParticipantName;
        if (!acc[toParticipantName]) {
          acc[toParticipantName] = [];
        }
        acc[toParticipantName].push(settlement);
        return acc;
      }, {} as Record<string, Settlement[]>);

      // Generar mensaje agrupado por destinatario
      const recipientEntries2 = Object.entries(settlementsByRecipient);
      recipientEntries2.forEach(([recipientName, settlementsForRecipient], index) => {
        const recipient = eventParticipants.find(p => displayName(p) === recipientName || p.name === recipientName);
        const cbuAlias = recipient?.alias_cbu || t('eventDetail.shareNoCbu');
        
        message += `_${recipientName}_\n`;
        message += paymentLine(cbuAlias);
        (settlementsForRecipient as Settlement[]).forEach((settlement: Settlement) => {
          const paymentStatus = settlement.isPaid ? ' ✅' : ' ⏳';
          const receiptIcon = settlement.receiptImage ? ' 📎' : '';
          message += `  • ${settlement.fromParticipantName}: $${formatCurrency(settlement.amount)}${paymentStatus}${receiptIcon}\n`;
        });
        if (index < recipientEntries2.length - 1) {
          message += `\n`;
        }
      });
      message += `━━━━━━━\n`;
    } else {
      message += `${t('eventDetail.shareSettled')}\n`;
      message += `━━━━━━━\n`;
    }

    message += `📝 ${t('eventDetail.shareExpensesLabel')} (${eventExpenses.length}):\n\n`;
    
    if (eventExpenses.length > 0) {
      // Agrupar gastos por pagador; con varios pagadores, el gasto figura en cada uno con lo que puso
      const expensesByPayer = eventExpenses.reduce((acc, expense) => {
        const paid = expense.payers?.length
          ? expense.payers.filter(p => p.amount > 0)
          : [{ participantId: expense.payerId, amount: expense.amount }];
        paid.forEach(({ participantId, amount }) => {
          (acc[participantId] ??= []).push({ expense, amount });
        });
        return acc;
      }, {} as Record<string, { expense: (typeof eventExpenses)[number]; amount: number }[]>);

      // Generar mensaje agrupado por pagador
      Object.entries(expensesByPayer).forEach(([payerId, expenses]) => {
        const payer = eventParticipants.find(p => p.id === payerId);
        message += `${payer?.name}\n`;
        
        expenses.forEach(({ expense, amount }) => {
          // Buscar splits para verificar exclusiones
          const expenseSplits = eventSplits.filter(split => split.expenseId === expense.id);
          const includedParticipantIds = expenseSplits.map(split => split.participantId);
          const excludedParticipants = eventParticipants.filter(p => !includedParticipantIds.includes(p.id));
          
          let expenseLine = `* ${expense.description}: $${formatCurrency(amount)}`;
          
          // Agregar exclusiones si existen
          if (excludedParticipants.length > 0 && excludedParticipants.length < eventParticipants.length) {
            const excludedNames = excludedParticipants.map(p => displayName(p)).join(' - ');
            expenseLine += ` | ${t('eventDetail.shareException')} ${excludedNames}`;
          }
          
          // Agregar icono de comprobante si existe
          if (expense.receiptImage) {
            expenseLine += ' 📎';
          }
          
          message += `${expenseLine}\n`;
        });
        message += `\n`;
      });
      
      message += `💵 ${t('eventDetail.shareTotal')} $${formatCurrency(totalAmount)}\n`;
      message += `━━━━━━━\n`;
    } else {
      message += `${t('eventDetail.shareNoExpenses')}\n`;
    }

    return message;
  };

  // =====================================================
  // FUNCIONES DE CONSOLIDACIÓN
  // =====================================================

  const handleConsolidationChange = async (assignments: any[]) => {
    console.log('🔄 Nueva configuración de consolidación:', assignments);
    
    try {
      // Guardar asignaciones en la base de datos
      await databaseService.saveConsolidationAssignments(eventId, assignments);
      
      // Actualizar estado local
      setConsolidationAssignments(assignments);
      
      // Aplicar consolidaciones usando el servicio - usar dbSettlements que tienen todas las propiedades
      const settlementsToConsolidate = dbSettlements.length > 0 ? dbSettlements : settlements.map(s => ({
        ...s,
        id: generateId(),
        eventId: eventId || '',
        isPaid: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }));
      const consolidated = ConsolidationService.applyConsolidations(settlementsToConsolidate, assignments);
      setConsolidatedSettlements(consolidated);
      
      // Contar cuántos pagos fueron condonados (para mostrar al usuario)
      const totalOriginalDebts = settlements.length;
      const totalConsolidatedPayments = consolidated.length;
      const forgivenPayments = totalOriginalDebts - totalConsolidatedPayments;
      
      if (forgivenPayments > 0) {
        const totalOriginal = settlements.reduce((sum, s) => sum + s.amount, 0);
        const totalConsolidated = consolidated.reduce((sum, s) => sum + s.amount, 0);
        const forgivenAmount = totalOriginal - totalConsolidated;
        
        showAlert({ type: 'success', title: t('eventDetail.consolidationForgivenTitle'), message: t('eventDetail.consolidationForgivenMsg', {
            original: settlements.length,
            consolidated: consolidated.length,
            forgiven: forgivenPayments,
            totalOriginal: totalOriginal.toLocaleString(),
            totalFinal: totalConsolidated.toLocaleString(),
            forgivenAmount: forgivenAmount.toLocaleString()
          }), buttons: [{ text: t('eventDetail.consolidationOk') }] });
      } else {
        showAlert({ type: 'success', title: t('eventDetail.consolidationAppliedTitle'), message: t('eventDetail.consolidationAppliedMsg', {
            assignments: assignments.length,
            results: consolidated.length
          }), buttons: [{ text: t('eventDetail.consolidationOk') }] });
      }
      
      console.log('✅ Consolidación guardada exitosamente en la base de datos');
    } catch (error) {
      console.error('❌ Error guardando consolidación:', error);
      showAlert({ type: 'error', title: t('common.error'), message: t('eventDetail.consolidationError'), buttons: [{ text: t('ok') }] });
    }
    
    // Cerrar modal
    setShowConsolidationModal(false);
  };

  const getDisplaySettlements = () => {
    let baseSettlements;
    if (consolidationAssignments.length > 0 && !showOriginalView) {
      baseSettlements = consolidatedSettlements;
    } else {
      baseSettlements = settlements;
    }

    console.log('🔍 getDisplaySettlements debug:', {
      baseSettlements: baseSettlements.length,
      dbSettlements: dbSettlements.length,
      showingConsolidated: consolidationAssignments.length > 0 && !showOriginalView,
      eventStatus: event?.status,
      hasConsolidations: consolidationAssignments.length > 0
    });

    // Si el evento está completado Y NO hay consolidaciones, mostrar todos los settlements de la DB
    if (event?.status === 'completed' && consolidationAssignments.length === 0) {
      console.log('🏁 Evento completado sin consolidaciones - mostrando todos los settlements de DB');
      return dbSettlements.map(dbSettlement => ({
        ...dbSettlement,
        fromParticipantName: dbSettlement.fromParticipantName || 'Unknown',
        toParticipantName: dbSettlement.toParticipantName || 'Unknown'
      }));
    }

    // Si el evento está completado Y HAY consolidaciones, mostrar según la vista activa
    if (event?.status === 'completed' && consolidationAssignments.length > 0) {
      if (showOriginalView) {
        // Vista original: mostrar todos los settlements originales de DB
        console.log('🏁 Evento completado con consolidaciones - mostrando vista original de DB');
        return dbSettlements.map(dbSettlement => ({
          ...dbSettlement,
          fromParticipantName: dbSettlement.fromParticipantName || 'Unknown',
          toParticipantName: dbSettlement.toParticipantName || 'Unknown'
        }));
      } else {
        // Vista consolidada: usar baseSettlements (consolidadas) con estado de pago de DB
        console.log('🏁 Evento completado con consolidaciones - mostrando vista consolidada');
      }
    }

    // Para todos los demás casos (evento activo o completado con consolidaciones en vista consolidada)
    const result = baseSettlements.map(settlement => {
      // Para consolidaciones, verificar el estado de pago basado en originalSettlements
      if (settlement.isConsolidated && settlement.originalSettlements) {
        console.log(`🔀 Procesando consolidación: ${settlement.fromParticipantName} → ${settlement.toParticipantName}`);
        
        // Verificar si TODOS los settlements originales están pagados
        let allOriginalsPaid = true;
        let anyOriginalPaid = false;
        
        for (const originalSettlement of settlement.originalSettlements) {
          const dbSettlement = dbSettlements.find(db => 
            db.fromParticipantId === originalSettlement.fromParticipantId && 
            db.toParticipantId === originalSettlement.toParticipantId &&
            Math.abs(db.amount - originalSettlement.amount) < 0.01
          );
          
          if (dbSettlement) {
            if (dbSettlement.isPaid) {
              anyOriginalPaid = true;
            } else {
              allOriginalsPaid = false;
            }
          } else {
            allOriginalsPaid = false;
          }
        }
        
        console.log(`💾 Consolidación ${settlement.fromParticipantName} → ${settlement.toParticipantName}: allPaid=${allOriginalsPaid}, anyPaid=${anyOriginalPaid}`);
        
        return {
          ...settlement,
          isPaid: allOriginalsPaid, // Solo marcada como pagada si TODOS los originales están pagados
          id: settlement.id // Usar el ID original de la consolidación (consolidated_xxx)
        };
      }
      
      // Para settlements normales, buscar en DB
      const dbSettlement = dbSettlements.find(db => 
        db.fromParticipantId === settlement.fromParticipantId && 
        db.toParticipantId === settlement.toParticipantId
      );
      
      // Si existe en DB, usar la información de pago de DB pero mantener datos del settlement
      if (dbSettlement) {
        console.log(`💾 Settlement encontrado en DB: ${settlement.fromParticipantName} → ${settlement.toParticipantName}, isPaid: ${dbSettlement.isPaid}`);
        return {
          ...settlement,
          isPaid: dbSettlement.isPaid,
          receiptImage: dbSettlement.receiptImage,
          paidAt: dbSettlement.paidAt,
          id: dbSettlement.id
        };
      }
      
      // Si no existe en DB, es un settlement sin estado de pago
      console.log(`⚠️ Settlement NO encontrado en DB: ${settlement.fromParticipantName} → ${settlement.toParticipantName}`);
      return {
        ...settlement,
        isPaid: false,
        id: settlement.id || `calc_${settlement.fromParticipantId}_${settlement.toParticipantId}`
      };
    });

    console.log('🔍 getDisplaySettlements resultado:', result.map(s => `${s.fromParticipantName} → ${s.toParticipantName}: isPaid=${s.isPaid}, id=${s.id}`));
    
    return result;
  };

  const handleToggleView = () => {
    setShowOriginalView(!showOriginalView);
  };

  const handleClearConsolidations = () => {
    showAlert({ type: 'destructive', title: t('message.clearConsolidationsTitle'), message: t('message.clearConsolidationsMessage'), buttons: [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('message.clear'),
          style: 'destructive',
          onPress: async () => {
            try {
              // Limpiar de la base de datos
              await databaseService.clearConsolidationAssignments(eventId);
              
              // Limpiar estado local
              setConsolidationAssignments([]);
              setConsolidatedSettlements([]);
              setShowOriginalView(false);
              
              showAlert({ type: 'success', title: t('message.consolidationsClearedTitle'), message: t('message.consolidationsClearedMessage') });
              
              console.log('✅ Consolidaciones eliminadas de la base de datos');
            } catch (error) {
              console.error('❌ Error limpiando consolidaciones:', error);
              showAlert({ type: 'error', title: t('common.error'), message: t('message.consolidationsClearError') });
            }
          }
        }
      ] });
  };

  // =====================================================

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const handleAddExpenseOld = () => {
    // Deprecated: usar handleAddExpense() en su lugar
  };

  const handleAddParticipant = async (input: Participant | Participant[]) => {
    const list = Array.isArray(input) ? input : [input];
    if (list.length > 1) showAlert({ type: 'warning', isLoading: true, title: t('common.processing') });

    try {
      for (const participant of list) {
        const existingParticipant = participants.find(p => p.id === participant.id);
        if (existingParticipant || participant.participantType === 'friend') {
          await addExistingParticipantToEvent(eventId, participant);
        } else {
          await addParticipantToEvent(eventId, participant);
        }
      }

      await loadEventData();

      if (list.length === 1) {
        showAlert({ type: 'success', title: `✅ ${t('message.participantAdded')}`, message: `${list[0].name} ${t('message.participantAddedDesc')}` });
      } else {
        dismissAlert();
        showAlert({ type: 'success', title: `✅ ${t('message.participantAdded')}`, message: t('addParticipant.alert.participantsAddedMessage', {
            count: list.length,
            plural: list.length !== 1 ? 's' : ''
          }) });
      }
    } catch (error: any) {
      console.error('Error adding participant(s):', error);
      if (list.length > 1) dismissAlert();
      showAlert({ type: 'error', title: t('error'), message: error.message || t('message.participantAddedError') });
    }
  };

  const calculateTotalExpenses = () => {
    return eventStats.totalExpenses || 0;
  };

  const calculatePerPersonAmount = () => {
    return eventStats.averagePerPerson || 0;
  };

  const renderTabBar = () => {
    const TABS = [
      { key: 'resumen',       title: t('summary.title'),      icon: 'chart-pie'         as const, color: '#4CAF50' },
      { key: 'participantes', title: t('participants.title'), icon: 'account-group'     as const, color: '#2196F3' },
      { key: 'gastos',        title: t('expenses.title'),     icon: 'cash'              as const, color: '#FF9800' },
      { key: 'organizacion',  title: t('organization.title'), icon: 'clipboard-list-outline' as const, color: '#FF6F00' },
    ];
    if (isModern) return <ModernTabBar tabs={TABS} active={activeTab} onSelect={setActiveTab} />;
    return (
      <View style={styles.tabBar}>
        {TABS.map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              style={[styles.tabItem, isActive && { borderBottomWidth: 3, borderBottomColor: tab.color }]}
              onPress={() => setActiveTab(tab.key)}
            >
              <MaterialCommunityIcons
                name={tab.icon}
                size={20}
                color={isActive ? tab.color : theme.colors.onSurfaceVariant}
              />
              <Text
                style={[styles.tabText, isActive && { color: tab.color, fontWeight: '600' }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
              >
                {tab.title}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    );
  };

  // Filtrar y ordenar gastos
  const getFilteredAndSortedExpenses = () => {
    let filtered = [...eventExpenses];

    // Búsqueda por descripción
    if (searchQuery.trim()) {
      filtered = filtered.filter(expense =>
        expense.description.toLowerCase().includes(searchQuery.toLowerCase())
      );
    }

    // Filtro por categoría
    if (filterCategory !== 'todos') {
      filtered = filtered.filter(expense => expense.category === filterCategory);
    }

    // Filtro por pagador
    if (filterPayer !== 'todos') {
      filtered = filtered.filter(expense => expense.payerId === filterPayer);
    }

    // Ordenamiento
    filtered.sort((a, b) => {
      switch (sortBy) {
        case 'amount':
          return b.amount - a.amount;
        case 'description':
          return a.description.localeCompare(b.description);
        case 'date':
        default:
          return new Date(b.date).getTime() - new Date(a.date).getTime();
      }
    });

    return filtered;
  };

  const getFilteredAndSortedSettlements = () => {
    let filtered = [...dbSettlements];

    // Filtrar por búsqueda
    if (settlementsSearchQuery.trim()) {
      const query = settlementsSearchQuery.toLowerCase();
      filtered = filtered.filter(settlement =>
        settlement.fromParticipantName.toLowerCase().includes(query) ||
        settlement.toParticipantName.toLowerCase().includes(query)
      );
    }

    // Ordenamiento: Estado > Deudor > Monto > Acreedor
    // Los pagados van al final
    filtered.sort((a, b) => {
      // 1. Por estado: no pagados primero, pagados al final
      const aIsPaid = a.isPaid || false;
      const bIsPaid = b.isPaid || false;
      if (aIsPaid !== bIsPaid) {
        return aIsPaid ? 1 : -1; // no pagados primero
      }

      // 2. Por deudor (fromParticipantName)
      const deudorComparison = a.fromParticipantName.localeCompare(b.fromParticipantName);
      if (deudorComparison !== 0) {
        return deudorComparison;
      }

      // 3. Por monto (descendente - mayor a menor)
      const montoComparison = b.amount - a.amount;
      if (montoComparison !== 0) {
        return montoComparison;
      }

      // 4. Por acreedor (toParticipantName)
      return a.toParticipantName.localeCompare(b.toParticipantName);
    });

    return filtered;
  };

  const openExpenseDetail = (expense: Expense) => {
    const splits = eventSplits.filter(split => split.expenseId === expense.id);
    const included = new Set(splits.map(split => split.participantId));
    setSelectedExpenseForDetail({ expense, splits, excludedParticipants: eventParticipants.filter(p => !included.has(p.id)) });
    setShowExpenseDetailModal(true);
  };

  const addExpensesFromActivities = async (selection: ActivitySelection[]) => {
    setIsAddingFromActivities(true);
    try {
      for (const { activity, payerIds } of selection) {
        const { expense, splits } = expenseFromActivity(activity, payerIds, eventParticipants, eventId, event?.currency || 'ARS');
        await addExpense(expense, splits);
      }
      setShowActivityExpenses(false);
    } catch (error) {
      console.error('Error adding expenses from activities:', error);
      setShowActivityExpenses(false);
      showAlert({ type: 'error', title: t('common.error'), message: ms.fromOrganizationError });
    } finally {
      await loadEventData();
      setIsAddingFromActivities(false);
    }
  };

  const renderModernExpenses = () => {
    const filteredExpenses = getFilteredAndSortedExpenses();
    return (
      <ModernExpensesView
        strings={ms}
        barRef={edExpenseBarRef}
        listRef={edExpensesRef}
        expenses={filteredExpenses}
        total={eventExpenses.length}
        currency={event?.currency || 'ARS'}
        editable={isEditable}
        hasParticipants={eventParticipants.length > 0}
        nameOf={(id) => { const found = eventParticipants.find(p => p.id === id); return found ? displayName(found) : undefined; }}
        iconOf={(expense) => expenseIcon(expense, eventActivities)}
        splitOf={(id) => {
          const included = new Set(eventSplits.filter(split => split.expenseId === id).map(split => split.participantId));
          return {
            count: included.size,
            excluded: eventParticipants.filter(p => !included.has(p.id)).map(p => displayName(p)).sort((a, b) => a.localeCompare(b)),
          };
        }}
        search={searchQuery}
        onSearch={setSearchQuery}
        selectMode={isExpenseSelectMode}
        selectedIds={selectedExpenseIds}
        onStartSelect={(id) => { setIsExpenseSelectMode(true); setSelectedExpenseIds(new Set([id])); }}
        onCancelSelect={() => { setIsExpenseSelectMode(false); setSelectedExpenseIds(new Set()); }}
        onToggleSelect={(id) => {
          const next = new Set(selectedExpenseIds);
          if (next.has(id)) next.delete(id);
          else next.add(id);
          setSelectedExpenseIds(next);
        }}
        onToggleAll={() => {
          const all = filteredExpenses.every(e => selectedExpenseIds.has(e.id));
          setSelectedExpenseIds(all ? new Set() : new Set(filteredExpenses.map(e => e.id)));
        }}
        onDeleteSelected={handleRemoveSelectedExpenses}
        onAdd={handleAddExpense}
        onFromOrganization={eventActivities.length > 0 ? () => setShowActivityExpenses(true) : undefined}
        onGoToParticipants={() => setActiveTab('participantes')}
        onDetail={openExpenseDetail}
        onReceipt={(uri) => { setSelectedImage(uri); setShowImageModal(true); }}
        onEdit={handleEditExpense}
        onDelete={handleDeleteExpense}
      />
    );
  };

  const renderGastosTab = () => {
    if (isModern) return renderModernExpenses();
    const filteredExpenses = getFilteredAndSortedExpenses();
    const allExpensesSelected = filteredExpenses.length > 0 && filteredExpenses.every(e => selectedExpenseIds.has(e.id));
    
    return (
      <View style={styles.tabContent}>
        {/* ══ Sección 1: Buscador + Encabezado ══ */}
        <View ref={edExpenseFiltersRef} collapsable={false} style={{ marginHorizontal: 16, marginTop: 12 }}>
          <Card style={{ borderTopWidth: 4, borderTopColor: '#FF9800', overflow: 'hidden', marginBottom: 8 }}>
            <SearchBar
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder={t('expenses.search')}
              showClearButton={true}
              onClear={() => setSearchQuery('')}
            />
            <View style={{ height: 1, backgroundColor: theme.colors.outline + '25', marginTop: 8, marginBottom: 10 }} />
            {/* Fila título + botones */}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              {isExpenseSelectMode ? (
                <>
                  <TouchableOpacity
                    style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}
                    onPress={() => {
                      if (allExpensesSelected) {
                        setSelectedExpenseIds(new Set());
                      } else {
                        setSelectedExpenseIds(new Set(filteredExpenses.map(e => e.id)));
                      }
                    }}
                    activeOpacity={0.7}
                  >
                    <MaterialCommunityIcons
                      name={allExpensesSelected ? 'checkbox-marked-circle' : selectedExpenseIds.size > 0 ? 'minus-circle-outline' : 'checkbox-blank-circle-outline'}
                      size={22}
                      color={theme.colors.primary}
                      style={{ marginRight: 8 }}
                    />
                    <Text style={[styles.sectionTitle, { marginBottom: 0 }]}>
                      {selectedExpenseIds.size > 0
                        ? t('expenses.selectedCount', { count: selectedExpenseIds.size, plural: selectedExpenseIds.size !== 1 ? 's' : '' })
                        : t('expenses.selectAll')}
                    </Text>
                  </TouchableOpacity>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    {selectedExpenseIds.size > 0 && (
                      <TouchableOpacity
                        style={{ backgroundColor: theme.colors.error, width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' }}
                        onPress={handleRemoveSelectedExpenses}
                      >
                        <MaterialCommunityIcons name="delete-outline" size={20} color="#fff" />
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity
                      style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.outline + '25' }}
                      onPress={() => { setIsExpenseSelectMode(false); setSelectedExpenseIds(new Set()); }}
                    >
                      <MaterialCommunityIcons name="close" size={20} color={theme.colors.onSurface} />
                    </TouchableOpacity>
                  </View>
                </>
              ) : (
                <>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                    <MaterialCommunityIcons name="cash" size={18} color="#FF9800" />
                    <Text style={[styles.sectionTitle, { marginBottom: 0 }]}>
                      {t('expenses.title')} ({filteredExpenses.length}{filteredExpenses.length !== eventExpenses.length ? ` de ${eventExpenses.length}` : ''})
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {isEditable && (
                      <TouchableOpacity
                        style={[
                          { backgroundColor: theme.colors.primary, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, flexDirection: 'row', alignItems: 'center' },
                          eventParticipants.length === 0 && { opacity: 0.4 }
                        ]}
                        onPress={eventParticipants.length === 0 ? undefined : handleAddExpense}
                        activeOpacity={eventParticipants.length === 0 ? 1 : 0.7}
                      >
                        <MaterialCommunityIcons name="plus" size={16} color={theme.colors.onPrimary} style={{ marginRight: 6 }} />
                        <Text style={{ color: theme.colors.onPrimary, fontWeight: '600', fontSize: 14 }}>{t('add')}</Text>
                      </TouchableOpacity>
                    )}
                    {isEditable && eventExpenses.length > 0 && (
                      <TouchableOpacity
                        style={{ backgroundColor: theme.colors.error + '15', paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8 }}
                        onPress={() => { setIsExpenseSelectMode(true); setSelectedExpenseIds(new Set()); }}
                      >
                        <MaterialCommunityIcons name="trash-can-outline" size={18} color={theme.colors.error} />
                      </TouchableOpacity>
                    )}
                  </View>
                </>
              )}
            </View>
          </Card>
        </View>

        {/* ══ Sección 2: Lista de Gastos ══ */}
        <View ref={edExpensesRef} collapsable={false} style={{ flex: 1 }}>
        <ScrollView style={{ flex: 1 }}>
          <Card style={{ marginHorizontal: 16, marginTop: 0, marginBottom: 16, borderTopWidth: 4, borderTopColor: '#FF9800', overflow: 'hidden' }}>
            {filteredExpenses.length === 0 && eventExpenses.length === 0 ? (
              <View style={styles.emptyState}>
                <MaterialCommunityIcons name="receipt" size={48} color={theme.colors.onSurfaceVariant} />
                <Text style={styles.emptyText}>{t('expenses.noExpenses')}</Text>
                {eventParticipants.length === 0 ? (
                  <TouchableOpacity onPress={() => setActiveTab('participantes')} activeOpacity={0.7}>
                    <Text style={[styles.emptySubtext, { color: theme.colors.primary, textDecorationLine: 'underline', marginTop: 4 }]}>
                      {t('expenses.noParticipantsForExpenses')}
                    </Text>
                  </TouchableOpacity>
                ) : (
                  <Text style={styles.emptySubtext}>{t('expenses.noExpensesDesc')}</Text>
                )}
              </View>
            ) : filteredExpenses.length === 0 ? (
              <View style={styles.emptyState}>
                <MaterialCommunityIcons name="filter-remove" size={48} color={theme.colors.onSurfaceVariant} />
                <Text style={styles.emptyText}>{t('expenses.noResults')}</Text>
                <Text style={styles.emptySubtext}>{t('expenses.noResultsDesc')}</Text>
              </View>
            ) : (
          <FlatList
            data={filteredExpenses}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => {
              const expenseSplits = eventSplits.filter(split => split.expenseId === item.id);
              const includedParticipantIds = expenseSplits.map(split => split.participantId);
              const excludedParticipants = eventParticipants.filter(p => !includedParticipantIds.includes(p.id));
              const isSelected = selectedExpenseIds.has(item.id);
              
              return (
                <TouchableOpacity
                  style={[
                    styles.expenseItem,
                    isExpenseSelectMode && isSelected && { backgroundColor: theme.colors.primary + '18' }
                  ]}
                  onPress={() => {
                    if (isExpenseSelectMode) {
                      const next = new Set(selectedExpenseIds);
                      if (next.has(item.id)) next.delete(item.id);
                      else next.add(item.id);
                      setSelectedExpenseIds(next);
                    } else {
                      setSelectedExpenseForDetail({ 
                        expense: item, 
                        splits: expenseSplits, 
                        excludedParticipants 
                      });
                      setShowExpenseDetailModal(true);
                    }
                  }}
                  activeOpacity={0.7}
                >
                  {/* Checkbox en modo selección */}
                  {isExpenseSelectMode && (
                    <View style={{ marginRight: 10, justifyContent: 'center' }}>
                      <MaterialCommunityIcons
                        name={isSelected ? 'checkbox-marked-circle' : 'checkbox-blank-circle-outline'}
                        size={24}
                        color={isSelected ? theme.colors.primary : theme.colors.onSurfaceVariant}
                      />
                    </View>
                  )}

                  {/* Primera fila: Descripción | Monto + Icono */}
                  <View style={[styles.expenseFirstRow, { flex: 1 }]}>
                    <Text style={styles.expenseDescription}>{item.description}</Text>
                    <View style={styles.expenseRightSection}>
                      <Text style={styles.expenseAmount}>
                        ${item.amount.toFixed(2)} {event?.currency || 'ARS'}
                      </Text>
                      {/* Icono de comprobante — oculto en modo selección */}
                      {item.receiptImage && !isExpenseSelectMode && (
                        <TouchableOpacity
                          style={styles.receiptIconButton}
                          onPress={(e) => {
                            e.stopPropagation();
                            setSelectedImage(item.receiptImage!);
                            setShowImageModal(true);
                          }}
                        >
                          <MaterialCommunityIcons 
                            name="camera" 
                            size={20} 
                            color={theme.colors.primary} 
                          />
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                  
                  {/* Segunda fila: Pagador | Fecha */}
                  {item.payers && item.payers.length > 1 ? (
                    <View>
                      {/* Fila resumen: "👥 X pagadores" + chevron + fecha */}
                      <View style={styles.expenseSecondRow}>
                        <TouchableOpacity
                          style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}
                          onPress={(e) => {
                            e.stopPropagation();
                            const next = new Set(expandedPayerLists);
                            if (next.has(item.id)) next.delete(item.id);
                            else next.add(item.id);
                            setExpandedPayerLists(next);
                          }}
                          activeOpacity={0.7}
                        >
                          <Text style={styles.expensePaidBy}>
                            {t('expenses.paidBy')}: {item.payers.length} {item.payers.length === 1 ? t('expenses.paidByPerson') : t('expenses.paidByPersons')}
                          </Text>
                          <MaterialCommunityIcons
                            name={expandedPayerLists.has(item.id) ? 'chevron-up' : 'chevron-down'}
                            size={16}
                            color={theme.colors.onSurfaceVariant}
                            style={{ marginLeft: 2 }}
                          />
                        </TouchableOpacity>
                        <Text style={styles.expenseDate}>
                          {new Date(item.date).toLocaleDateString()}
                        </Text>
                      </View>
                      {/* Lista expandida de pagadores con montos */}
                      {expandedPayerLists.has(item.id) && (
                        <View style={{ marginTop: 6, paddingTop: 6, borderTopWidth: 1, borderTopColor: theme.colors.outline + '40' }}>
                          {item.payers.map((payer) => (
                            <View
                              key={payer.participantId}
                              style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 2 }}
                            >
                              <Text style={[styles.expensePaidBy, { fontSize: 12, color: theme.colors.onSurfaceVariant }]}>
                                • {eventParticipants.find(p => p.id === payer.participantId)?.name || payer.participantName || '?'}
                              </Text>
                              <Text style={[styles.expensePaidBy, { fontSize: 12, fontWeight: '600', color: theme.colors.onSurface }]}>
                                ${payer.amount.toFixed(2)}
                              </Text>
                            </View>
                          ))}
                        </View>
                      )}
                    </View>
                  ) : (
                    <View style={styles.expenseSecondRow}>
                      <Text style={styles.expensePaidBy}>
                        {t('expenses.paidBy')}: {eventParticipants.find(p => p.id === item.payerId)?.name || 'Usuario Demo'}
                      </Text>
                      <Text style={styles.expenseDate}>
                        {new Date(item.date).toLocaleDateString()}
                      </Text>
                    </View>
                  )}
                  
                  {/* Tercera fila: División | Acciones (ocultas en modo selección) */}
                  <View style={styles.expenseThirdRow}>
                    <Text style={styles.expenseDivisionSummary}>
                      {t('expenses.division')} ({expenseSplits.length} part | {excludedParticipants.length} exc)
                    </Text>
                    
                    {/* Acciones a la derecha — solo en modo normal */}
                    {isEditable && !isExpenseSelectMode && (
                      <View style={styles.expenseActions}>
                        <TouchableOpacity 
                          style={styles.actionButton}
                          onPress={(e) => {
                            e.stopPropagation();
                            handleEditExpense(item);
                          }}
                        >
                          <MaterialCommunityIcons name="pencil" size={16} color={theme.colors.onSurfaceVariant} />
                          <Text style={styles.actionText}>{t('expenses.edit')}</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                </TouchableOpacity>
              );
            }}
            scrollEnabled={false}
          />
            )}
          </Card>
        </ScrollView>
        </View>
      </View>
    );
  };

  const getBalanceCalculator = () => {
    // Mapa de condonaciones para ajustar balances de participantes
    const assignmentMap: { [debtorId: string]: string } = {};
    consolidationAssignments.forEach((a: any) => {
      assignmentMap[a.debtorId] = a.payerId;
    });

    // Función que calcula el balance de un participante (primario o secundario)
    const calcBalance = (participant: Participant) => {
      const totalPaid = eventExpenses.reduce((sum, e) => {
        if (e.payers && e.payers.length > 0) {
          const mp = e.payers.find((p: any) => p.participantId === participant.id);
          return sum + (mp ? mp.amount : 0);
        }
        return e.payerId === participant.id ? sum + e.amount : sum;
      }, 0);
      const totalOwed = eventSplits
        .filter(s => s.participantId === participant.id)
        .reduce((sum, s) => sum + s.amount, 0);
      const paidByParticipant = dbSettlements
        .filter((s: any) => s.fromParticipantId === participant.id && s.isPaid)
        .reduce((sum: number, s: any) => sum + s.amount, 0);
      const receivedByParticipant = dbSettlements
        .filter((s: any) => s.toParticipantId === participant.id && s.isPaid)
        .reduce((sum: number, s: any) => sum + s.amount, 0);
      const forgivenAmount = dbSettlements
        .filter((s: any) => {
          if (s.isPaid) return false;
          const actualPayer = assignmentMap[s.fromParticipantId] || s.fromParticipantId;
          return s.fromParticipantId === participant.id && actualPayer === s.toParticipantId;
        })
        .reduce((sum: number, s: any) => sum + s.amount, 0);
      const absorbedByThirdParty = dbSettlements
        .filter((s: any) => {
          if (s.isPaid) return false;
          if (s.fromParticipantId !== participant.id) return false;
          const actualPayer = assignmentMap[s.fromParticipantId];
          return actualPayer !== undefined && actualPayer !== s.toParticipantId;
        })
        .reduce((sum: number, s: any) => sum + s.amount, 0);
      const forgivenToOthers = dbSettlements
        .filter((s: any) => {
          if (s.isPaid) return false;
          const actualPayer = assignmentMap[s.fromParticipantId];
          return s.toParticipantId === participant.id &&
                 actualPayer === participant.id &&
                 s.fromParticipantId !== participant.id;
        })
        .reduce((sum: number, s: any) => sum + s.amount, 0);
      const absorbedFromOthers = dbSettlements
        .filter((s: any) => {
          if (s.isPaid) return false;
          const actualPayer = assignmentMap[s.fromParticipantId];
          return actualPayer === participant.id &&
                 s.fromParticipantId !== participant.id &&
                 s.toParticipantId !== participant.id;
        })
        .reduce((sum: number, s: any) => sum + s.amount, 0);
      return (totalPaid - totalOwed)
        + paidByParticipant
        - receivedByParticipant
        + forgivenAmount
        + absorbedByThirdParty
        - forgivenToOthers
        - absorbedFromOthers;
    };

    return { assignmentMap, calcBalance };
  };

  /** Agrega un dependiente con el próximo número libre (evita choques si se borró uno intermedio) */
  const addNextSecondary = (participant: Participant) => {
    const existingNames = new Set(
      eventParticipants
        .filter(p => p.parentParticipantId === participant.id)
        .map(p => p.name.toLowerCase())
    );
    let n = 1;
    while (existingNames.has(`${participant.name.toLowerCase()} - nro ${n}`)) {
      n++;
    }
    handleAddSecondaryParticipant(participant, `${participant.name} - Nro ${n}`);
  };

  /** Números de cada titular para el diseño nuevo */
  const getParticipantRows = (): ParticipantRow[] => {
    const { assignmentMap, calcBalance } = getBalanceCalculator();
    return eventParticipants
      .filter(p => !p.parentParticipantId && (p.participantType === 'friend' || (p.participantType === 'temporary' && p.isActive)))
      .map(participant => {
        const dependents = eventParticipants
          .filter(p => p.parentParticipantId === participant.id)
          .map(p => ({
            participant: p,
            owed: eventSplits.filter(split => split.participantId === p.id).reduce((sum, split) => sum + split.amount, 0),
            balance: calcBalance(p),
          }));
        const ownBalance = calcBalance(participant);
        const paid = eventExpenses.reduce((sum, e) => {
          if (e.payers && e.payers.length > 0) {
            const mp = e.payers.find((p: any) => p.participantId === participant.id);
            return sum + (mp ? mp.amount : 0);
          }
          return e.payerId === participant.id ? sum + e.amount : sum;
        }, 0);
        const owed = eventSplits.filter(split => split.participantId === participant.id).reduce((sum, split) => sum + split.amount, 0);
        // Pagos de deudas marcados, sin contar los que quedan dentro del mismo grupo
        const group = new Set([participant.id, ...dependents.map(d => d.participant.id)]);
        const settled = dbSettlements.filter((x: any) => x.isPaid && group.has(x.fromParticipantId) !== group.has(x.toParticipantId));
        const returned = settled.filter((x: any) => group.has(x.fromParticipantId)).reduce((sum: number, x: any) => sum + x.amount, 0);
        const collected = settled.filter((x: any) => group.has(x.toParticipantId)).reduce((sum: number, x: any) => sum + x.amount, 0);
        const pending = dbSettlements.filter((x: any) => !x.isPaid && x.fromParticipantId === participant.id);
        const forgiven = pending
          .filter((x: any) => (assignmentMap[x.fromParticipantId] || x.fromParticipantId) === x.toParticipantId)
          .reduce((sum: number, x: any) => sum + x.amount, 0);
        const absorbed = pending
          .filter((x: any) => assignmentMap[x.fromParticipantId] !== undefined && assignmentMap[x.fromParticipantId] !== x.toParticipantId)
          .reduce((sum: number, x: any) => sum + x.amount, 0);
        return {
          participant,
          paid,
          owed,
          returned,
          collected,
          effectiveOwed: Math.max(0, owed - forgiven - absorbed),
          forgiven,
          consolidated: assignmentMap[participant.id] !== undefined,
          balance: ownBalance + dependents.reduce((sum, d) => sum + d.balance, 0),
          ownBalance,
          dependents,
        };
      });
  };

  const renderModernParticipants = () => {
    const allRows = getParticipantRows();
    const query = participantSearchQuery.trim().toLowerCase();
    const rows = allRows.filter(({ participant: p, dependents }) => !query
      || [p.name, p.nickname, p.email, p.alias_cbu, ...dependents.map(d => d.participant.name)].some(value => value?.toLowerCase().includes(query)));
    const selectable = rows.filter(row => row.paid <= 0).map(row => row.participant.id);

    return (
      <ModernParticipantsView
        strings={ms}
        barRef={edParticipantActionsRef}
        listRef={edParticipantsRef}
        rows={rows}
        total={allRows.length}
        manageable={canManageParticipants}
        search={participantSearchQuery}
        onSearch={setParticipantSearchQuery}
        selectMode={isParticipantSelectMode}
        selectedIds={selectedParticipantIds}
        onStartSelect={(id) => { setIsParticipantSelectMode(true); setSelectedParticipantIds(new Set(id ? [id] : [])); }}
        onCancelSelect={() => { setIsParticipantSelectMode(false); setSelectedParticipantIds(new Set()); }}
        onToggleSelect={(id) => {
          const next = new Set(selectedParticipantIds);
          if (next.has(id)) next.delete(id);
          else next.add(id);
          setSelectedParticipantIds(next);
        }}
        onToggleAll={() => {
          const all = selectable.every(id => selectedParticipantIds.has(id));
          setSelectedParticipantIds(all ? new Set() : new Set(selectable));
        }}
        onDeleteSelected={handleRemoveSelectedParticipants}
        onCannotDelete={(p) => showAlert({ type: 'error', title: t('common.error'), message: t('participants.cannotDeleteHasExpenses', { name: displayName(p) }) })}
        onAdd={() => setShowAddParticipantModal(true)}
        onInfo={(row) => { setSelectedParticipantForInfo(row.participant); setParticipantInfoModalVisible(true); }}
        onEdit={handleEditParticipant}
        onDelete={handleRemoveParticipant}
        onAddDependent={addNextSecondary}
        onRenameDependent={(p) => { setEditingSecondaryId(p.id); setEditingSecondaryName(p.name); }}
        onDeleteDependent={handleRemoveSecondaryParticipant}
      />
    );
  };

  const renderParticipantesTab = () => {
    if (isModern) return renderModernParticipants();
    // Separar primarios y secundarios
    const primaryParticipants = eventParticipants.filter(p =>
      !p.parentParticipantId &&
      (p.participantType === 'friend' || (p.participantType === 'temporary' && p.isActive))
    );
    const secondaryParticipants = eventParticipants.filter(p => !!p.parentParticipantId);

    // Filtrar primarios por búsqueda
    let visiblePrimaries = primaryParticipants;
    if (participantSearchQuery.trim()) {
      const q = participantSearchQuery.toLowerCase();
      visiblePrimaries = primaryParticipants.filter(p =>
        matchesPerson(p, q) ||
        (p.email && p.email.toLowerCase().includes(q)) ||
        (p.alias_cbu && p.alias_cbu.toLowerCase().includes(q))
      );
    }

    const { assignmentMap, calcBalance } = getBalanceCalculator();

    // Participantes que pueden ser eliminados (sin gastos pagados)
    const selectableParticipantIds = visiblePrimaries
      .filter(p => !eventExpenses.some(e => {
        if (e.payers && e.payers.length > 0) {
          return e.payers.some((pp: any) => pp.participantId === p.id && pp.amount > 0);
        }
        return e.payerId === p.id;
      }))
      .map(p => p.id);
    const allParticipantsSelected = selectableParticipantIds.length > 0
      && selectableParticipantIds.every(id => selectedParticipantIds.has(id));

    return (
      <View style={styles.tabContent}>
        {/* ══ Sección 1: Buscador + Encabezado ══ */}
        <View ref={edParticipantActionsRef} collapsable={false} style={{ marginHorizontal: 16, marginTop: 12 }}>
          <Card style={{ borderTopWidth: 4, borderTopColor: '#2196F3', overflow: 'hidden', marginBottom: 8 }}>
            <SearchBar
              value={participantSearchQuery}
              onChangeText={setParticipantSearchQuery}
              placeholder={t('participants.search')}
              showClearButton={true}
              onClear={() => setParticipantSearchQuery('')}
            />
            <View style={{ height: 1, backgroundColor: theme.colors.outline + '25', marginTop: 8, marginBottom: 10 }} />
            {/* Fila título + botones */}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              {isParticipantSelectMode ? (
                <>
                  <TouchableOpacity
                    style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}
                    onPress={() => {
                      if (allParticipantsSelected) {
                        setSelectedParticipantIds(new Set());
                      } else {
                        setSelectedParticipantIds(new Set(selectableParticipantIds));
                      }
                    }}
                    activeOpacity={selectableParticipantIds.length > 0 ? 0.7 : 1}
                  >
                    <MaterialCommunityIcons
                      name={allParticipantsSelected ? 'checkbox-marked-circle' : selectedParticipantIds.size > 0 ? 'minus-circle-outline' : 'checkbox-blank-circle-outline'}
                      size={22}
                      color={selectableParticipantIds.length > 0 ? theme.colors.primary : theme.colors.onSurfaceVariant}
                      style={{ marginRight: 8 }}
                    />
                    <Text style={[styles.sectionTitle, { marginBottom: 0 }]}>
                      {selectedParticipantIds.size > 0
                        ? t('participants.selectedCount', { count: selectedParticipantIds.size, plural: selectedParticipantIds.size !== 1 ? 's' : '' })
                        : t('participants.selectAll')}
                    </Text>
                  </TouchableOpacity>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    {selectedParticipantIds.size > 0 && (
                      <TouchableOpacity
                        style={{ backgroundColor: theme.colors.error, width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' }}
                        onPress={handleRemoveSelectedParticipants}
                      >
                        <MaterialCommunityIcons name="delete-outline" size={20} color="#fff" />
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity
                      style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.outline + '25' }}
                      onPress={() => { setIsParticipantSelectMode(false); setSelectedParticipantIds(new Set()); }}
                    >
                      <MaterialCommunityIcons name="close" size={20} color={theme.colors.onSurface} />
                    </TouchableOpacity>
                  </View>
                </>
              ) : (
                <>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                    <MaterialCommunityIcons name="account-group" size={18} color="#2196F3" />
                    <Text style={[styles.sectionTitle, { marginBottom: 0 }]}>
                      {t('participants.title')} ({visiblePrimaries.length}{visiblePrimaries.length !== primaryParticipants.length ? ` de ${primaryParticipants.length}` : ''})
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {canManageParticipants && (
                      <TouchableOpacity
                        style={{ backgroundColor: theme.colors.primary, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, flexDirection: 'row', alignItems: 'center' }}
                        onPress={() => setShowAddParticipantModal(true)}
                      >
                        <MaterialCommunityIcons name="plus" size={16} color={theme.colors.onPrimary} style={{ marginRight: 6 }} />
                        <Text style={{ color: theme.colors.onPrimary, fontWeight: '600', fontSize: 14 }}>{t('common.add')}</Text>
                      </TouchableOpacity>
                    )}
                    {canManageParticipants && visiblePrimaries.length > 0 && (
                      <TouchableOpacity
                        style={{ backgroundColor: theme.colors.error + '15', paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8 }}
                        onPress={() => { setIsParticipantSelectMode(true); setSelectedParticipantIds(new Set()); }}
                      >
                        <MaterialCommunityIcons name="trash-can-outline" size={18} color={theme.colors.error} />
                      </TouchableOpacity>
                    )}
                  </View>
                </>
              )}
            </View>
          </Card>
        </View>

        {/* ══ Sección 2: Lista de Participantes ══ */}
        <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
          <View ref={edParticipantsRef} collapsable={false}>
          <Card style={{ marginHorizontal: 16, marginTop: 0, marginBottom: 16, borderTopWidth: 4, borderTopColor: '#2196F3', overflow: 'hidden' }}>

          {visiblePrimaries.length === 0 ? (
            <View style={styles.emptyState}>
              <MaterialCommunityIcons name="account-group" size={48} color={theme.colors.onSurfaceVariant} />
              <Text style={styles.emptyText}>{t('participants.noParticipants')}</Text>
              <Text style={styles.emptySubtext}>{t('participants.noParticipantsDesc')}</Text>
            </View>
          ) : (
            visiblePrimaries.map(participant => {
              // Secundarios de este primario
              const mySecondaries = secondaryParticipants.filter(s => s.parentParticipantId === participant.id);

              // Balance del primario + suma de balances de sus secundarios (consolidado)
              const balance = calcBalance(participant)
                + mySecondaries.reduce((sum, sec) => sum + calcBalance(sec), 0);

              const totalOwed = eventSplits
                .filter(s => s.participantId === participant.id)
                .reduce((sum, s) => sum + s.amount, 0);
              const totalPaid = eventExpenses.reduce((sum, e) => {
                if (e.payers && e.payers.length > 0) {
                  const mp = e.payers.find((p: any) => p.participantId === participant.id);
                  return sum + (mp ? mp.amount : 0);
                }
                return e.payerId === participant.id ? sum + e.amount : sum;
              }, 0);
              const forgivenAmount = dbSettlements
                .filter((s: any) => {
                  if (s.isPaid) return false;
                  const actualPayer = assignmentMap[s.fromParticipantId] || s.fromParticipantId;
                  return s.fromParticipantId === participant.id && actualPayer === s.toParticipantId;
                })
                .reduce((sum: number, s: any) => sum + s.amount, 0);
              const absorbedByThirdParty = dbSettlements
                .filter((s: any) => {
                  if (s.isPaid) return false;
                  if (s.fromParticipantId !== participant.id) return false;
                  const actualPayer = assignmentMap[s.fromParticipantId];
                  return actualPayer !== undefined && actualPayer !== s.toParticipantId;
                })
                .reduce((sum: number, s: any) => sum + s.amount, 0);
              const effectiveOwed = Math.max(0, totalOwed - forgivenAmount - absorbedByThirdParty);

              const isSelected = selectedParticipantIds.has(participant.id);
              const hasExpenses = totalPaid > 0;

              return (
                <View key={participant.id}>
                  {/* ── FILA PARTICIPANTE PRIMARIO ── */}
                  <TouchableOpacity
                    style={[
                      styles.participantItem,
                      isParticipantSelectMode && isSelected && { backgroundColor: theme.colors.primary + '18' },
                      isParticipantSelectMode && hasExpenses && { opacity: 0.45 }
                    ]}
                    onPress={() => {
                      if (isParticipantSelectMode) {
                        if (hasExpenses) {
                          showAlert({ type: 'error', title: t('common.error'), message: t('participants.cannotDeleteHasExpenses', { name: displayName(participant) }) });
                          return;
                        }
                        const next = new Set(selectedParticipantIds);
                        if (next.has(participant.id)) next.delete(participant.id);
                        else next.add(participant.id);
                        setSelectedParticipantIds(next);
                      } else {
                        setSelectedParticipantForInfo(participant);
                        setParticipantInfoModalVisible(true);
                      }
                    }}
                    activeOpacity={0.7}
                  >
                    {isParticipantSelectMode && (
                      <View style={{ marginRight: 10, justifyContent: 'center' }}>
                        <MaterialCommunityIcons
                          name={hasExpenses ? 'lock-outline' : isSelected ? 'checkbox-marked-circle' : 'checkbox-blank-circle-outline'}
                          size={24}
                          color={hasExpenses ? theme.colors.onSurfaceVariant : isSelected ? theme.colors.primary : theme.colors.onSurfaceVariant}
                        />
                      </View>
                    )}
                    <View style={styles.participantInfo}>
                      {participant.avatar ? (
                        <Avatar
                          name={shortName(participant)}
                          image={participant.avatar}
                          size="medium"
                          style={{ marginRight: 12 } as any}
                        />
                      ) : (
                        <View style={[
                          styles.participantAvatar,
                          { backgroundColor: participant.participantType === 'friend' ? theme.colors.success : theme.colors.warning }
                        ]}>
                          <MaterialCommunityIcons
                            name={participant.participantType === 'friend' ? 'heart' : 'clock'}
                            size={24}
                            color={participant.participantType === 'friend' ? theme.colors.onSuccess : theme.colors.onWarning}
                          />
                        </View>
                      )}
                      <View style={styles.participantDetails}>
                        <View style={styles.participantNameContainer}>
                          <Text style={styles.participantName}>{displayName(participant)}</Text>
                        </View>
                        {consolidationAssignments.some((a: any) => a.debtorId === participant.id) && (
                          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 2, marginBottom: 1 }}>
                            <MaterialCommunityIcons
                              name={forgivenAmount > 0 ? 'cancel' : 'account-arrow-right'}
                              size={11}
                              color="#FF9800"
                            />
                            <Text style={{ fontSize: 10, color: '#FF9800', marginLeft: 3, fontWeight: '600' }}>
                              {forgivenAmount > 0
                                ? `Deuda condonada ($${forgivenAmount.toFixed(2)})`
                                : 'Pagado por otro'}
                            </Text>
                          </View>
                        )}
                        {participant.alias_cbu && (
                          <Text style={styles.participantEmail}>💳 {participant.alias_cbu}</Text>
                        )}
                        {participant.phone && (
                          <Text style={styles.participantEmail}>📞 {participant.phone}</Text>
                        )}
                        <View style={{ flexDirection: 'column', gap: 2, marginTop: 3 }}>
                          {totalPaid > 0 && (
                            <Text style={{ fontSize: 13, color: '#388E3C', fontWeight: '500' }}>💰 ${totalPaid.toFixed(2)}</Text>
                          )}
                          {effectiveOwed < totalOwed && totalOwed > 0 ? (
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                              <Text style={{ fontSize: 13, color: theme.colors.onSurfaceVariant, textDecorationLine: 'line-through' }}>
                                💵 ${totalOwed.toFixed(2)}
                              </Text>
                              {effectiveOwed > 0 && (
                                <Text style={{ fontSize: 13, color: theme.colors.error, fontWeight: '500' }}>
                                  → ${effectiveOwed.toFixed(2)}
                                </Text>
                              )}
                            </View>
                          ) : (
                            <Text style={{ fontSize: 13, color: theme.colors.error, fontWeight: '500' }}>💵 ${effectiveOwed.toFixed(2)}</Text>
                          )}
                        </View>
                      </View>
                    </View>
                    <View style={styles.participantRightSection}>
                      {canManageParticipants && !isParticipantSelectMode && (
                        <View style={styles.participantActions}>
                          {participant.participantType === 'temporary' && (
                            <TouchableOpacity
                              style={styles.editParticipantButton}
                              onPress={() => handleEditParticipant(participant)}
                            >
                              <MaterialCommunityIcons name="pencil" size={18} color={theme.colors.primary} />
                            </TouchableOpacity>
                          )}
                          {/* Botón + para agregar representado */}
                          <TouchableOpacity
                            style={[styles.editParticipantButton, { marginLeft: 4 }]}
                            onPress={() => addNextSecondary(participant)}
                          >
                            <MaterialCommunityIcons name="account-plus-outline" size={18} color={theme.colors.primary} />
                          </TouchableOpacity>
                        </View>
                      )}
                      <View style={styles.participantStats}>
                        <Text style={[
                          styles.participantBalance,
                          {
                            color: balance > 0.01 ? theme.colors.success :
                                   balance < -0.01 ? theme.colors.error : theme.colors.onSurfaceVariant
                          }
                        ]}>
                          {balance > 0.01 ? `+$${balance.toFixed(2)}` :
                           balance < -0.01 ? `-$${Math.abs(balance).toFixed(2)}` :
                           '$0.00'}
                        </Text>
                      </View>
                    </View>
                  </TouchableOpacity>

                  {/* ── FILAS DE PARTICIPANTES SECUNDARIOS ── */}
                  {mySecondaries.length > 0 && (() => {
                    const isExpanded = mySecondaries.length === 1 || expandedSecondaries.has(participant.id) || isParticipantSelectMode;
                    const toggleExpanded = () => {
                      if (mySecondaries.length <= 1) return;
                      const next = new Set(expandedSecondaries);
                      if (next.has(participant.id)) next.delete(participant.id);
                      else next.add(participant.id);
                      setExpandedSecondaries(next);
                    };
                    return (
                      <>
                        {/* Header colapsable solo si hay más de 1 secundario */}
                        {mySecondaries.length > 1 && (
                          <TouchableOpacity
                            onPress={toggleExpanded}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              paddingVertical: 6,
                              paddingLeft: 36,
                              paddingRight: 12,
                              backgroundColor: theme.colors.surfaceVariant + '60',
                              borderBottomWidth: 1,
                              borderBottomColor: theme.colors.outline + '20',
                            }}
                          >
                            <MaterialCommunityIcons
                              name={isExpanded ? 'chevron-down' : 'chevron-right'}
                              size={16}
                              color={theme.colors.onSurfaceVariant}
                              style={{ marginRight: 4 }}
                            />
                            <Text style={{ flex: 1, fontSize: 12, color: theme.colors.onSurfaceVariant, fontWeight: '600' }}>
                              Part. Secundarios ({mySecondaries.length})
                            </Text>
                          </TouchableOpacity>
                        )}

                        {/* Filas de secundarios */}
                        {isExpanded && mySecondaries.map(secondary => {
                          const secBalance = calcBalance(secondary);
                          const isEditingThis = editingSecondaryId === secondary.id;
                          const isSecSelected = selectedParticipantIds.has(secondary.id);
                          return (
                            <TouchableOpacity
                              key={secondary.id}
                              activeOpacity={isParticipantSelectMode ? 0.6 : 1}
                              onPress={() => {
                                if (isParticipantSelectMode) {
                                  const next = new Set(selectedParticipantIds);
                                  if (next.has(secondary.id)) next.delete(secondary.id);
                                  else next.add(secondary.id);
                                  setSelectedParticipantIds(next);
                                }
                              }}
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                paddingVertical: 8,
                                paddingLeft: 36,
                                paddingRight: 12,
                                borderBottomWidth: 1,
                                borderBottomColor: theme.colors.outline + '20',
                                backgroundColor: isParticipantSelectMode && isSecSelected
                                  ? theme.colors.primary + '18'
                                  : theme.colors.surfaceVariant + '40',
                                gap: 6,
                              }}
                            >
                              {/* Checkbox en modo selección */}
                              {isParticipantSelectMode && (
                                <MaterialCommunityIcons
                                  name={isSecSelected ? 'checkbox-marked-circle' : 'checkbox-blank-circle-outline'}
                                  size={20}
                                  color={isSecSelected ? theme.colors.primary : theme.colors.onSurfaceVariant}
                                  style={{ marginRight: 2 }}
                                />
                              )}

                              {/* Icono */}
                              {!isParticipantSelectMode && (
                                <MaterialCommunityIcons name="account-child-outline" size={18} color={theme.colors.onSurfaceVariant} />
                              )}

                              {/* Nombre (editable o texto) */}
                              {isEditingThis && !isParticipantSelectMode ? (
                                <TextInput
                                  style={{
                                    flex: 1,
                                    fontSize: 13,
                                    color: theme.colors.onSurface,
                                    borderBottomWidth: 1,
                                    borderBottomColor: theme.colors.primary,
                                    paddingVertical: 2,
                                  }}
                                  value={editingSecondaryName}
                                  onChangeText={setEditingSecondaryName}
                                  autoFocus
                                  returnKeyType="done"
                                  onSubmitEditing={() => handleSaveSecondaryName(secondary)}
                                  onBlur={() => handleSaveSecondaryName(secondary)}
                                />
                              ) : (
                                <Text style={{ flex: 1, fontSize: 13, color: theme.colors.onSurface, fontWeight: '500' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
                                  {secondary.name}
                                </Text>
                              )}

                              {/* Lápiz editar */}
                              {canManageParticipants && !isParticipantSelectMode && (
                                isEditingThis ? (
                                  <TouchableOpacity
                                    onPress={() => handleSaveSecondaryName(secondary)}
                                    style={{ padding: 4 }}
                                  >
                                    <MaterialCommunityIcons name="check" size={16} color={theme.colors.primary} />
                                  </TouchableOpacity>
                                ) : (
                                  <TouchableOpacity
                                    style={{ padding: 4 }}
                                    onPress={() => {
                                      setEditingSecondaryId(secondary.id);
                                      setEditingSecondaryName(secondary.name);
                                    }}
                                  >
                                    <MaterialCommunityIcons name="pencil-outline" size={16} color={theme.colors.primary} />
                                  </TouchableOpacity>
                                )
                              )}

                              {/* Monto */}
                              <Text style={{
                                fontSize: 13,
                                fontWeight: '600',
                                color: secBalance > 0.01 ? theme.colors.success :
                                       secBalance < -0.01 ? theme.colors.error : theme.colors.onSurfaceVariant,
                                minWidth: 56,
                                textAlign: 'right',
                              }}>
                                {secBalance > 0.01 ? `+$${secBalance.toFixed(2)}` :
                                 secBalance < -0.01 ? `-$${Math.abs(secBalance).toFixed(2)}` :
                                 '$0.00'}
                              </Text>

                              {/* Eliminar */}
                              {canManageParticipants && !isParticipantSelectMode && (
                                <TouchableOpacity onPress={() => handleRemoveSecondaryParticipant(secondary)} style={{ padding: 4 }}>
                                  <MaterialCommunityIcons name="trash-can-outline" size={18} color={theme.colors.error} />
                                </TouchableOpacity>
                              )}
                            </TouchableOpacity>
                          );
                        })}
                      </>
                    );
                  })()}

                </View>
              );
            })
          )}
          </Card>
          </View>
        </ScrollView>
      </View>
    );
  };

  const openQRInvite = () => {
    // Compartir/exportar el evento usa la nube: solo con cuenta de Google (usuario online).
    if (!isOnlineUser) {
      showAlert({ type: 'warning', title: t('eventDetail.qrRequiresOnlineTitle'), message: t('eventDetail.qrRequiresOnlineDesc'), buttons: [{ text: 'OK' }] });
      return;
    }
    // Siempre se elige el permiso; si ya hay un código de ese tipo, se reutiliza
    setShareId(null);
    setShortCode(null);
    setShowQRModal(true);
  };

  // Códigos ya generados de este evento, para "Visualizar QR"
  const [eventCodes, setEventCodes] = useState<EventShareCodes | undefined>();
  const [showCodes, setShowCodes] = useState(false);
  const [showMembers, setShowMembers] = useState(false);
  const loadEventCodes = useCallback(() => {
    if (!isOnlineUser) { setEventCodes(undefined); return; }
    getMyShareCodes()
      .then(all => setEventCodes(all[eventId]))
      .catch(err => console.warn('⚠️ No se pudieron leer los códigos:', err?.message));
  }, [isOnlineUser, getMyShareCodes, eventId]);
  useEffect(() => {
    if (showShareMenu) loadEventCodes();
  }, [showShareMenu, loadEventCodes]);

  const shareOptions = [
    { key: 'summary', icon: 'whatsapp' as const, color: '#25D366', label: t('eventDetail.shareSummaryLabel'), sub: 'WhatsApp', onPress: handleShareSummary, disabled: false },
    { key: 'detail', icon: 'whatsapp' as const, color: '#25D366', label: t('eventDetail.shareEventLabel'), sub: 'WhatsApp', onPress: handleShareEvent, disabled: false },
    {
      key: 'qr', icon: 'qrcode' as const, color: theme.colors.violet, label: t('eventDetail.qrInviteButton'),
      sub: `${t('eventDetail.qrPermissionEdit')} / ${t('eventDetail.qrPermissionView')}`,
      disabled: !isOnlineUser,
      onPress: openQRInvite,
    },
    { key: 'org', icon: 'whatsapp' as const, color: '#FF6F00', label: t('organization.shareWhatsapp'), sub: 'WhatsApp', onPress: handleShareOrganization, disabled: false },
  ];

  // Deja cerrar el menú antes de abrir WhatsApp / otro modal / un aviso
  const runShareOption = (action: () => void) => {
    setShowShareMenu(false);
    setTimeout(action, 250);
  };

  const getPendingSettlements = (): Settlement[] => getDisplaySettlements()
    .filter((s: Settlement) => !s.isPaid)
    .sort((a, b) => {
      if (frozenSettlementOrder.length > 0) {
        const ai = frozenSettlementOrder.indexOf(a.id);
        const bi = frozenSettlementOrder.indexOf(b.id);
        return (ai === -1 ? 9999 : ai) - (bi === -1 ? 9999 : bi);
      }
      const dc = a.fromParticipantName.localeCompare(b.fromParticipantName);
      if (dc !== 0) return dc;
      return b.amount - a.amount;
    });

  const getPaidSettlements = () => dbSettlements
    .filter((s: any) => s.isPaid)
    .sort((a: any, b: any) => {
      if (a.paidAt && b.paidAt) return new Date(b.paidAt).getTime() - new Date(a.paidAt).getTime();
      return 0;
    });

  /** Deudas que desaparecen porque el pagador asignado es el mismo acreedor */
  const getForgivenSettlements = () => {
    if (consolidationAssignments.length === 0 || showOriginalView) return [];
    const assignMap: { [debtorId: string]: string } = {};
    consolidationAssignments.forEach((a: any) => { assignMap[a.debtorId] = a.payerId; });
    return dbSettlements.filter((s: any) => {
      const actualPayer = assignMap[s.fromParticipantId] || s.fromParticipantId;
      return actualPayer === s.toParticipantId && s.fromParticipantId !== s.toParticipantId;
    });
  };

  const getForgivenNote = () => {
    const forgivenCount = settlements.length - consolidatedSettlements.length;
    if (forgivenCount <= 0) return '';
    const totalOriginal = settlements.reduce((sum, s) => sum + s.amount, 0);
    const totalConsolidated = consolidatedSettlements.reduce((sum, s) => sum + s.amount, 0);
    const savings = totalOriginal - totalConsolidated;
    return `\n${t('eventDetail.forgivenPayments', { count: forgivenCount, plural: forgivenCount > 1 ? 's' : '', amount: savings.toLocaleString() })}`;
  };

  const getConsolidationSummary = () =>
    `${t('eventDetail.consolidationSummary', { count: consolidationAssignments.length })} • ` +
    `${showOriginalView ? t('eventDetail.viewOriginalLabel') : t('eventDetail.viewConsolidatedLabel')}${getForgivenNote()}`;

  /** Consolidaciones agrupadas por quién paga */
  const getPayerGroups = () => {
    const groups = consolidationAssignments.reduce((acc, assignment) => {
      const payerId = assignment.payerId;
      if (!acc[payerId]) {
        acc[payerId] = { payerId: assignment.payerId, payerName: assignment.payerName, debtors: [] };
      }
      // Monto que el pagador cubre por este deudor, según las liquidaciones guardadas
      let totalDebtorAmount = 0;
      if (dbSettlements && Array.isArray(dbSettlements)) {
        totalDebtorAmount = dbSettlements
          .filter(s => s && s.fromParticipantId === assignment.debtorId && typeof s.amount === 'number')
          .reduce((sum, s) => sum + (s.amount || 0), 0);
      }
      acc[payerId].debtors.push({ debtorId: assignment.debtorId, debtorName: assignment.debtorName, amount: totalDebtorAmount });
      return acc;
    }, {} as Record<string, { payerId: string; payerName: string; debtors: { debtorId: string; debtorName: string; amount: number }[] }>);
    return Object.values(groups) as { payerId: string; payerName: string; debtors: { debtorId: string; debtorName: string; amount: number }[] }[];
  };

  const togglePayerList = (payerId: string) => {
    setExpandedPayerLists(prev => {
      const next = new Set(prev);
      if (next.has(payerId)) next.delete(payerId); else next.add(payerId);
      return next;
    });
  };

  /** Cuánto puso cada participante (solo quienes pagaron algo), de mayor a menor */
  const getParticipantTotals = () => eventParticipants
    .map(participant => {
      const total = eventExpenses
        .filter(expense => expense.payerId === participant.id)
        .reduce((sum, expense) => sum + expense.amount, 0);
      return { id: participant.id, name: displayName(participant), total, percentage: (total / calculateTotalExpenses()) * 100 };
    })
    .filter(p => p.total > 0)
    .sort((a, b) => b.total - a.total);

  const startUndo = () => { setAllowUndoPayments(true); setSelectedUndoIds(new Set()); };
  const cancelUndo = () => { setAllowUndoPayments(false); setSelectedUndoIds(new Set()); };

  const toggleUndoSelection = (id: string) => {
    if (!allowUndoPayments) return;
    setSelectedUndoIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const toggleAllUndo = () => {
    const paid = getPaidSettlements();
    setSelectedUndoIds(paid.every((s: any) => selectedUndoIds.has(s.id))
      ? new Set()
      : new Set(paid.map((s: any) => s.id)));
  };

  const confirmUndo = async () => {
    for (const id of selectedUndoIds) {
      await handleToggleSettlementPaid(id, false, true);
    }
    cancelUndo();
  };

  const viewReceipt = (uri: string) => {
    setSelectedImage(uri);
    setShowImageModal(true);
  };

  const [showStateMenu, setShowStateMenu] = useState(false);

  // Igual que al compartir: primero se cierra el menú y después se abre el aviso
  const runStateChange = (action: () => void) => {
    setShowStateMenu(false);
    setTimeout(action, 250);
  };

  /** Cambios posibles según el estado actual del evento (solo para el dueño) */
  const getStateOptions = () => {
    if (isClosed) {
      return [{ icon: 'lock-open-outline' as const, color: '#2196F3', label: t('events.reactivate'), hint: ms.reactivateHint, onPress: () => runStateChange(handleReactivateEvent) }];
    }
    return [
      isLocked
        ? { icon: 'lock-open-outline' as const, color: '#2196F3', label: t('events.unlock'), hint: ms.unlockHint, onPress: () => runStateChange(handleToggleLock) }
        : { icon: 'lock-outline' as const, color: '#2196F3', label: t('events.lock'), hint: ms.lockHint, onPress: () => runStateChange(handleToggleLock) },
      { icon: 'archive-outline' as const, color: '#FF9800', label: t('events.close'), hint: ms.closeHint, onPress: () => runStateChange(handleCloseEvent) },
    ];
  };

  const handleGenerateQR = async () => {
    try {
      setShareLoading(true);
      const { shareId: newShareId, shortCode: newCode } = await createShareLink(eventId, qrPermission);
      setShareId(newShareId);
      setShortCode(newCode);
    } catch (err: any) {
      showAlert({ type: 'error', title: t('common.error'), message: shareErrorMessage(err), buttons: [{ text: 'OK' }] });
    } finally {
      setShareLoading(false);
    }
  };

  const handleRefreshQR = async () => {
    if (!shareId) return;
    try {
      setShareLoading(true);
      await refreshShareLink(shareId, eventId, qrPermission);
      showAlert({ type: 'success', title: '✅', message: t('eventDetail.qrRefreshed'), buttons: [{ text: 'OK' }] });
    } catch (err: any) {
      showAlert({ type: 'error', title: t('common.error'), message: shareErrorMessage(err), buttons: [{ text: 'OK' }] });
    } finally {
      setShareLoading(false);
    }
  };

  const handleCopyCode = () => {
    if (!shortCode) return;
    Clipboard.setString(shortCode);
    showAlert({ type: 'success', title: '✅', message: t('eventDetail.qrCodeCopied'), buttons: [{ text: 'OK' }] });
  };

  const handleCopyLink = () => {
    Clipboard.setString(`splitsmart://join?share=${shareId}`);
    showAlert({ type: 'success', title: '✅', message: t('eventDetail.qrLinkCopied'), buttons: [{ text: 'OK' }] });
  };

  const handleNewQRPermission = () => { setShareId(null); setShortCode(null); };

  const renderModernSummary = () => {
    if (!event) return null;

    const status = isClosed
      ? { label: t('events.archived'), color: theme.colors.onSurfaceVariant, icon: 'archive-outline' as const }
      : isLocked
        ? { label: t('events.locked'), color: theme.colors.warning, icon: 'lock-outline' as const }
        : { label: t('events.active'), color: theme.colors.success, icon: 'check-circle-outline' as const };

    const actions: SummaryAction[] = [
      { key: 'share', icon: 'share-variant', color: '#25D366', label: t('events.share'), onPress: () => setShowShareMenu(true) },
    ];
    if (canManageEvent) actions.push({ key: 'state', icon: status.icon, color: status.color, label: `${ms.state} (${status.label})`, onPress: () => setShowStateMenu(true) });

    const hasConsolidation = consolidationAssignments.length > 0;
    const reduction = settlements.length - consolidatedSettlements.length;
    const categoryTotal = eventStats.totalExpenses;

    return (
      <View style={styles.tabContent}>
        <ModernSummaryView
          strings={ms}
          infoRef={edInfoRef}
          actionsRef={edEventActionsRef}
          settlementsRef={edSettlementsRef}
          event={event}
          status={status}
          shared={isSharedEvent ? {
            icon: sharedRole === 'editor' ? 'account-edit' : 'eye-outline',
            color: sharedRole === 'editor' ? theme.colors.violet : '#2196F3',
            title: t('eventDetail.sharedEventBanner'),
            text: sharedRole === 'editor' ? t('eventDetail.qrPermissionEditDesc') : t('eventDetail.qrPermissionViewDesc'),
          } : undefined}
          total={calculateTotalExpenses()}
          participantCount={eventParticipants.length}
          expenseCount={eventExpenses.length}
          actions={actions}
          pending={getPendingSettlements()}
          pendingNotice={!isClosed && !isLocked ? ms.dynamicTransfers : undefined}
          paymentsDisabled={event.status === 'archived' || isViewerReadOnly}
          onTogglePaid={handleToggleSettlementPaid}
          onUpdateReceipt={handleUpdateSettlementReceipt}
          onConsolidate={settlements.length > 1 && !isClosed ? () => setShowConsolidationModal(true) : undefined}
          consolidation={hasConsolidation && settlements.length > 1 && !isClosed ? {
            showOriginal: showOriginalView,
            summary: getConsolidationSummary(),
            onToggleView: handleToggleView,
            onClear: handleClearConsolidations,
          } : undefined}
          forgiven={getForgivenSettlements()}
          paid={getPaidSettlements()}
          canUndo={!isViewerReadOnly && !isClosed}
          undoMode={allowUndoPayments}
          selectedUndoIds={selectedUndoIds}
          onStartUndo={startUndo}
          onCancelUndo={cancelUndo}
          onToggleUndo={toggleUndoSelection}
          onToggleAllUndo={toggleAllUndo}
          onConfirmUndo={confirmUndo}
          onViewReceipt={viewReceipt}
          payerGroups={hasConsolidation ? getPayerGroups() : []}
          optimization={reduction > 0 ? { before: settlements.length, after: consolidatedSettlements.length } : undefined}
          open={{ consolidation: isConsolidationSectionExpanded, participants: isParticipantStatsExpanded, categories: isCategoryStatsExpanded }}
          onToggleOpen={section => {
            if (section === 'consolidation') setIsConsolidationSectionExpanded(v => !v);
            else if (section === 'participants') setIsParticipantStatsExpanded(v => !v);
            else setIsCategoryStatsExpanded(v => !v);
          }}
          expandedPayers={expandedPayerLists}
          onTogglePayer={togglePayerList}
          participantTotals={getParticipantTotals()}
          categoryTotals={Object.entries(eventStats.categoryTotals).map(([category, total]) => ({
            name: category.charAt(0).toUpperCase() + category.slice(1),
            total,
            percentage: (total / categoryTotal) * 100,
          }))}
        />

        <MembersDialog
          visible={showMembers}
          eventId={eventId}
          participants={eventParticipants.filter(p =>
            !(p.userId && (p.userId === user?.id || p.userId === user?.supabaseUserId))
            && !(p.email && p.email.toLowerCase() === user?.email?.toLowerCase()))}
          onClose={() => setShowMembers(false)}
        />
        <ShareDialog
          visible={showShareMenu}
          strings={ms}
          eventName={event.name}
          hasActivities={eventActivities.length > 0}
          canInvite={isOnlineUser}
          onSend={selection => runShareOption(() => handleShareSelection(selection))}
          onInvite={() => runShareOption(openQRInvite)}
          hasCodes={!!eventCodes}
          onViewCodes={() => runShareOption(() => setShowCodes(true))}
          onViewMembers={isOnlineUser && isOwnerEvent ? () => runShareOption(() => setShowMembers(true)) : undefined}
          onClose={() => setShowShareMenu(false)}
        />

        <ShareCodeDialog
          visible={showCodes}
          eventName={event.name}
          codes={eventCodes}
          onClose={() => setShowCodes(false)}
          onStopSharing={async roles => { await stopSharingEvent(eventId, roles); loadEventCodes(); }}
        />

        <EventMenu
          visible={showStateMenu}
          title={ms.stateTitle}
          subtitle={`${ms.stateNow}: ${status.label}`}
          closeLabel={ms.cancel}
          actions={getStateOptions()}
          onClose={() => setShowStateMenu(false)}
        />
      </View>
    );
  };

  const renderResumenTab = () => {
    if (isModern) return renderModernSummary();
    return (
    <View style={styles.tabContent}>
      <ScrollView style={{ flex: 1 }}>
      {/* Información del evento */}
      <View ref={edInfoRef} collapsable={false} style={{ marginHorizontal: 16, marginTop: 12 }}>
      <Card style={{ marginBottom: 16, borderTopWidth: 4, borderTopColor: '#4CAF50', overflow: 'hidden' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12, gap: 8 }}>
          <MaterialCommunityIcons name="information-outline" size={20} color="#4CAF50" />
          <Text style={[styles.sectionTitle, { marginBottom: 0, flex: 1 }]}>{t('events.information')}</Text>
          {event && (
            <View style={{ 
              backgroundColor: isClosed ? theme.colors.surfaceVariant :
                             isLocked ? theme.colors.warningContainer :
                             theme.colors.successContainer,
              paddingHorizontal: 10,
              paddingVertical: 4,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: isClosed ? theme.colors.outline :
                          isLocked ? theme.colors.warning :
                          theme.colors.success
            }}>
              <Text style={{ 
                color: isClosed ? theme.colors.onSurfaceVariant :
                       isLocked ? theme.colors.warning :
                       theme.colors.success,
                fontSize: 12,
                fontWeight: '600'
              }}>
                {isClosed ? t('events.archived') :
                 isLocked ? t('events.locked') :
                 t('events.active')}
              </Text>
            </View>
          )}
        </View>
        {event && (
          <View style={styles.summaryInfo}>
            {/* Banner: Evento Compartido */}
            {isSharedEvent && (
              <View style={{
                flexDirection: 'row', alignItems: 'center', gap: 8,
                backgroundColor: sharedRole === 'editor' ? theme.colors.violet + '12' : '#2196F312',
                borderWidth: 1, borderColor: sharedRole === 'editor' ? theme.colors.violet + '40' : '#2196F340',
                borderRadius: 10, padding: 10, marginBottom: 12,
              }}>
                <MaterialCommunityIcons
                  name={sharedRole === 'editor' ? 'account-edit' : 'eye'}
                  size={18}
                  color={sharedRole === 'editor' ? theme.colors.violet : '#2196F3'}
                />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: sharedRole === 'editor' ? theme.colors.violet : '#2196F3' }}>
                    {t('eventDetail.sharedEventBanner')}
                  </Text>
                  <Text style={{ fontSize: 11, color: theme.colors.onSurfaceVariant, marginTop: 1 }}>
                    {sharedRole === 'editor' ? t('eventDetail.qrPermissionEditDesc') : t('eventDetail.qrPermissionViewDesc')}
                  </Text>
                </View>
              </View>
            )}
            <Text style={[styles.eventName, { color: theme.colors.onSurfaceVariant }]}>{event.name}</Text>
            {event.description && (
              <Text style={[styles.eventDescription, { color: theme.colors.onSurfaceVariant }]}>{event.description}</Text>
            )}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 }}>
              {event.location && (
                <View style={{ flexDirection: 'row', alignItems: 'center', marginRight: 16, marginBottom: 8 }}>
                  <MaterialCommunityIcons name="map-marker" size={16} color={theme.colors.error} style={{ marginRight: 4 }} />
                  <Text style={{ fontSize: 14, color: theme.colors.onSurfaceVariant }}>{event.location}</Text>
                </View>
              )}
              <View style={{ flexDirection: 'row', alignItems: 'center', marginRight: 16, marginBottom: 8 }}>
                <MaterialCommunityIcons name="calendar" size={16} color={theme.colors.info} style={{ marginRight: 4 }} />
                <Text style={{ fontSize: 14, color: theme.colors.onSurfaceVariant }}>
                  {new Date(event.startDate).toLocaleDateString()}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
                <MaterialCommunityIcons name="currency-usd" size={16} color={theme.colors.success} style={{ marginRight: 4 }} />
                <Text style={{ fontSize: 14, color: theme.colors.onSurfaceVariant }}>{t('eventDetail.currency')} {event.currency}</Text>
              </View>
            </View>
            
            {/* Estadísticas inline */}
            <View style={{ flexDirection: 'row', justifyContent: 'space-around', marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderTopColor: theme.colors.outline }}>
              <View style={{ alignItems: 'center' }}>
                <MaterialCommunityIcons name="account-group" size={20} color={theme.colors.info} />
                <Text style={{ fontSize: 18, fontWeight: '700', color: theme.colors.onSurface, marginTop: 4 }}>{eventParticipants.length}</Text>
              </View>
              <View style={{ alignItems: 'center' }}>
                <MaterialCommunityIcons name="wallet" size={20} color={theme.colors.warning} />
                <Text style={{ fontSize: 18, fontWeight: '700', color: theme.colors.onSurface, marginTop: 4 }}>{eventExpenses.length}</Text>
              </View>
              <View style={{ alignItems: 'center' }}>
                <MaterialCommunityIcons name="cash" size={20} color={theme.colors.success} />
                <Text style={{ fontSize: 18, fontWeight: '700', color: theme.colors.onSurface, marginTop: 4 }}>
                  ${calculateTotalExpenses().toFixed(2)}
                </Text>
              </View>
            </View>

            {/* Comentario de cierre */}
            {event.closingComment ? (
              <View style={{ marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: theme.colors.outline }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                  <MaterialCommunityIcons name="comment-text-outline" size={14} color={theme.colors.onSurfaceVariant} />
                  <Text style={{ fontSize: 12, fontWeight: '600', color: theme.colors.onSurfaceVariant }}>
                    {t('events.closingComment')}
                  </Text>
                </View>
                <Text style={{ fontSize: 13, color: theme.colors.onSurface, fontStyle: 'italic', lineHeight: 18 }}>
                  {event.closingComment}
                </Text>
              </View>
            ) : null}
          </View>
        )}
      </Card>
      </View>

      {/* Acciones del evento */}
      <View ref={edEventActionsRef} collapsable={false} style={{ marginHorizontal: 16, marginBottom: 16 }}>
      <Card style={{ borderTopWidth: 4, borderTopColor: '#4CAF50', overflow: 'hidden' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12, gap: 8 }}>
          <MaterialCommunityIcons name="cog-outline" size={20} color="#4CAF50" />
          <Text style={[styles.sectionTitle, { marginBottom: 0 }]}>{t('events.actions')}</Text>
        </View>
        {/* 3 botones en una fila: Compartir (abre un menú) · Bloquear · Cerrar */}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TouchableOpacity
            style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#25D36618', paddingVertical: 12, borderRadius: 10, gap: 4 }}
            onPress={() => setShowShareMenu(true)}
            activeOpacity={0.7}
          >
            <MaterialCommunityIcons name="share-variant" size={22} color="#25D366" />
            <Text style={{ fontSize: 11, fontWeight: '600', color: '#25D366', textAlign: 'center' }}>{t('events.share')}</Text>
          </TouchableOpacity>
          {canManageEvent && isEditable && (
            <TouchableOpacity
              onPress={handleToggleLock}
              style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.primary, paddingVertical: 12, borderRadius: 10, gap: 4 }}
              activeOpacity={0.8}
            >
              <MaterialCommunityIcons name="lock" size={22} color={theme.colors.onPrimary} />
              <Text style={{ color: theme.colors.onPrimary, fontWeight: '600', fontSize: 11, textAlign: 'center' }}>{t('events.lock')}</Text>
            </TouchableOpacity>
          )}
          {canManageEvent && isLocked && (
            <TouchableOpacity
              onPress={handleToggleLock}
              style={{ flex: 1, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: theme.colors.primary, paddingVertical: 12, borderRadius: 10, gap: 4 }}
              activeOpacity={0.8}
            >
              <MaterialCommunityIcons name="lock-open" size={22} color={theme.colors.primary} />
              <Text style={{ color: theme.colors.primary, fontWeight: '600', fontSize: 11, textAlign: 'center' }}>{t('events.unlock')}</Text>
            </TouchableOpacity>
          )}
          {canManageEvent && isClosed && (
            <TouchableOpacity
              onPress={handleReactivateEvent}
              style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.primary, paddingVertical: 12, borderRadius: 10, gap: 4 }}
              activeOpacity={0.8}
            >
              <MaterialCommunityIcons name="lock-open" size={22} color={theme.colors.onPrimary} />
              <Text style={{ color: theme.colors.onPrimary, fontWeight: '600', fontSize: 11, textAlign: 'center' }}>{t('events.reactivate')}</Text>
            </TouchableOpacity>
          )}
          {canManageEvent && !isClosed && (
            <TouchableOpacity
              onPress={handleCloseEvent}
              style={{ flex: 1, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: theme.colors.outline, paddingVertical: 12, borderRadius: 10, gap: 4 }}
              activeOpacity={0.8}
            >
              <MaterialCommunityIcons name="archive" size={22} color={theme.colors.onSurfaceVariant} />
              <Text style={{ color: theme.colors.onSurfaceVariant, fontWeight: '600', fontSize: 11, textAlign: 'center' }}>{t('events.close')}</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Menú Compartir: Resumen · Detalle · Invitar QR · Organización */}
        <Modal visible={showShareMenu} transparent animationType="fade" onRequestClose={() => setShowShareMenu(false)}>
          <TouchableOpacity
            style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }}
            activeOpacity={1}
            onPress={() => setShowShareMenu(false)}
          >
            <View style={{ backgroundColor: theme.colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 16, paddingBottom: Math.max(insets.bottom, 16) + 8 }}>
              <Text style={{ fontSize: 16, fontWeight: '700', color: theme.colors.onSurface, marginBottom: 12 }}>{t('events.share')}</Text>
              {shareOptions.map((opt) => (
                <TouchableOpacity
                  key={opt.key}
                  style={{
                    flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 12,
                    borderRadius: 12, marginBottom: 8, backgroundColor: opt.color + '18',
                    borderWidth: 1, borderColor: opt.color + '40', opacity: opt.disabled ? 0.45 : 1,
                  }}
                  activeOpacity={0.7}
                  onPress={() => runShareOption(opt.onPress)}
                >
                  <MaterialCommunityIcons name={opt.icon} size={24} color={opt.color} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 14, fontWeight: '700', color: opt.color }}>{opt.label}</Text>
                    <Text style={{ fontSize: 11, color: opt.color, opacity: 0.8 }}>{opt.sub}</Text>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          </TouchableOpacity>
        </Modal>
      </Card>
      </View>

      {/* Liquidaciones (Pendientes + Pagadas unificadas) */}
      <View ref={edSettlementsRef} collapsable={false}>
      <Card style={{ marginBottom: 16, marginHorizontal: 16, borderTopWidth: 4, borderTopColor: '#4CAF50', overflow: 'hidden' }}>

        {/* ── Header principal ── */}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
            <MaterialCommunityIcons name="swap-horizontal" size={20} color="#4CAF50" />
            <Text style={[styles.sectionTitle, { marginBottom: 0 }]}>{t('summary.settlements')}</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {settlements.length > 1 && !isClosed && (
              <TouchableOpacity
                style={{ backgroundColor: theme.colors.primaryContainer, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, flexDirection: 'row', alignItems: 'center', gap: 4 }}
                onPress={() => setShowConsolidationModal(true)}
              >
                <MaterialCommunityIcons name="group" size={14} color={theme.colors.onPrimaryContainer} />
                <Text style={{ fontSize: 12, fontWeight: '600', color: theme.colors.onPrimaryContainer }}>Consolidar</Text>
              </TouchableOpacity>
            )}

          </View>
        </View>

        {/* ── Controles de Consolidación ── */}
        {consolidationAssignments.length > 0 && settlements.length > 1 && !isClosed && (
          <View style={styles.consolidationControls}>
            <View style={styles.consolidationButtons}>
              <TouchableOpacity
                style={[styles.consolidationButton, {
                  backgroundColor: showOriginalView ? theme.colors.primary : theme.colors.surface,
                  borderWidth: 1,
                  borderColor: theme.colors.outline
                }]}
                onPress={handleToggleView}
              >
                <MaterialCommunityIcons
                  name={showOriginalView ? "eye-off" : "eye"}
                  size={16}
                  color={showOriginalView ? theme.colors.onPrimary : theme.colors.onSurface}
                />
                <Text style={[styles.consolidationButtonText, {
                  color: showOriginalView ? theme.colors.onPrimary : theme.colors.onSurface
                }]}>
                  {showOriginalView ? t('eventDetail.viewConsolidated') : t('eventDetail.viewOriginal')}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.consolidationButton, { backgroundColor: theme.colors.errorContainer }]}
                onPress={handleClearConsolidations}
              >
                <MaterialCommunityIcons name="close" size={16} color={theme.colors.onErrorContainer} />
                <Text style={[styles.consolidationButtonText, { color: theme.colors.onErrorContainer }]}>
                  {t('eventDetail.clear')}
                </Text>
              </TouchableOpacity>
            </View>
            <View style={styles.consolidationSummary}>
              <Text style={[styles.consolidationSummaryText, { color: theme.colors.onSurfaceVariant }]}>
                {t('eventDetail.consolidationSummary', { count: consolidationAssignments.length })} •{' '}
                {showOriginalView ? t('eventDetail.viewOriginalLabel') : t('eventDetail.viewConsolidatedLabel')}
                {getForgivenNote()}
              </Text>
            </View>
          </View>
        )}

        {/* ══ Sub-sección PENDIENTES ══ */}
        {(() => {
          const pendingSettlements = getPendingSettlements();
          return (
            <>
              {/* Separador + pill Pendientes */}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: theme.colors.warning + '20', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 }}>
                  <MaterialCommunityIcons name="clock-outline" size={13} color={theme.colors.warning} />
                  <Text style={{ fontSize: 12, fontWeight: '700', color: theme.colors.warning, letterSpacing: 0.3 }}>
                    PENDIENTES{pendingSettlements.length > 0 ? ` · ${pendingSettlements.length}` : ''}
                  </Text>
                </View>
                <View style={{ flex: 1, height: 1, backgroundColor: theme.colors.outline + '30' }} />
              </View>

              {pendingSettlements.length > 0 ? (
                <View>
                  {pendingSettlements.map((settlement: Settlement, index: number) => (
                    <SettlementItem
                      key={`${settlement.id}_${index}_${settlement.fromParticipantId}_${settlement.toParticipantId}`}
                      settlement={settlement}
                      currency={event?.currency || 'ARS'}
                      onTogglePaid={handleToggleSettlementPaid}
                      onUpdateReceipt={handleUpdateSettlementReceipt}
                      disabled={event?.status === 'archived' || isViewerReadOnly}
                    />
                  ))}
                </View>
              ) : (
                <View style={styles.noSettlementsContainer}>
                  <MaterialCommunityIcons
                    name="check-circle"
                    size={48}
                    color={theme.colors.primary}
                    style={styles.noSettlementsIcon}
                  />
                  <Text style={styles.noSettlementsTitle}>{t('eventDetail.settledTitle')}</Text>
                  <Text style={styles.noSettlementsText}>{t('eventDetail.settledText')}</Text>
                </View>
              )}

              {/* Liquidaciones condonadas — auto-resueltas por consolidación */}
              {consolidationAssignments.length > 0 && !showOriginalView && (() => {
                const forgivenSettlements = getForgivenSettlements();
                if (forgivenSettlements.length === 0) return null;
                return (
                  <View style={{ marginTop: 12 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8, gap: 6 }}>
                      <MaterialCommunityIcons name="cancel" size={16} color={theme.colors.onSurfaceVariant} />
                      <Text style={{ fontSize: 13, fontWeight: '600', color: theme.colors.onSurfaceVariant }}>
                        Condonadas automáticamente
                      </Text>
                    </View>
                    {forgivenSettlements.map((s: any, idx: number) => (
                      <View
                        key={`forgiven_${s.id}_${idx}`}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          paddingVertical: 8,
                          paddingHorizontal: 12,
                          marginBottom: 6,
                          backgroundColor: theme.colors.surfaceVariant + '60',
                          borderRadius: 8,
                          borderWidth: 1,
                          borderColor: theme.colors.outline + '40',
                          opacity: 0.75
                        }}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: 13, color: theme.colors.onSurfaceVariant, textDecorationLine: 'line-through' }}>
                            {s.fromParticipantName} → {s.toParticipantName}
                          </Text>
                          <Text style={{ fontSize: 11, color: theme.colors.onSurfaceVariant, marginTop: 2 }}>
                            🚫 Deuda condonada por consolidación
                          </Text>
                        </View>
                        <Text style={{ fontSize: 13, color: theme.colors.onSurfaceVariant, textDecorationLine: 'line-through', marginLeft: 8 }}>
                          ${s.amount.toFixed(2)}
                        </Text>
                      </View>
                    ))}
                  </View>
                );
              })()}
            </>
          );
        })()}

        {/* ══ Sub-sección PAGADAS ══ */}
        {(() => {
          const paidSettlements = getPaidSettlements();
          if (paidSettlements.length === 0) return null;
          const allPaidSelected = paidSettlements.every((s: any) => selectedUndoIds.has(s.id));
          return (
            <>
              {/* Separador + pill Todos + botón undo */}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, marginBottom: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#4CAF50' + '20', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 }}>
                  <MaterialCommunityIcons name="check-circle-outline" size={13} color="#4CAF50" />
                  <Text style={{ fontSize: 12, fontWeight: '700', color: '#4CAF50', letterSpacing: 0.3 }}>
                    TODOS · {paidSettlements.length}
                  </Text>
                </View>
                <View style={{ flex: 1, height: 1, backgroundColor: theme.colors.outline + '30' }} />
                {!allowUndoPayments && !isViewerReadOnly && !isClosed && (
                  <TouchableOpacity
                    style={{ backgroundColor: theme.colors.surfaceVariant, width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' }}
                    onPress={startUndo}
                    activeOpacity={0.7}
                  >
                    <MaterialCommunityIcons name="undo-variant" size={14} color={theme.colors.onSurfaceVariant} />
                  </TouchableOpacity>
                )}
              </View>

              {/* Controles de selección (modo undo) */}
              {allowUndoPayments && (
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 10 }}>
                  <TouchableOpacity
                    style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}
                    onPress={toggleAllUndo}
                    activeOpacity={0.7}
                  >
                    <MaterialCommunityIcons
                      name={allPaidSelected ? 'checkbox-marked-circle' : selectedUndoIds.size > 0 ? 'minus-circle-outline' : 'checkbox-blank-circle-outline'}
                      size={22}
                      color={theme.colors.primary}
                      style={{ marginRight: 8 }}
                    />
                    <Text style={{ fontSize: 12, fontWeight: '600', color: theme.colors.onSurface, marginBottom: 0 }}>
                      {selectedUndoIds.size > 0
                        ? `${selectedUndoIds.size} seleccionado${selectedUndoIds.size !== 1 ? 's' : ''}`
                        : 'Todo'}
                    </Text>
                  </TouchableOpacity>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    {selectedUndoIds.size > 0 && (
                      <TouchableOpacity
                        style={{ backgroundColor: theme.colors.error, width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' }}
                        onPress={confirmUndo}
                        activeOpacity={0.8}
                      >
                        <MaterialCommunityIcons name="undo-variant" size={20} color="#fff" />
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity
                      style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.outline + '25' }}
                      onPress={cancelUndo}
                    >
                      <MaterialCommunityIcons name="close" size={20} color={theme.colors.onSurface} />
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              {/* Ítems pagados */}
              {paidSettlements.map((s: any, idx: number) => {
                const isSelected = selectedUndoIds.has(s.id);
                return (
                  <TouchableOpacity
                    key={`paid_${s.id}_${idx}`}
                    activeOpacity={allowUndoPayments ? 0.7 : 1}
                    onPress={() => toggleUndoSelection(s.id)}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      paddingVertical: 10,
                      paddingHorizontal: 12,
                      marginBottom: 6,
                      backgroundColor: isSelected ? theme.colors.primary + '18' : theme.colors.successContainer + '25',
                      borderRadius: 10,
                      borderWidth: 1,
                      borderColor: isSelected ? theme.colors.primary + '60' : theme.colors.success + '30',
                    }}
                  >
                    {allowUndoPayments && (
                      <MaterialCommunityIcons
                        name={isSelected ? 'checkbox-marked-circle' : 'checkbox-blank-circle-outline'}
                        size={22}
                        color={theme.colors.primary}
                        style={{ marginRight: 10 }}
                      />
                    )}
                    {!allowUndoPayments && (
                      <TouchableOpacity
                        onPress={() => {
                          if (s.receiptImage) {
                            setSelectedImage(s.receiptImage);
                            setShowImageModal(true);
                          }
                        }}
                        disabled={!s.receiptImage}
                        style={{ marginRight: 10 }}
                      >
                        <MaterialCommunityIcons
                          name="file-image-outline"
                          size={22}
                          color={s.receiptImage ? theme.colors.primary : theme.colors.onSurfaceVariant + '50'}
                        />
                      </TouchableOpacity>
                    )}
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Text style={{ fontSize: 14, fontWeight: '600', color: theme.colors.onSurface }}>
                          {s.fromParticipantName}
                        </Text>
                        <MaterialCommunityIcons name="arrow-right" size={14} color={theme.colors.onSurfaceVariant} />
                        <Text style={{ fontSize: 14, fontWeight: '600', color: theme.colors.onSurface }}>
                          {s.toParticipantName}
                        </Text>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 }}>
                        <Text style={{ fontSize: 15, fontWeight: '700', color: theme.colors.success }}>
                          ${s.amount.toFixed(2)}
                        </Text>
                        {s.paidAt && (
                          <Text style={{ fontSize: 11, color: theme.colors.onSurfaceVariant }}>
                            {t('summary.paidOn')} {new Date(s.paidAt).toLocaleDateString()}
                          </Text>
                        )}
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </>
          );
        })()}

      </Card>
      </View>

      {/* Consolidaciones Aplicadas - Solo mostrar cuando hay consolidaciones */}
      {consolidationAssignments.length > 0 && (
        <Card style={{ marginBottom: 16, marginHorizontal: 16, borderTopWidth: 4, borderTopColor: '#4CAF50', overflow: 'hidden' }}>
          <TouchableOpacity
            onPress={() => setIsConsolidationSectionExpanded(v => !v)}
            activeOpacity={0.7}
            style={{ flexDirection: 'row', alignItems: 'center', marginBottom: isConsolidationSectionExpanded ? 12 : 0, gap: 8 }}
          >
            <MaterialCommunityIcons name="link-variant" size={20} color="#4CAF50" />
            <Text style={[styles.sectionTitle, { marginBottom: 0, flex: 1 }]}>{t('consolidation.title')}</Text>
            <MaterialCommunityIcons
              name={isConsolidationSectionExpanded ? 'chevron-up' : 'chevron-down'}
              size={20}
              color="#2196F3"
            />
          </TouchableOpacity>

          {isConsolidationSectionExpanded && (
          <View style={{ paddingBottom: 8 }}>
            <Text style={{ 
              fontSize: 14, 
              color: theme.colors.onSurfaceVariant, 
              marginBottom: 12,
              lineHeight: 20,
              fontStyle: 'italic'
            }}>
              {t('consolidation.description')}
            </Text>
            
            {(() => {
              try {
                console.log('🔍 Debug consolidación - dbSettlements:', dbSettlements?.length, 'assignments:', consolidationAssignments?.length);
              

              return getPayerGroups().map((typedGroup) => {
                const isExpanded = expandedPayerLists.has(typedGroup.payerId);
                const debtorCount = typedGroup.debtors.length;

                return (
                  <View
                    key={typedGroup.payerId}
                    style={{
                      paddingVertical: 12,
                      paddingHorizontal: 14,
                      backgroundColor: theme.colors.primaryContainer + '15',
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: theme.colors.primary + '20',
                      marginBottom: 10
                    }}
                  >
                    {/* Fila principal: nombre pagador + badge cantidad + chevron */}
                    <TouchableOpacity
                      onPress={() => togglePayerList(typedGroup.payerId)}
                      activeOpacity={0.7}
                      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
                    >
                      <Text style={{
                        fontSize: 16,
                        fontWeight: '700',
                        color: theme.colors.onSurface,
                        flex: 1,
                      }}>
                        {typedGroup.payerName}
                      </Text>

                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        {/* Badge con cantidad de deudores */}
                        <View style={{
                          backgroundColor: theme.colors.primary + '20',
                          borderRadius: 12,
                          paddingHorizontal: 8,
                          paddingVertical: 3,
                        }}>
                          <Text style={{
                            fontSize: 12,
                            fontWeight: '700',
                            color: theme.colors.primary,
                          }}>
                            {debtorCount} {debtorCount === 1 ? t('consolidation.debtor') : t('consolidation.debtors')}
                          </Text>
                        </View>
                        <MaterialCommunityIcons
                          name={isExpanded ? 'chevron-up' : 'chevron-down'}
                          size={18}
                          color={theme.colors.onSurfaceVariant}
                        />
                      </View>
                    </TouchableOpacity>

                    {/* Lista desplegable de deudores */}
                    {isExpanded && (
                      <View style={{ marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: theme.colors.primary + '20' }}>
                        {typedGroup.debtors.map((debtor: {debtorId: string, debtorName: string, amount: number}, index: number) => (
                          <View
                            key={debtor.debtorId}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              marginBottom: index < debtorCount - 1 ? 6 : 0,
                            }}
                          >
                            <Text style={{
                              fontSize: 14,
                              color: theme.colors.primary,
                              fontWeight: '700',
                              flex: 1,
                            }}>
                              • {debtor.debtorName}
                            </Text>
                            {debtor.amount > 0 && (
                              <Text style={{
                                fontSize: 14,
                                color: theme.colors.onSurfaceVariant,
                              }}>
                                ${formatCurrency(debtor.amount)}
                              </Text>
                            )}
                          </View>
                        ))}
                      </View>
                    )}
                  </View>
                );
              });
              } catch (error) {
                console.error('❌ Error en consolidación UI:', error);
                return (
                  <View style={{ padding: 16 }}>
                    <Text style={{ color: theme.colors.error, textAlign: 'center' }}>
                      {t('eventDetail.errorConsolidationUI')}
                    </Text>
                  </View>
                );
              }
            })()}
            
            {/* Información adicional sobre el impacto - Desplegable */}
            {(() => {
              const originalCount = settlements.length;
              const consolidatedCount = consolidatedSettlements.length;
              const reductionCount = originalCount - consolidatedCount;
              
              if (reductionCount > 0) {
                return (
                  <View style={{ 
                    backgroundColor: theme.colors.successContainer + '25',
                    borderRadius: 12,
                    marginTop: 8,
                    borderWidth: 1,
                    borderColor: theme.colors.success + '40'
                  }}>
                    {/* Header clickeable */}
                    <TouchableOpacity 
                      onPress={() => setIsOptimizationExpanded(!isOptimizationExpanded)}
                      style={{
                        flexDirection: 'row', 
                        alignItems: 'center', 
                        justifyContent: 'space-between',
                        padding: 14
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                        <MaterialCommunityIcons 
                          name="chart-line" 
                          size={18} 
                          color={theme.colors.success} 
                          style={{ marginRight: 8 }}
                        />
                        <Text style={{ 
                          fontSize: 14, 
                          fontWeight: '700', 
                          color: theme.colors.success 
                        }}>
                          {t('consolidation.optimization.title')}
                        </Text>
                      </View>
                      <MaterialCommunityIcons 
                        name={isOptimizationExpanded ? "chevron-up" : "chevron-down"} 
                        size={20} 
                        color={theme.colors.success}
                      />
                    </TouchableOpacity>
                    
                    {/* Contenido expandible */}
                    {isOptimizationExpanded && (
                      <View style={{ paddingHorizontal: 14, paddingBottom: 14 }}>
                        <Text style={{ 
                          fontSize: 13, 
                          color: theme.colors.onSuccessContainer,
                          lineHeight: 18,
                          marginBottom: 4
                        }}>
                          • <Text style={{ fontWeight: '600' }}>{t('consolidation.optimization.settlements')}</Text> {originalCount} → {consolidatedCount} 
                        </Text>
                        <Text style={{ 
                          fontSize: 12, 
                          color: theme.colors.onSuccessContainer,
                          lineHeight: 16,
                          fontStyle: 'italic'
                        }}>
                          {t('consolidation.optimization.eliminated', { 
                            count: reductionCount, 
                            plural: reductionCount !== 1 ? 's' : '' 
                          })}
                        </Text>
                      </View>
                    )}
                  </View>
                );
              }
              return null;
            })()}
          </View>
          )}
        </Card>
      )}

      {/* Gastos por Participante */}
      {(() => {
        const participantTotals = getParticipantTotals();

        return participantTotals.length > 0 && (
          <Card style={{ marginBottom: 16, marginHorizontal: 16, borderTopWidth: 4, borderTopColor: '#4CAF50', overflow: 'hidden' }}>
            <TouchableOpacity
              style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
              onPress={() => setIsParticipantStatsExpanded(v => !v)}
              activeOpacity={0.7}
            >
              <MaterialCommunityIcons name="account-group" size={18} color="#4CAF50" />
              <Text style={[styles.sectionTitle, { marginBottom: 0, flex: 1 }]}>{t('expenses.byParticipant')}</Text>
              <MaterialCommunityIcons
                name={isParticipantStatsExpanded ? 'chevron-up' : 'chevron-down'}
                size={20}
                color={theme.colors.onSurfaceVariant}
              />
            </TouchableOpacity>
            {isParticipantStatsExpanded && (
              <View style={{ marginTop: 12 }}>
            {participantTotals.map((data) => (
                <React.Fragment key={data.id}>
                  <View style={styles.categoryItem}>
                  <View style={styles.categoryInfo}>
                    <Text style={styles.categoryName}>
                      {data.name}
                    </Text>
                    <Text style={styles.categoryPercentage}>
                      {data.percentage.toFixed(1)}%
                    </Text>
                  </View>
                    <Text style={styles.categoryAmount}>
                      ${data.total.toFixed(2)} {event?.currency || 'USD'}
                    </Text>
                  </View>
                </React.Fragment>
              ))}
              </View>
            )}
          </Card>
        );
      })()}

      {/* Categorías de gastos */}
      {Object.keys(eventStats.categoryTotals).length > 0 && (
        <Card style={{ marginBottom: 16, marginHorizontal: 16, borderTopWidth: 4, borderTopColor: '#4CAF50', overflow: 'hidden' }}>
          <TouchableOpacity
            style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
            onPress={() => setIsCategoryStatsExpanded(v => !v)}
            activeOpacity={0.7}
          >
            <MaterialCommunityIcons name="tag-outline" size={18} color="#4CAF50" />
            <Text style={[styles.sectionTitle, { marginBottom: 0, flex: 1 }]}>{t('expenses.byCategory')}</Text>
            <MaterialCommunityIcons
              name={isCategoryStatsExpanded ? 'chevron-up' : 'chevron-down'}
              size={20}
              color={theme.colors.onSurfaceVariant}
            />
          </TouchableOpacity>
          {isCategoryStatsExpanded && (
            <View style={{ marginTop: 12 }}>
          {Object.entries(eventStats.categoryTotals).map(([category, total]) => (
            <React.Fragment key={category}>
              <View style={styles.categoryItem}>
              <View style={styles.categoryInfo}>
                <Text style={styles.categoryName}>
                  {category.charAt(0).toUpperCase() + category.slice(1)}
                </Text>
                <Text style={styles.categoryPercentage}>
                  {((total / eventStats.totalExpenses) * 100).toFixed(1)}%
                </Text>
              </View>
                <Text style={styles.categoryAmount}>
                  ${total.toFixed(2)} {event?.currency || 'USD'}
                </Text>
              </View>
            </React.Fragment>
          ))}
            </View>
          )}
        </Card>
      )}


      </ScrollView>
    </View>
    );
  };

  const handleTogglePayment = async (paymentId: string, currentStatus: boolean) => {
    try {
      await updatePayment(paymentId, { isConfirmed: !currentStatus });
      await loadEventData();
    } catch (error) {
      showAlert({ type: 'error', title: t('common.error'), message: t('message.paymentStateError') });
    }
  };

  const handleAddReceiptToPayment = async (paymentId: string) => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.8,
      });

      if (!result.canceled && result.assets[0]) {
        await updatePayment(paymentId, { receiptImage: result.assets[0].uri });
        await loadEventData();
        showAlert({ type: 'success', title: t('success'), message: t('message.receiptAddedSuccess') });
      }
    } catch (error) {
      showAlert({ type: 'error', title: t('error'), message: t('message.receiptAddedError') });
    }
  };

  const handleCreatePaymentsFromSettlements = async () => {
    if (settlements.length === 0) {
      showAlert({ type: 'error', title: t('message.noSettlements'), message: t('message.noSettlementsDesc') });
      return;
    }

    console.log(`💳 Creating ${settlements.length} payments from settlements...`);
    
    showAlert({ type: 'confirm', title: t('message.createPaymentsTitle'), message: t('eventDetail.createPaymentsDesc', { count: settlements.length, plural: settlements.length > 1 ? 's' : '' }), buttons: [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('message.create'),
          onPress: async () => {
            try {
              let createdCount = 0;
              for (const settlement of settlements) {
                const newPayment: Payment = {
                  id: generateId(),
                  eventId,
                  fromParticipantId: settlement.fromParticipantId,
                  toParticipantId: settlement.toParticipantId,
                  amount: settlement.amount,
                  date: new Date().toISOString(),
                  notes: t('message.paymentFromSettlement'),
                  isConfirmed: false,
                  createdAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString()
                };
                console.log(`💳 Creating payment ${createdCount + 1}/${settlements.length}:`, newPayment);
                await createPayment(newPayment);
                createdCount++;
              }
              console.log(`✅ Created ${createdCount} payments, reloading event data...`);
              await loadEventData();
              console.log(`✅ Event data reloaded`);
              showAlert({ type: 'success', title: t('common.success'), message: `${settlements.length} ${settlements.length > 1 ? t('message.paymentsCreatedPlural') : t('message.paymentsCreated')}` });
            } catch (error) {
              console.error('❌ Error creating payments from settlements:', error);
              showAlert({ type: 'error', title: t('common.error'), message: t('message.couldNotCreatePayments') });
            }
          }
        }
      ] });
  };

  const renderPagosTab = () => {
    const totalPending = eventPayments
      .filter(p => !p.isConfirmed)
      .reduce((sum, p) => sum + p.amount, 0);
    
    const totalPaid = eventPayments
      .filter(p => p.isConfirmed)
      .reduce((sum, p) => sum + p.amount, 0);

    return (
      <ScrollView style={styles.tabContent}>
        {/* Estadísticas de pagos */}
        <Card style={{ marginBottom: 16, marginHorizontal: 16 }}>
          <Text style={styles.sectionTitle}>{t('eventDetail.paymentsTitle')}</Text>
          <View style={styles.paymentStatsContainer}>
            <View style={styles.paymentStatItem}>
              <MaterialCommunityIcons name="clock-outline" size={32} color={theme.colors.warning} />
              <Text style={styles.paymentStatValue}>
                ${totalPending.toFixed(2)}
              </Text>
              <Text style={styles.paymentStatLabel}>{t('eventDetail.paymentsPending')}</Text>
            </View>
            <View style={styles.paymentStatItem}>
              <MaterialCommunityIcons name="check-circle" size={32} color={theme.colors.success} />
              <Text style={styles.paymentStatValue}>
                ${totalPaid.toFixed(2)}
              </Text>
              <Text style={styles.paymentStatLabel}>{t('eventDetail.paymentsPaid')}</Text>
            </View>
          </View>
        </Card>

        {/* Botón para crear pagos desde liquidaciones */}
        {settlements.length > 0 && (
          <Button
            title={t('eventDetail.createPaymentsButton', { count: settlements.length, plural: settlements.length > 1 ? 's' : '' })}
            onPress={handleCreatePaymentsFromSettlements}
            style={{ marginBottom: 16 }}
          />
        )}

        {/* Lista de pagos */}
        <Card>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>
              💸 {t('eventDetail.paymentsListTitle')} ({eventPayments.length})
            </Text>
          </View>

          {eventPayments.length > 0 ? (
            <View style={styles.paymentsContainer}>
              {eventPayments.map((payment) => {
                const fromParticipant = eventParticipants.find(p => p.id === payment.fromParticipantId);
                const toParticipant = eventParticipants.find(p => p.id === payment.toParticipantId);

                return (
                  <React.Fragment key={payment.id}>
                    <View style={styles.paymentItem}>
                    <View style={styles.paymentHeader}>
                      <View style={styles.paymentParticipants}>
                        <Text style={styles.paymentFromTo}>
                          {fromParticipant?.name} → {toParticipant?.name}
                        </Text>
                        <Text style={styles.paymentAmount}>
                          ${payment.amount.toFixed(2)} {event?.currency || 'USD'}
                        </Text>
                      </View>
                      <AppSwitch
                        value={payment.isConfirmed || false}
                        onValueChange={() => handleTogglePayment(payment.id, payment.isConfirmed || false)}
                        trackColor={{ false: theme.colors.outline, true: theme.colors.success }}
                        thumbColor={payment.isConfirmed ? theme.colors.onPrimary : theme.colors.surfaceVariant}
                      />
                    </View>

                    <Text style={styles.paymentDate}>
                      📅 {new Date(payment.date).toLocaleDateString('es-ES')}
                    </Text>

                    {payment.notes && (
                      <Text style={styles.paymentNotes}>
                        📝 {payment.notes}
                      </Text>
                    )}

                    {/* Comprobante */}
                    <View style={styles.receiptSection}>
                      {payment.receiptImage ? (
                        <TouchableOpacity
                          style={styles.receiptThumbnailContainer}
                          onPress={() => {
                            setSelectedImage(payment.receiptImage!);
                            setShowImageModal(true);
                          }}
                        >
                          <ReceiptImage
                            uri={payment.receiptImage}
                            style={styles.receiptThumbnail}
                          />
                          <Text style={styles.receiptLabel}>{t('eventDetail.viewReceipt')}</Text>
                        </TouchableOpacity>
                      ) : (
                        <TouchableOpacity
                          style={styles.addReceiptButton}
                          onPress={() => handleAddReceiptToPayment(payment.id)}
                        >
                          <MaterialCommunityIcons name="camera-plus" size={24} color={theme.colors.primary} />
                          <Text style={styles.addReceiptText}>{t('eventDetail.addReceipt')}</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                  </React.Fragment>
                );
              })}
            </View>
          ) : (
            <View style={styles.emptyContainer}>
              <MaterialCommunityIcons 
                name="cash-multiple" 
                size={64} 
                color={theme.colors.outline} 
                style={styles.emptyIcon}
              />
              <Text style={styles.emptyText}>{t('eventDetail.noPaymentsTitle')}</Text>
              <Text style={styles.emptySubtext}>
                {settlements.length > 0 
                  ? t('eventDetail.noPaymentsSubtitle1') 
                  : t('eventDetail.noPaymentsSubtitle2')}
              </Text>
            </View>
          )}
        </Card>
      </ScrollView>
    );
  };

  // ==================== Organización (actividades) ====================

  const getParticipantById = (id: string) =>
    eventParticipants.find((p) => p.id === id);

  const openAddActivity = () => {
    setEditingActivity(null);
    setActivityTitleInput('');
    setActivityDescInput('');
    setActivityIconInput('');
    setActivityAssigneeIds(new Set());
    setShowActivityModal(true);
  };

  const openEditActivity = (activity: Activity) => {
    setEditingActivity(activity);
    setActivityTitleInput(activity.title);
    setActivityDescInput(activity.description || '');
    setActivityIconInput(activity.icon || '');
    setShowActivityModal(true);
  };

  const toggleActivityAssignee = (participantId: string) => {
    setActivityAssigneeIds((prev) => {
      const next = new Set(prev);
      if (next.has(participantId)) next.delete(participantId);
      else next.add(participantId);
      return next;
    });
  };

  const handleSaveActivity = async () => {
    if (!isEditable) {
      showAlert(isViewerReadOnly
        ? { type: 'warning', title: t('message.sharedViewerReadOnly'), message: t('message.sharedViewerReadOnlyDesc') }
        : { type: 'warning', title: t('message.eventNotEditable'), message: t('message.canOnlyAddExpensesActive') });
      return;
    }
    const title = activityTitleInput.trim();
    if (!title) return;
    setIsSavingActivity(true);
    try {
      const description = activityDescInput.trim();
      if (editingActivity) {
        await updateActivity(editingActivity.id, { title, description, icon: activityIconInput });
      } else {
        const now = new Date().toISOString();
        await addActivity({
          id: generateId(),
          eventId,
          title,
          description,
          icon: activityIconInput || undefined,
          position: eventActivities.length,
          createdByUserId: user?.id,
          createdAt: now,
          updatedAt: now,
          assignedParticipantIds: [],
        });
      }
      setShowActivityModal(false);
      await loadEventData();
    } catch (e) {
      console.error('Error saving activity:', e);
    } finally {
      setIsSavingActivity(false);
    }
  };

  // ── Asignación de participantes (al presionar la card) ──────────────────
  const openAssignModal = (activity: Activity) => {
    setAssignActivity(activity);
    setActivityAssigneeIds(new Set(activity.assignedParticipantIds || []));
    setShowAssignModal(true);
  };

  const handleSaveAssign = async () => {
    if (!isEditable) {
      showAlert(isViewerReadOnly
        ? { type: 'warning', title: t('message.sharedViewerReadOnly'), message: t('message.sharedViewerReadOnlyDesc') }
        : { type: 'warning', title: t('message.eventNotEditable'), message: t('message.canOnlyAddExpensesActive') });
      return;
    }
    if (!assignActivity) return;
    setIsSavingAssign(true);
    try {
      await setActivityAssignees(assignActivity.id, Array.from(activityAssigneeIds));
      setShowAssignModal(false);
      setAssignActivity(null);
      await loadEventData();
    } catch (e) {
      console.error('Error saving assignees:', e);
    } finally {
      setIsSavingAssign(false);
    }
  };

  const handleDeleteActivity = (activity: Activity) => {
    if (!isEditable) {
      showAlert(isViewerReadOnly
        ? { type: 'warning', title: t('message.sharedViewerReadOnly'), message: t('message.sharedViewerReadOnlyDesc') }
        : { type: 'warning', title: t('message.eventNotEditable'), message: t('message.canOnlyDeleteExpensesActive') });
      return;
    }
    showAlert({
      type: 'destructive',
      title: t('organization.deleteTitle'),
      message: t('organization.deleteMessage', { title: activity.title }),
      buttons: [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteActivity(activity.id);
              setShowActivityModal(false);
              await loadEventData();
            } catch (e) {
              console.error('Error deleting activity:', e);
            }
          },
        },
      ],
    });
  };

  // ── Selección múltiple de tareas ────────────────────────────────────────
  const enterActivitySelectMode = (activityId?: string) => {
    setIsActivitySelectMode(true);
    setSelectedActivityIds(activityId ? new Set([activityId]) : new Set());
  };

  const exitActivitySelectMode = () => {
    setIsActivitySelectMode(false);
    setSelectedActivityIds(new Set());
  };

  const toggleActivitySelection = (activityId: string) => {
    setSelectedActivityIds((prev) => {
      const next = new Set(prev);
      if (next.has(activityId)) next.delete(activityId);
      else next.add(activityId);
      return next;
    });
  };

  const handleBulkDeleteActivities = () => {
    const count = selectedActivityIds.size;
    if (count === 0) return;
    showAlert({
      type: 'destructive',
      title: t('organization.deleteSelectedTitle'),
      message: t('organization.deleteSelectedMessage', { count, plural: count !== 1 ? 's' : '' }),
      buttons: [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            showAlert({ type: 'warning', isLoading: true, title: t('common.processing') });
            try {
              for (const id of selectedActivityIds) {
                await deleteActivity(id);
              }
              await loadEventData();
              exitActivitySelectMode();
              dismissAlert();
            } catch (e: any) {
              console.error('Error bulk deleting activities:', e);
              dismissAlert();
              showAlert({ type: 'error', title: t('common.error'), message: e?.message || '' });
            }
          },
        },
      ],
    });
  };

  const openTemplateModal = async () => {
    try {
      const templates = user?.id ? await getActivityTemplates(user.id) : [];
      setCustomTemplates(templates);
    } catch {
      setCustomTemplates([]);
    }
    setShowTemplateModal(true);
  };

  const refreshTemplates = async () => {
    if (!user?.id) return;
    try {
      const templates = await getActivityTemplates(user.id);
      setCustomTemplates(templates);
    } catch {
      /* noop */
    }
  };

  const applyTemplateTasks = async (tasks: string[]) => {
    if (tasks.length === 0) return;
    setApplyingTemplate(true);
    try {
      const now = new Date().toISOString();
      let pos = eventActivities.length;
      for (const task of tasks) {
        await addActivity({
          id: generateId(),
          eventId,
          title: task,
          position: pos++,
          createdByUserId: user?.id,
          createdAt: now,
          updatedAt: now,
          assignedParticipantIds: [],
        });
      }
      setShowTemplateModal(false);
      await loadEventData();
    } catch (e) {
      console.error('Error applying template:', e);
    } finally {
      setApplyingTemplate(false);
    }
  };

  const handleSaveCurrentAsTemplate = () => {
    if (!user?.id || eventActivities.length === 0) return;
    setNewTemplateName(event?.name || '');
    setShowSaveTemplateModal(true);
  };

  const confirmSaveTemplate = async () => {
    const name = newTemplateName.trim();
    if (!name || !user?.id) return;
    try {
      await addActivityTemplate({
        id: generateId(),
        userId: user.id,
        name,
        tasks: eventActivities.map((a) => a.title),
      });
      await refreshTemplates();
      setShowSaveTemplateModal(false);
      setNewTemplateName('');
    } catch (e) {
      console.error('Error saving template:', e);
      showAlert({ type: 'error', title: t('common.error'), message: (e as any)?.message || '' });
    }
  };

  // ── Editor de plantillas (crear/editar) ─────────────────────────────────
  const openTemplateEditor = (template: ActivityTemplate | null) => {
    setEditingTemplate(template);
    setTemplateEditorName(template?.name || '');
    setTemplateEditorTasks(template ? [...template.tasks] : []);
    setTemplateEditorNewTask('');
    setShowTemplateEditor(true);
  };

  const addTemplateEditorTask = () => {
    const task = templateEditorNewTask.trim();
    if (!task) return;
    setTemplateEditorTasks((prev) => [...prev, task]);
    setTemplateEditorNewTask('');
  };

  const removeTemplateEditorTask = (index: number) => {
    setTemplateEditorTasks((prev) => prev.filter((_, i) => i !== index));
  };

  const saveTemplateEditor = async () => {
    const name = templateEditorName.trim();
    if (!name || !user?.id || templateEditorTasks.length === 0) return;
    setIsSavingTemplate(true);
    try {
      if (editingTemplate) {
        await updateActivityTemplate(editingTemplate.id, { name, tasks: templateEditorTasks });
      } else {
        await addActivityTemplate({
          id: generateId(),
          userId: user.id,
          name,
          tasks: templateEditorTasks,
        });
      }
      await refreshTemplates();
      setShowTemplateEditor(false);
      setEditingTemplate(null);
    } catch (e) {
      console.error('Error saving template editor:', e);
      showAlert({ type: 'error', title: t('common.error'), message: (e as any)?.message || '' });
    } finally {
      setIsSavingTemplate(false);
    }
  };

  const handleDeleteTemplate = (template: ActivityTemplate) => {
    showAlert({
      type: 'destructive',
      title: t('organization.deleteTemplateTitle'),
      message: t('organization.deleteTemplateMessage', { name: template.name }),
      buttons: [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteActivityTemplate(template.id);
              await refreshTemplates();
            } catch (e) {
              console.error('Error deleting template:', e);
            }
          },
        },
      ],
    });
  };

  const renderAssigneeAvatars = (participantIds: string[]) => {
    if (!participantIds || participantIds.length === 0) {
      return (
        <Text style={styles.activityNoAssignees}>{t('organization.unassigned')}</Text>
      );
    }
    const maxShown = 3;
    const shown = participantIds.slice(0, maxShown);
    const overflow = participantIds.length - shown.length;
    return (
      <View style={styles.activityAvatarsRow}>
        {shown.map((pid) => {
          const p = getParticipantById(pid);
          const initial = (p?.name || '?').charAt(0).toUpperCase();
          return (
            <View key={pid} style={styles.activityAvatar}>
              {p?.avatar ? (
                <Avatar name={shortName(p)} image={p.avatar} size="small" />
              ) : (
                <Text style={styles.activityAvatarText}>{initial}</Text>
              )}
            </View>
          );
        })}
        {overflow > 0 && (
          <View style={[styles.activityAvatar, styles.activityAvatarOverflow]}>
            <Text style={styles.activityAvatarText}>+{overflow}</Text>
          </View>
        )}
      </View>
    );
  };

  const toggleAllActivities = () => {
    const all = eventActivities.length > 0 && eventActivities.every((a) => selectedActivityIds.has(a.id));
    setSelectedActivityIds(all ? new Set() : new Set(eventActivities.map((a) => a.id)));
  };

  const renderOrganizacionTab = () => {
    if (isModern) {
      return (
        <View style={styles.tabContent}>
          <ModernOrganizationView
            strings={ms}
            barRef={edOrgBarRef}
            listRef={edOrgListRef}
            activities={eventActivities}
            editable={isEditable}
            nameOf={id => { const found = getParticipantById(id); return found ? displayName(found) : undefined; }}
            selectMode={isActivitySelectMode}
            selectedIds={selectedActivityIds}
            onStartSelect={enterActivitySelectMode}
            onCancelSelect={exitActivitySelectMode}
            onToggleSelect={toggleActivitySelection}
            onToggleAll={toggleAllActivities}
            onDeleteSelected={handleBulkDeleteActivities}
            onAdd={openAddActivity}
            onTemplates={openTemplateModal}
            onAssign={openAssignModal}
            onEdit={openEditActivity}
            onDelete={handleDeleteActivity}
          />
        </View>
      );
    }
    const allSelected = eventActivities.length > 0 && eventActivities.every((a) => selectedActivityIds.has(a.id));
    return (
      <View style={styles.tabContent}>
        {/* ══ Encabezado con acciones (armónico con Gastos/Participantes) ══ */}
        <View style={{ marginHorizontal: 16, marginTop: 12 }}>
          <Card style={{ borderTopWidth: 4, borderTopColor: '#FF6F00', overflow: 'hidden', marginBottom: 8 }}>
            <Text style={styles.organizationSubtitle}>{t('organization.subtitle')}</Text>
            <View style={{ height: 1, backgroundColor: theme.colors.outline + '25', marginTop: 8, marginBottom: 10 }} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              {isActivitySelectMode ? (
                <>
                  <TouchableOpacity
                    style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}
                    onPress={toggleAllActivities}
                    activeOpacity={0.7}
                  >
                    <MaterialCommunityIcons
                      name={allSelected ? 'checkbox-marked-circle' : selectedActivityIds.size > 0 ? 'minus-circle-outline' : 'checkbox-blank-circle-outline'}
                      size={22}
                      color="#FF6F00"
                      style={{ marginRight: 8 }}
                    />
                    <Text style={[styles.sectionTitle, { marginBottom: 0 }]}>
                      {selectedActivityIds.size > 0
                        ? t('organization.selectedCount', { count: selectedActivityIds.size })
                        : t('organization.selectAll')}
                    </Text>
                  </TouchableOpacity>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    {selectedActivityIds.size > 0 && (
                      <TouchableOpacity
                        style={{ backgroundColor: theme.colors.error, width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' }}
                        onPress={handleBulkDeleteActivities}
                      >
                        <MaterialCommunityIcons name="delete-outline" size={20} color="#fff" />
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity
                      style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.outline + '25' }}
                      onPress={exitActivitySelectMode}
                    >
                      <MaterialCommunityIcons name="close" size={20} color={theme.colors.onSurface} />
                    </TouchableOpacity>
                  </View>
                </>
              ) : (
                <>
                  <View style={styles.organizationTitleGroup}>
                    <MaterialCommunityIcons name="clipboard-list-outline" size={18} color="#FF6F00" />
                    <Text style={[styles.sectionTitle, { marginBottom: 0, flexShrink: 1 }]} numberOfLines={1}>
                      {t('organization.title')} ({eventActivities.length})
                    </Text>
                  </View>
                  {isEditable && (
                    <View style={styles.organizationActionsRow}>
                      <TouchableOpacity
                        style={styles.organizationAddBtn}
                        onPress={openAddActivity}
                        activeOpacity={0.7}
                      >
                        <MaterialCommunityIcons name="plus" size={18} color="#fff" />
                        <Text style={styles.organizationAddBtnText}>{t('add')}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.organizationIconBtn, { backgroundColor: '#FF6F0015' }]}
                        onPress={openTemplateModal}
                        activeOpacity={0.7}
                      >
                        <MaterialCommunityIcons name="clipboard-text-multiple-outline" size={20} color="#FF6F00" />
                      </TouchableOpacity>
                      {eventActivities.length > 0 && (
                        <TouchableOpacity
                          style={[styles.organizationIconBtn, { backgroundColor: theme.colors.error + '15' }]}
                          onPress={() => enterActivitySelectMode()}
                          activeOpacity={0.7}
                        >
                          <MaterialCommunityIcons name="trash-can-outline" size={20} color={theme.colors.error} />
                        </TouchableOpacity>
                      )}
                    </View>
                  )}
                </>
              )}
            </View>
          </Card>
        </View>

        {/* ══ Lista de actividades ══ */}
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 24 }}>
          {eventActivities.length === 0 ? (
            <Card style={{ marginHorizontal: 16, marginBottom: 16, borderTopWidth: 4, borderTopColor: '#FF6F00', overflow: 'hidden' }}>
              <View style={styles.organizationEmpty}>
                <MaterialCommunityIcons name="clipboard-list-outline" size={48} color={theme.colors.onSurfaceVariant} />
                <Text style={styles.organizationEmptyText}>{t('organization.empty')}</Text>
              </View>
            </Card>
          ) : (
            <View>
              {eventActivities.map((activity) => {
                const isSelected = selectedActivityIds.has(activity.id);
                return (
                  <TouchableOpacity
                    key={activity.id}
                    activeOpacity={0.8}
                    onPress={() => {
                      if (!isEditable) return;
                      if (isActivitySelectMode) toggleActivitySelection(activity.id);
                      else openAssignModal(activity);
                    }}
                    onLongPress={() => {
                      if (isEditable && !isActivitySelectMode) enterActivitySelectMode(activity.id);
                    }}
                  >
                    <Card style={[styles.activityCard, isActivitySelectMode && isSelected && { borderColor: '#FF6F00', borderWidth: 1.5 }]}>
                      <View style={styles.activityRow}>
                        {isActivitySelectMode && (
                          <MaterialCommunityIcons
                            name={isSelected ? 'checkbox-marked' : 'checkbox-blank-outline'}
                            size={22}
                            color={isSelected ? '#FF6F00' : theme.colors.onSurfaceVariant}
                            style={{ marginRight: 8 }}
                          />
                        )}
                        <View style={styles.activityInfo}>
                          <Text style={styles.activityTitle}>{activity.title}</Text>
                          {!!activity.description && (
                            <Text style={styles.activityDescription} numberOfLines={2}>{activity.description}</Text>
                          )}
                          {renderAssigneeAvatars(activity.assignedParticipantIds || [])}
                        </View>
                        {isEditable && !isActivitySelectMode && (
                          <View style={styles.activityRowActions}>
                            <TouchableOpacity onPress={() => openEditActivity(activity)} style={styles.activityIconBtn}>
                              <MaterialCommunityIcons name="pencil-outline" size={20} color={theme.colors.primary} />
                            </TouchableOpacity>
                            <TouchableOpacity onPress={() => handleDeleteActivity(activity)} style={styles.activityIconBtn}>
                              <MaterialCommunityIcons name="trash-can-outline" size={20} color={theme.colors.error} />
                            </TouchableOpacity>
                          </View>
                        )}
                      </View>
                    </Card>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </ScrollView>
      </View>
    );
  };

  /** Por qué no se puede cargar o editar en esta pestaña (el aviso de "solo vista" va aparte) */
  const renderStatusNotice = () => {
    const what = ({ participantes: ms.whatParticipants, gastos: ms.whatExpenses, organizacion: ms.whatActivities } as Record<string, string>)[activeTab];
    if (!isModern || !what || isEditable || isViewerReadOnly) return null;
    const text = (!canManageEvent ? ms.onlyOwner : isClosed ? ms.toReactivate : ms.toUnlock).replace('{what}', what);
    return (
      <StatusNotice
        title={isClosed ? ms.closedTitle : isLocked ? ms.lockedTitle : ms.otherTitle}
        text={text.charAt(0).toUpperCase() + text.slice(1)}
        color={isClosed ? theme.colors.onSurfaceVariant : theme.colors.warning}
      />
    );
  };

  const renderTabContent = () => {
    switch (activeTab) {
      case 'gastos':
        return renderGastosTab();
      case 'participantes':
        return renderParticipantesTab();
      case 'resumen':
        return renderResumenTab();
      case 'organizacion':
        return renderOrganizacionTab();
      default:
        return renderGastosTab();
    }
  };

  const handleEditEvent = () => {
    if (!event) return;
    if (!canManageEvent) {
      showAlert({ type: 'warning', title: t('message.sharedEditorRole'), message: t('message.sharedEditorNoEventSettings') });
      return;
    }
    (navigation as any).navigate('CreateEvent', { eventId: event.id, mode: 'edit' });
  };

  const handleDeleteEvent = () => {
    if (!event) return;
    if (!canManageEvent) {
      showAlert({ type: 'warning', title: t('message.sharedEditorRole'), message: t('message.sharedEditorNoEventSettings') });
      return;
    }
    showAlert({ type: 'destructive', title: t('events.deleteTitle'), message: t('events.deleteMessage', { name: event.name }), buttons: [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteEvent(event.id);
              showAlert({ type: 'success', title: t('common.success'), message: t('message.eventDeleted'), buttons: [{ text: 'OK', onPress: () => navigation.goBack() }] });
            } catch (error) {
              showAlert({ type: 'error', title: t('common.error'), message: t('message.eventDeletedError') });
            }
          }
        }
      ] });
  };

  const showEventOptions = () => {
    if (!event) return;
    showAlert({ type: 'destructive', title: t('events.optionsTitle'), message: t('events.optionsMessage', { name: event.name }), buttons: [
        {
          text: t('events.editEvent'),
          onPress: handleEditEvent
        },
        {
          text: t('events.deleteEvent'),
          onPress: handleDeleteEvent,
          style: 'destructive'
        },
        {
          text: t('common.cancel'),
          style: 'cancel'
        }
      ] });
  };

  if (!event && isInitialLoading) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  if (!event) {
    return (
      <View style={styles.container}>
        <View style={styles.errorContainer}>
          <MaterialCommunityIcons name="alert-circle" size={48} color={theme.colors.error} />
          <Text style={styles.errorText}>{t('message.eventNotFound')}</Text>
          <Button
            title={t('common.back')}
            onPress={() => navigation.goBack()}
            style={styles.errorButton}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <View ref={edHeaderRef} collapsable={false}>
        <HeaderBar
          title={event.name}
          titleAlignment="left"
          showBackButton={!isModern && Platform.OS === 'web'}
          onLeftPress={!isModern && Platform.OS === 'web' ? () => navigation.goBack() : undefined}
          showThemeToggle={true}
          showLanguageSelector={true}
          showHelp={true}
          showLogout={true}
          useDynamicColors={true}
          elevation={true}
          onHelpPress={() => {
            setActiveTab('resumen');
            if (isModern) setModernTourStep(0);
            else { setEdTourStep(0); setEdTourVisible(true); }
          }}
        />
      </View>
      
      <View style={[styles.safeContent, { paddingBottom: Math.max(insets.bottom, 20) }]}>
        {/* Banner de solo lectura (evento compartido con rol viewer) */}
        {isModern && isViewerReadOnly && (
          <Notice icon="eye-outline" color={theme.colors.warning} text={t('message.sharedViewerReadOnlyDesc')} />
        )}
        {isModern && isSharedEditor && (
          <Notice icon="pencil-outline" color={theme.colors.primary} text={t('message.sharedEditorNoParticipants')} />
        )}
        {!isModern && isViewerReadOnly && (
          <View style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            marginHorizontal: 16,
            marginTop: 10,
            paddingVertical: 8,
            paddingHorizontal: 12,
            borderRadius: 10,
            backgroundColor: theme.colors.warning + '22',
            borderWidth: 1,
            borderColor: theme.colors.warning + '55',
          }}>
            <MaterialCommunityIcons name="eye-outline" size={18} color={theme.colors.warning} />
            <Text style={{ color: theme.colors.onSurface, fontSize: 12, flex: 1 }}>
              {t('message.sharedViewerReadOnlyDesc')}
            </Text>
          </View>
        )}

        {/* Banner informativo (evento compartido con rol editor) */}
        {!isModern && isSharedEditor && (
          <View style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            marginHorizontal: 16,
            marginTop: 10,
            paddingVertical: 8,
            paddingHorizontal: 12,
            borderRadius: 10,
            backgroundColor: theme.colors.primary + '18',
            borderWidth: 1,
            borderColor: theme.colors.primary + '44',
          }}>
            <MaterialCommunityIcons name="pencil-outline" size={18} color={theme.colors.primary} />
            <Text style={{ color: theme.colors.onSurface, fontSize: 12, flex: 1 }}>
              {t('message.sharedEditorNoParticipants')}
            </Text>
          </View>
        )}

        {/* Tab Bar */}
        {renderTabBar()}

        {/* Tab Content */}
        {renderStatusNotice()}
        {renderTabContent()}

        {/* Sin flecha en el título: en web se vuelve desde abajo (en Android, con el botón atrás) */}
        {isModern && Platform.OS === 'web' && (
          <TouchableOpacity
            style={{ marginHorizontal: 16, marginTop: 8, minHeight: 48, borderRadius: 24, borderWidth: 1, borderColor: theme.colors.outline, alignItems: 'center', justifyContent: 'center' }}
            onPress={() => navigation.goBack()}
            accessibilityRole="button"
          >
            <Text style={{ fontSize: 15, fontWeight: '700', color: theme.colors.onSurface }}>{ms.backToEvents}</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Tour guiado */}
      <TutorialOverlay
        visible={edTourVisible && !isModern}
        steps={[
          { ref: edInfoRef,               titleKey: 'tour.eventdetail.info.title',           descKey: 'tour.eventdetail.info.desc',           popupPosition: 'below' },
          { ref: edEventActionsRef,       titleKey: 'tour.eventdetail.eventActions.title',   descKey: 'tour.eventdetail.eventActions.desc',   popupPosition: 'above' },
          { ref: edSettlementsRef,        titleKey: 'tour.eventdetail.settlements.title',    descKey: 'tour.eventdetail.settlements.desc',    popupPosition: 'center' },
          { ref: edParticipantActionsRef, titleKey: 'tour.eventdetail.participantActions.title', descKey: 'tour.eventdetail.participantActions.desc', popupPosition: 'below', onBeforeShow: () => setActiveTab('participantes'), delay: 350 },
          { ref: edParticipantsRef,       titleKey: 'tour.eventdetail.participants.title',   descKey: 'tour.eventdetail.participants.desc',   popupPosition: 'center' },
          { ref: edExpenseFiltersRef,     titleKey: 'tour.eventdetail.expenseFilters.title', descKey: 'tour.eventdetail.expenseFilters.desc', popupPosition: 'below', onBeforeShow: () => setActiveTab('gastos'), delay: 350 },
          { ref: edExpensesRef,           titleKey: 'tour.eventdetail.expensesList.title',   descKey: 'tour.eventdetail.expensesList.desc',   popupPosition: 'center' },
        ]}
        currentStep={edTourStep}
        onNext={handleEdTourNext}
        onPrev={handleEdTourPrev}
        onClose={handleEdTourClose}
      />
      <TutorialOverlay
        visible={isModern && modernTourStep !== null}
        steps={[
          { ref: edInfoRef,         titleKey: 'tour.eventDetailModern.info.title',        descKey: 'tour.eventDetailModern.info.desc',        popupPosition: 'below', onBeforeShow: () => setActiveTab('resumen') },
          { ref: edEventActionsRef, titleKey: 'tour.eventDetailModern.actions.title',     descKey: 'tour.eventDetailModern.actions.desc',     popupPosition: 'below' },
          { ref: edSettlementsRef,  titleKey: 'tour.eventDetailModern.settlements.title', descKey: 'tour.eventDetailModern.settlements.desc', popupPosition: 'center', onBeforeShow: () => setActiveTab('resumen') },
          { ref: edParticipantsRef, titleKey: 'tour.eventDetailModern.participants.title', descKey: 'tour.eventDetailModern.participants.desc', popupPosition: 'center', onBeforeShow: () => setActiveTab('participantes'), delay: 350 },
          ...(canManageParticipants ? [{ ref: edParticipantActionsRef, titleKey: 'tour.eventDetailModern.participantBar.title', descKey: 'tour.eventDetailModern.participantBar.desc', popupPosition: 'above' as const }] : []),
          { ref: edExpensesRef,     titleKey: 'tour.eventDetailModern.expenses.title',    descKey: 'tour.eventDetailModern.expenses.desc',    popupPosition: 'center', onBeforeShow: () => setActiveTab('gastos'), delay: 350 },
          ...(isEditable ? [{ ref: edExpenseBarRef, titleKey: 'tour.eventDetailModern.expenseBar.title', descKey: 'tour.eventDetailModern.expenseBar.desc', popupPosition: 'above' as const }] : []),
          { ref: edOrgListRef,      titleKey: 'tour.eventDetailModern.activities.title',  descKey: 'tour.eventDetailModern.activities.desc',  popupPosition: 'center', onBeforeShow: () => setActiveTab('organizacion'), delay: 350 },
          ...(isEditable ? [{ ref: edOrgBarRef, titleKey: 'tour.eventDetailModern.activityBar.title', descKey: 'tour.eventDetailModern.activityBar.desc', popupPosition: 'above' as const }] : []),
        ]}
        currentStep={modernTourStep ?? 0}
        onNext={() => setModernTourStep(step => (step ?? 0) + 1)}
        onPrev={() => setModernTourStep(step => Math.max(0, (step ?? 0) - 1))}
        onClose={() => { setModernTourStep(null); setActiveTab('resumen'); }}
      />

      {/* Add Participant Modal */}
      <AddParticipantModal
        modern={isModern}
        visible={showAddParticipantModal}
        onClose={() => setShowAddParticipantModal(false)}
        onAddParticipant={handleAddParticipant}
        currentParticipants={eventParticipants}
        hasExpenses={eventExpenses.length > 0}
      />

      {/* Modal Agregar/Editar Actividad (Organización) */}
      <Modal
        visible={showActivityModal && !isModern}
        animationType="slide"
        transparent
        onRequestClose={() => setShowActivityModal(false)}
      >
        <View style={styles.activityModalOverlay}>
          <View style={styles.activityModalContent}>
            <Text style={styles.activityModalTitle}>
              {editingActivity ? t('organization.editActivity') : t('organization.addActivity')}
            </Text>
            <Text style={styles.activityModalLabel}>{t('organization.activityTitleLabel')}</Text>
            <TextInput
              style={styles.activityModalInput}
              value={activityTitleInput}
              onChangeText={setActivityTitleInput}
              placeholder={t('organization.activityTitlePlaceholder')}
              placeholderTextColor={theme.colors.onSurfaceVariant}
              autoFocus
            />
            <Text style={styles.activityModalLabel}>{t('organization.activityDescLabel')}</Text>
            <TextInput
              style={[styles.activityModalInput, styles.activityModalTextArea]}
              value={activityDescInput}
              onChangeText={setActivityDescInput}
              placeholder={t('organization.activityDescPlaceholder')}
              placeholderTextColor={theme.colors.onSurfaceVariant}
              multiline
              numberOfLines={3}
              textAlignVertical="top"
            />
            {editingActivity && (
              <TouchableOpacity
                style={styles.activitySaveTemplateBtn}
                onPress={() => handleDeleteActivity(editingActivity)}
              >
                <MaterialCommunityIcons name="trash-can-outline" size={18} color={theme.colors.error} />
                <Text style={[styles.activitySaveTemplateText, { color: theme.colors.error }]}>
                  {t('organization.deleteActivity')}
                </Text>
              </TouchableOpacity>
            )}
            <View style={styles.activityModalActions}>
              <TouchableOpacity
                style={[styles.activityModalBtn, styles.activityModalBtnCancel]}
                onPress={() => setShowActivityModal(false)}
              >
                <Text style={styles.activityModalBtnCancelText}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.activityModalBtn,
                  styles.activityModalBtnSave,
                  (!activityTitleInput.trim() || isSavingActivity) && { opacity: 0.5 },
                ]}
                onPress={handleSaveActivity}
                disabled={!activityTitleInput.trim() || isSavingActivity}
              >
                <Text style={styles.activityModalBtnSaveText}>{t('common.save')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal Asignar Participantes a una tarea (al presionar la card) */}
      <Modal
        visible={showAssignModal && !isModern}
        animationType="slide"
        transparent
        onRequestClose={() => setShowAssignModal(false)}
      >
        <View style={styles.activityModalOverlay}>
          <View style={styles.activityModalContent}>
            <Text style={styles.activityModalTitle} numberOfLines={1}>
              {assignActivity?.title || ''}
            </Text>
            {!!assignActivity?.description && (
              <Text style={styles.activityDescription}>{assignActivity.description}</Text>
            )}
            <Text style={styles.activityModalLabel}>{t('organization.assignTo')}</Text>
            <ScrollView style={styles.activityAssigneeList}>
              {eventParticipants
                .filter((p) => !p.parentParticipantId)
                .map((p) => {
                  const selected = activityAssigneeIds.has(p.id);
                  return (
                    <TouchableOpacity
                      key={p.id}
                      style={styles.activityAssigneeItem}
                      onPress={() => !isViewerReadOnly && toggleActivityAssignee(p.id)}
                      disabled={isViewerReadOnly}
                    >
                      <MaterialCommunityIcons
                        name={selected ? 'checkbox-marked' : 'checkbox-blank-outline'}
                        size={22}
                        color={selected ? '#FF6F00' : theme.colors.onSurfaceVariant}
                      />
                      <Text style={styles.activityAssigneeName}>{displayName(p)}</Text>
                    </TouchableOpacity>
                  );
                })}
            </ScrollView>
            <View style={styles.activityModalActions}>
              <TouchableOpacity
                style={[styles.activityModalBtn, styles.activityModalBtnCancel]}
                onPress={() => setShowAssignModal(false)}
              >
                <Text style={styles.activityModalBtnCancelText}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.activityModalBtn,
                  styles.activityModalBtnSave,
                  isSavingAssign && { opacity: 0.5 },
                ]}
                onPress={handleSaveAssign}
                disabled={isSavingAssign}
              >
                <Text style={styles.activityModalBtnSaveText}>{t('common.save')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal Selección de Plantilla (Organización) */}
      <Modal
        visible={showTemplateModal && !isModern}
        animationType="slide"
        transparent
        onRequestClose={() => setShowTemplateModal(false)}
      >
        <View style={styles.activityModalOverlay}>
          <View style={styles.activityModalContent}>
            <Text style={styles.activityModalTitle}>{t('organization.templatesTitle')}</Text>
            <ScrollView style={{ maxHeight: 360 }}>
              <View style={styles.activityTemplateSectionRow}>
                <Text style={styles.activityTemplateSection}>{t('organization.myTemplates')}</Text>
                <TouchableOpacity onPress={() => openTemplateEditor(null)}>
                  <MaterialCommunityIcons name="plus-circle-outline" size={22} color="#FF6F00" />
                </TouchableOpacity>
              </View>
              {customTemplates.length === 0 ? (
                <Text style={styles.activityTemplateTasks}>{t('organization.noCustomTemplates')}</Text>
              ) : (
                customTemplates.map((tpl) => (
                  <View key={tpl.id} style={styles.activityTemplateItem}>
                    <TouchableOpacity
                      style={styles.activityTemplateMain}
                      disabled={applyingTemplate}
                      onPress={() => applyTemplateTasks(tpl.tasks)}
                    >
                      <MaterialCommunityIcons name="bookmark-outline" size={20} color="#FF6F00" />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.activityTemplateName}>{tpl.name}</Text>
                        <Text style={styles.activityTemplateTasks} numberOfLines={1}>
                          {tpl.tasks.join(' · ')}
                        </Text>
                      </View>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.activityIconBtn} onPress={() => openTemplateEditor(tpl)}>
                      <MaterialCommunityIcons name="pencil-outline" size={18} color={theme.colors.primary} />
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.activityIconBtn} onPress={() => handleDeleteTemplate(tpl)}>
                      <MaterialCommunityIcons name="trash-can-outline" size={18} color={theme.colors.error} />
                    </TouchableOpacity>
                  </View>
                ))
              )}
            </ScrollView>

            {eventActivities.length > 0 && (
              <TouchableOpacity style={styles.activitySaveTemplateBtn} onPress={handleSaveCurrentAsTemplate}>
                <MaterialCommunityIcons name="content-save-outline" size={18} color={theme.colors.primary} />
                <Text style={styles.activitySaveTemplateText}>{t('organization.saveCurrentAsTemplate')}</Text>
              </TouchableOpacity>
            )}

            <View style={styles.activityModalActions}>
              <TouchableOpacity
                style={[styles.activityModalBtn, styles.activityModalBtnCancel]}
                onPress={() => setShowTemplateModal(false)}
              >
                <Text style={styles.activityModalBtnCancelText}>{t('common.close')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal Editor de Plantilla (crear/editar tareas) */}
      <Modal
        visible={showTemplateEditor && !isModern}
        animationType="slide"
        transparent
        onRequestClose={() => setShowTemplateEditor(false)}
      >
        <View style={styles.activityModalOverlay}>
          <View style={styles.activityModalContent}>
            <Text style={styles.activityModalTitle}>
              {editingTemplate ? t('organization.editTemplate') : t('organization.newTemplate')}
            </Text>
            <Text style={styles.activityModalLabel}>{t('organization.templateNameLabel')}</Text>
            <TextInput
              style={styles.activityModalInput}
              value={templateEditorName}
              onChangeText={setTemplateEditorName}
              placeholder={t('organization.templateNamePlaceholder')}
              placeholderTextColor={theme.colors.onSurfaceVariant}
            />
            <Text style={styles.activityModalLabel}>{t('organization.templateTasksLabel')}</Text>
            <ScrollView style={styles.activityAssigneeList}>
              {templateEditorTasks.map((task, index) => (
                <View key={`${task}-${index}`} style={styles.activityAssigneeItem}>
                  <MaterialCommunityIcons name="circle-small" size={22} color={theme.colors.onSurfaceVariant} />
                  <Text style={[styles.activityAssigneeName, { flex: 1 }]}>{task}</Text>
                  <TouchableOpacity onPress={() => removeTemplateEditorTask(index)}>
                    <MaterialCommunityIcons name="close-circle-outline" size={20} color={theme.colors.error} />
                  </TouchableOpacity>
                </View>
              ))}
            </ScrollView>
            <View style={styles.activityTemplateAddRow}>
              <TextInput
                style={[styles.activityModalInput, { flex: 1, marginBottom: 0 }]}
                value={templateEditorNewTask}
                onChangeText={setTemplateEditorNewTask}
                placeholder={t('organization.templateTaskPlaceholder')}
                placeholderTextColor={theme.colors.onSurfaceVariant}
                onSubmitEditing={addTemplateEditorTask}
              />
              <TouchableOpacity style={styles.activityIconBtn} onPress={addTemplateEditorTask}>
                <MaterialCommunityIcons name="plus-circle" size={28} color="#FF6F00" />
              </TouchableOpacity>
            </View>
            <View style={styles.activityModalActions}>
              <TouchableOpacity
                style={[styles.activityModalBtn, styles.activityModalBtnCancel]}
                onPress={() => setShowTemplateEditor(false)}
              >
                <Text style={styles.activityModalBtnCancelText}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.activityModalBtn,
                  styles.activityModalBtnSave,
                  (!templateEditorName.trim() || templateEditorTasks.length === 0 || isSavingTemplate) && { opacity: 0.5 },
                ]}
                onPress={saveTemplateEditor}
                disabled={!templateEditorName.trim() || templateEditorTasks.length === 0 || isSavingTemplate}
              >
                <Text style={styles.activityModalBtnSaveText}>{t('common.save')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal Guardar Plantilla (nombre) */}
      <Modal
        visible={showSaveTemplateModal && !isModern}
        animationType="fade"
        transparent
        onRequestClose={() => setShowSaveTemplateModal(false)}
      >
        <View style={styles.activityModalOverlay}>
          <View style={styles.activityModalContent}>
            <Text style={styles.activityModalTitle}>{t('organization.saveTemplateTitle')}</Text>
            <Text style={styles.activityModalLabel}>{t('organization.templateNameLabel')}</Text>
            <TextInput
              style={styles.activityModalInput}
              value={newTemplateName}
              onChangeText={setNewTemplateName}
              placeholder={t('organization.templateNamePlaceholder')}
              placeholderTextColor={theme.colors.onSurfaceVariant}
              autoFocus
            />
            <View style={styles.activityModalActions}>
              <TouchableOpacity
                style={[styles.activityModalBtn, styles.activityModalBtnCancel]}
                onPress={() => setShowSaveTemplateModal(false)}
              >
                <Text style={styles.activityModalBtnCancelText}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.activityModalBtn,
                  styles.activityModalBtnSave,
                  !newTemplateName.trim() && { opacity: 0.5 },
                ]}
                onPress={confirmSaveTemplate}
                disabled={!newTemplateName.trim()}
              >
                <Text style={styles.activityModalBtnSaveText}>{t('common.save')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {isModern && (
        <ActivityDialogs
          strings={ms}
          form={{
            visible: showActivityModal,
            editing: !!editingActivity,
            title: activityTitleInput,
            description: activityDescInput,
            saving: isSavingActivity,
            icon: activityIconInput,
            onIcon: setActivityIconInput,
            onTitle: setActivityTitleInput,
            onDescription: setActivityDescInput,
            onSave: handleSaveActivity,
            onDelete: () => editingActivity && handleDeleteActivity(editingActivity),
            onClose: () => setShowActivityModal(false),
          }}
          assign={{
            visible: showAssignModal,
            title: assignActivity?.title || '',
            description: assignActivity?.description,
            people: eventParticipants.filter((p) => !p.parentParticipantId),
            selected: activityAssigneeIds,
            disabled: isViewerReadOnly,
            saving: isSavingAssign,
            onToggle: toggleActivityAssignee,
            onSave: handleSaveAssign,
            onClose: () => setShowAssignModal(false),
          }}
          templates={{
            visible: showTemplateModal,
            items: customTemplates,
            applying: applyingTemplate,
            canSaveCurrent: eventActivities.length > 0,
            onApply: applyTemplateTasks,
            onNew: () => openTemplateEditor(null),
            onEdit: openTemplateEditor,
            onDelete: handleDeleteTemplate,
            onSaveCurrent: handleSaveCurrentAsTemplate,
            onClose: () => setShowTemplateModal(false),
          }}
          editor={{
            visible: showTemplateEditor,
            editing: !!editingTemplate,
            name: templateEditorName,
            tasks: templateEditorTasks,
            newTask: templateEditorNewTask,
            saving: isSavingTemplate,
            onName: setTemplateEditorName,
            onNewTask: setTemplateEditorNewTask,
            onAddTask: addTemplateEditorTask,
            onRemoveTask: removeTemplateEditorTask,
            onSave: saveTemplateEditor,
            onClose: () => setShowTemplateEditor(false),
          }}
          saveAs={{
            visible: showSaveTemplateModal,
            name: newTemplateName,
            onName: setNewTemplateName,
            onSave: confirmSaveTemplate,
            onClose: () => setShowSaveTemplateModal(false),
          }}
        />
      )}

      {isModern && (
        <ActivityExpensesDialog
          strings={ms}
          visible={showActivityExpenses}
          activities={eventActivities}
          expenses={eventExpenses}
          participants={eventParticipants}
          saving={isAddingFromActivities}
          onAdd={addExpensesFromActivities}
          onClose={() => setShowActivityExpenses(false)}
        />
      )}

      {isModern && (
        <ParticipantDialogs
          strings={ms}
          info={{
            visible: participantInfoModalVisible,
            row: participantInfoModalVisible
              ? getParticipantRows().find(row => row.participant.id === selectedParticipantForInfo?.id) ?? null
              : null,
            canEdit: canManageParticipants,
            onEdit: (p) => { setParticipantInfoModalVisible(false); setSelectedParticipantForInfo(null); handleEditParticipant(p); },
            onClose: () => { setParticipantInfoModalVisible(false); setSelectedParticipantForInfo(null); },
          }}
          edit={{
            visible: showEditModal,
            participant: editingParticipant,
            friends: participants,
            onSave: handleSaveEditedParticipant,
            onClose: () => { setShowEditModal(false); setEditingParticipant(null); },
          }}
          rename={{
            visible: !!editingSecondaryId,
            value: editingSecondaryName,
            onValue: setEditingSecondaryName,
            onSave: () => {
              const secondary = eventParticipants.find(p => p.id === editingSecondaryId);
              if (secondary) handleSaveSecondaryName(secondary);
            },
            onClose: () => setEditingSecondaryId(null),
          }}
        />
      )}

      {isModern && (
        <ExpenseDetailDialog
          strings={ms}
          visible={showExpenseDetailModal}
          detail={selectedExpenseForDetail}
          participants={eventParticipants}
          activities={eventActivities}
          currency={event?.currency || 'ARS'}
          editable={isEditable}
          onEdit={(expense) => { setShowExpenseDetailModal(false); handleEditExpense(expense); }}
          onReceipt={(uri) => { setSelectedImage(uri); setShowImageModal(true); }}
          onClose={() => setShowExpenseDetailModal(false)}
        />
      )}

      {isModern && (
        <SummaryDialogs
          strings={ms}
          close={{
            visible: showCloseWithPendingModal,
            pendingCount: dbSettlements.filter((s: any) => !s.isPaid).length,
            comment: closeComment,
            onComment: setCloseComment,
            onConfirm: confirmCloseWithPending,
            onClose: () => setShowCloseWithPendingModal(false),
          }}
          qr={{
            visible: showQRModal,
            isOnline: isOnlineUser,
            shareId,
            shortCode,
            permission: qrPermission,
            loading: shareLoading,
            onPermission: setQrPermission,
            onGenerate: handleGenerateQR,
            onRefresh: handleRefreshQR,
            onCopyCode: handleCopyCode,
            onCopyLink: handleCopyLink,
            onNewPermission: handleNewQRPermission,
            onClose: () => setShowQRModal(false),
          }}
          receipt={{ visible: showImageModal, uri: selectedImage, onClose: () => setShowImageModal(false) }}
        />
      )}

      {/* Modal de Edición de Participante */}
      <Modal
        visible={showEditModal && !isModern}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => {
          setShowEditModal(false);
          setEditingParticipant(null);
        }}
      >
        <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.background }} edges={['bottom', 'left', 'right']}>
          <EditParticipantModalContent
            participant={editingParticipant}
            onSave={handleSaveEditedParticipant}
            onCancel={() => {
              setShowEditModal(false);
              setEditingParticipant(null);
            }}
          />
        </SafeAreaView>
      </Modal>

      {/* Modal de Detalle del Gasto */}
      <Modal
        visible={showExpenseDetailModal && !isModern}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowExpenseDetailModal(false)}
      >
        <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.background }} edges={['bottom', 'left', 'right']}>
          <View style={{ flex: 1 }}>
            {/* Header genérico */}
            <HeaderBar 
              title={t('expenses.detailTitle')}
              titleAlignment="left"
              showBackButton={false}
              useDynamicColors={true}
              showLogo={true}
              isModal={true}
            />

            {selectedExpenseForDetail && (
              <ScrollView style={{ flex: 1 }}>
                <Card style={{ margin: 16 }}>
                  {/* 📝 Información General */}
                  <View style={styles.expenseDetailSection}>
                    <Text style={styles.expenseDetailTitle}>📝 {t('expenses.generalInfo')}</Text>
                    <View style={styles.expenseDetailRow}>
                      <Text style={styles.expenseDetailLabel}>{t('expenses.description')}:</Text>
                      <Text style={styles.expenseDetailValue}>{selectedExpenseForDetail.expense.description}</Text>
                    </View>
                    <View style={styles.expenseDetailRow}>
                      <Text style={styles.expenseDetailLabel}>{t('expenses.amount')}:</Text>
                      <View style={{ flex: 1, alignItems: 'flex-end' }}>
                        <Text style={[styles.expenseDetailValue, { color: theme.colors.success, fontWeight: '600' }]}>
                          ${selectedExpenseForDetail.expense.amount.toFixed(2)} {event?.currency || 'ARS'}
                        </Text>
                        {selectedExpenseForDetail.expense.originalAmount != null &&
                          selectedExpenseForDetail.expense.currency !== (event?.currency || 'ARS') && (
                          <View style={styles.conversionBadge}>
                            <MaterialCommunityIcons name="swap-horizontal" size={11} color={theme.colors.onSecondaryContainer} />
                            <Text style={styles.conversionBadgeText}>
                              {selectedExpenseForDetail.expense.currency} {selectedExpenseForDetail.expense.originalAmount.toFixed(2)} × {selectedExpenseForDetail.expense.conversionRate?.toFixed(4) ?? 1}
                            </Text>
                          </View>
                        )}
                      </View>
                    </View>
                    <View style={styles.expenseDetailRow}>
                      <Text style={styles.expenseDetailLabel}>{t('expenses.date')}:</Text>
                      <Text style={styles.expenseDetailValue}>
                        {new Date(selectedExpenseForDetail.expense.date).toLocaleDateString()}
                      </Text>
                    </View>
                    <View style={styles.expenseDetailRow}>
                      <Text style={styles.expenseDetailLabel}>{t('expenses.category')}:</Text>
                      <Text style={styles.expenseDetailValue}>{selectedExpenseForDetail.expense.category || t('expenses.noCategory')}</Text>
                    </View>
                    {selectedExpenseForDetail.expense.payers && selectedExpenseForDetail.expense.payers.length > 1 ? (
                      <View style={styles.expenseDetailRow}>
                        <Text style={styles.expenseDetailLabel}>{t('expenses.paidBy')}:</Text>
                        <View style={{ flex: 1, alignItems: 'flex-end' }}>
                          {selectedExpenseForDetail.expense.payers.map((payer: any) => (
                            <View key={payer.participantId} style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginBottom: 2 }}>
                              <Text style={[styles.expenseDetailValue, { marginBottom: 0 }]}>
                                {eventParticipants.find(p => p.id === payer.participantId)?.name || payer.participantName || '?'}
                              </Text>
                              <Text style={[styles.expenseDetailValue, { fontWeight: '700', marginBottom: 0 }]}>
                                ${payer.amount.toFixed(2)}
                              </Text>
                            </View>
                          ))}
                        </View>
                      </View>
                    ) : (
                      <View style={styles.expenseDetailRow}>
                        <Text style={styles.expenseDetailLabel}>{t('expenses.paidBy')}:</Text>
                        <Text style={styles.expenseDetailValue}>
                          {eventParticipants.find(p => p.id === selectedExpenseForDetail.expense.payerId)?.name || 'Usuario Demo'}
                        </Text>
                      </View>
                    )}
                  </View>

                  {/* ⛔ Participantes Excluidos */}
                  {selectedExpenseForDetail.excludedParticipants.length > 0 && (
                    <View style={styles.expenseDetailSection}>
                      <Text style={styles.expenseDetailTitle}>⛔ {t('expenses.excludedParticipants')}</Text>
                      <Text style={styles.expenseDetailValue}>
                        {selectedExpenseForDetail.excludedParticipants.map((p: any) => displayName(p)).join(', ')}
                      </Text>
                    </View>
                  )}

                  {/* 📊 División del Gasto */}
                  <View style={styles.expenseDetailSection}>
                    <Text style={styles.expenseDetailTitle}>
                      📊 {t('expenses.expenseDivision')} ({selectedExpenseForDetail.splits.filter((s: any) => !eventParticipants.find(p => p.id === s.participantId && (p as any).parentParticipantId)).length} {t('expenses.participants')})
                    </Text>
                    {(() => {
                      const primaries = eventParticipants
                        .filter(p => !((p as any).parentParticipantId))
                        .sort((a, b) => a.name.localeCompare(b.name));
                      const sortedSplits: any[] = [];
                      primaries.forEach(primary => {
                        const ps = selectedExpenseForDetail.splits.find((s: any) => s.participantId === primary.id);
                        if (ps) sortedSplits.push(ps);
                        const secSplits = selectedExpenseForDetail.splits
                          .filter((s: any) => {
                            const p = eventParticipants.find(ep => ep.id === s.participantId);
                            return (p as any)?.parentParticipantId === primary.id;
                          })
                          .sort((a: any, b: any) => {
                            const pa = eventParticipants.find(ep => ep.id === a.participantId);
                            const pb = eventParticipants.find(ep => ep.id === b.participantId);
                            return (pa?.name || '').localeCompare(pb?.name || '');
                          });
                        sortedSplits.push(...secSplits);
                      });
                      return sortedSplits.map((split: any) => {
                      const participant = eventParticipants.find(p => p.id === split.participantId);
                      const isSecondary = !!(participant as any)?.parentParticipantId;
                      return (
                        <React.Fragment key={split.id}>
                          <View style={[styles.expenseDetailRow, isSecondary && { paddingLeft: 28 }]}>
                            <Text style={[styles.expenseDetailLabel, isSecondary && { color: theme.colors.secondary, fontSize: 13 }]}>
                              {isSecondary ? '↳' : '•'} {participant?.name}:
                            </Text>
                            <Text style={[styles.expenseDetailValue, isSecondary && { color: theme.colors.secondary, fontSize: 13 }]}>
                              ${split.amount.toFixed(2)}
                            </Text>
                          </View>
                        </React.Fragment>
                      );
                    });
                    })()
                    }
                  </View>

                  {/* 📷 Comprobante */}
                  {selectedExpenseForDetail.expense.receiptImage && (
                    <View style={styles.expenseDetailSection}>
                      <Text style={styles.expenseDetailTitle}>📷 {t('expenses.receipt')}</Text>
                      <TouchableOpacity
                        onPress={() => {
                          setSelectedImage(selectedExpenseForDetail.expense.receiptImage);
                          setShowImageModal(true);
                        }}
                      >
                        <ReceiptImage
                          uri={selectedExpenseForDetail.expense.receiptImage}
                          style={styles.receiptPreview}
                          resizeMode="cover"
                        />
                      </TouchableOpacity>
                    </View>
                  )}
                </Card>
              </ScrollView>
            )}
          </View>
        </SafeAreaView>
      </Modal>

      {/* Modal de Visualización de Imagen */}
      <Modal
        visible={showImageModal && !isModern}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowImageModal(false)}
      >
        <View style={{ flex: 1, backgroundColor: theme.isDark ? 'rgba(0,0,0,0.95)' : 'rgba(0,0,0,0.9)', justifyContent: 'center', alignItems: 'center' }}>
          <TouchableOpacity
            style={{ position: 'absolute', top: 40, right: 20, zIndex: 10 }}
            onPress={() => setShowImageModal(false)}
          >
            <View style={{ backgroundColor: theme.isDark ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.2)', borderRadius: 20, padding: 8 }}>
              <MaterialCommunityIcons name="close" size={28} color={theme.colors.onPrimary} />
            </View>
          </TouchableOpacity>
          {selectedImage && (
            <ReceiptImage
              uri={selectedImage}
              style={{ width: '90%', height: '80%' }}
              resizeMode="contain"
            />
          )}
        </View>
      </Modal>

      {/* Modal de información del participante */}
      <Modal
        visible={participantInfoModalVisible && !isModern}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => {
          setParticipantInfoModalVisible(false);
          setSelectedParticipantForInfo(null);
        }}
      >
        <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.background }} edges={['bottom', 'left', 'right']}>
          <ParticipantInfoModalContent
            participant={selectedParticipantForInfo}
            onClose={() => {
              setParticipantInfoModalVisible(false);
              setSelectedParticipantForInfo(null);
            }}
            eventStats={eventStats}
            balance={selectedParticipantForInfo ? balancesById[selectedParticipantForInfo.id] || 0 : 0}
          />
        </SafeAreaView>
      </Modal>

      {/* Modal de Consolidación */}
      <ConsolidationModal
        modern={isModern}
        visible={showConsolidationModal}
        onClose={() => setShowConsolidationModal(false)}
        settlements={consolidatedSettlements.length > 0 ? consolidatedSettlements : settlements}
        participants={eventParticipants}
        onConsolidationChange={handleConsolidationChange}
        currency={event?.currency || 'ARS'}
        existingAssignments={consolidationAssignments}
      />

      {/* ── Modal: cerrar evento con liquidaciones pendientes ── */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={showCloseWithPendingModal && !isModern}
        onRequestClose={() => setShowCloseWithPendingModal(false)}
      >
        <View style={styles.closeWithPendingOverlay}>
          <View style={styles.closeWithPendingCard}>
            {/* Header */}
            <View style={styles.closeWithPendingHeader}>
              <MaterialCommunityIcons name="alert-circle-outline" size={26} color="#FF9800" />
              <Text style={styles.closeWithPendingTitle}>{t('message.closeWithPendingTitle')}</Text>
            </View>

            {/* Descripción */}
            <Text style={styles.closeWithPendingDesc}>
              {t('message.closeWithPendingDesc').replace('{count}', String(dbSettlements.filter((s: any) => !s.isPaid).length))}
            </Text>

            {/* Campo de comentario */}
            <Text style={styles.closeCommentLabel}>{t('message.closeCommentLabel')}</Text>
            <TextInput
              style={styles.closeCommentInput}
              value={closeComment}
              onChangeText={setCloseComment}
              placeholder={t('message.closeCommentPlaceholder')}
              placeholderTextColor={theme.colors.onSurfaceVariant + '80'}
              multiline={true}
              numberOfLines={3}
            />

            {/* Botones */}
            <View style={styles.closeWithPendingFooter}>
              <TouchableOpacity
                style={styles.closeWithPendingCancelBtn}
                onPress={() => setShowCloseWithPendingModal(false)}
                activeOpacity={0.7}
              >
                <Text style={styles.closeWithPendingCancelText}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.closeWithPendingConfirmBtn}
                onPress={confirmCloseWithPending}
                activeOpacity={0.7}
              >
                <Text style={styles.closeWithPendingConfirmText}>{t('message.closeConfirmButton')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Modal QR de Invitación ─────────────────────────────── */}
      <Modal
        visible={showQRModal && !isModern}
        transparent
        animationType="fade"
        onRequestClose={() => setShowQRModal(false)}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', alignItems: 'center', padding: 24 }}>
          <View style={{ backgroundColor: theme.colors.surface, borderRadius: 20, padding: 24, width: '100%', maxWidth: 360 }}>
            {/* Header */}
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 20, gap: 10 }}>
              <MaterialCommunityIcons name="qrcode" size={26} color={theme.colors.violet} />
              <Text style={{ fontSize: 18, fontWeight: '700', color: theme.colors.onSurface, flex: 1 }}>
                {t('eventDetail.qrModalTitle')}
              </Text>
              <TouchableOpacity onPress={() => setShowQRModal(false)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <MaterialCommunityIcons name="close" size={22} color={theme.colors.onSurfaceVariant} />
              </TouchableOpacity>
            </View>

            {!isOnlineUser ? (
              /* ── Usuario local: requiere cuenta online ─── */
              <View style={{ alignItems: 'center', paddingVertical: 20, gap: 12 }}>
                <MaterialCommunityIcons name="cloud-off-outline" size={56} color={theme.colors.onSurfaceVariant} />
                <Text style={{ fontSize: 15, fontWeight: '700', color: theme.colors.onSurface, textAlign: 'center' }}>
                  {t('eventDetail.qrRequiresOnlineTitle')}
                </Text>
                <Text style={{ fontSize: 13, color: theme.colors.onSurfaceVariant, textAlign: 'center', lineHeight: 20 }}>
                  {t('eventDetail.qrRequiresOnlineDesc')}
                </Text>
              </View>
            ) : (
              <>
                {/* Selector de permiso (solo visible antes de generar o para cambiar) */}
                {!shareId && (
                  <>
                    <Text style={{ fontSize: 13, fontWeight: '600', color: theme.colors.onSurfaceVariant, marginBottom: 10 }}>
                      {t('eventDetail.qrPermissionLabel')}
                    </Text>
                    <View style={{ flexDirection: 'row', gap: 8, marginBottom: 20 }}>
                      <TouchableOpacity
                        style={{
                          flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center',
                          backgroundColor: qrPermission === 'editor' ? '#4CAF5020' : theme.colors.surfaceVariant,
                          borderWidth: 2, borderColor: qrPermission === 'editor' ? '#4CAF50' : 'transparent',
                        }}
                        onPress={() => setQrPermission('editor')}
                        activeOpacity={0.7}
                      >
                        <MaterialCommunityIcons name="pencil" size={20} color={qrPermission === 'editor' ? '#4CAF50' : theme.colors.onSurfaceVariant} />
                        <Text style={{ fontSize: 12, fontWeight: '700', marginTop: 4, color: qrPermission === 'editor' ? '#4CAF50' : theme.colors.onSurfaceVariant, textAlign: 'center' }}>
                          {t('eventDetail.qrPermissionEdit')}
                        </Text>
                        <Text style={{ fontSize: 10, color: theme.colors.onSurfaceVariant, textAlign: 'center', marginTop: 2 }}>
                          {t('eventDetail.qrPermissionEditDesc')}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={{
                          flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center',
                          backgroundColor: qrPermission === 'viewer' ? '#2196F320' : theme.colors.surfaceVariant,
                          borderWidth: 2, borderColor: qrPermission === 'viewer' ? '#2196F3' : 'transparent',
                        }}
                        onPress={() => setQrPermission('viewer')}
                        activeOpacity={0.7}
                      >
                        <MaterialCommunityIcons name="eye" size={20} color={qrPermission === 'viewer' ? '#2196F3' : theme.colors.onSurfaceVariant} />
                        <Text style={{ fontSize: 12, fontWeight: '700', marginTop: 4, color: qrPermission === 'viewer' ? '#2196F3' : theme.colors.onSurfaceVariant, textAlign: 'center' }}>
                          {t('eventDetail.qrPermissionView')}
                        </Text>
                        <Text style={{ fontSize: 10, color: theme.colors.onSurfaceVariant, textAlign: 'center', marginTop: 2 }}>
                          {t('eventDetail.qrPermissionViewDesc')}
                        </Text>
                      </TouchableOpacity>
                    </View>

                    {/* Botón Generar QR */}
                    <TouchableOpacity
                      style={{
                        backgroundColor: theme.colors.violet, paddingVertical: 14, borderRadius: 12,
                        alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 8,
                      }}
                      disabled={shareLoading}
                      onPress={handleGenerateQR}
                      activeOpacity={0.8}
                    >
                      {shareLoading
                        ? <ActivityIndicator size="small" color={theme.colors.onViolet} />
                        : <MaterialCommunityIcons name="cloud-upload-outline" size={20} color={theme.colors.onViolet} />}
                      <Text style={{ fontSize: 14, fontWeight: '700', color: theme.colors.onViolet }}>
                        {shareLoading ? t('eventDetail.qrGenerating') : t('eventDetail.qrGenerateButton')}
                      </Text>
                    </TouchableOpacity>
                  </>
                )}

                {/* QR generado */}
                {shareId && (
                  <>
                    {/* Badge de permiso activo */}
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 12, alignSelf: 'center' }}>
                      <MaterialCommunityIcons
                        name={qrPermission === 'editor' ? 'pencil' : 'eye'}
                        size={14}
                        color={qrPermission === 'editor' ? '#4CAF50' : '#2196F3'}
                      />
                      <Text style={{ fontSize: 12, fontWeight: '600', color: qrPermission === 'editor' ? '#4CAF50' : '#2196F3' }}>
                        {qrPermission === 'editor' ? t('eventDetail.qrPermissionEdit') : t('eventDetail.qrPermissionView')}
                      </Text>
                    </View>

                    <View style={{ alignItems: 'center', marginBottom: 14 }}>
                      <View style={{ padding: 16, backgroundColor: '#FFFFFF', borderRadius: 12 }}>
                        <QRCodeView
                          value={`splitsmart://join?share=${shareId}`}
                          size={180}
                          color="#1A1A1A"
                          backgroundColor="#FFFFFF"
                        />
                      </View>
                      <Text style={{ fontSize: 11, color: theme.colors.onSurfaceVariant, textAlign: 'center', marginTop: 10, lineHeight: 16 }}>
                        {t('eventDetail.qrInstructions')}
                      </Text>
                    </View>

                    {/* Código corto legible (alternativa a escanear el QR) */}
                    {shortCode && (
                      <View style={{ alignItems: 'center', marginBottom: 14 }}>
                        <Text style={{ fontSize: 12, color: theme.colors.onSurfaceVariant, marginBottom: 6 }}>
                          {t('eventDetail.qrCodeLabel')}
                        </Text>
                        <TouchableOpacity
                          onPress={handleCopyCode}
                          activeOpacity={0.7}
                          style={{
                            flexDirection: 'row', alignItems: 'center', gap: 10,
                            paddingVertical: 10, paddingHorizontal: 18, borderRadius: 12,
                            backgroundColor: theme.colors.surfaceVariant,
                            borderWidth: 1, borderColor: theme.colors.outline, borderStyle: 'dashed',
                          }}
                        >
                          <Text style={{ fontSize: 22, fontWeight: '800', letterSpacing: 4, color: theme.colors.onSurface }}>
                            {shortCode}
                          </Text>
                          <MaterialCommunityIcons name="content-copy" size={18} color={theme.colors.onSurfaceVariant} />
                        </TouchableOpacity>
                        <Text style={{ fontSize: 10, color: theme.colors.onSurfaceVariant, textAlign: 'center', marginTop: 8, lineHeight: 14, paddingHorizontal: 12 }}>
                          {t('eventDetail.qrCodeInstructions')}
                        </Text>
                      </View>
                    )}

                    {/* Acciones del QR generado */}
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      {/* Actualizar snapshot */}
                      <TouchableOpacity
                        style={{
                          flex: 1, paddingVertical: 11, borderRadius: 10, alignItems: 'center',
                          backgroundColor: theme.colors.surfaceVariant,
                          flexDirection: 'row', justifyContent: 'center', gap: 6,
                        }}
                        disabled={shareLoading}
                        onPress={handleRefreshQR}
                        activeOpacity={0.7}
                      >
                        {shareLoading
                          ? <ActivityIndicator size="small" color={theme.colors.onSurfaceVariant} />
                          : <MaterialCommunityIcons name="refresh" size={16} color={theme.colors.onSurfaceVariant} />}
                        <Text style={{ fontSize: 12, fontWeight: '600', color: theme.colors.onSurfaceVariant }}>
                          {t('eventDetail.qrRefreshButton')}
                        </Text>
                      </TouchableOpacity>

                      {/* Copiar enlace */}
                      <TouchableOpacity
                        style={{
                          flex: 1, paddingVertical: 11, borderRadius: 10, alignItems: 'center',
                          borderWidth: 1, borderColor: theme.colors.outline,
                          flexDirection: 'row', justifyContent: 'center', gap: 6,
                        }}
                        onPress={handleCopyLink}
                        activeOpacity={0.7}
                      >
                        <MaterialCommunityIcons name="content-copy" size={16} color={theme.colors.onSurfaceVariant} />
                        <Text style={{ fontSize: 12, fontWeight: '600', color: theme.colors.onSurfaceVariant }}>
                          {t('eventDetail.qrCopyLink')}
                        </Text>
                      </TouchableOpacity>
                    </View>

                    {/* Nuevo QR con otro permiso */}
                    <TouchableOpacity
                      style={{ marginTop: 10, alignItems: 'center', paddingVertical: 6 }}
                      onPress={handleNewQRPermission}
                      activeOpacity={0.7}
                    >
                      <Text style={{ fontSize: 12, color: theme.colors.violet, fontWeight: '600' }}>
                        {t('eventDetail.qrNewPermission')}
                      </Text>
                    </TouchableOpacity>
                  </>
                )}
              </>
            )}
          </View>
        </View>
      </Modal>

    </View>
  );
}

// Componente interno para mostrar información completa del participante
const ParticipantInfoModalContent: React.FC<{
  participant: Participant | null;
  onClose: () => void;
  eventStats: any;
  balance: number;
}> = ({ participant, onClose, eventStats, balance }) => {
  const { theme } = useTheme();
  const { t } = useLanguage();

  if (!participant) return null;

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <HeaderBar 
        title={t('participant.info')}
        titleAlignment="left"
        showBackButton={false}
        showLogo={true}
        useDynamicColors={true}
        isModal={true}
      />

      <ScrollView style={{ flex: 1, padding: 20, backgroundColor: theme.colors.background }}>
        <Card>
          {/* Avatar y nombre */}
          <View style={{ alignItems: 'center', marginBottom: 24 }}>
            {participant.avatar ? (
              <Avatar
                name={shortName(participant)}
                image={participant.avatar}
                size="xlarge"
                style={{ marginBottom: 12 } as any}
              />
            ) : (
              <View style={[
                { 
                  width: 80, 
                  height: 80, 
                  borderRadius: 40, 
                  justifyContent: 'center', 
                  alignItems: 'center', 
                  marginBottom: 12 
                },
                { backgroundColor: participant.participantType === 'friend' ? theme.colors.success : theme.colors.warning }
              ]}>
                <MaterialCommunityIcons 
                  name={participant.participantType === 'friend' ? 'heart' : 'clock'} 
                  size={40} 
                  color={theme.colors.onSuccess} 
                />
              </View>
            )}
            <Text style={{ fontSize: 24, fontWeight: 'bold', color: theme.colors.onSurface, textAlign: 'center' }}>
              {displayName(participant)}
            </Text>
            <Text style={{ fontSize: 14, color: theme.colors.onSurfaceVariant, marginTop: 4 }}>
              {participant.participantType === 'friend' ? `👤 ${t('participants.friendPermanent')}` : `⏰ ${t('participants.temporaryParticipant')}`}
            </Text>
          </View>

          {/* Balance */}
          <View style={{ 
            backgroundColor: theme.colors.surfaceVariant, 
            padding: 16, 
            borderRadius: 12, 
            marginBottom: 20,
            alignItems: 'center'
          }}>
            <Text style={{ fontSize: 16, color: theme.colors.onSurfaceVariant, marginBottom: 4 }}>{t('participants.balance')}</Text>
            <Text style={[
              { fontSize: 28, fontWeight: 'bold' },
              {
                color: balance > 0.01 ? theme.colors.success : 
                       balance < -0.01 ? theme.colors.error : theme.colors.onSurfaceVariant
              }
            ]}>
              {balance > 0.01 ? `+$${balance.toFixed(2)}` :
               balance < -0.01 ? `-$${Math.abs(balance).toFixed(2)}` :
               '$0.00'}
            </Text>
            <Text style={{ fontSize: 14, color: theme.colors.onSurfaceVariant }}>
              {balance > 0.01 ? t('participants.owes') :
               balance < -0.01 ? t('participants.shouldPay') :
               t('participants.balanced')}
            </Text>
          </View>

          {/* Información de contacto */}
          <View style={{ marginBottom: 20 }}>
            <Text style={{ fontSize: 18, fontWeight: '600', color: theme.colors.onSurface, marginBottom: 12 }}>{t('participants.contactInfo')}</Text>
            
            {participant.email && (
              <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
                <MaterialCommunityIcons name="email" size={20} color={theme.colors.primary} style={{ marginRight: 12 }} />
                <Text style={{ fontSize: 16, color: theme.colors.onSurface }}>{participant.email}</Text>
              </View>
            )}
            
            {participant.phone && (
              <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
                <MaterialCommunityIcons name="phone" size={20} color={theme.colors.primary} style={{ marginRight: 12 }} />
                <Text style={{ fontSize: 16, color: theme.colors.onSurface }}>{participant.phone}</Text>
              </View>
            )}
            
            {participant.alias_cbu && (
              <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
                <MaterialCommunityIcons name="credit-card" size={20} color={theme.colors.primary} style={{ marginRight: 12 }} />
                <Text style={{ fontSize: 16, color: theme.colors.onSurface }}>{participant.alias_cbu}</Text>
              </View>
            )}
            
            {!participant.email && !participant.phone && !participant.alias_cbu && (
              <Text style={{ fontSize: 14, color: theme.colors.onSurfaceVariant, fontStyle: 'italic' }}>
                {t('participants.noContactInfo')}
              </Text>
            )}
          </View>

          {/* Fechas */}
          <View>
            <Text style={{ fontSize: 18, fontWeight: '600', color: theme.colors.onSurface, marginBottom: 12 }}>{t('participants.additionalInfo')}</Text>
            
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
              <MaterialCommunityIcons name="calendar-plus" size={20} color={theme.colors.primary} style={{ marginRight: 12 }} />
              <View>
                <Text style={{ fontSize: 14, color: theme.colors.onSurfaceVariant }}>{t('participants.addedToEvent')}</Text>
                <Text style={{ fontSize: 16, color: theme.colors.onSurface }}>
                  {participant.createdAt ? new Date(participant.createdAt).toLocaleDateString('es-ES', {
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit'
                  }) : 'Fecha no disponible'}
                </Text>
              </View>
            </View>
          </View>
        </Card>
      </ScrollView>
    </View>
  );
};

// Componente interno para el modal de edición
const EditParticipantModalContent: React.FC<{
  participant: Participant | null;
  onSave: (name: string, email?: string, phone?: string, aliasCbu?: string, convertToFriend?: boolean) => void;
  onCancel: () => void;
}> = ({ participant, onSave, onCancel }) => {
  const { theme } = useTheme();
  const { t } = useLanguage();
  const { participants } = useData();
  const [name, setName] = useState(participant?.name || '');
  const [email, setEmail] = useState(participant?.email || '');
  const [phone, setPhone] = useState(participant?.phone || '');
  const [aliasCbu, setAliasCbu] = useState(participant?.alias_cbu || '');
  const [convertToFriend, setConvertToFriend] = useState(false);
  const [submittedOnce, setSubmittedOnce] = useState(false);

  const duplicateFriend = convertToFriend
    ? participants.find(
        p => p.participantType === 'friend' &&
        sameIdentity(p, name)
      ) || null
    : null;

  useEffect(() => {
    if (participant) {
      setName(participant.name || '');
      setEmail(participant.email || '');
      setPhone(participant.phone || '');
      setAliasCbu(participant.alias_cbu || '');
      setConvertToFriend(false);
    }
  }, [participant]);

  if (!participant) return null;

  return (
    <View style={{ flex: 1 }}>
      <HeaderBar 
        title={t('eventDetail.editParticipantTitle')}
        titleAlignment="left"
        showBackButton={false}
        useDynamicColors={true}
      />

      <ScrollView style={{ flex: 1, padding: 20 }}>
        <Card>
          <View style={{ marginBottom: 16 }}>
            <Text style={{ fontSize: 14, fontWeight: '500', marginBottom: 6, color: submittedOnce && !name.trim() ? '#FF5252' : theme.colors.onSurface }}>
              {t('eventDetail.labelName')}<Text style={{ color: '#FF5252', fontWeight: '700' }}> *</Text>
            </Text>
            <TextInput
              style={{
                backgroundColor: theme.colors.surface,
                borderWidth: 1,
                borderColor: theme.colors.outline,
                borderRadius: 8,
                paddingHorizontal: 16,
                paddingVertical: 12,
                fontSize: 16,
                color: theme.colors.onSurface
              }}
              placeholder={t('eventDetail.placeholderName')}
              placeholderTextColor={theme.colors.onSurfaceVariant}
              value={name}
              onChangeText={setName}
            />
          </View>

          <View style={{ marginBottom: 16 }}>
            <Text style={{ fontSize: 14, fontWeight: '500', marginBottom: 6, color: theme.colors.onSurface }}>{t('eventDetail.labelCbu')}</Text>
            <TextInput
              style={{
                backgroundColor: theme.colors.surface,
                borderWidth: 1,
                borderColor: theme.colors.outline,
                borderRadius: 8,
                paddingHorizontal: 16,
                paddingVertical: 12,
                fontSize: 16,
                color: theme.colors.onSurface
              }}
              placeholder={t('eventDetail.placeholderCbu')}
              placeholderTextColor={theme.colors.onSurfaceVariant}
              value={aliasCbu}
              onChangeText={setAliasCbu}
            />
          </View>

          <PhoneInput
            label={t('eventDetail.labelPhone')}
            value={phone}
            onChange={setPhone}
            containerStyle={{ marginBottom: 16 }}
          />

          {convertToFriend && (
            <View style={{ marginBottom: 16 }}>
              <Text style={{ fontSize: 14, fontWeight: '500', marginBottom: 6, color: theme.colors.onSurface }}>{t('eventDetail.labelEmail')}</Text>
              <TextInput
                style={{
                  backgroundColor: theme.colors.surface,
                  borderWidth: 1,
                  borderColor: theme.colors.outline,
                  borderRadius: 8,
                  paddingHorizontal: 16,
                  paddingVertical: 12,
                  fontSize: 16,
                  color: theme.colors.onSurface
                }}
                placeholder={t('eventDetail.placeholderEmail')}
                placeholderTextColor={theme.colors.onSurfaceVariant}
                value={email}
                onChangeText={(text) => setEmail(text.toLowerCase().replace(/\s/g, ''))}
                keyboardType="email-address"
                autoCapitalize="none"
              />
            </View>
          )}

          <TouchableOpacity
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: theme.colors.surfaceVariant,
              padding: 12,
              borderRadius: 8,
              marginBottom: 16,
              borderWidth: 1,
              borderColor: convertToFriend ? theme.colors.primary : theme.colors.outline
            }}
            onPress={() => setConvertToFriend(!convertToFriend)}
          >
            <MaterialCommunityIcons
              name={convertToFriend ? 'checkbox-marked' : 'checkbox-blank-outline'}
              size={24}
              color={theme.colors.primary}
            />
            <View style={{ marginLeft: 12, flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: '600', color: theme.colors.onSurface }}>
                {t('eventDetail.convertToFriendTitle')}
              </Text>
              <Text style={{ fontSize: 12, color: theme.colors.onSurfaceVariant, marginTop: 2 }}>
                {t('eventDetail.convertToFriendSubtitle')}
              </Text>
            </View>
          </TouchableOpacity>

          {duplicateFriend && (
            <View style={{
              flexDirection: 'row',
              alignItems: 'flex-start',
              backgroundColor: '#FFF3E0',
              borderRadius: 8,
              padding: 12,
              marginBottom: 8,
              borderWidth: 1,
              borderColor: '#FF9800',
              gap: 8
            }}>
              <MaterialCommunityIcons name="alert-circle" size={20} color="#FF9800" style={{ marginTop: 1 }} />
              <Text style={{ flex: 1, fontSize: 13, color: '#E65100', lineHeight: 18 }}>
                {t('eventDetail.duplicateFriendWarning', { name: duplicateFriend.name })}
              </Text>
            </View>
          )}

          <View style={{ flexDirection: 'row', gap: 12, marginTop: 8 }}>
            <TouchableOpacity
              style={{
                flex: 1,
                backgroundColor: theme.colors.surfaceVariant,
                paddingVertical: 14,
                borderRadius: 8,
                alignItems: 'center'
              }}
              onPress={onCancel}
            >
              <Text style={{ fontSize: 16, fontWeight: '600', color: theme.colors.onSurfaceVariant }}>{t('common.cancel')}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={{
                flex: 1,
                backgroundColor: theme.colors.primary,
                paddingVertical: 14,
                borderRadius: 8,
                alignItems: 'center'
              }}
              onPress={() => {
                setSubmittedOnce(true);
                if (!name.trim()) return;
                if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
                  showAlert({ type: 'error', title: t('common.error'), message: t('eventDetail.error.emailInvalid') });
                  return;
                }
                onSave(name, email, phone, aliasCbu, convertToFriend);
              }}
            >
              <Text style={{ fontSize: 16, fontWeight: '600', color: theme.colors.onPrimary }}>{t('common.save')}</Text>
            </TouchableOpacity>
          </View>
        </Card>
      </ScrollView>
    </View>
  );
};

