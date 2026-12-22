import React, { useState, useRef, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
  KeyboardAvoidingView,
  Image,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { format } from 'date-fns';
import { es as dateEs } from 'date-fns/locale';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { useData } from '../../context/DataContext';
import { useAuth } from '../../context/AuthContext';
import { HeaderBar } from '../../components';
import TutorialOverlay, { TourStep } from '../../components/TutorialOverlay';
import { createStyles } from './styles';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useDesign } from '../../design/designFlag';
import { DateChips } from '../../components/modern/DateChips';
import { createModernStyles } from './modern/styles';
import { expressLanguage, ExpressLanguage } from './language';
import { getSplittyImage } from '../../constants/splitty';
import { ChatMessage, WizardStep, ExpressEventState, ExpenseEntry } from './types';
import { Participant } from '../../types';
import { generateId } from '../../utils/uuid';
import { amountProps, formatMoney } from '../../utils/amount';
import { displayName } from '../../utils/displayName';
import { parseEventText, parseExpenseText } from '../../utils/expressParser';

const formatDateDisplay = (dateStr: string, lang: string) => {
  try {
    const d = new Date(dateStr + 'T12:00:00');
    return format(d, "d 'de' MMMM yyyy", { locale: lang === 'es' || lang === 'pt' ? dateEs : undefined });
  } catch {
    return dateStr;
  }
};

const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const toDateStr = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const dateLabels = {
  es: { today: 'Hoy', yesterday: 'Ayer', other: 'Otra fecha' },
  en: { today: 'Today', yesterday: 'Yesterday', other: 'Other date' },
  pt: { today: 'Hoje', yesterday: 'Ontem', other: 'Outra data' },
};

const ExpressEventScreen: React.FC = () => {
  const navigation = useNavigation();
  const { theme } = useTheme();
  const { language } = useLanguage();
  const { user } = useAuth();
  const { addEvent, addExistingParticipantToEvent, addParticipantToEvent, addExpense, getFriends, getUserProfile } = useData();
  const insets = useSafeAreaInsets();
  const isModern = useDesign('create');
  const styles = isModern ? createModernStyles(theme) : createStyles(theme);
  // El diseño nuevo no usa emojis en los botones
  const em = (emoji: string) => (isModern ? '' : `${emoji} `);
  const exitColor = isModern ? theme.colors.onSurfaceVariant : '#F97316';
  // Color de excluidos y sumas que no cierran; forma de las casillas
  const alertColor = isModern ? theme.colors.error : '#F97316';
  const checkOn = isModern ? 'checkbox-marked' : 'checkbox-marked-circle';
  const checkOff = isModern ? 'checkbox-blank-outline' : 'checkbox-blank-circle-outline';
  const t = expressLanguage[(language as ExpressLanguage)] || expressLanguage.es;

  const scrollRef = useRef<ScrollView>(null);
  const chatAreaRef = useRef<View>(null);
  const inputAreaRef = useRef<View>(null);

  // ── Tour ────────────────────────────────────────────────────
  const [tourVisible, setTourVisible] = useState(false);
  const [tourStep, setTourStep] = useState(0);
  const handleTourNext = () => setTourStep(prev => prev + 1);
  const handleTourPrev = () => setTourStep(prev => prev - 1);
  const handleTourClose = () => { setTourVisible(false); setTourStep(0); };

  // Diseño nuevo: el tour aparece solo la primera vez
  useEffect(() => {
    if (!isModern) return;
    AsyncStorage.getItem('splitsmart_express_tour_modern_seen')
      .then(seen => {
        if (seen) return;
        setTourStep(0);
        setTourVisible(true);
        return AsyncStorage.setItem('splitsmart_express_tour_modern_seen', 'true');
      })
      .catch(() => {});
  }, [isModern]);

  // ── Estado del wizard ──────────────────────────────────────
  const [step, setStep] = useState<WizardStep>('menu');
  const [chatMode, setChatMode] = useState<'standard' | 'advanced'>('standard');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [textInput, setTextInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [friends, setFriends] = useState<Participant[]>([]);

  const [state, setState] = useState<ExpressEventState>({
    eventName: '',
    eventDate: todayStr(),
    selectedParticipants: [],
    expenses: [],
    currentExpense: {},
  });

  // DatePicker
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [datePickerTarget, setDatePickerTarget] = useState<'event' | 'expense'>('event');
  const [datePickerValue, setDatePickerValue] = useState(new Date());

  // Split values (modo avanzado)
  const [splitInputValues, setSplitInputValues] = useState<Record<string, string>>({});

  // Multi-payer values (modo avanzado - quién pagó)
  const [multiPayerInputs, setMultiPayerInputs] = useState<Record<string, string>>({});  // participantId -> amount string
  const [multiPayerSelected, setMultiPayerSelected] = useState<Set<string>>(new Set());
  // Advanced: modo de pago (1 o varios) y excluidos del gasto
  const [advancedPayerMode, setAdvancedPayerMode] = useState<'single' | 'multi' | null>(null);
  const [excludedSelected, setExcludedSelected] = useState<Set<string>>(new Set());
  // Chat avanzado: lo que se entendió de una frase libre y todavía no se preguntó
  const presetParticipants = useRef<Participant[]>([]);
  const smartExpense = useRef<{ date?: string; payer?: Participant; excluded?: string[] }>({});
  // Help: si ya se respondió una pregunta
  const [helpAnswered, setHelpAnswered] = useState(false);

  // Ref para detectar cambio real de idioma (ignorar mount)
  const prevLanguageRef = useRef<string>(language);

  // ── Timer de inactividad ───────────────────────────────────
  const INACTIVITY_MS = 5 * 60 * 1000; // 5 minutos
  const inactivityTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const resetInactivityTimer = useCallback(() => {
    if (inactivityTimer.current) clearTimeout(inactivityTimer.current);
    inactivityTimer.current = setTimeout(() => {
      setStep('timeout');
      setMessages(prev => [...prev, { id: generateId(), type: 'timeout', text: '', timestamp: new Date() }]);
    }, INACTIVITY_MS);
  }, [INACTIVITY_MS]);

  // Limpiar timer al desmontar
  useEffect(() => {
    return () => { if (inactivityTimer.current) clearTimeout(inactivityTimer.current); };
  }, []);

  const pushBot = useCallback((text: string) => {
    setMessages(prev => [...prev, { id: generateId(), type: 'bot', text, timestamp: new Date() }]);
    resetInactivityTimer();
  }, [resetInactivityTimer]);

  const pushUser = useCallback((text: string) => {
    setMessages(prev => [...prev, { id: generateId(), type: 'user', text, timestamp: new Date() }]);
    resetInactivityTimer();
  }, [resetInactivityTimer]);

  const pushWarning = useCallback((text: string) => {
    setMessages(prev => [...prev, { id: generateId(), type: 'warning', text, timestamp: new Date() }]);
    resetInactivityTimer();
  }, [resetInactivityTimer]);

  const pushSummary = useCallback((text: string) => {
    setMessages(prev => [...prev, { id: generateId(), type: 'summary', text, timestamp: new Date() }]);
    resetInactivityTimer();
  }, [resetInactivityTimer]);

  // Auto-scroll al último mensaje
  useEffect(() => {
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 150);
  }, [messages]);

  // ── Detector de cambio de idioma ──────────────────────────
  useEffect(() => {
    if (prevLanguageRef.current === language) return;
    prevLanguageRef.current = language;
    const newT = expressLanguage[(language as ExpressLanguage)] || expressLanguage.es;
    setMessages(prev => [
      ...prev,
      { id: generateId(), type: 'lang_change', text: newT.langChangeNotice, timestamp: new Date() },
    ]);
  }, [language]);

  // ── Inicio del wizard ──────────────────────────────────────
  useEffect(() => {
    pushBot(t.welcome);
    setTimeout(() => pushBot(t.askMode), 400);
    resetInactivityTimer();

    getFriends().then(f => setFriends(f)).catch(() => setFriends([]));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Menú inicial ───────────────────────────────────────────
  const goToExpressMode = () => {
    setChatMode('standard');
    pushUser(t.modeExpress);
    setTimeout(() => pushBot(t.askEventName), 300);
    setStep('event_name');
  };

  const goToAdvancedExpressMode = () => {
    setChatMode('advanced');
    pushUser(t.modeAdvanced || 'Evento express avanzado');
    setTimeout(() => pushBot(t.askEventName), 300);
    setTimeout(() => pushBot(t.smartHintEvent), 700);
    setStep('event_name');
  };

  const goToHelpMode = () => {
    pushUser(t.modeHelp);
    setHelpAnswered(false);
    setTimeout(() => {
      pushBot(t.helpWelcome);
      setTimeout(() => {
        const menu = [
          `1. ${t.helpQ1}`,
          `2. ${t.helpQ2}`,
          `3. ${t.helpQ3}`,
          `4. ${t.helpQ4}`,
          `5. ${t.helpQ5}`,
        ].join('\n');
        pushBot(`${t.helpChooseOption}\n\n${menu}`);
      }, 400);
    }, 300);
    setStep('help');
  };

  const goToHelpOptions = () => {
    setHelpAnswered(false);
    const menu = [
      `1. ${t.helpQ1}`,
      `2. ${t.helpQ2}`,
      `3. ${t.helpQ3}`,
      `4. ${t.helpQ4}`,
      `5. ${t.helpQ5}`,
    ].join('\n');
    setTimeout(() => pushBot(`${t.helpChooseOption}\n\n${menu}`), 200);
  };

  const goBackToMenu = () => {
    setHelpAnswered(false);
    setTimeout(() => pushBot(t.askMode), 100);
    setStep('menu');
  };

  // ── Volver al paso anterior durante creación de evento ────
  const goBackStep = () => {
    const isAdv = chatMode === 'advanced';
    switch (step) {
      case 'event_name':        goBackToMenu(); break;
      case 'event_date':        setStep('event_name'); setTimeout(() => pushBot(t.askEventName), 200); break;
      case 'participants':
      case 'bulk_participants': setStep('event_date'); setTimeout(() => pushBot(t.askEventDate), 200); break;
      case 'ask_expenses':      setStep('participants'); setTimeout(() => pushBot(t.askParticipants), 200); break;
      case 'expense_title':     setStep('ask_expenses'); setTimeout(() => pushBot(t.askHasExpenses), 200); break;
      case 'expense_amount':    setStep('expense_title'); setTimeout(() => pushBot(t.askExpenseTitle), 200); break;
      case 'expense_date':      setStep('expense_amount'); setTimeout(() => pushBot(t.askExpenseAmount), 200); break;
      // ── Flujo pagadores ──────────────────────────────────
      case 'expense_payer_count':
        setStep('expense_date'); setTimeout(() => pushBot(t.askExpenseDate), 200); break;
      case 'expense_payer':
        if (isAdv) {
          setStep('expense_payer_count'); setTimeout(() => pushBot(t.askPayerCount), 200);
        } else {
          setStep('expense_date'); setTimeout(() => pushBot(t.askExpenseDate), 200);
        }
        break;
      // ── Flujo exclusiones (solo advanced) ────────────────
      case 'expense_exclude':
        setStep('expense_payer');
        setTimeout(() => pushBot(isAdv ? t.askExpensePayerAdvanced : t.askExpensePayer), 200); break;
      case 'expense_exclude_select':
        setStep('expense_exclude'); setTimeout(() => pushBot(t.askExcludeParticipants), 200); break;
      // ── Flujo split ──────────────────────────────────────
      case 'expense_split_type':
        if (isAdv) {
          setStep('expense_exclude'); setTimeout(() => pushBot(t.askExcludeParticipants), 200);
        } else {
          setStep('expense_payer'); setTimeout(() => pushBot(t.askExpensePayer), 200);
        }
        break;
      case 'expense_split_values':
        setStep('expense_split_type'); setTimeout(() => pushBot(t.askSplitType), 200); break;
      case 'expense_more': {
        const splitType = state.currentExpense.splitType;
        if (isAdv && (splitType === 'percentage' || splitType === 'custom')) {
          setStep('expense_split_values'); setTimeout(() => pushBot(t.askSplitValues), 200);
        } else if (isAdv) {
          setStep('expense_split_type'); setTimeout(() => pushBot(t.askSplitType), 200);
        } else {
          setStep('expense_payer'); setTimeout(() => pushBot(t.askExpensePayer), 200);
        }
        break;
      }
      case 'summary':           setStep('expense_more'); setTimeout(() => pushBot(t.askMoreExpenses), 200); break;
      default: break;
    }
  };

  // Pasos que son parte del flujo de creación (tienen botón volver/cancelar)
  const isExpressFlowStep = (s: WizardStep) =>
    ['event_name','event_date','participants','bulk_participants','ask_expenses',
     'expense_title','expense_amount','expense_date','expense_payer_count',
     'expense_payer','expense_exclude','expense_exclude_select',
     'expense_split_type','expense_split_values','expense_more','summary'].includes(s);


  const getHelpResponse = (text: string): string => {
    const lower = text.toLowerCase();
    const has = (words: string[]) => words.some(w => lower.includes(w));
    if (has(['event', 'evento', 'crear', 'create', 'creat', 'nuevo', 'novo']))
      return t.helpAnswerEvent;
    if (has(['gasto', 'expense', 'despesa', 'costo', 'cost', 'precio', 'pago', 'payment']))
      return t.helpAnswerExpense;
    if (has(['participante', 'participant', 'persona', 'people', 'pessoa', 'integrante']))
      return t.helpAnswerParticipant;
    if (has(['amigo', 'friend', 'amig', 'contact', 'contato']))
      return t.helpAnswerFriend;
    if (has(['liquidar', 'settle', 'pagar', 'pay', 'deuda', 'debt', 'dividir', 'split', 'liquidaci']))
      return t.helpAnswerSettlement;
    return t.helpAnswerDefault;
  };

  const handleHelpSubmit = (val: string) => {
    if (!val.trim()) return;
    setTextInput('');
    const num = parseInt(val.trim(), 10);
    const answers = [
      t.helpAnswerFriend,
      t.helpAnswerEvent,
      t.helpAnswerExpense,
      t.helpAnswerParticipant,
      t.helpAnswerSettlement,
    ];
    if (num >= 1 && num <= 5) {
      const questions = [t.helpQ1, t.helpQ2, t.helpQ3, t.helpQ4, t.helpQ5];
      pushUser(questions[num - 1]);
      setTimeout(() => { pushBot(answers[num - 1]); setHelpAnswered(true); }, 300);
    } else {
      pushUser(val.trim());
      setTimeout(() => { pushBot(t.helpAnswerDefault); setHelpAnswered(true); }, 300);
    }
  };

  // ── Transiciones de paso ───────────────────────────────────
  const goToEventDate = (name: string) => {
    setState(prev => ({ ...prev, eventName: name }));
    pushUser(name);
    setTimeout(() => pushBot(t.askEventDate), 300);
    setStep('event_date');
  };

  const goToParticipants = (dateStr: string) => {
    setState(prev => ({ ...prev, eventDate: dateStr }));
    pushUser(formatDateDisplay(dateStr, language));
    // Chat avanzado: si en la frase ya venían los participantes, no se vuelven a pedir
    if (presetParticipants.current.length > 0) {
      const preset = presetParticipants.current;
      presetParticipants.current = [];
      goToAskExpenses(preset);
      return;
    }
    setTimeout(() => {
      if (friends.length === 0) {
        pushBot(t.noFriends);
        setTimeout(() => {
          pushBot(t.askBulkParticipants);
          setTimeout(() => pushBot(t.bulkParticipantsHint), 400);
          setStep('bulk_participants');
        }, 400);
      } else {
        pushBot(t.askParticipants);
        setTimeout(() => pushBot(t.askParticipantsHint), 500);
        setStep('participants');
      }
    }, 300);
  };

  const goToAskExpenses = (participants: Participant[]) => {
    setState(prev => ({ ...prev, selectedParticipants: participants }));
    if (participants.length > 0) {
      pushUser(participants.map(p => displayName(p)).join(', '));
      setTimeout(() => pushBot(t.askHasExpenses), 300);
      setStep('ask_expenses');
    } else {
      // Sin participantes: no se pueden cargar gastos, ir directo al resumen
      setTimeout(() => {
        pushBot(t.noParticipantsSkipExpenses);
        setState(prev => {
          const s = { ...prev, expenses: [] };
          buildSummary(s);
          return s;
        });
      }, 300);
      setStep('summary');
    }
  };

  // Desde la selección de amigos → carga masiva
  const goToBulkParticipants = (selectedFriends: Participant[]) => {
    setState(prev => ({ ...prev, selectedParticipants: selectedFriends }));
    if (selectedFriends.length > 0) {
      pushUser(selectedFriends.map(p => displayName(p)).join(', '));
    }
    setTimeout(() => {
      // Con amigos ya seleccionados el mensaje dice "agregar más", sin amigos dice "quiénes participan"
      const msg = selectedFriends.length > 0 ? t.askBulkParticipantsExtra : t.askBulkParticipants;
      pushBot(msg);
      setTimeout(() => pushBot(t.bulkParticipantsHint), 400);
      setStep('bulk_participants');
    }, 300);
  };

  // Confirmar carga masiva y avanzar a gastos
  const handleBulkParticipantsSubmit = (raw: string) => {
    const names = raw.split(',').map(n => n.trim()).filter(n => n.length > 0).map(n => n.charAt(0).toUpperCase() + n.slice(1));
    if (names.length === 0) {
      // Saltear sin agregar
      pushUser(t.bulkParticipantsSkip);
      goToAskExpenses(state.selectedParticipants);
      return;
    }

    // Verificar duplicados contra los ya seleccionados (por nombre, case-insensitive)
    const existingNames = new Set(
      state.selectedParticipants.map(p => p.name.trim().toLowerCase())
    );
    const duplicates = names.filter(n => existingNames.has(n.toLowerCase()));
    if (duplicates.length > 0) {
      pushWarning(
        t.duplicateParticipants.replace('{names}', duplicates.join(', '))
      );
      // No avanzar — dejar que el usuario corrija el input
      return;
    }

    // Verificar duplicados dentro del propio input
    const seen = new Set<string>();
    const selfDuplicates: string[] = [];
    for (const n of names) {
      const key = n.toLowerCase();
      if (seen.has(key)) selfDuplicates.push(n);
      seen.add(key);
    }
    if (selfDuplicates.length > 0) {
      pushWarning(
        t.duplicateParticipants.replace('{names}', selfDuplicates.join(', '))
      );
      return;
    }

    const bulkParticipants: Participant[] = names.map(name => ({
      id: generateId(),
      name,
      isActive: true,
      participantType: 'temporary' as const,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }));
    const merged = [...state.selectedParticipants, ...bulkParticipants];
    pushUser(names.join(', '));
    goToAskExpenses(merged);
  };

  // Reiniciar todo el wizard
  const handleRestart = () => {
    presetParticipants.current = [];
    smartExpense.current = {};
    setState({
      eventName: '',
      eventDate: todayStr(),
      selectedParticipants: [],
      expenses: [],
      currentExpense: {},
    });
    setMessages([]);
    setTextInput('');
    setChatMode('standard');
    setStep('menu');
    setTimeout(() => {
      pushBot(t.welcome);
      setTimeout(() => pushBot(t.askMode), 400);
    }, 100);
  };

  const handleExit = () => {
    setState({
      eventName: '',
      eventDate: todayStr(),
      selectedParticipants: [],
      expenses: [],
      currentExpense: {},
    });
    setMessages([]);
    setTextInput('');
    setChatMode('standard');
    setStep('menu');
    (navigation as any).navigate('Home');
  };

  const goToExpenseTitle = () => {
    pushUser(t.yes);
    setTimeout(() => pushBot(t.askExpenseTitle), 300);
    if (chatMode === 'advanced') setTimeout(() => pushBot(t.smartHintExpense), 700);
    setStep('expense_title');
  };

  const goToSummaryWithoutExpenses = () => {
    pushUser(t.no);
    setTimeout(() => pushBot(t.noExpensesHint), 200);
    setState(prev => {
      const s = { ...prev, expenses: [] };
      buildSummary(s);
      return s;
    });
    setStep('summary');
  };

  const hasTemp = (participants: Participant[]) =>
    participants.some(p => p.participantType === 'temporary');

  const goToExpenseAmount = (title: string) => {
    setState(prev => ({ ...prev, currentExpense: { ...prev.currentExpense, title } }));
    pushUser(title);
    setTimeout(() => pushBot(t.askExpenseAmount), 300);
    setStep('expense_amount');
  };

  const goToExpenseDate = (amount: number) => {
    setState(prev => ({ ...prev, currentExpense: { ...prev.currentExpense, amount } }));
    pushUser(`$${formatMoney(amount)}`);
    // Chat avanzado: la fecha ya venía en la frase
    if (smartExpense.current.date) {
      const date = smartExpense.current.date;
      smartExpense.current.date = undefined;
      goToExpensePayer(date);
      return;
    }
    setTimeout(() => pushBot(t.askExpenseDate), 300);
    setStep('expense_date');
  };

  const goToExpensePayer = (dateStr: string) => {
    setState(prev => ({ ...prev, currentExpense: { ...prev.currentExpense, date: dateStr } }));
    pushUser(formatDateDisplay(dateStr, language));
    // Chat avanzado: quién pagó (y los excluidos) ya venían en la frase
    if (chatMode === 'advanced' && smartExpense.current.payer) {
      const { payer, excluded } = smartExpense.current;
      smartExpense.current = {};
      setAdvancedPayerMode('single');
      setState(prev => ({
        ...prev,
        currentExpense: {
          ...prev.currentExpense,
          payerId: payer.id,
          payerName: displayName(payer),
          ...(excluded ? { excludedParticipantIds: excluded } : {}),
        },
      }));
      if (excluded) {
        setExcludedSelected(new Set());
        setTimeout(() => pushBot(t.askSplitType), 300);
        setStep('expense_split_type');
      } else {
        setExcludedSelected(new Set());
        setTimeout(() => pushBot(t.askExcludeParticipants), 300);
        setStep('expense_exclude');
      }
      return;
    }
    if (chatMode === 'advanced') {
      setAdvancedPayerMode(null);
      setTimeout(() => pushBot(t.askPayerCount), 300);
      setStep('expense_payer_count');
    } else {
      setTimeout(() => pushBot(t.askExpensePayer), 300);
      setMultiPayerSelected(new Set());
      setMultiPayerInputs({});
      setStep('expense_payer');
    }
  };

  const handleSelectPayerCount = (mode: 'single' | 'multi') => {
    setAdvancedPayerMode(mode);
    pushUser(mode === 'single' ? t.payerSingle : t.payerMultiple);
    if (mode === 'multi') {
      setMultiPayerSelected(new Set());
      setMultiPayerInputs({});
      setTimeout(() => pushBot(t.askExpensePayerAdvanced), 300);
    } else {
      setTimeout(() => pushBot(t.askExpensePayer), 300);
    }
    setStep('expense_payer');
  };

  const handleConfirmMultiPayers = () => {
    const participants = state.selectedParticipants.length > 0 ? state.selectedParticipants : friends;
    const selected = participants.filter(p => multiPayerSelected.has(p.id));
    if (selected.length === 0) return;

    const totalAmount = state.currentExpense.amount || 0;
    const payerAmounts = selected.map(p => ({
      participantId: p.id,
      participantName: displayName(p),
      amount: parseFloat((multiPayerInputs[p.id] || '0').replace(',', '.')),
    }));
    const sum = payerAmounts.reduce((s, p) => s + p.amount, 0);
    if (Math.abs(sum - totalAmount) > 0.02) {
      pushWarning(t.multiPayerSumError.replace('${amount}', formatMoney(totalAmount)));
      return;
    }

    // Pagador principal = el de mayor monto
    const primary = payerAmounts.reduce((a, b) => a.amount >= b.amount ? a : b);
    const namesStr = selected.length === 1
      ? selected[0].name
      : payerAmounts.map(p => `${p.participantName} $${formatMoney(p.amount)}`).join(', ');

    setState(prev => ({
      ...prev,
      currentExpense: {
        ...prev.currentExpense,
        payerId: primary.participantId,
        payerName: primary.participantName,
        multiPayers: selected.length > 1 ? payerAmounts : undefined,
      },
    }));
    pushUser(namesStr);
    setMultiPayerSelected(new Set());
    setMultiPayerInputs({});
    setExcludedSelected(new Set());
    setTimeout(() => pushBot(t.askExcludeParticipants), 300);
    setStep('expense_exclude');
  };

  const goToExpenseMore = (payer: Participant) => {
    setState(prev => ({
      ...prev,
      currentExpense: {
        ...prev.currentExpense,
        payerId: payer.id,
        payerName: displayName(payer),
      },
    }));
    pushUser(displayName(payer));
    if (chatMode === 'advanced') {
      // Modo avanzado: preguntar si hay excluidos
      setExcludedSelected(new Set());
      setTimeout(() => pushBot(t.askExcludeParticipants), 300);
      setStep('expense_exclude');
    } else {
      // Modo estándar: partes iguales, ir directo a ¿más gastos?
      setTimeout(() => pushBot(t.askMoreExpenses), 300);
      setStep('expense_more');
    }
  };

  const handleExcludeNo = () => {
    pushUser(t.noExclusions);
    setState(prev => ({ ...prev, currentExpense: { ...prev.currentExpense, excludedParticipantIds: [] } }));
    setTimeout(() => pushBot(t.askSplitType), 300);
    setStep('expense_split_type');
  };

  const handleExcludeYes = () => {
    pushUser(t.yes);
    setExcludedSelected(new Set());
    setStep('expense_exclude_select');
  };

  const handleConfirmExclusions = () => {
    const excluded = [...excludedSelected];
    const participants = state.selectedParticipants;
    const names = participants
      .filter(p => excludedSelected.has(p.id))
      .map(p => displayName(p))
      .join(', ');
    pushUser(names || t.noExclusions);
    setState(prev => ({ ...prev, currentExpense: { ...prev.currentExpense, excludedParticipantIds: excluded } }));
    setExcludedSelected(new Set());
    setTimeout(() => pushBot(t.askSplitType), 300);
    setStep('expense_split_type');
  };

  const goToExpenseSplitValues = (splitType: 'percentage' | 'custom') => {
    const excluded = state.currentExpense.excludedParticipantIds || [];
    const activeParticipants = state.selectedParticipants.filter(p => !excluded.includes(p.id));
    const count = activeParticipants.length;
    const initVals: Record<string, string> = {};
    if (splitType === 'percentage') {
      const equalPct = count > 0 ? (100 / count).toFixed(1) : '0';
      activeParticipants.forEach(p => { initVals[p.id] = equalPct; });
    } else {
      const equalAmt = count > 0 ? (state.currentExpense.amount! / count).toFixed(2) : '0';
      activeParticipants.forEach(p => { initVals[p.id] = equalAmt; });
    }
    setSplitInputValues(initVals);
    setState(prev => ({ ...prev, currentExpense: { ...prev.currentExpense, splitType } }));
    setTimeout(() => pushBot(t.askSplitValues), 300);
    setStep('expense_split_values');
  };

  const handleConfirmSplitValues = () => {
    const splitType = state.currentExpense.splitType as 'percentage' | 'custom';
    const excluded = state.currentExpense.excludedParticipantIds || [];
    const participants = state.selectedParticipants.filter(p => !excluded.includes(p.id));
    const values = participants.map(p => ({
      participantId: p.id,
      participantName: displayName(p),
      raw: parseFloat((splitInputValues[p.id] || '0').replace(',', '.')),
    }));
    if (values.some(v => isNaN(v.raw) || v.raw < 0)) {
      pushWarning(t.splitPercentageError);
      return;
    }
    const total = values.reduce((s, v) => s + v.raw, 0);
    if (splitType === 'percentage') {
      if (Math.abs(total - 100) > 0.5) {
        pushWarning(t.splitPercentageError);
        return;
      }
      const customSplits = values.map(v => ({
        participantId: v.participantId,
        participantName: v.participantName,
        amount: Math.round((state.currentExpense.amount! * v.raw / 100) * 100) / 100,
        percentage: v.raw,
      }));
      setState(prev => ({ ...prev, currentExpense: { ...prev.currentExpense, customSplits, splitType: 'percentage' } }));
      const summary = values.map(v => `${v.participantName}: ${v.raw.toFixed(1)}%`).join(', ');
      pushUser(summary);
    } else {
      const expenseAmt = state.currentExpense.amount!;
      if (Math.abs(total - expenseAmt) > 0.01) {
        pushWarning(t.splitAmountError.replace('{amount}', formatMoney(expenseAmt)));
        return;
      }
      const customSplits = values.map(v => ({
        participantId: v.participantId,
        participantName: v.participantName,
        amount: v.raw,
        percentage: Math.round((v.raw / expenseAmt * 100) * 100) / 100,
      }));
      setState(prev => ({ ...prev, currentExpense: { ...prev.currentExpense, customSplits, splitType: 'custom' } }));
      const summary = values.map(v => `${v.participantName}: $${formatMoney(v.raw)}`).join(', ');
      pushUser(summary);
    }
    setSplitInputValues({});
    setTimeout(() => pushBot(t.askMoreExpenses), 300);
    setStep('expense_more');
  };

  const commitExpenseAndLoop = () => {
    setState(prev => {
      const expense = prev.currentExpense as ExpenseEntry;
      return {
        ...prev,
        expenses: [...prev.expenses, expense],
        currentExpense: {},
      };
    });
    pushUser(t.yes);
    setTimeout(() => pushBot(t.askExpenseTitle), 300);
    if (chatMode === 'advanced') setTimeout(() => pushBot(t.smartHintExpense), 700);
    setStep('expense_title');
  };

  const commitExpenseAndSummary = () => {
    setState(prev => {
      const expense = prev.currentExpense as ExpenseEntry;
      const expenses = [...prev.expenses, expense];
      // Construir y mostrar resumen
      buildSummary({ ...prev, expenses });
      return { ...prev, expenses, currentExpense: {} };
    });
    setStep('summary');
  };

  const buildSummary = (s: ExpressEventState) => {
    const participantsLine = s.selectedParticipants.length > 0
      ? s.selectedParticipants.map(p => displayName(p)).join(', ')
      : t.summaryNoParticipants;
    const expensesLines = s.expenses.length > 0
      ? s.expenses.flatMap(e => {
          const payerInfo = e.multiPayers && e.multiPayers.length > 1
            ? t.summaryMultiPaidBy.replace('{names}', e.multiPayers.map(p => `${p.participantName} $${formatMoney(p.amount)}`).join(', '))
            : t.summaryPaidBy.replace('{name}', e.payerName);
          const mainLine = `${t.summaryExpenseItem.replace('{title}', e.title).replace('{amount}', formatMoney(e.amount))} (${payerInfo})`;
          if (e.splitType && e.splitType !== 'equal' && e.customSplits && e.customSplits.length > 0) {
            const splitLines = e.customSplits.map(cs =>
              e.splitType === 'percentage'
                ? `    • ${cs.participantName}: ${cs.percentage.toFixed(1)}% ($${formatMoney(cs.amount)})`
                : `    • ${cs.participantName}: $${formatMoney(cs.amount)}`
            );
            return [mainLine, `  ${t.summaryCustomSplitLabel}:`, ...splitLines];
          }
          return [mainLine];
        })
      : [t.summaryNoExpenses];
    const lines = [
      `${t.summaryEvent} **${s.eventName}**`,
      `${t.summaryDate} ${formatDateDisplay(s.eventDate, language)}`,
      `${t.summaryParticipants} ${participantsLine}`,
      `${t.summaryExpenses}`,
      ...expensesLines,
    ];
    setTimeout(() => {
      pushBot(t.summaryHeader);
      setTimeout(() => pushSummary(lines.join('\n')), 300);
      setTimeout(() => pushBot(t.confirmCreate), 700);
      if (chatMode === 'standard') {
        setTimeout(() => pushBot(t.summaryStandardTip), 1100);
      }
    }, 300);
  };

  // ── Creación final ─────────────────────────────────────────
  const handleCreate = async () => {
    setIsLoading(true);
    setStep('done');
    pushBot(t.creatingRedirect);
    try {
      const eventId = generateId();
      // Moneda preferida del perfil (por defecto ARS)
      let eventCurrency = 'ARS';
      try {
        const profile = user?.id ? await getUserProfile(user.id) : null;
        if (['ARS', 'USD', 'EUR', 'BRL'].includes(profile?.preferred_currency)) {
          eventCurrency = profile.preferred_currency;
        }
      } catch {}
      await addEvent({
        id: eventId,
        name: state.eventName,
        startDate: state.eventDate,
        currency: eventCurrency,
        totalAmount: state.expenses.reduce((s, e) => s + e.amount, 0),
        status: 'active',
        type: 'public',
        isExpress: true,
        creatorId: user?.id,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });

      // Agregar participantes
      // - 'friend': ya existe en la BD → solo crear relación evento-participante
      // - 'temporary': creado en el chat → crear el participante primero y luego la relación
      for (const p of state.selectedParticipants) {
        if (p.participantType === 'friend') {
          await addExistingParticipantToEvent(eventId, p);
        } else {
          // temporary: addParticipantToEvent crea el registro en participants y luego la relación
          await addParticipantToEvent(eventId, p);
        }
      }

      // Agregar gastos con splits (iguales o personalizados)
      for (const e of state.expenses) {
        const expenseId = generateId();
        let splits;
        if ((e.splitType === 'percentage' || e.splitType === 'custom') && e.customSplits && e.customSplits.length > 0) {
          splits = e.customSplits.map(cs => ({
            id: generateId(),
            expenseId,
            participantId: cs.participantId,
            amount: cs.amount,
            percentage: cs.percentage,
            type: e.splitType === 'percentage' ? 'percentage' as const : 'fixed' as const,
            isPaid: false,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          }));
        } else {
          const excluded = e.excludedParticipantIds || [];
          const activeParticipants = state.selectedParticipants.filter(p => !excluded.includes(p.id));
          const splitCount = activeParticipants.length || 1;
          const splitAmount = Math.round((e.amount / splitCount) * 100) / 100;
          splits = activeParticipants.map(p => ({
            id: generateId(),
            expenseId,
            participantId: p.id,
            amount: splitAmount,
            percentage: splitCount > 0 ? Math.round((100 / splitCount) * 100) / 100 : 100,
            type: 'equal' as const,
            isPaid: false,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          }));
        }
        await addExpense({
          id: expenseId,
          eventId,
          description: e.title,
          amount: e.amount,
          currency: eventCurrency,
          date: e.date,
          payerId: e.payerId,
          payerName: e.payerName,
          payers: e.multiPayers && e.multiPayers.length > 1 ? e.multiPayers : undefined,
          isActive: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        }, splits);
      }

      pushBot(t.successMessage);
      setTimeout(() => pushBot(t.detailHint), 500);
      setIsLoading(false);

      // Navegar al detalle tras un delay que permita leer los mensajes finales
      setTimeout(() => {
        (navigation as any).replace('EventDetail', { eventId });
      }, 4000);
    } catch (err) {
      console.error('ExpressEvent: error creating', err);
      pushBot(t.errorCreating);
      setIsLoading(false);
      setStep('summary');
    }
  };

  // ── Submit de input de texto ───────────────────────────────
  const handleTextSubmit = () => {
    const val = textInput.trim();
    if (!val) return;

    if (step === 'help') {
      handleHelpSubmit(val);
      return;
    }

    setTextInput('');

    if (step === 'event_name') {
      if (chatMode === 'advanced') handleSmartEvent(val);
      else goToEventDate(val);
    } else if (step === 'bulk_participants') {
      handleBulkParticipantsSubmit(val);
    } else if (step === 'expense_title') {
      if (chatMode === 'advanced') handleSmartExpense(val);
      else goToExpenseAmount_text(val);
    } else if (step === 'expense_amount') {
      const num = parseFloat(val.replace(',', '.'));
      if (isNaN(num) || num <= 0) {
        pushWarning(t.invalidAmount);
        return;
      }
      goToExpenseDate(num);
    }
  };

  // ── Frases libres (chat avanzado) ──────────────────────────
  /** El participante del propio usuario entre los del evento */
  const selfOf = (list: Participant[]) =>
    list.find(p => p.userId && (p.userId === user?.id || p.userId === (user as any)?.supabaseUserId));

  const handleSmartEvent = (val: string) => {
    const parsed = parseEventText(val, friends);
    const name = (parsed.name || val).trim();
    const known = friends.filter(f => parsed.participantIds.includes(f.id));
    const created: Participant[] = parsed.newNames.map(n => ({
      id: generateId(), name: n, isActive: true, participantType: 'temporary' as const,
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    }));
    const participants = [...known, ...created];
    presetParticipants.current = participants;

    const pieces = [
      name,
      parsed.date ? formatDateDisplay(parsed.date, language) : '',
      participants.length > 0 ? t.smartEventWith.replace('{names}', participants.map(p => displayName(p)).join(', ')) : '',
    ].filter(Boolean);

    setState(prev => ({ ...prev, eventName: name, ...(parsed.date ? { eventDate: parsed.date } : {}) }));
    pushUser(val);
    if (pieces.length > 1) setTimeout(() => pushBot(t.smartUnderstood.replace('{items}', pieces.join(' · '))), 250);

    if (parsed.date) {
      // Ya hay fecha: se sigue con los participantes
      setTimeout(() => goToParticipants(parsed.date as string), 500);
    } else {
      setTimeout(() => pushBot(t.askEventDate), 400);
      setStep('event_date');
    }
  };

  const handleSmartExpense = (val: string) => {
    const people = state.selectedParticipants;
    const parsed = parseExpenseText(val, people);
    const nothingElse = parsed.amount === undefined && !parsed.date && !parsed.payerId && !parsed.selfPaid && parsed.excludedIds.length === 0;
    if (nothingElse) {
      goToExpenseAmount_text(val);
      return;
    }

    const title = (parsed.title || val).trim();
    const self = parsed.selfPaid ? selfOf(people) : undefined;
    const payer = parsed.payerId ? people.find(p => p.id === parsed.payerId) : self;
    const excluded = parsed.excludedIds.length > 0 ? parsed.excludedIds : undefined;
    smartExpense.current = { date: parsed.date, payer, excluded };

    setState(prev => ({
      ...prev,
      currentExpense: { ...prev.currentExpense, title, ...(parsed.amount !== undefined ? { amount: parsed.amount } : {}) },
    }));

    const pieces = [
      title,
      parsed.amount !== undefined ? `$${formatMoney(parsed.amount)}` : '',
      parsed.date ? formatDateDisplay(parsed.date, language) : '',
      payer ? (self ? t.smartSelfPaid : t.smartPaidBy.replace('{name}', displayName(payer))) : '',
      excluded ? t.smartWithout.replace('{names}', people.filter(p => excluded.includes(p.id)).map(p => displayName(p)).join(', ')) : '',
    ].filter(Boolean);

    pushUser(val);
    setTimeout(() => pushBot(t.smartUnderstood.replace('{items}', pieces.join(' · '))), 250);
    if (parsed.selfPaid && !payer) setTimeout(() => pushBot(t.smartNoSelf), 450);

    // Se sigue por lo primero que falta
    if (parsed.amount === undefined) {
      setTimeout(() => pushBot(t.askExpenseAmount), 600);
      setStep('expense_amount');
    } else if (!parsed.date) {
      setTimeout(() => pushBot(t.askExpenseDate), 600);
      smartExpense.current.date = undefined;
      setStep('expense_date');
    } else {
      smartExpense.current.date = undefined;
      setTimeout(() => goToExpensePayer(parsed.date as string), 600);
    }
  };

  const goToExpenseAmount_text = (title: string) => {
    setState(prev => ({ ...prev, currentExpense: { ...prev.currentExpense, title } }));
    pushUser(title);
    setTimeout(() => pushBot(t.askExpenseAmount), 300);
    setStep('expense_amount');
  };

  // ── DatePicker ─────────────────────────────────────────────
  const openDatePicker = (target: 'event' | 'expense') => {
    setDatePickerTarget(target);
    const current = target === 'event' ? state.eventDate : (state.currentExpense.date || todayStr());
    const [y, m, d] = current.split('-').map(Number);
    setDatePickerValue(new Date(y, m - 1, d));
    setShowDatePicker(true);
  };

  const onDateChange = (_: any, selected?: Date) => {
    if (Platform.OS === 'android') setShowDatePicker(false);
    if (!selected) return;
    const ds = toDateStr(selected);
    if (datePickerTarget === 'event') {
      goToParticipants(ds);
    } else {
      goToExpensePayer(ds);
    }
    if (Platform.OS === 'ios') setShowDatePicker(false);
  };

  // ── Renderizado de mensajes ────────────────────────────────
  const renderMessage = (msg: ChatMessage) => {
    if (msg.type === 'bot') {
      return (
        <View key={msg.id} style={[styles.messageRow, styles.messageRowBot]}>
          <View style={styles.botAvatar}>
            <Image source={getSplittyImage(language)} style={styles.botImage} />
          </View>
          <View style={styles.bubbleBot}>
            <Text style={styles.textBot}>{msg.text}</Text>
          </View>
        </View>
      );
    }
    if (msg.type === 'user') {
      return (
        <View key={msg.id} style={[styles.messageRow, styles.messageRowUser]}>
          <View style={styles.bubbleUser}>
            <Text style={styles.textUser}>{msg.text}</Text>
          </View>
        </View>
      );
    }
    if (msg.type === 'warning') {
      return (
        <View key={msg.id} style={[styles.messageRow, styles.messageRowWarning]}>
          <View style={styles.bubbleWarning}>
            <Text style={styles.textWarning}>{msg.text}</Text>
          </View>
        </View>
      );
    }
    if (msg.type === 'summary') {
      return (
        <View key={msg.id} style={[styles.messageRow, styles.messageRowBot]}>
          <View style={styles.botAvatar}>
            <Image source={getSplittyImage(language)} style={styles.botImage} />
          </View>
          <View style={styles.bubbleSummary}>
            {msg.text.split('\n').map((line, i) => (
              <Text key={i} style={line.startsWith('**') && line.endsWith('**') ? styles.textSummaryBold : styles.textSummary}>
                {line.replace(/\*\*/g, '')}
              </Text>
            ))}
          </View>
        </View>
      );
    }
    if (msg.type === 'lang_change') {
      const handleContinue = () => {
        setMessages(prev => prev.map(m =>
          m.id === msg.id ? { ...m, type: 'bot' as const } : m
        ));
      };
      return (
        <View key={msg.id} style={[styles.messageRow, styles.messageRowBot]}>
          <View style={styles.botAvatar}>
            <Image source={getSplittyImage(language)} style={styles.botImage} />
          </View>
          <View style={styles.bubbleLangChange}>
            <Text style={styles.textBot}>{msg.text}</Text>
            <View style={styles.langChangeActions}>
              <TouchableOpacity style={styles.langChangeContinueBtn} onPress={handleContinue} activeOpacity={0.7}>
                <Text style={styles.langChangeContinueBtnText}>{t.langChangeContinue}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.langChangeRestartBtn} onPress={handleRestart} activeOpacity={0.8}>
                <Text style={styles.langChangeRestartBtnText}>{t.langChangeRestart}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      );
    }
    if (msg.type === 'timeout') {
      return (
        <View key={msg.id} style={[styles.messageRow, styles.messageRowBot]}>
          <View style={styles.botAvatar}>
            <Image source={getSplittyImage(language)} style={styles.botImage} />
          </View>
          <View style={[styles.bubbleWarning, { borderRadius: 14, maxWidth: '80%' }]}>
            <Text style={styles.textWarning}>{t.timeoutMessage}</Text>
          </View>
        </View>
      );
    }
    return null;
  };

  // ── Renderizado del área de input por step ─────────────────
  const safeBottom = { paddingBottom: insets.bottom > 0 ? insets.bottom : 12 };

  // ── Metadatos de sección por step (igual que EventDetail) ──
  const getSectionMeta = (): { icon: string; label: string } => {
    switch (step) {
      case 'menu':                return { icon: 'hand-wave',            label: '¿Cómo puedo ayudarte?' };
      case 'help':                return { icon: 'help-circle-outline',  label: t.helpSectionLabel };
      case 'event_name':          return { icon: 'calendar-edit',        label: t.sectionLabelEventName };
      case 'event_date':          return { icon: 'calendar',             label: t.sectionLabelEventDate };
      case 'participants':        return { icon: 'account-group',        label: t.sectionLabelParticipants };
      case 'bulk_participants':   return { icon: 'account-multiple-plus', label: t.sectionLabelBulkParticipants };
      case 'ask_expenses':        return { icon: 'currency-usd',         label: t.sectionLabelExpenses };
      case 'expense_title':       return { icon: 'receipt',              label: t.sectionLabelExpenseTitle };
      case 'expense_amount':      return { icon: 'cash',                 label: t.sectionLabelExpenseAmount };
      case 'expense_date':        return { icon: 'calendar-clock',       label: t.sectionLabelExpenseDate };
      case 'expense_payer_count':  return { icon: 'account-multiple',     label: t.sectionLabelPayerCount };
      case 'expense_payer':        return { icon: 'account-cash',         label: t.sectionLabelExpensePayer };
      case 'expense_exclude':      return { icon: 'account-minus-outline',label: t.sectionLabelExclude };
      case 'expense_exclude_select':return{ icon: 'account-minus-outline',label: t.sectionLabelExclude };
      case 'expense_split_type':   return { icon: 'chart-pie',            label: t.sectionLabelSplitType };
      case 'expense_split_values':return { icon: 'percent',              label: t.sectionLabelSplitValues };
      case 'expense_more':        return { icon: 'plus-circle-outline',  label: t.sectionLabelMoreExpenses };
      case 'summary':             return { icon: 'check-circle-outline', label: t.sectionLabelSummary };
      default:                    return { icon: 'chat-outline',         label: '' };
    }
  };

  // ── Contenido por step (sin wrapper externo) ──────────────
  const renderInputContent = () => {    // Menú de bienvenida
    if (step === 'menu') {
      return (
        <View style={styles.actionsRow}>
          {!user?.chatModeAdvanced && (
            <TouchableOpacity
              style={[styles.actionChip, { flex: 1, justifyContent: 'center', paddingVertical: 14 }, styles.menuChip]}
              onPress={goToExpressMode}
              activeOpacity={0.8}
            >
              <Image
                source={getSplittyImage(language)}
                style={{ width: 46, height: 46, resizeMode: 'contain', marginRight: isModern ? 0 : 8 }}
              />
              <Text style={styles.actionChipText}>Evento express</Text>
            </TouchableOpacity>
          )}
          {user?.chatModeAdvanced && (
            <TouchableOpacity
              style={[styles.actionChip, { flex: 1, justifyContent: 'center', paddingVertical: 14 }, styles.menuChip]}
              onPress={goToAdvancedExpressMode}
              activeOpacity={0.8}
            >
              <Image
                source={getSplittyImage(language)}
                style={{ width: 46, height: 46, resizeMode: 'contain', marginRight: isModern ? 0 : 8 }}
              />
              <Text style={styles.actionChipText}>{t.modeAdvanced || 'Evento Avanzado'}</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={[styles.actionChip, { flex: 1, justifyContent: 'center', paddingVertical: 14 }, styles.menuChip]}
            onPress={goToHelpMode}
            activeOpacity={0.8}
          >
            <MaterialCommunityIcons name="help-circle-outline" size={36} color={styles.actionChipText.color} style={{ marginRight: isModern ? 0 : 8, marginVertical: isModern ? 5 : 0 }} />
            <Text style={styles.actionChipText}>Consulta</Text>
          </TouchableOpacity>
        </View>
      );
    }

    // Modo ayuda
    if (step === 'help') {
      // Post-respuesta: mostrar opciones de navegación
      if (helpAnswered) {
        return (
          <View style={{ gap: 6 }}>
            <TouchableOpacity
              style={[styles.actionChip, { justifyContent: 'center' }]}
              onPress={goToHelpOptions}
              activeOpacity={0.8}
            >
              <MaterialCommunityIcons name="format-list-bulleted" size={16} color={styles.actionChipText.color} style={{ marginRight: 6 }} />
              <Text style={styles.actionChipText}>{t.helpSeeOptions}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.actionChip, { justifyContent: 'center' }]}
              onPress={goBackToMenu}
              activeOpacity={0.8}
            >
              <MaterialCommunityIcons name="arrow-left" size={16} color={styles.actionChipText.color} style={{ marginRight: 6 }} />
              <Text style={styles.actionChipText}>{t.helpBackToMenu}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.actionChip, { justifyContent: 'center', borderColor: '#F97316' }]}
              onPress={handleExit}
              activeOpacity={0.8}
            >
              <MaterialCommunityIcons name="home-outline" size={16} color="#F97316" style={{ marginRight: 6 }} />
              <Text style={[styles.actionChipText, { color: '#F97316' }]}>{t.cancelRestart}</Text>
            </TouchableOpacity>
          </View>
        );
      }
      // Input de pregunta
      return (
        <>
          <View style={styles.inputRow}>
            <TextInput
              style={styles.textInput}
              placeholder={t.helpInputPlaceholder}
              placeholderTextColor={theme.colors.onSurfaceVariant}
              value={textInput}
              onChangeText={setTextInput}
              keyboardType="number-pad"
              returnKeyType="send"
              onSubmitEditing={handleTextSubmit}
              autoFocus
              maxLength={1}
            />
            <TouchableOpacity
              style={[styles.sendBtn, textInput.trim().length === 0 && styles.sendBtnDisabled]}
              onPress={handleTextSubmit}
              disabled={textInput.trim().length === 0}
              activeOpacity={0.8}
            >
              <MaterialCommunityIcons name="send" size={20} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
          <TouchableOpacity style={styles.restartBtn} onPress={goBackToMenu} activeOpacity={0.8}>
            <MaterialCommunityIcons name="arrow-left" size={18} color={theme.colors.primary} />
            <Text style={[styles.restartBtnText, { color: theme.colors.primary }]}>{t.helpBackToMenu}</Text>
          </TouchableOpacity>
        </>
      );
    }
    // Steps con TextInput (incluye bulk_participants)
    if (step === 'event_name' || step === 'expense_title' || step === 'expense_amount' || step === 'bulk_participants') {
      const placeholder =
        step === 'event_name' ? t.inputPlaceholderName :
        step === 'expense_title' ? t.inputPlaceholderExpenseTitle :
        step === 'bulk_participants' ? 'Ana, Carlos, María...' :
        t.inputPlaceholderAmount;
      const keyboardType = step === 'expense_amount' ? 'decimal-pad' : 'default';
      const disabled = step !== 'bulk_participants' && textInput.trim().length === 0;

      return (
        <>
          <View style={styles.inputRow}>
            <TextInput
              style={styles.textInput}
              placeholder={placeholder}
              placeholderTextColor={theme.colors.onSurfaceVariant}
              value={textInput}
              onChangeText={setTextInput}
              keyboardType={keyboardType}
              {...(step === 'expense_amount' ? amountProps(textInput, setTextInput) : null)}
              returnKeyType="send"
              onSubmitEditing={handleTextSubmit}
              autoFocus
            />
            <TouchableOpacity
              style={[styles.sendBtn, disabled && styles.sendBtnDisabled]}
              onPress={handleTextSubmit}
              disabled={disabled}
              activeOpacity={0.8}
            >
              <MaterialCommunityIcons name="send" size={20} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
          {step === 'bulk_participants' && (
            <TouchableOpacity
              style={[styles.actionChip, { justifyContent: 'center', marginTop: 6 }]}
              onPress={() => { setTextInput(''); handleBulkParticipantsSubmit(''); }}
              activeOpacity={0.8}
            >
              <Text style={styles.actionChipText}>{em('⏭️')}{t.bulkParticipantsSkip}</Text>
            </TouchableOpacity>
          )}
        </>
      );
    }

    if (step === 'event_date' && isModern) {
      return (
        <DateChips
          value={new Date(state.eventDate + 'T12:00:00')}
          labels={dateLabels[language as ExpressLanguage] ?? dateLabels.es}
          onChange={date => goToParticipants(toDateStr(date))}
          onPickOther={() => openDatePicker('event')}
        />
      );
    }

    if (step === 'event_date') {
      return (
        <View style={styles.inputRow}>
          <TouchableOpacity style={[styles.datePickerBtn, { flex: 1 }]} onPress={() => openDatePicker('event')} activeOpacity={0.8}>
            <MaterialCommunityIcons name="calendar" size={20} color={theme.colors.primary} />
            <Text style={styles.datePickerText}>{formatDateDisplay(state.eventDate, language)}</Text>
            <MaterialCommunityIcons name="chevron-down" size={20} color={theme.colors.onSurfaceVariant} />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.sendBtn}
            onPress={() => goToParticipants(state.eventDate)}
            activeOpacity={0.8}
          >
            <MaterialCommunityIcons name="send" size={20} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      );
    }

    if (step === 'participants') {
      const selected = new Set(state.selectedParticipants.map(p => p.id));
      const toggleParticipant = (p: Participant) => {
        setState(prev => {
          const already = prev.selectedParticipants.some(x => x.id === p.id);
          return {
            ...prev,
            selectedParticipants: already
              ? prev.selectedParticipants.filter(x => x.id !== p.id)
              : [...prev.selectedParticipants, p],
          };
        });
      };

      return (
        <>
          <View style={styles.participantListContainer}>
            <ScrollView style={{ maxHeight: 180 }} contentContainerStyle={styles.participantScrollContent}>
              {friends.map(p => (
                <TouchableOpacity
                  key={p.id}
                  style={[styles.participantItem, selected.has(p.id) && styles.participantItemSelected]}
                  onPress={() => toggleParticipant(p)}
                  activeOpacity={0.7}
                >
                  <MaterialCommunityIcons
                    name={selected.has(p.id) ? 'checkbox-marked-circle' : 'checkbox-blank-circle-outline'}
                    size={20}
                    color={selected.has(p.id) ? theme.colors.primary : theme.colors.onSurfaceVariant}
                  />
                  <Text style={styles.participantName}>{displayName(p)}</Text>
                  <Text style={styles.participantType}>
                    {p.participantType === 'temporary' ? '⚠️ Temporal' : ''}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
          <View style={styles.inputRow}>
            <TouchableOpacity
              style={[styles.actionChip, { flex: 1, justifyContent: 'center' }]}
              onPress={() => goToBulkParticipants(state.selectedParticipants)}
              activeOpacity={0.8}
            >
              <Text style={styles.actionChipText}>
                {state.selectedParticipants.length > 0
                  ? `${em('✅')}Confirmar (${state.selectedParticipants.length})`
                  : `${em('⏭️')}Saltar`}
              </Text>
            </TouchableOpacity>
          </View>
        </>
      );
    }

    if (step === 'ask_expenses') {
      return (
        <View style={styles.actionsRow}>
          <TouchableOpacity
            style={[styles.actionChip, { flex: 1, justifyContent: 'center' }]}
            onPress={goToExpenseTitle}
            activeOpacity={0.8}
          >
            <Text style={styles.actionChipText}>{em('✅')}{t.yes}, cargar gastos</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionChip, { flex: 1, justifyContent: 'center' }]}
            onPress={goToSummaryWithoutExpenses}
            activeOpacity={0.8}
          >
            <Text style={styles.actionChipText}>{em('⏭️')}{t.no}, sin gastos</Text>
          </TouchableOpacity>
        </View>
      );
    }

    if (step === 'expense_date' && isModern) {
      return (
        <DateChips
          value={new Date((state.currentExpense.date || todayStr()) + 'T12:00:00')}
          labels={dateLabels[language as ExpressLanguage] ?? dateLabels.es}
          onChange={date => goToExpensePayer(toDateStr(date))}
          onPickOther={() => openDatePicker('expense')}
        />
      );
    }

    if (step === 'expense_date') {
      return (
        <View style={styles.inputRow}>
          <TouchableOpacity style={[styles.datePickerBtn, { flex: 1 }]} onPress={() => openDatePicker('expense')} activeOpacity={0.8}>
            <MaterialCommunityIcons name="calendar" size={20} color={theme.colors.primary} />
            <Text style={styles.datePickerText}>
              {state.currentExpense.date ? formatDateDisplay(state.currentExpense.date, language) : formatDateDisplay(todayStr(), language)}
            </Text>
            <MaterialCommunityIcons name="chevron-down" size={20} color={theme.colors.onSurfaceVariant} />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.sendBtn}
            onPress={() => goToExpensePayer(state.currentExpense.date || todayStr())}
            activeOpacity={0.8}
          >
            <MaterialCommunityIcons name="send" size={20} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      );
    }

    if (step === 'expense_split_type') {
      return (
        <View style={styles.actionsRow}>
          <TouchableOpacity
            style={[styles.actionChip, { flex: 1, justifyContent: 'center' }]}
            onPress={() => {
              pushUser(t.splitTypeEqual);
              setState(prev => ({ ...prev, currentExpense: { ...prev.currentExpense, splitType: 'equal', customSplits: undefined } }));
              setTimeout(() => pushBot(t.askMoreExpenses), 300);
              setStep('expense_more');
            }}
            activeOpacity={0.8}
          >
            <Text style={styles.actionChipText}>{em('⚖️')}{t.splitTypeEqual}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionChip, { flex: 1, justifyContent: 'center' }]}
            onPress={() => { pushUser(t.splitTypePercentage); goToExpenseSplitValues('percentage'); }}
            activeOpacity={0.8}
          >
            <Text style={styles.actionChipText}>{em('📊')}{t.splitTypePercentage}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionChip, { flex: 1, justifyContent: 'center' }]}
            onPress={() => { pushUser(t.splitTypeCustom); goToExpenseSplitValues('custom'); }}
            activeOpacity={0.8}
          >
            <Text style={styles.actionChipText}>{em('💲')}{t.splitTypeCustom}</Text>
          </TouchableOpacity>
        </View>
      );
    }

    if (step === 'expense_split_values') {
      const isPercentage = state.currentExpense.splitType === 'percentage';
      const totalTarget = isPercentage ? 100 : (state.currentExpense.amount || 0);
      const excluded = state.currentExpense.excludedParticipantIds || [];
      const activeParticipants = state.selectedParticipants.filter(p => !excluded.includes(p.id));
      const currentSum = activeParticipants.reduce(
        (s, p) => s + parseFloat((splitInputValues[p.id] || '0').replace(',', '.')), 0
      );
      const diff = Math.abs(currentSum - totalTarget);
      const isValid = diff < (isPercentage ? 0.5 : 0.02);
      return (
        <View>
          <ScrollView style={{ maxHeight: 190 }} keyboardShouldPersistTaps="handled">
            {activeParticipants.map(p => (
              <View key={p.id} style={styles.listRow}>
                <Text style={styles.listName} numberOfLines={1}>{displayName(p)}</Text>
                <View style={styles.amountBox}>
                  {!isPercentage && <Text style={{ color: theme.colors.onSurfaceVariant, marginRight: 2 }}>$</Text>}
                  <TextInput
                    style={styles.amountInput}
                    {...amountProps(splitInputValues[p.id] || '', v => setSplitInputValues(prev => ({ ...prev, [p.id]: v })))}
                    placeholder={isPercentage ? '0.0' : '0.00'}
                    placeholderTextColor={theme.colors.onSurfaceVariant}
                  />
                  {isPercentage && <Text style={{ color: theme.colors.onSurfaceVariant, marginLeft: 2 }}>%</Text>}
                </View>
              </View>
            ))}
          </ScrollView>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingTop: 8, paddingHorizontal: 4, gap: 8 }}>
            <Text style={[styles.listStatus, { color: isValid ? theme.colors.primary : alertColor }]}>
              {isPercentage
                ? `Total ${currentSum.toFixed(1)}% / 100%`
                : `Total $${formatMoney(currentSum)} / $${formatMoney(totalTarget)}`
              }
            </Text>
            <TouchableOpacity
              style={[styles.sendBtn, !isValid && styles.sendBtnDisabled]}
              onPress={handleConfirmSplitValues}
              disabled={!isValid}
              activeOpacity={0.8}
            >
              <MaterialCommunityIcons name="check" size={20} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </View>
      );
    }

    if (step === 'expense_payer_count') {
      return (
        <View style={styles.actionsRow}>
          <TouchableOpacity
            style={[styles.actionChip, { flex: 1, justifyContent: 'center' }]}
            onPress={() => handleSelectPayerCount('single')}
            activeOpacity={0.8}
          >
            <Text style={styles.actionChipText}>{em('👤')}{t.payerSingle}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionChip, { flex: 1, justifyContent: 'center' }]}
            onPress={() => handleSelectPayerCount('multi')}
            activeOpacity={0.8}
          >
            <Text style={styles.actionChipText}>{em('👥')}{t.payerMultiple}</Text>
          </TouchableOpacity>
        </View>
      );
    }

    if (step === 'expense_exclude') {
      return (
        <View style={styles.actionsRow}>
          <TouchableOpacity
            style={[styles.actionChip, { flex: 1, justifyContent: 'center' }]}
            onPress={handleExcludeYes}
            activeOpacity={0.8}
          >
            <Text style={styles.actionChipText}>{em('✅')}{t.yes}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionChip, { flex: 1, justifyContent: 'center' }]}
            onPress={handleExcludeNo}
            activeOpacity={0.8}
          >
            <Text style={styles.actionChipText}>{em('⏭️')}{t.noExclusions}</Text>
          </TouchableOpacity>
        </View>
      );
    }

    if (step === 'expense_exclude_select') {
      const selectableParticipants = state.selectedParticipants;
      return (
        <View>
          <ScrollView style={{ maxHeight: 190 }} keyboardShouldPersistTaps="handled">
            {selectableParticipants.map(p => {
              const isExcluded = excludedSelected.has(p.id);
              return (
                <TouchableOpacity
                  key={p.id}
                  style={styles.listRow}
                  onPress={() => {
                    setExcludedSelected(prev => {
                      const next = new Set(prev);
                      if (next.has(p.id)) { next.delete(p.id); } else { next.add(p.id); }
                      return next;
                    });
                  }}
                  activeOpacity={0.7}
                >
                  <MaterialCommunityIcons
                    name={isExcluded ? checkOn : checkOff}
                    size={22}
                    color={isExcluded ? alertColor : theme.colors.onSurfaceVariant}
                  />
                  <Text style={[styles.participantName, isExcluded && { color: alertColor, fontWeight: '600' as const }]}>
                    {displayName(p)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
          <TouchableOpacity
            style={[styles.actionChip, { justifyContent: 'center', marginTop: 8, opacity: excludedSelected.size === 0 ? 0.4 : 1 }]}
            onPress={handleConfirmExclusions}
            disabled={excludedSelected.size === 0}
            activeOpacity={0.8}
          >
            <Text style={styles.actionChipText}>
              {excludedSelected.size > 0 ? `${em('✅')}Confirmar (${excludedSelected.size})` : t.confirmExclusions}
            </Text>
          </TouchableOpacity>
        </View>
      );
    }

    if (step === 'expense_payer') {
      const payerOptions = state.selectedParticipants.length > 0
        ? state.selectedParticipants
        : friends;

      // Modo estándar o avanzado con 1 pagador: tap directo en un participante
      if (chatMode === 'standard' || advancedPayerMode === 'single') {
        return (
          <View style={styles.participantListContainer}>
            <ScrollView style={{ maxHeight: 160 }} contentContainerStyle={styles.participantScrollContent}>
              {payerOptions.map(p => (
                <TouchableOpacity
                  key={p.id}
                  style={styles.participantItem}
                  onPress={() => goToExpenseMore(p)}
                  activeOpacity={0.7}
                >
                  <MaterialCommunityIcons name="account-circle-outline" size={20} color={theme.colors.primary} />
                  <Text style={styles.participantName}>{displayName(p)}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        );
      }

      // Modo avanzado: checkbox + monto por pagador + botón confirmar
      const totalAmount = state.currentExpense.amount || 0;
      const currentSum = payerOptions
        .filter(p => multiPayerSelected.has(p.id))
        .reduce((s, p) => s + parseFloat((multiPayerInputs[p.id] || '0').replace(',', '.')), 0);
      const isValid = multiPayerSelected.size > 0 && Math.abs(currentSum - totalAmount) <= 0.02;
      const remaining = totalAmount - currentSum;

      return (
        <View>
          <ScrollView style={{ maxHeight: 200 }} keyboardShouldPersistTaps="handled">
            {payerOptions.map(p => {
              const isSelected = multiPayerSelected.has(p.id);
              return (
                <View key={p.id} style={styles.listRow}>
                  <TouchableOpacity
                    style={styles.listCheck}
                    onPress={() => {
                      setMultiPayerSelected(prev => {
                        const next = new Set(prev);
                        if (next.has(p.id)) { next.delete(p.id); } else { next.add(p.id); }
                        return next;
                      });
                    }}
                    activeOpacity={0.7}
                  >
                    <MaterialCommunityIcons
                      name={isSelected ? checkOn : checkOff}
                      size={22}
                      color={isSelected ? theme.colors.primary : theme.colors.onSurfaceVariant}
                    />
                    <Text style={[styles.participantName, isSelected && { color: theme.colors.onSurface, fontWeight: '600' }]}>
                      {displayName(p)}
                    </Text>
                  </TouchableOpacity>
                  {isSelected && (
                    <View style={styles.amountBox}>
                      <Text style={{ color: theme.colors.onSurfaceVariant, marginRight: 2 }}>$</Text>
                      <TextInput
                        style={styles.amountInput}
                        {...amountProps(multiPayerInputs[p.id] || '', v => setMultiPayerInputs(prev => ({ ...prev, [p.id]: v })))}
                        placeholder="0.00"
                        placeholderTextColor={theme.colors.onSurfaceVariant}
                      />
                    </View>
                  )}
                </View>
              );
            })}
          </ScrollView>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingTop: 8, paddingHorizontal: 4, gap: 8 }}>
            <Text style={[styles.listStatus, { color: isValid ? theme.colors.primary : alertColor }]}>
              {multiPayerSelected.size > 0 && !isValid
                ? remaining > 0
                  ? `Falta: $${formatMoney(remaining)}`
                  : `Excede: $${formatMoney(Math.abs(remaining))}`
                : ''}
            </Text>
            <TouchableOpacity
              style={[styles.sendBtn, !isValid && styles.sendBtnDisabled]}
              onPress={handleConfirmMultiPayers}
              disabled={!isValid}
              activeOpacity={0.8}
            >
              <MaterialCommunityIcons name="check" size={20} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </View>
      );
    }

    if (step === 'expense_more') {
      return (
        <View style={styles.actionsRow}>
          <TouchableOpacity
            style={[styles.actionChip, isModern && { flex: 1, justifyContent: 'center' as const }]}
            onPress={commitExpenseAndLoop}
            activeOpacity={0.8}
          >
            <Text style={styles.actionChipText}>{em('✅')}{t.yes}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionChip, isModern && { flex: 1, justifyContent: 'center' as const }]}
            onPress={commitExpenseAndSummary}
            activeOpacity={0.8}
          >
            <Text style={styles.actionChipText}>{em('🚀')}{t.no}, ver resumen</Text>
          </TouchableOpacity>
        </View>
      );
    }

    if (step === 'summary') {
      return (
        <TouchableOpacity style={styles.confirmBtn} onPress={handleCreate} activeOpacity={0.8}>
          <MaterialCommunityIcons name="check-circle-outline" size={22} color={isModern ? theme.colors.onPrimary : '#FFFFFF'} />
          <Text style={styles.confirmBtnText}>{em('✨')}Crear evento</Text>
        </TouchableOpacity>
      );
    }

    return null;
  };

  // ── Input area: wrapper con section header (patrón EventDetail) ──
  const renderInputArea = () => {
    if (step === 'done') {
      return (
        <View style={[styles.inputArea, safeBottom]}>
          <View style={styles.redirectRow}>
            <ActivityIndicator size="small" color={theme.colors.primary} />
            <Text style={styles.loadingText}>{t.redirecting}</Text>
          </View>
        </View>
      );
    }

    // Timeout: no mostrar input, solo botón para volver al inicio
    if (step === 'timeout') {
      return (
        <View style={[styles.inputArea, safeBottom]}>
          <TouchableOpacity style={styles.restartBtn} onPress={handleExit} activeOpacity={0.8}>
            <MaterialCommunityIcons name="home" size={18} color={theme.colors.primary} />
            <Text style={[styles.restartBtnText, { color: theme.colors.primary }]}>{t.cancelRestart}</Text>
          </TouchableOpacity>
        </View>
      );
    }

    const { icon, label } = getSectionMeta();

    return (
      <View style={[styles.inputArea, safeBottom]}>
        <View style={styles.inputSectionHeader}>
          <MaterialCommunityIcons name={icon as any} size={13} color={isModern ? theme.colors.primary : '#4CAF50'} />
          <Text style={styles.inputSectionTitle}>{label}</Text>
        </View>
        {renderInputContent()}
        {isExpressFlowStep(step) && (
          <View style={[styles.actionsRow, { marginTop: 6 }]}>
            <TouchableOpacity
              style={[styles.actionChip, { flex: 1, justifyContent: 'center' }]}
              onPress={goBackStep}
              activeOpacity={0.8}
            >
              <MaterialCommunityIcons name="arrow-left" size={20} color={styles.actionChipText.color} style={{ marginRight: 4 }} />
              <Text style={styles.actionChipText}>{t.goBackStep}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.actionChip, { flex: 1, justifyContent: 'center' }, !isModern && { borderColor: '#F97316' }]}
              onPress={handleExit}
              activeOpacity={0.8}
            >
              <MaterialCommunityIcons name="home-outline" size={18} color={exitColor} style={{ marginRight: 4 }} />
              <Text style={[styles.actionChipText, { color: exitColor }]}>{t.cancelRestart}</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <HeaderBar
        title={t.screenTitle}
        titleAlignment="left"
        useDynamicColors={true}
        showThemeToggle={true}
        showLanguageSelector={true}
        elevation={true}
        showHelp={true}
        showBackButton={!isModern && Platform.OS === 'web'}
        onLeftPress={!isModern && Platform.OS === 'web' ? () => navigation.goBack() : undefined}
        onHelpPress={() => { setTourStep(0); setTourVisible(true); }}
      />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View ref={chatAreaRef} collapsable={false} style={{ flex: 1 }}>
          <ScrollView
            ref={scrollRef}
            style={styles.messagesContainer}
            contentContainerStyle={styles.messagesContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {messages.map(renderMessage)}
          </ScrollView>
        </View>

        <View ref={inputAreaRef} collapsable={false}>
          {renderInputArea()}
        </View>
      </KeyboardAvoidingView>

      {/* DatePicker */}
      {showDatePicker && (
        <DateTimePicker
          value={datePickerValue}
          mode="date"
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          minimumDate={new Date(new Date().setMonth(new Date().getMonth() - 36))}
          maximumDate={new Date(new Date().setFullYear(new Date().getFullYear() + 2))}
          onChange={onDateChange}
        />
      )}

      {/* Loading overlay */}
      {isLoading && (
        <View style={styles.loadingOverlay}>
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={theme.colors.primary} />
            <Text style={styles.loadingText}>{t.creating}</Text>
          </View>
        </View>
      )}

      {/* Tour */}
      <TutorialOverlay
        visible={tourVisible}
        steps={[
          { ref: chatAreaRef,  titleKey: 'tour.splitty.chat.title',  descKey: 'tour.splitty.chat.desc',  popupPosition: 'center' },
          { ref: inputAreaRef, titleKey: 'tour.splitty.input.title', descKey: 'tour.splitty.input.desc', popupPosition: 'above'  },
        ]}
        currentStep={tourStep}
        onNext={handleTourNext}
        onPrev={handleTourPrev}
        onClose={handleTourClose}
      />
    </View>
  );
};

export default ExpressEventScreen;
