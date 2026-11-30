import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  X,
  Send,
  CheckCircle2,
  UserPlus,
  AlertCircle,
  Volume2,
  VolumeX,
  ArrowRight,
  Sparkles,
  Users,
  Package,
  Trash2,
  AlertTriangle,
  Plus,
  Minus,
  Pause,
  Play,
  Square,
  RotateCcw,
  Edit3,
  ShieldCheck,
  Loader2,
  Languages,
  Eye,
} from 'lucide-react';
import {
  Customer,
  Language,
  ParsedVoiceCommand,
  Product,
  ResolvedVoiceReplyLanguage,
  ShopExpense,
  ShopTransaction,
  ShopTransactionType,
  TransactionLineItem,
  VoiceReplyLanguage,
  VoiceReplyMode,
} from '../types';
import {
  formatINR,
  generateNextCustomerId,
  getCustomerBalanceStats,
} from '../utils/storage';
import {
  isSpeechRecognitionSupported,
  isSpeechSynthesisSupported,
  parseShopkeeperVoiceCommand,
  parseConfirmationDecision,
  extractAmountFromSpeech,
  extractCustomerFollowupDetails,
} from '../utils/voiceNlp';
import {
  TtsState,
  getTtsState,
  pauseTts,
  resumeTts,
  speakMultilingualReply,
  stopTts,
  subscribeTtsState,
} from '../utils/tts';
import {
  ConversationMicState,
  ListenMode,
  SILENCE_FINALIZE_MS,
  VoiceResultDeduplicator,
  classifySpeechRecognitionError,
  getConversationMicStateCopy,
  getRecognitionRestartDelayMs,
  isAndroidBrowser,
  shouldUseContinuousRecognition,
} from '../utils/voiceConversation';
import {
  OutstandingFilterResult,
  filterCustomersByOutstanding,
} from '../utils/balanceFilter';
import { OutstandingResultsTable } from './OutstandingBalanceReport';
import {
  VOICE_REPLY_LANGUAGE_OPTIONS,
  buildCustomerBalanceReply,
  buildCustomerHistoryReply,
  buildCustomerNotFoundReply,
  buildCustomerSavedReply,
  buildCustomerSummaryReply,
  buildExpenseSavedReply,
  buildExpenseSummaryReply,
  buildHighestUdhaarReply,
  buildLanguageSwitchedReply,
  buildLastPurchaseReply,
  buildMissingCustomerReply,
  buildOutstandingFilterMultilingualSummary,
  buildStockStatusReply,
  buildTodaySalesReply,
  buildTodayUdhaarReply,
  buildTransactionSavedReply,
  buildTransactionSummaryReply,
  buildUnclearCustomerNameReply,
  buildUnknownCommandReply,
  getCancelledReplyText,
  getConfirmationQuestionText,
  getUnclearConfirmationText,
  getVoiceReplyLangMeta,
  isUiHindiPreference,
  resolveEffectiveReplyLanguage,
} from '../utils/multilingualReply';

interface VoiceAssistantModalProps {
  isOpen: boolean;
  onClose: () => void;
  language: Language;
  onChangeLanguage?: (lang: Language) => void;
  voiceOutputEnabled: boolean;
  onToggleVoiceOutput: () => void;
  voiceReplyLanguage?: VoiceReplyLanguage;
  onChangeVoiceReplyLanguage?: (lang: VoiceReplyLanguage) => void;
  voiceReplyMode?: VoiceReplyMode;
  onChangeVoiceReplyMode?: (mode: VoiceReplyMode) => void;
  customers: Customer[];
  transactions: ShopTransaction[];
  products: Product[];
  onAddCustomer: (customer: Customer) => void;
  onSaveTransaction: (tx: Omit<ShopTransaction, 'id' | 'createdAt'>) => void;
  onAddExpense: (expense: Omit<ShopExpense, 'id'>) => void;
  initialCommand?: string;
  autoStartMic?: boolean;
}

interface AccountHistoryRow {
  id: string;
  dateStr: string;
  typeLabel: string;
  itemsSummary: string;
  amount: number;
  type: ShopTransactionType;
}

interface AccountAnswerState {
  title: string;
  body: string;
  spokenText?: string;
  detail?: string;
  statementMetrics?: {
    totalPurchases: number;
    totalPayments: number;
    previousBalance: number;
    currentBalance: number;
  };
  historyEntries?: AccountHistoryRow[];
  outstandingReport?: OutstandingFilterResult;
}

const SAMPLE_COMMANDS_BY_LANG: Record<Language, string[]> = {
  hi: [
    '500 se jyada udhaar kin customers ka baki hai?',
    'Sabse jyada udhaar kis customer ka hai?',
    'रमेश का कुल उधार कितना बाकी है?',
    'Naya customer banao, naam Karan hai, mobile number 9876543210.',
    'Ramesh ko 2 kilo chini aur 1 kilo daal, 250 rupaye ka udhaar diya.',
    'Ramesh ne 100 rupaye jama kiye.',
    'Hinglish mein jawab do',
  ],
  en: [
    '500 se jyada udhaar kin customers ka baki hai?',
    'Who has the highest pending Udhaar balance?',
    'What is Ramesh balance?',
    'Naya customer banao, naam Karan hai, mobile number 9876543210.',
    'Ramesh ko 2 kilo chini aur 1 kilo daal, 250 rupaye ka udhaar diya.',
    'Ramesh ne 100 rupaye jama kiye.',
    'Switch reply language to Hinglish',
  ],
};

export const VoiceAssistantModal: React.FC<VoiceAssistantModalProps> = ({
  isOpen,
  onClose,
  language,
  onChangeLanguage,
  voiceOutputEnabled,
  onToggleVoiceOutput,
  voiceReplyLanguage = 'auto',
  onChangeVoiceReplyLanguage,
  voiceReplyMode = voiceOutputEnabled ? 'text_and_voice' : 'text_only',
  onChangeVoiceReplyMode,
  customers,
  transactions,
  products,
  onAddCustomer,
  onSaveTransaction,
  onAddExpense,
  initialCommand,
  autoStartMic,
}) => {
  const [speechLang, setSpeechLang] = useState<string>(
    voiceReplyLanguage === 'auto'
      ? language === 'hi'
        ? 'hi-IN'
        : 'en-IN'
      : getVoiceReplyLangMeta(voiceReplyLanguage).sttLang
  );
  const [detectedReplyLang, setDetectedReplyLang] = useState<ResolvedVoiceReplyLanguage>(
    voiceReplyLanguage === 'auto' ? (language === 'hi' ? 'hi' : 'en') : voiceReplyLanguage
  );
  const [ttsUnavailableNotice, setTtsUnavailableNotice] = useState<string | null>(null);
  const [showWrittenInVoiceOnly, setShowWrittenInVoiceOnly] = useState(false);
  const [micState, setMicState] = useState<ConversationMicState>('idle');
  const [conversationActive, setConversationActive] = useState(false);
  const [listenMode, setListenMode] = useState<ListenMode>('command');
  const [liveTranscript, setLiveTranscript] = useState('');
  const [editableRecognizedText, setEditableRecognizedText] = useState('');
  const [parsed, setParsed] = useState<ParsedVoiceCommand | null>(null);
  const [micError, setMicError] = useState<string | null>(null);

  const isListening = micState === 'listening';

  // Multi-customer disambiguation list
  const [disambiguateCustomers, setDisambiguateCustomers] = useState<Customer[]>([]);

  // Editable transaction confirmation state (never saved until explicit confirm)
  const [confirmType, setConfirmType] = useState<ShopTransactionType>('udhaar');
  const [confirmAmount, setConfirmAmount] = useState<string>('');
  const [confirmNote, setConfirmNote] = useState<string>('');
  const [confirmLineItems, setConfirmLineItems] = useState<TransactionLineItem[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');

  // Payment specific bill vs general balance + overpayment safety
  const [paymentScope, setPaymentScope] = useState<'general' | 'specific_bill'>('general');
  const [settledBillId, setSettledBillId] = useState<string>('');
  const [overpayConfirmed, setOverpayConfirmed] = useState(false);

  // Strict Voice Confirmation workflow state
  const [isEditingDetails, setIsEditingDetails] = useState(false);
  const [confirmationFeedback, setConfirmationFeedback] = useState<{
    type: 'unclear' | 'cancelled';
    text: string;
  } | null>(null);
  const [pendingDraftKey, setPendingDraftKey] = useState<string | null>(null);

  // Customer creation / missing customer state (mobile optional)
  const [showCustomerConfirmCard, setShowCustomerConfirmCard] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [newCustAddress, setNewCustAddress] = useState('');
  const [newCustConsent, setNewCustConsent] = useState(true);
  const [newCustNotifChannel, setNewCustNotifChannel] = useState<'whatsapp' | 'sms' | 'both'>(
    'whatsapp'
  );
  const [newCustError, setNewCustError] = useState<string | null>(null);

  // Result / Spoken answer state
  const [answerCard, setAnswerCard] = useState<AccountAnswerState | null>(null);
  const [savedFeedback, setSavedFeedback] = useState<string | null>(null);

  interface SpeechRecognitionInstance {
    lang: string;
    continuous: boolean;
    interimResults: boolean;
    maxAlternatives: number;
    onresult: (event: {
      resultIndex: number;
      results: ArrayLike<{ isFinal: boolean } & ArrayLike<{ transcript: string }>>;
    }) => void;
    onerror: (event: { error: string }) => void;
    onend: () => void;
    start: () => void;
    stop: () => void;
    abort?: () => void;
  }

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const textInputRef = useRef<HTMLInputElement | null>(null);
  const committedDraftKeysRef = useRef<Set<string>>(new Set());
  const isSavingRef = useRef(false);
  const lastCommandCameFromVoiceRef = useRef(false);

  // Hands-free conversational session refs (prevent stale closures & race conditions)
  const isOpenRef = useRef(isOpen);
  isOpenRef.current = isOpen;
  const conversationActiveRef = useRef(false);
  const isPausedRef = useRef(false);
  const micStateRef = useRef<ConversationMicState>('idle');
  const listenModeRef = useRef<ListenMode>('command');
  const recognitionSessionRef = useRef(0);
  const intentionalStopRef = useRef(false);
  const consecutiveNetworkErrorsRef = useRef(0);
  const lastCustomerContextIdRef = useRef<string | null>(null);
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const restartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resumeAfterMuteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestInterimBufferRef = useRef('');
  const dedupRef = useRef<VoiceResultDeduplicator>(new VoiceResultDeduplicator());

  const latestRef = useRef({
    language,
    speechLang,
    voiceOutputEnabled,
    voiceReplyLanguage,
    voiceReplyMode,
    activeReplyLang: detectedReplyLang,
    customers,
    transactions,
    products,
    selectedCustomerId,
    confirmType,
    confirmAmount,
    confirmNote,
    confirmLineItems,
    showCustomerConfirmCard,
    parsed,
    isEditingDetails,
    newCustName,
    newCustPhone,
    newCustAddress,
    newCustConsent,
    newCustNotifChannel,
    pendingDraftKey,
    paymentScope,
    settledBillId,
    overpayConfirmed,
    onChangeLanguage,
    onChangeVoiceReplyLanguage,
    onChangeVoiceReplyMode,
  });

  latestRef.current = {
    language,
    speechLang,
    voiceOutputEnabled,
    voiceReplyLanguage,
    voiceReplyMode,
    activeReplyLang: detectedReplyLang,
    customers,
    transactions,
    products,
    selectedCustomerId,
    confirmType,
    confirmAmount,
    confirmNote,
    confirmLineItems,
    showCustomerConfirmCard,
    parsed,
    isEditingDetails,
    newCustName,
    newCustPhone,
    newCustAddress,
    newCustConsent,
    newCustNotifChannel,
    pendingDraftKey,
    paymentScope,
    settledBillId,
    overpayConfirmed,
    onChangeLanguage,
    onChangeVoiceReplyLanguage,
    onChangeVoiceReplyMode,
  };

  // Live state refs for voice confirmation callbacks inside SpeechRecognition handlers
  const activeConfirmationStateRef = useRef({
    showCustomerConfirmCard: false,
    parsedIntent: '' as string,
    hasRequiredData: false,
    isEditingDetails: false,
  });

  const speechSupported = isSpeechRecognitionSupported();
  const ttsSupported = isSpeechSynthesisSupported();
  const [ttsState, setTtsState] = useState<TtsState>(() => getTtsState());

  const setConversationMicState = (next: ConversationMicState) => {
    micStateRef.current = next;
    setMicState(next);
  };

  const setActiveListenMode = (mode: ListenMode) => {
    listenModeRef.current = mode;
    setListenMode(mode);
  };

  const clearConversationTimers = () => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (resumeAfterMuteTimerRef.current) {
      clearTimeout(resumeAfterMuteTimerRef.current);
      resumeAfterMuteTimerRef.current = null;
    }
  };

  const abortActiveRecognition = () => {
    intentionalStopRef.current = true;
    recognitionSessionRef.current += 1;
    if (recognitionRef.current) {
      const rec = recognitionRef.current;
      recognitionRef.current = null;
      try {
        if (rec.abort) rec.abort();
        else rec.stop();
      } catch {
        // ignore
      }
    }
  };

  useEffect(() => {
    const nextSpeechLang =
      voiceReplyLanguage === 'auto'
        ? language === 'hi'
          ? 'hi-IN'
          : 'en-IN'
        : getVoiceReplyLangMeta(voiceReplyLanguage).sttLang;
    setSpeechLang(nextSpeechLang);
    latestRef.current.speechLang = nextSpeechLang;
    if (voiceReplyLanguage !== 'auto') {
      setDetectedReplyLang(voiceReplyLanguage);
      latestRef.current.activeReplyLang = voiceReplyLanguage;
    }
  }, [language, voiceReplyLanguage]);

  useEffect(() => {
    return subscribeTtsState((next) => {
      setTtsState(next);
      if (next.voiceUnavailableForLang && next.errorMessage) {
        setTtsUnavailableNotice(next.errorMessage);
      }
    });
  }, []);

  const confirmationQuestionText = getConfirmationQuestionText(detectedReplyLang);

  const hasValidTransactionConfirmData = Boolean(
    parsed &&
      !showCustomerConfirmCard &&
      disambiguateCustomers.length <= 1 &&
      ((parsed.intent === 'add_expense' && Number(confirmAmount) > 0) ||
        ((parsed.intent === 'add_udhaar' ||
          parsed.intent === 'record_payment' ||
          parsed.intent === 'cash_sale') &&
          selectedCustomerId &&
          Number(confirmAmount) > 0))
  );

  const hasValidCustomerConfirmData = Boolean(
    showCustomerConfirmCard &&
      disambiguateCustomers.length === 0 &&
      newCustName.trim().length >= 2
  );

  activeConfirmationStateRef.current = {
    showCustomerConfirmCard,
    parsedIntent: parsed?.intent || '',
    hasRequiredData: hasValidCustomerConfirmData || hasValidTransactionConfirmData,
    isEditingDetails,
  };

  useEffect(() => {
    if (!isOpen) {
      clearConversationTimers();
      abortActiveRecognition();
      stopTts();
      conversationActiveRef.current = false;
      isPausedRef.current = false;
      setConversationActive(false);
      setConversationMicState('idle');
      setLiveTranscript('');
      setActiveListenMode('command');
      lastCommandCameFromVoiceRef.current = false;
      lastCustomerContextIdRef.current = null;
      dedupRef.current.resetAll();
      return;
    }
    if (initialCommand && initialCommand.trim()) {
      lastCommandCameFromVoiceRef.current = false;
      setEditableRecognizedText(initialCommand.trim());
      processCommandText(initialCommand.trim());
    } else if (autoStartMic && speechSupported) {
      startConversation('command', true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialCommand, autoStartMic]);

  useEffect(() => {
    return () => {
      clearConversationTimers();
      abortActiveRecognition();
      stopTts();
    };
  }, []);

  if (!isOpen) return null;

  const speakStrictly = (
    text: string,
    targetReplyLang: ResolvedVoiceReplyLanguage = latestRef.current.activeReplyLang,
    onSettled?: () => void
  ): boolean => {
    const live = latestRef.current;
    const isMutedMode = live.voiceReplyMode === 'text_only' || !live.voiceOutputEnabled;
    if (isMutedMode || !text.trim()) {
      setTtsUnavailableNotice(null);
      return false;
    }
    const res = speakMultilingualReply(text, targetReplyLang, {
      onEnd: onSettled,
      onError: onSettled,
    });
    if (res.voiceUnavailable) {
      setTtsUnavailableNotice(
        res.unavailableReason ||
          `${getVoiceReplyLangMeta(targetReplyLang).label} voice is unavailable on this browser/device. Showing written reply instead.`
      );
      return false;
    }
    setTtsUnavailableNotice(null);
    return res.started;
  };

  const resumeConversationAfterOutput = (nextMode: ListenMode) => {
    if (!isOpenRef.current) return;
    if (!conversationActiveRef.current) {
      setConversationMicState('idle');
      return;
    }
    if (isPausedRef.current) {
      setConversationMicState('paused');
      setActiveListenMode(nextMode);
      return;
    }
    if (!speechSupported) {
      setConversationMicState('idle');
      return;
    }
    dedupRef.current.advanceTurn();
    const delay = getRecognitionRestartDelayMs();
    if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
    restartTimerRef.current = setTimeout(() => {
      if (!isOpenRef.current || !conversationActiveRef.current || isPausedRef.current) return;
      startVoiceRecognition(nextMode, true);
    }, delay);
  };

  const speakAndContinue = (
    text: string,
    targetReplyLang: ResolvedVoiceReplyLanguage = latestRef.current.activeReplyLang,
    nextListenMode: ListenMode = 'command'
  ) => {
    // Pause mic immediately while assistant is preparing/speaking so it never hears itself
    clearConversationTimers();
    abortActiveRecognition();
    setLiveTranscript('');
    setActiveListenMode(nextListenMode);

    const handleSettled = () => {
      resumeConversationAfterOutput(nextListenMode);
    };

    const started = speakStrictly(text, targetReplyLang, handleSettled);
    if (started) {
      setConversationMicState('speaking');
    } else if (conversationActiveRef.current && !isPausedRef.current && speechSupported) {
      if (resumeAfterMuteTimerRef.current) clearTimeout(resumeAfterMuteTimerRef.current);
      resumeAfterMuteTimerRef.current = setTimeout(() => {
        resumeConversationAfterOutput(nextListenMode);
      }, 240);
    } else {
      setConversationMicState(isPausedRef.current ? 'paused' : 'idle');
    }
  };

  const buildCustomerConfirmationSummary = (
    custName: string,
    phoneNum: string,
    nextCustId: string,
    pendingItems: TransactionLineItem[],
    targetReplyLang: ResolvedVoiceReplyLanguage = detectedReplyLang,
    addressText?: string
  ) =>
    buildCustomerSummaryReply({
      custName,
      phoneNum,
      nextCustId,
      pendingItems,
      lang: targetReplyLang,
      address: addressText,
    });

  const buildMissingCustomerPromptText = (
    name?: string,
    targetReplyLang: ResolvedVoiceReplyLanguage = detectedReplyLang
  ) => buildMissingCustomerReply(name, targetReplyLang);

  const buildTransactionConfirmationSummary = (
    txType: ShopTransactionType,
    customerName: string,
    amountNum: number,
    items: TransactionLineItem[],
    noteText: string,
    prevBalance: number,
    nextBalance: number,
    targetReplyLang: ResolvedVoiceReplyLanguage = detectedReplyLang
  ) =>
    buildTransactionSummaryReply({
      txType,
      customerName,
      amountNum,
      items,
      noteText,
      prevBalance,
      nextBalance,
      lang: targetReplyLang,
    });

  const buildExpenseConfirmationSummary = (
    title: string,
    amountNum: number,
    targetReplyLang: ResolvedVoiceReplyLanguage = detectedReplyLang
  ) => buildExpenseSummaryReply(title, amountNum, targetReplyLang);

  const triggerConfirmVoicePrompt = (
    summaryText: string,
    targetReplyLang: ResolvedVoiceReplyLanguage = latestRef.current.activeReplyLang
  ) => {
    speakAndContinue(summaryText, targetReplyLang, 'confirm_decision');
  };

  const resolveCustomerQuestion = (
    cust: Customer,
    intent: ParsedVoiceCommand['intent'],
    targetReplyLang: ResolvedVoiceReplyLanguage = latestRef.current.activeReplyLang
  ) => {
    const liveTransactions = latestRef.current.transactions;
    const useHindiLocale = isUiHindiPreference(targetReplyLang, latestRef.current.language);
    lastCustomerContextIdRef.current = cust.id;

    // Chronological transactions for accurate running balance & previous balance before last entry
    const chronological = liveTransactions
      .filter((t) => t.customerId === cust.id)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    const stats = getCustomerBalanceStats(cust.id, liveTransactions, cust);
    const totalPurchases = stats.totalPurchases;

    let runningDue = (cust.openingBalance || 0) + (cust.balanceAdjustment || 0);
    let previousBalance = 0;
    for (let i = 0; i < chronological.length; i++) {
      const tx = chronological[i];
      if (i === chronological.length - 1) {
        previousBalance = runningDue;
      }
      if (tx.type === 'udhaar') runningDue += tx.amount;
      else if (tx.type === 'payment') runningDue = Math.max(0, runningDue - tx.amount);
    }

    const newestFirst = [...chronological].reverse();

    const formatTxTypeLabel = (type: ShopTransactionType): string => {
      if (targetReplyLang === 'hi') {
        return type === 'udhaar' ? 'उधार' : type === 'payment' ? 'जमा' : 'नकद';
      }
      if (targetReplyLang === 'hinglish') {
        return type === 'udhaar' ? 'Udhaar' : type === 'payment' ? 'Jama' : 'Cash';
      }
      return type === 'udhaar' ? 'Udhaar' : type === 'payment' ? 'Payment' : 'Cash Sale';
    };

    const historyEntries: AccountHistoryRow[] = newestFirst.map((tx) => {
      const dt = new Date(tx.createdAt).toLocaleDateString(useHindiLocale ? 'hi-IN' : 'en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
      const itemsSummary =
        tx.lineItems && tx.lineItems.length > 0
          ? tx.lineItems.map((i) => `${i.quantity} ${i.unit} ${i.productName}`).join(', ')
          : tx.note;
      return {
        id: tx.id,
        dateStr: dt,
        typeLabel: formatTxTypeLabel(tx.type),
        itemsSummary,
        amount: tx.amount,
        type: tx.type,
      };
    });

    if (intent === 'check_balance') {
      const balReply = buildCustomerBalanceReply({
        customerName: cust.name,
        customerId: cust.id,
        balanceDue: stats.balanceDue,
        totalPurchases,
        totalPaid: stats.totalPaid,
        previousBalance,
        lang: targetReplyLang,
      });

      setAnswerCard({
        title: balReply.title,
        body: balReply.body,
        spokenText: balReply.spokenText,
        detail: balReply.detail,
        statementMetrics: {
          totalPurchases,
          totalPayments: stats.totalPaid,
          previousBalance,
          currentBalance: stats.balanceDue,
        },
        historyEntries,
      });
      speakAndContinue(balReply.spokenText, targetReplyLang, 'command');
      return;
    }

    if (intent === 'last_purchase') {
      const purchases = newestFirst.filter((t) => t.type === 'udhaar' || t.type === 'cash_sale');
      if (purchases.length === 0) {
        const emptyLast = buildLastPurchaseReply({
          customerName: cust.name,
          currentBalance: stats.balanceDue,
          lang: targetReplyLang,
        });
        setAnswerCard({
          title: emptyLast.title,
          body: emptyLast.body,
          spokenText: emptyLast.body,
        });
        speakAndContinue(emptyLast.body, targetReplyLang, 'command');
        return;
      }

      const last = purchases[0];
      const itemsText =
        last.lineItems && last.lineItems.length > 0
          ? last.lineItems.map((i) => `${i.quantity} ${i.unit} ${i.productName}`).join(', ')
          : last.note;
      const dateStr = new Date(last.createdAt).toLocaleDateString(
        useHindiLocale ? 'hi-IN' : 'en-IN',
        { day: '2-digit', month: 'short', year: 'numeric' }
      );
      const lastReply = buildLastPurchaseReply({
        customerName: cust.name,
        last: {
          dateStr,
          amount: last.amount,
          itemsText,
          typeLabel: formatTxTypeLabel(last.type),
        },
        currentBalance: stats.balanceDue,
        lang: targetReplyLang,
      });

      setAnswerCard({
        title: lastReply.title,
        body: lastReply.body,
        spokenText: lastReply.body,
        detail: lastReply.detail,
      });
      speakAndContinue(lastReply.body, targetReplyLang, 'command');
      return;
    }

    // customer_history ("Ramesh ka hisab batao" / full customer account statement)
    const recentSpokenItems = historyEntries
      .slice(0, 3)
      .map((row) =>
        targetReplyLang === 'hi'
          ? `${row.dateStr} को ${row.amount} रुपये (${row.typeLabel}: ${row.itemsSummary})`
          : targetReplyLang === 'hinglish'
            ? `${row.dateStr} ko ₹${row.amount} (${row.typeLabel}: ${row.itemsSummary})`
            : `on ${row.dateStr}, ${row.typeLabel} of ${row.amount} rupees for ${row.itemsSummary}`
      )
      .join('; ');

    const histReply = buildCustomerHistoryReply({
      customerName: cust.name,
      customerId: cust.id,
      balanceDue: stats.balanceDue,
      totalPurchases,
      totalPaid: stats.totalPaid,
      previousBalance,
      entriesCount: historyEntries.length,
      recentSpokenItems,
      lang: targetReplyLang,
    });

    setAnswerCard({
      title: histReply.title,
      body: histReply.body,
      spokenText: histReply.spokenText,
      statementMetrics: {
        totalPurchases,
        totalPayments: stats.totalPaid,
        previousBalance,
        currentBalance: stats.balanceDue,
      },
      historyEntries,
    });
    speakAndContinue(histReply.spokenText, targetReplyLang, 'command');
  };

  const handleSelectDisambiguatedCustomer = (cust: Customer) => {
    const liveReplyLang = latestRef.current.activeReplyLang;
    const liveTransactions = latestRef.current.transactions;
    const liveParsed = latestRef.current.parsed;
    lastCustomerContextIdRef.current = cust.id;

    setDisambiguateCustomers([]);
    setSelectedCustomerId(cust.id);
    setConfirmationFeedback(null);
    setIsEditingDetails(false);

    if (
      liveParsed?.intent === 'check_balance' ||
      liveParsed?.intent === 'last_purchase' ||
      liveParsed?.intent === 'customer_history'
    ) {
      resolveCustomerQuestion(cust, liveParsed.intent, liveReplyLang);
      return;
    }

    if (liveParsed) {
      setParsed({
        ...liveParsed,
        matchedCustomerId: cust.id,
        matchedCustomerName: cust.name,
      });
      if (liveParsed.followUpQuestion && !liveParsed.amount) {
        speakAndContinue(liveParsed.followUpQuestion, liveReplyLang, 'followup_amount');
      } else if (liveParsed.amount) {
        const txType: ShopTransactionType =
          liveParsed.intent === 'record_payment'
            ? 'payment'
            : liveParsed.intent === 'cash_sale'
              ? 'cash_sale'
              : 'udhaar';
        const custStats = getCustomerBalanceStats(cust.id, liveTransactions, cust);
        const nextBal =
          txType === 'udhaar'
            ? custStats.balanceDue + liveParsed.amount
            : txType === 'payment'
              ? Math.max(0, custStats.balanceDue - liveParsed.amount)
              : custStats.balanceDue;
        triggerConfirmVoicePrompt(
          buildTransactionConfirmationSummary(
            txType,
            cust.name,
            liveParsed.amount,
            liveParsed.lineItems || [],
            liveParsed.note || '',
            custStats.balanceDue,
            nextBal,
            liveReplyLang
          ),
          liveReplyLang
        );
      }
    }
  };

  const processCommandText = (
    text: string,
    overrideCustomers?: Customer[],
    fromVoice = false
  ) => {
    const live = latestRef.current;
    const liveLang = live.language;
    const activeCustomers = overrideCustomers || live.customers;
    const liveTransactions = live.transactions;
    const liveProducts = live.products;

    const clean = text.trim();
    if (!clean) return;

    lastCommandCameFromVoiceRef.current = fromVoice;

    // If awaiting an explicit confirmation and user submitted Yes/No
    if (
      activeConfirmationStateRef.current.hasRequiredData &&
      !activeConfirmationStateRef.current.isEditingDetails
    ) {
      const quickDecision = parseConfirmationDecision(clean);
      if (quickDecision === 'confirm' || quickDecision === 'cancel') {
        handleConfirmationDecision(clean);
        return;
      }
    }

    // If customer creation card is open awaiting a missing/unclear name and user submits just the name
    if (
      activeConfirmationStateRef.current.showCustomerConfirmCard &&
      !activeConfirmationStateRef.current.hasRequiredData
    ) {
      const quickCheck = parseShopkeeperVoiceCommand(
        clean,
        activeCustomers,
        liveProducts,
        liveLang,
        lastCustomerContextIdRef.current || undefined
      );
      if (quickCheck.intent === 'unknown') {
        const extracted = extractCustomerFollowupDetails(clean);
        const nextName = extracted.name || '';
        const nextPhone = extracted.phone || live.newCustPhone.replace(/\D/g, '');
        const nextAddr = extracted.address || live.newCustAddress;
        const nextReplyLang = resolveEffectiveReplyLanguage(
          live.voiceReplyLanguage,
          clean,
          liveLang
        );
        setDetectedReplyLang(nextReplyLang);
        latestRef.current.activeReplyLang = nextReplyLang;
        if (nextPhone) setNewCustPhone(nextPhone);
        if (nextAddr) setNewCustAddress(nextAddr);
        if (nextName.trim().length >= 2) {
          setNewCustName(nextName);
          setNewCustError(null);
          const nextId = generateNextCustomerId(activeCustomers);
          activeConfirmationStateRef.current = {
            showCustomerConfirmCard: true,
            parsedIntent: live.parsed?.intent || 'add_customer',
            hasRequiredData: true,
            isEditingDetails: false,
          };
          triggerConfirmVoicePrompt(
            buildCustomerConfirmationSummary(
              nextName,
              nextPhone,
              nextId,
              live.confirmLineItems,
              nextReplyLang,
              nextAddr
            ),
            nextReplyLang
          );
          return;
        }
      }
    }

    const resolvedLang = resolveEffectiveReplyLanguage(live.voiceReplyLanguage, clean, liveLang);
    setDetectedReplyLang(resolvedLang);
    latestRef.current.activeReplyLang = resolvedLang;
    const nlpUiLang: Language = isUiHindiPreference(resolvedLang, liveLang) ? 'hi' : 'en';

    setEditableRecognizedText(clean);
    setLiveTranscript('');
    setSavedFeedback(null);
    setAnswerCard(null);
    setMicError(null);
    setTtsUnavailableNotice(null);
    setConfirmationFeedback(null);
    setShowCustomerConfirmCard(false);
    setDisambiguateCustomers([]);
    setOverpayConfirmed(false);
    setPaymentScope('general');
    setSettledBillId('');
    setIsEditingDetails(false);
    setShowWrittenInVoiceOnly(false);

    const draftKey = `DRAFT-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setPendingDraftKey(draftKey);

    const result = parseShopkeeperVoiceCommand(
      clean,
      activeCustomers,
      liveProducts,
      nlpUiLang,
      lastCustomerContextIdRef.current || undefined
    );
    setParsed(result);

    // 0. Explicit voice request to change reply / assistant language
    if (result.intent === 'change_language') {
      const nextPref: VoiceReplyLanguage =
        result.targetVoiceReplyLanguage || (result.targetLanguage === 'hi' ? 'hi' : 'en');
      live.onChangeVoiceReplyLanguage?.(nextPref);
      latestRef.current.voiceReplyLanguage = nextPref;

      if (result.targetLanguage) {
        live.onChangeLanguage?.(result.targetLanguage);
        latestRef.current.language = result.targetLanguage;
      }

      const nextSpeech =
        nextPref === 'auto'
          ? liveLang === 'hi'
            ? 'hi-IN'
            : 'en-IN'
          : getVoiceReplyLangMeta(nextPref).sttLang;
      setSpeechLang(nextSpeech);
      latestRef.current.speechLang = nextSpeech;

      const speakLang: ResolvedVoiceReplyLanguage =
        nextPref === 'auto' ? resolvedLang : nextPref;
      setDetectedReplyLang(speakLang);
      latestRef.current.activeReplyLang = speakLang;

      const msg = buildLanguageSwitchedReply(nextPref);
      setAnswerCard({
        title: `${getVoiceReplyLangMeta(nextPref).label}`,
        body: msg,
        spokenText: msg,
      });
      setParsed(null);
      speakAndContinue(msg, speakLang, 'command');
      return;
    }

    // 1. Read-only Shop-wide Queries (no confirmation required)
    if (result.intent === 'today_udhaar') {
      const todayStr = new Date().toISOString().split('T')[0];
      const todaysUdhaar = liveTransactions.filter(
        (t) => t.type === 'udhaar' && t.createdAt.split('T')[0] === todayStr
      );
      const total = todaysUdhaar.reduce((s, t) => s + t.amount, 0);
      const reply = buildTodayUdhaarReply(total, todaysUdhaar.length, resolvedLang);
      setAnswerCard({
        title: reply.title,
        body: reply.body,
        spokenText: reply.body,
        detail:
          todaysUdhaar.length > 0
            ? todaysUdhaar.map((t) => `${t.customerName}: ${formatINR(t.amount)}`).join(' · ')
            : reply.emptyDetail,
      });
      speakAndContinue(reply.body, resolvedLang, 'command');
      return;
    }

    if (result.intent === 'today_sales') {
      const todayStr = new Date().toISOString().split('T')[0];
      const todaysSales = liveTransactions.filter(
        (t) => (t.type === 'udhaar' || t.type === 'cash_sale') && t.createdAt.split('T')[0] === todayStr
      );
      const total = todaysSales.reduce((s, t) => s + t.amount, 0);
      const reply = buildTodaySalesReply(total, todaysSales.length, resolvedLang);
      setAnswerCard({
        title: reply.title,
        body: reply.body,
        spokenText: reply.body,
      });
      speakAndContinue(reply.body, resolvedLang, 'command');
      return;
    }

    if (result.intent === 'filter_outstanding' && result.outstandingFilter) {
      const report = filterCustomersByOutstanding(
        activeCustomers,
        liveTransactions,
        result.outstandingFilter
      );
      const summary = buildOutstandingFilterMultilingualSummary(report, resolvedLang);
      setAnswerCard({
        title: summary.title,
        body: summary.body,
        spokenText: summary.spokenText,
        outstandingReport: report,
      });
      speakAndContinue(summary.spokenText, resolvedLang, 'command');
      return;
    }

    if (result.intent === 'highest_udhaar') {
      const report = filterCustomersByOutstanding(activeCustomers, liveTransactions, {
        operator: 'all_due',
        amount: 0,
        labelEn: 'Highest to Lowest Outstanding Balance',
        labelHi: 'सबसे ज्यादा से कम बकाया अनुसार ग्राहक',
      });

      if (report.rows.length === 0) {
        const emptyTop = buildHighestUdhaarReply({ lang: resolvedLang });
        setAnswerCard({
          title: emptyTop.title,
          body: emptyTop.body,
          spokenText: emptyTop.body,
          outstandingReport: report,
        });
        speakAndContinue(emptyTop.body, resolvedLang, 'command');
        return;
      }

      const top = report.rows[0];
      lastCustomerContextIdRef.current = top.customerId;
      const topReply = buildHighestUdhaarReply({ top, lang: resolvedLang });
      setAnswerCard({
        title: topReply.title,
        body: topReply.body,
        spokenText: topReply.body,
        detail: report.rows
          .slice(0, 3)
          .map((r) => `${r.customerName}: ${formatINR(r.outstandingBalance)}`)
          .join(' · '),
        outstandingReport: report,
      });
      speakAndContinue(topReply.body, resolvedLang, 'command');
      return;
    }

    if (result.intent === 'check_stock') {
      const lowItems = liveProducts.filter((p) => p.stock <= p.lowStockThreshold);
      if (result.productQuery) {
        const prod = liveProducts.find((p) => p.name === result.productQuery);
        if (prod) {
          const prodReply = buildStockStatusReply({
            product: prod,
            lowItemsCount: lowItems.length,
            lowItemsSummary: '',
            totalProducts: liveProducts.length,
            lang: resolvedLang,
          });
          setAnswerCard({
            title: prodReply.title,
            body: prodReply.body,
            spokenText: prodReply.body,
            detail: prodReply.detail,
          });
          speakAndContinue(prodReply.body, resolvedLang, 'command');
          return;
        }
      }
      const stockReply = buildStockStatusReply({
        lowItemsCount: lowItems.length,
        lowItemsSummary: lowItems.map((i) => `${i.name} (${i.stock} ${i.unit})`).join(', '),
        totalProducts: liveProducts.length,
        lang: resolvedLang,
      });
      setAnswerCard({
        title: stockReply.title,
        body: stockReply.body,
        spokenText: stockReply.body,
      });
      speakAndContinue(stockReply.body, resolvedLang, 'command');
      return;
    }

    // 2. Voice-Based Customer Creation -> Automatic Form Autofill + Strict Voice Confirmation
    if (result.intent === 'add_customer') {
      const custName = result.customerQuery || '';
      const phoneStr = result.phone || '';
      const addrStr = result.address || '';
      const nextId = generateNextCustomerId(activeCustomers);

      setShowCustomerConfirmCard(true);
      setNewCustName(custName);
      setNewCustPhone(phoneStr);
      setNewCustAddress(addrStr);
      setNewCustError(null);
      setIsEditingDetails(false);
      if ((result.lineItems && result.lineItems.length > 0) || result.amount) {
        setConfirmType('udhaar');
        setConfirmAmount(result.amount ? String(result.amount) : '');
        setConfirmNote(result.note || '');
        setConfirmLineItems(result.lineItems || []);
      }

      activeConfirmationStateRef.current = {
        showCustomerConfirmCard: true,
        parsedIntent: 'add_customer',
        hasRequiredData: custName.trim().length >= 2,
        isEditingDetails: false,
      };

      if (custName.trim().length >= 2) {
        triggerConfirmVoicePrompt(
          buildCustomerConfirmationSummary(
            custName,
            phoneStr,
            nextId,
            result.lineItems || [],
            resolvedLang,
            addrStr
          ),
          resolvedLang
        );
      } else {
        const unclearMsg = buildUnclearCustomerNameReply(resolvedLang);
        setNewCustError(unclearMsg);
        speakAndContinue(unclearMsg, resolvedLang, 'followup_customer_name');
      }
      return;
    }

    // 3. Multi-customer disambiguation (Read-only & Write commands both pause for customer pick)
    if (
      result.matchedCustomers &&
      result.matchedCustomers.length > 1 &&
      (result.intent === 'check_balance' ||
        result.intent === 'last_purchase' ||
        result.intent === 'customer_history' ||
        result.intent === 'add_udhaar' ||
        result.intent === 'record_payment' ||
        result.intent === 'cash_sale')
    ) {
      if (
        result.intent !== 'check_balance' &&
        result.intent !== 'last_purchase' &&
        result.intent !== 'customer_history'
      ) {
        const txType: ShopTransactionType =
          result.intent === 'record_payment'
            ? 'payment'
            : result.intent === 'cash_sale'
              ? 'cash_sale'
              : 'udhaar';
        setConfirmType(txType);
        setConfirmAmount(result.amount ? String(result.amount) : '');
        setConfirmNote(result.note || '');
        setConfirmLineItems(result.lineItems || []);
      }
      setSelectedCustomerId('');
      setDisambiguateCustomers(result.matchedCustomers);
      const disambigMsg =
        resolvedLang === 'hi'
          ? `${result.matchedCustomers.length} ग्राहक एक ही नाम से मिले हैं। कृपया सही ग्राहक चुनें।`
          : resolvedLang === 'hinglish'
            ? `${result.matchedCustomers.length} customers ek hi naam se mile hain. Kripya sahi customer chunein.`
            : `Found ${result.matchedCustomers.length} customers matching "${result.customerQuery}". Please select the correct customer.`;
      speakAndContinue(disambigMsg, resolvedLang, 'command');
      return;
    }

    // 4. Customer Balance, Last Purchase, or Account Statement Query (Read-only)
    if (
      result.intent === 'check_balance' ||
      result.intent === 'last_purchase' ||
      result.intent === 'customer_history'
    ) {
      if (result.matchedCustomerId) {
        const cust = activeCustomers.find((c) => c.id === result.matchedCustomerId);
        if (cust) {
          resolveCustomerQuestion(cust, result.intent, resolvedLang);
          return;
        }
      }
      const notFound = buildCustomerNotFoundReply(result.customerQuery || clean, resolvedLang);
      setAnswerCard({
        title: notFound.title,
        body: notFound.body,
        spokenText: notFound.body,
      });
      speakAndContinue(notFound.body, resolvedLang, 'command');
      return;
    }

    // 5. Financial Transaction Intents (Udhaar / Payment / Cash Sale) -> Strict Confirmation
    if (
      result.intent === 'add_udhaar' ||
      result.intent === 'record_payment' ||
      result.intent === 'cash_sale'
    ) {
      const txType: ShopTransactionType =
        result.intent === 'record_payment'
          ? 'payment'
          : result.intent === 'cash_sale'
            ? 'cash_sale'
            : 'udhaar';
      setConfirmType(txType);
      setConfirmAmount(result.amount ? String(result.amount) : '');
      setConfirmNote(result.note || '');
      setConfirmLineItems(result.lineItems || []);

      if (result.matchedCustomerId) {
        const custObj = activeCustomers.find((c) => c.id === result.matchedCustomerId);
        setSelectedCustomerId(result.matchedCustomerId);
        lastCustomerContextIdRef.current = result.matchedCustomerId;

        if (result.followUpQuestion && !result.amount) {
          setIsEditingDetails(true);
          activeConfirmationStateRef.current = {
            showCustomerConfirmCard: false,
            parsedIntent: result.intent,
            hasRequiredData: false,
            isEditingDetails: true,
          };
          speakAndContinue(result.followUpQuestion, resolvedLang, 'followup_amount');
        } else if (result.amount && custObj) {
          activeConfirmationStateRef.current = {
            showCustomerConfirmCard: false,
            parsedIntent: result.intent,
            hasRequiredData: true,
            isEditingDetails: false,
          };
          const stats = getCustomerBalanceStats(custObj.id, liveTransactions, custObj);
          const nextBal =
            txType === 'udhaar'
              ? stats.balanceDue + result.amount
              : txType === 'payment'
                ? Math.max(0, stats.balanceDue - result.amount)
                : stats.balanceDue;
          triggerConfirmVoicePrompt(
            buildTransactionConfirmationSummary(
              txType,
              custObj.name,
              result.amount,
              result.lineItems || [],
              result.note || '',
              stats.balanceDue,
              nextBal,
              resolvedLang
            ),
            resolvedLang
          );
        }
      } else {
        setSelectedCustomerId('');
        setShowCustomerConfirmCard(true);
        setNewCustName(result.customerQuery || '');
        setNewCustPhone(result.phone || '');
        setNewCustAddress('');
        setNewCustError(null);
        setIsEditingDetails(!result.customerQuery);
        activeConfirmationStateRef.current = {
          showCustomerConfirmCard: true,
          parsedIntent: result.intent,
          hasRequiredData: Boolean(result.customerQuery && result.customerQuery.length >= 2),
          isEditingDetails: !result.customerQuery,
        };
        speakAndContinue(
          buildMissingCustomerPromptText(result.customerQuery, resolvedLang),
          resolvedLang,
          'command'
        );
      }
      return;
    }

    // 6. Expense Intent -> Strict Confirmation
    if (result.intent === 'add_expense') {
      setConfirmAmount(result.amount ? String(result.amount) : '');
      setConfirmNote(result.note || clean);
      activeConfirmationStateRef.current = {
        showCustomerConfirmCard: false,
        parsedIntent: 'add_expense',
        hasRequiredData: Boolean(result.amount),
        isEditingDetails: !result.amount,
      };
      if (result.amount) {
        triggerConfirmVoicePrompt(
          buildExpenseConfirmationSummary(result.note || clean, result.amount, resolvedLang),
          resolvedLang
        );
      } else {
        speakAndContinue(
          resolvedLang === 'hi'
            ? 'खर्च की राशि स्पष्ट नहीं हुई। कृपया सही राशि बोलें।'
            : resolvedLang === 'hinglish'
              ? 'Kharch ki rashi saaf nahi hui. Kripya sahi rashi bolein.'
              : 'Expense amount was unclear. Please speak the amount.',
          resolvedLang,
          'followup_amount'
        );
      }
      return;
    }

    // Unknown intent fallback — never speak internal/unrecognized errors as successful answers
    stopTts();
    setMicError(buildUnknownCommandReply(resolvedLang));
    if (conversationActiveRef.current && !isPausedRef.current && speechSupported) {
      resumeConversationAfterOutput('command');
    } else {
      setConversationMicState(isPausedRef.current ? 'paused' : 'idle');
    }
  };

  const handleConfirmationDecision = (spokenOrTypedText: string) => {
    const live = latestRef.current;
    const activeLang = live.activeReplyLang;
    const decision = parseConfirmationDecision(spokenOrTypedText);

    if (decision === 'confirm') {
      setConfirmationFeedback(null);
      if (live.showCustomerConfirmCard) {
        confirmAndSaveCustomer();
      } else if (live.parsed) {
        handleConfirmSaveTransaction();
      }
      return;
    }

    if (decision === 'cancel') {
      stopTts();
      setParsed(null);
      setShowCustomerConfirmCard(false);
      setDisambiguateCustomers([]);
      setPendingDraftKey(null);
      setIsEditingDetails(false);
      setEditableRecognizedText('');
      activeConfirmationStateRef.current = {
        showCustomerConfirmCard: false,
        parsedIntent: '',
        hasRequiredData: false,
        isEditingDetails: false,
      };
      const cancelMsg = getCancelledReplyText(activeLang);
      setConfirmationFeedback({ type: 'cancelled', text: cancelMsg });
      speakAndContinue(cancelMsg, activeLang, 'command');
      return;
    }

    // Unclear response: never assume consent, ask again clearly and listen again
    const unclearMsg = getUnclearConfirmationText(activeLang);
    setConfirmationFeedback({ type: 'unclear', text: unclearMsg });
    speakAndContinue(unclearMsg, activeLang, 'confirm_decision');
  };

  const commitRecognizedSpeech = (rawSpeech: string, mode: ListenMode) => {
    const clean = rawSpeech.trim();
    if (!clean) return;
    if (!dedupRef.current.tryClaimTranscript(clean)) {
      return;
    }

    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    latestInterimBufferRef.current = '';
    setLiveTranscript('');
    setEditableRecognizedText(clean);

    // Pause recognition while processing & before any spoken output
    abortActiveRecognition();
    setConversationMicState('processing');

    const live = latestRef.current;
    const liveLang = live.language;
    const activeReplyLang = live.activeReplyLang;

    if (mode === 'confirm_decision') {
      lastCommandCameFromVoiceRef.current = true;
      handleConfirmationDecision(clean);
      return;
    }

    if (mode === 'followup_customer_name') {
      if (parseConfirmationDecision(clean) === 'cancel') {
        handleConfirmationDecision(clean);
        return;
      }
      const extracted = extractCustomerFollowupDetails(clean);
      const nextName = extracted.name || '';
      const nextPhone = extracted.phone || live.newCustPhone.replace(/\D/g, '');
      const nextAddr = extracted.address || live.newCustAddress;
      const replyLangForName = resolveEffectiveReplyLanguage(
        live.voiceReplyLanguage,
        clean,
        liveLang
      );
      setDetectedReplyLang(replyLangForName);
      latestRef.current.activeReplyLang = replyLangForName;

      if (nextPhone) setNewCustPhone(nextPhone);
      if (nextAddr) setNewCustAddress(nextAddr);

      if (nextName.trim().length >= 2) {
        setNewCustName(nextName);
        setNewCustError(null);
        setIsEditingDetails(false);
        const nextId = generateNextCustomerId(live.customers);
        activeConfirmationStateRef.current = {
          showCustomerConfirmCard: true,
          parsedIntent: live.parsed?.intent || 'add_customer',
          hasRequiredData: true,
          isEditingDetails: false,
        };
        triggerConfirmVoicePrompt(
          buildCustomerConfirmationSummary(
            nextName,
            nextPhone,
            nextId,
            live.confirmLineItems,
            replyLangForName,
            nextAddr
          ),
          replyLangForName
        );
      } else {
        const retryNameMsg = buildUnclearCustomerNameReply(replyLangForName);
        setNewCustError(retryNameMsg);
        speakAndContinue(retryNameMsg, replyLangForName, 'followup_customer_name');
      }
      return;
    }

    if (mode === 'followup_amount') {
      const spokenAmt = extractAmountFromSpeech(clean);
      if (spokenAmt && spokenAmt > 0) {
        setConfirmAmount(String(spokenAmt));
        setIsEditingDetails(false);
        const custObj = live.customers.find((c) => c.id === live.selectedCustomerId);
        if (custObj) {
          const stats = getCustomerBalanceStats(custObj.id, live.transactions, custObj);
          const nextBal =
            live.confirmType === 'udhaar'
              ? stats.balanceDue + spokenAmt
              : live.confirmType === 'payment'
                ? Math.max(0, stats.balanceDue - spokenAmt)
                : stats.balanceDue;
          lastCommandCameFromVoiceRef.current = true;
          activeConfirmationStateRef.current = {
            showCustomerConfirmCard: false,
            parsedIntent: live.parsed?.intent || 'add_udhaar',
            hasRequiredData: true,
            isEditingDetails: false,
          };
          triggerConfirmVoicePrompt(
            buildTransactionConfirmationSummary(
              live.confirmType,
              custObj.name,
              spokenAmt,
              live.confirmLineItems,
              live.confirmNote,
              stats.balanceDue,
              nextBal,
              activeReplyLang
            ),
            activeReplyLang
          );
          return;
        }
        if (live.parsed?.intent === 'add_expense') {
          lastCommandCameFromVoiceRef.current = true;
          activeConfirmationStateRef.current = {
            showCustomerConfirmCard: false,
            parsedIntent: 'add_expense',
            hasRequiredData: true,
            isEditingDetails: false,
          };
          triggerConfirmVoicePrompt(
            buildExpenseConfirmationSummary(
              live.confirmNote || (liveLang === 'hi' ? 'दुकान खर्च' : 'Shop Expense'),
              spokenAmt,
              activeReplyLang
            ),
            activeReplyLang
          );
          return;
        }
      }

      const retryAmtMsg =
        activeReplyLang === 'hi'
          ? `"${clean}" से राशि समझ नहीं आई। कृपया रुपये में संख्या बोलें।`
          : activeReplyLang === 'hinglish'
            ? `"${clean}" se rashi samajh nahi aayi. Kripya rupaye mein sankhya bolein.`
            : `Could not detect an amount from "${clean}". Please speak the amount in rupees.`;
      setMicError(retryAmtMsg);
      speakAndContinue(retryAmtMsg, activeReplyLang, 'followup_amount');
      return;
    }

    processCommandText(clean, undefined, true);
  };

  const startVoiceRecognition = (
    mode: ListenMode = 'command',
    silentOnBlocked = false
  ) => {
    const liveLang = latestRef.current.language;
    const activeSpeechLang = latestRef.current.speechLang;

    clearConversationTimers();
    abortActiveRecognition();
    stopTts();

    setMicError(null);
    setActiveListenMode(mode);
    latestInterimBufferRef.current = '';

    if (!speechSupported) {
      conversationActiveRef.current = false;
      isPausedRef.current = false;
      setConversationActive(false);
      setConversationMicState('idle');
      if (!silentOnBlocked) {
        setMicError(
          liveLang === 'hi'
            ? 'इस ब्राउज़र में लाइव वॉइस पहचान उपलब्ध नहीं है। कृपया नीचे टेक्स्ट बॉक्स या उदाहरण चुनें।'
            : 'Browser Speech Recognition is unavailable here. Use the text input fallback or examples below.'
        );
        textInputRef.current?.focus();
      }
      return;
    }

    try {
      const win = window as unknown as {
        SpeechRecognition?: new () => SpeechRecognitionInstance;
        webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
      };

      const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
      if (!SpeechRec) return;

      const recognition = new SpeechRec();
      const mySession = recognitionSessionRef.current + 1;
      recognitionSessionRef.current = mySession;
      const dedupInstanceId = dedupRef.current.startNewInstance();
      intentionalStopRef.current = false;

      recognition.lang = activeSpeechLang;
      recognition.continuous = shouldUseContinuousRecognition();
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onresult = (event) => {
        if (mySession !== recognitionSessionRef.current) return;
        if (!isOpenRef.current || isPausedRef.current) return;
        consecutiveNetworkErrorsRef.current = 0;

        let interimChunk = '';
        let finalChunk = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          const text = res[0]?.transcript || '';
          if (res.isFinal) {
            if (!dedupRef.current.hasProcessedIndex(dedupInstanceId, i)) {
              dedupRef.current.markIndexProcessed(dedupInstanceId, i);
              finalChunk += (finalChunk ? ' ' : '') + text;
            }
          } else {
            interimChunk += (interimChunk ? ' ' : '') + text;
          }
        }

        if (interimChunk.trim()) {
          const cleanInterim = interimChunk.trim();
          latestInterimBufferRef.current = cleanInterim;
          setLiveTranscript(cleanInterim);
          if (mode === 'command') setEditableRecognizedText(cleanInterim);

          // Silence detection fallback: if mobile/Android Chrome stalls before emitting isFinal,
          // automatically finalize & process after SILENCE_FINALIZE_MS of no new speech updates.
          if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
          silenceTimerRef.current = setTimeout(() => {
            if (mySession !== recognitionSessionRef.current) return;
            const buffered = latestInterimBufferRef.current.trim();
            if (buffered) {
              commitRecognizedSpeech(buffered, mode);
            }
          }, SILENCE_FINALIZE_MS);
        }

        if (finalChunk.trim()) {
          if (silenceTimerRef.current) {
            clearTimeout(silenceTimerRef.current);
            silenceTimerRef.current = null;
          }
          commitRecognizedSpeech(finalChunk.trim(), mode);
        }
      };

      recognition.onerror = (event) => {
        if (mySession !== recognitionSessionRef.current) return;
        if (silenceTimerRef.current) {
          clearTimeout(silenceTimerRef.current);
          silenceTimerRef.current = null;
        }
        setLiveTranscript('');

        if (event.error === 'network') {
          consecutiveNetworkErrorsRef.current += 1;
        }

        const decision = classifySpeechRecognitionError(event.error, latestRef.current.language, {
          conversationActive: conversationActiveRef.current && !isPausedRef.current,
          consecutiveNetworkErrors: consecutiveNetworkErrorsRef.current - 1,
        });

        if (decision.kind === 'aborted') {
          return;
        }

        if (decision.kind === 'language_not_supported') {
          const fallbackStt = latestRef.current.language === 'hi' ? 'hi-IN' : 'en-IN';
          setSpeechLang(fallbackStt);
          latestRef.current.speechLang = fallbackStt;
          setMicError(decision.message);
          if (conversationActiveRef.current && !isPausedRef.current) {
            if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
            restartTimerRef.current = setTimeout(() => {
              if (isOpenRef.current && conversationActiveRef.current && !isPausedRef.current) {
                startVoiceRecognition(listenModeRef.current, true);
              }
            }, 260);
          }
          return;
        }

        if (decision.fatal) {
          conversationActiveRef.current = false;
          isPausedRef.current = false;
          setConversationActive(false);
          setConversationMicState('idle');
          if (!silentOnBlocked || decision.kind !== 'permission_denied') {
            setMicError(decision.message);
            textInputRef.current?.focus();
          } else {
            setMicError(decision.message);
          }
          return;
        }

        if (decision.showUserMessage) {
          setMicError(decision.message);
        }

        if (!decision.shouldAutoRestart) {
          setConversationMicState(isPausedRef.current ? 'paused' : 'idle');
        }
      };

      recognition.onend = () => {
        if (mySession !== recognitionSessionRef.current) return;
        recognitionRef.current = null;

        // If user stopped speaking while interim buffer was pending (common on Android Chrome),
        // process the buffered interim transcript automatically before restarting.
        const buffered = latestInterimBufferRef.current.trim();
        if (buffered && !intentionalStopRef.current && !isPausedRef.current) {
          commitRecognizedSpeech(buffered, mode);
          return;
        }

        // Continuous listening loop: automatically restart on Android Chrome or desktop timeout
        if (
          isOpenRef.current &&
          conversationActiveRef.current &&
          !isPausedRef.current &&
          !intentionalStopRef.current &&
          micStateRef.current === 'listening'
        ) {
          const delay = getRecognitionRestartDelayMs();
          if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
          restartTimerRef.current = setTimeout(() => {
            if (
              isOpenRef.current &&
              conversationActiveRef.current &&
              !isPausedRef.current &&
              micStateRef.current === 'listening'
            ) {
              startVoiceRecognition(listenModeRef.current, true);
            }
          }, delay);
        } else if (micStateRef.current === 'listening') {
          setConversationMicState(isPausedRef.current ? 'paused' : 'idle');
        }
      };

      recognitionRef.current = recognition;
      setLiveTranscript('');
      setConversationMicState('listening');
      recognition.start();
    } catch {
      conversationActiveRef.current = false;
      isPausedRef.current = false;
      setConversationActive(false);
      setConversationMicState('idle');
      if (!silentOnBlocked) {
        setMicError(
          liveLang === 'hi'
            ? 'वॉइस पहचान शुरू नहीं हो सकी। कृपया नीचे टेक्स्ट बॉक्स उपयोग करें।'
            : 'Could not start speech recognition. Please use the text input fallback below.'
        );
        textInputRef.current?.focus();
      }
    }
  };

  const startConversation = (
    mode: ListenMode = 'command',
    silentOnBlocked = false
  ) => {
    conversationActiveRef.current = true;
    isPausedRef.current = false;
    consecutiveNetworkErrorsRef.current = 0;
    setConversationActive(true);
    dedupRef.current.advanceTurn();
    startVoiceRecognition(mode, silentOnBlocked);
  };

  const pauseConversation = () => {
    clearConversationTimers();
    abortActiveRecognition();
    isPausedRef.current = true;
    setLiveTranscript('');
    if (ttsState.status === 'speaking') {
      pauseTts();
    }
    setConversationMicState('paused');
  };

  const resumeConversation = () => {
    if (!conversationActiveRef.current) {
      startConversation(listenModeRef.current, false);
      return;
    }
    isPausedRef.current = false;
    dedupRef.current.advanceTurn();
    startVoiceRecognition(listenModeRef.current, false);
  };

  const stopConversation = () => {
    clearConversationTimers();
    abortActiveRecognition();
    stopTts();
    conversationActiveRef.current = false;
    isPausedRef.current = false;
    setConversationActive(false);
    setLiveTranscript('');
    setActiveListenMode('command');
    setConversationMicState('idle');
  };

  const confirmAndSaveCustomer = () => {
    const live = latestRef.current;
    const liveLang = live.language;
    const activeReplyLang = live.activeReplyLang;
    const liveCustomers = live.customers;
    const liveParsed = live.parsed;
    const livePendingKey = live.pendingDraftKey;

    if (isSavingRef.current) return;
    const customerKey = livePendingKey ? `${livePendingKey}:cust` : null;
    if (customerKey && committedDraftKeysRef.current.has(customerKey)) return;

    const cleanName = live.newCustName.trim();
    const cleanPhone = live.newCustPhone.replace(/\D/g, '');
    if (cleanName.length < 2) {
      setNewCustError(
        liveLang === 'hi'
          ? 'कृपया ग्राहक का नाम दर्ज करें (कम से कम 2 अक्षर)।'
          : 'Please enter customer name (at least 2 characters).'
      );
      setIsEditingDetails(true);
      return;
    }
    if (cleanPhone.length > 0 && !/^[6-9]\d{9}$/.test(cleanPhone)) {
      setNewCustError(
        liveLang === 'hi'
          ? 'मोबाइल नंबर देने पर वह 6-9 से शुरू होने वाला 10 अंकों का होना चाहिए।'
          : 'If provided, mobile number must be 10 digits starting with 6-9.'
      );
      setIsEditingDetails(true);
      return;
    }

    isSavingRef.current = true;
    if (customerKey) committedDraftKeysRef.current.add(customerKey);

    try {
      const newCustomer: Customer = {
        id: generateNextCustomerId(liveCustomers),
        name: cleanName,
        phone: cleanPhone,
        address: live.newCustAddress.trim() || undefined,
        createdAt: new Date().toISOString(),
        notificationPrefs: {
          enabled: true,
          consentGiven: live.newCustConsent,
          consentUpdatedAt: new Date().toISOString(),
          channel: live.newCustNotifChannel,
          language: liveLang,
        },
      };
      onAddCustomer(newCustomer);
      setSelectedCustomerId(newCustomer.id);
      lastCustomerContextIdRef.current = newCustomer.id;
      setShowCustomerConfirmCard(false);
      setNewCustError(null);
      setConfirmationFeedback(null);
      setIsEditingDetails(false);

      const hasPendingOrder =
        (liveParsed?.lineItems && liveParsed.lineItems.length > 0) || Boolean(liveParsed?.amount);

      if (liveParsed?.intent === 'add_customer' && hasPendingOrder) {
        const nextAmt = liveParsed.amount || 0;
        const nextTxType: ShopTransactionType = 'udhaar';
        setParsed({
          ...liveParsed,
          intent: 'add_udhaar',
          matchedCustomerId: newCustomer.id,
          matchedCustomerName: newCustomer.name,
        });
        if (nextAmt > 0) {
          activeConfirmationStateRef.current = {
            showCustomerConfirmCard: false,
            parsedIntent: 'add_udhaar',
            hasRequiredData: true,
            isEditingDetails: false,
          };
          triggerConfirmVoicePrompt(
            buildTransactionConfirmationSummary(
              nextTxType,
              newCustomer.name,
              nextAmt,
              liveParsed.lineItems || [],
              liveParsed.note || '',
              0,
              nextAmt,
              activeReplyLang
            ),
            activeReplyLang
          );
        } else {
          setIsEditingDetails(true);
          speakAndContinue(
            activeReplyLang === 'hi'
              ? `ग्राहक ${newCustomer.name} सेव हो गया। अब कृपया सामान की कुल राशि दर्ज करें या बोलें।`
              : activeReplyLang === 'hinglish'
                ? `Customer ${newCustomer.name} save ho gaya. Ab kripya samaan ki kul rashi bolein ya darj karein.`
                : `Customer ${newCustomer.name} saved. Please speak or enter the total amount for the items.`,
            activeReplyLang,
            'followup_amount'
          );
        }
      } else if (liveParsed && liveParsed.intent !== 'add_customer') {
        setParsed({
          ...liveParsed,
          matchedCustomerId: newCustomer.id,
          matchedCustomerName: newCustomer.name,
        });
        if (Number(live.confirmAmount) > 0) {
          const amtNum = Number(live.confirmAmount);
          const nextBal = live.confirmType === 'udhaar' ? amtNum : 0;
          activeConfirmationStateRef.current = {
            showCustomerConfirmCard: false,
            parsedIntent: liveParsed.intent,
            hasRequiredData: true,
            isEditingDetails: false,
          };
          triggerConfirmVoicePrompt(
            buildTransactionConfirmationSummary(
              live.confirmType,
              newCustomer.name,
              amtNum,
              live.confirmLineItems,
              live.confirmNote,
              0,
              nextBal,
              activeReplyLang
            ),
            activeReplyLang
          );
        }
      } else {
        const msg = buildCustomerSavedReply(newCustomer.name, newCustomer.id, activeReplyLang);
        setSavedFeedback(msg);
        setParsed(null);
        setPendingDraftKey(null);
        activeConfirmationStateRef.current = {
          showCustomerConfirmCard: false,
          parsedIntent: '',
          hasRequiredData: false,
          isEditingDetails: false,
        };
        speakAndContinue(msg, activeReplyLang, 'command');
      }
    } finally {
      isSavingRef.current = false;
    }
  };

  const handleConfirmAddCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    confirmAndSaveCustomer();
  };

  const handleLinkLineItemProduct = (itemId: string, productId: string) => {
    const prod = products.find((p) => p.id === productId);
    setConfirmLineItems((prev) =>
      prev.map((li) =>
        li.id === itemId
          ? {
              ...li,
              productId: prod?.id,
              unitPrice: prod?.sellingPrice,
              lineTotal: prod ? Math.round(prod.sellingPrice * li.quantity) : undefined,
              matchedInventoryName: prod?.name,
              deductQty: prod ? li.quantity : 0,
            }
          : li
      )
    );
  };

  const handleAdjustLineItemQty = (itemId: string, delta: number) => {
    setConfirmLineItems((prev) =>
      prev.map((li) => {
        if (li.id !== itemId) return li;
        const nextQty = Math.max(0.5, Number((li.quantity + delta).toFixed(2)));
        const prod = li.productId ? products.find((p) => p.id === li.productId) : undefined;
        const uPrice = li.unitPrice ?? prod?.sellingPrice;
        return {
          ...li,
          quantity: nextQty,
          lineTotal: uPrice !== undefined ? Math.round(uPrice * nextQty) : undefined,
          deductQty: li.productId ? nextQty : 0,
        };
      })
    );
  };

  const handleAddInventoryLineItem = (productId: string) => {
    const prod = products.find((p) => p.id === productId);
    if (!prod) return;
    setConfirmLineItems((prev) => [
      ...prev,
      {
        id: `LI-${Date.now()}-${prev.length}`,
        productId: prod.id,
        productName: prod.name,
        quantity: 1,
        unit: prod.unit,
        unitPrice: prod.sellingPrice,
        lineTotal: prod.sellingPrice,
        matchedInventoryName: prod.name,
        deductQty: 1,
      },
    ]);
  };

  const handleRemoveLineItem = (itemId: string) => {
    setConfirmLineItems((prev) => prev.filter((li) => li.id !== itemId));
  };

  const handleConfirmSaveTransaction = () => {
    const live = latestRef.current;
    const liveLang = live.language;
    const activeReplyLang = live.activeReplyLang;
    const liveParsed = live.parsed;
    const liveCustomers = live.customers;
    const liveTransactions = live.transactions;
    const liveProducts = live.products;

    if (!liveParsed || isSavingRef.current) return;
    const txKey = live.pendingDraftKey ? `${live.pendingDraftKey}:tx` : null;
    if (txKey && committedDraftKeysRef.current.has(txKey)) return;

    if (liveParsed.intent === 'add_expense') {
      const amt = Number(live.confirmAmount);
      if (!amt || amt <= 0) {
        setMicError(
          liveLang === 'hi'
            ? 'सेव करने से पहले कृपया सही राशि (₹) दर्ज करें।'
            : 'Please enter a valid positive amount before saving.'
        );
        return;
      }
      isSavingRef.current = true;
      if (txKey) committedDraftKeysRef.current.add(txKey);
      try {
        onAddExpense({
          title: live.confirmNote.trim() || (liveLang === 'hi' ? 'दुकान खर्च' : 'Shop Expense'),
          category: 'Other',
          amount: Math.round(amt),
          date: new Date().toISOString().split('T')[0],
          note: liveLang === 'hi' ? 'वॉइस असिस्टेंट से दर्ज' : 'Added via Voice Assistant',
        });
        const msg = buildExpenseSavedReply(Math.round(amt), activeReplyLang);
        setSavedFeedback(msg);
        setParsed(null);
        setPendingDraftKey(null);
        setConfirmationFeedback(null);
        setIsEditingDetails(false);
        setEditableRecognizedText('');
        activeConfirmationStateRef.current = {
          showCustomerConfirmCard: false,
          parsedIntent: '',
          hasRequiredData: false,
          isEditingDetails: false,
        };
        speakAndContinue(msg, activeReplyLang, 'command');
      } finally {
        isSavingRef.current = false;
      }
      return;
    }

    const cust = liveCustomers.find((c) => c.id === live.selectedCustomerId);
    if (!cust) {
      setMicError(
        liveLang === 'hi'
          ? 'कृपया सेव करने से पहले सही ग्राहक चुनें।'
          : 'Please select a verified customer before saving.'
      );
      return;
    }

    const amt = Number(live.confirmAmount);
    if (!amt || amt <= 0 || isNaN(amt)) {
      setMicError(
        liveLang === 'hi'
          ? 'कृपया सही राशि (₹) दर्ज करें। कोई राशि अपने आप नहीं जोड़ी जाएगी।'
          : 'Please enter a valid positive amount (₹). Amounts are never invented.'
      );
      setIsEditingDetails(true);
      return;
    }

    const stats = getCustomerBalanceStats(cust.id, liveTransactions, cust);
    if (live.confirmType === 'payment' && amt > stats.balanceDue && !live.overpayConfirmed) {
      setMicError(
        liveLang === 'hi'
          ? 'भुगतान राशि कुल बकाया से अधिक है। कृपया नीचे पुष्टि चेकबॉक्स चुनें।'
          : 'Payment exceeds outstanding balance. Tick the explicit confirmation checkbox below.'
      );
      setIsEditingDetails(true);
      return;
    }

    isSavingRef.current = true;
    if (txKey) committedDraftKeysRef.current.add(txKey);

    try {
      lastCustomerContextIdRef.current = cust.id;
      const noteFromItems =
        live.confirmLineItems.length > 0
          ? live.confirmLineItems.map((li) => `${li.quantity} ${li.unit} ${li.productName}`).join(', ')
          : live.confirmNote.trim();

      onSaveTransaction({
        customerId: cust.id,
        customerName: cust.name,
        type: live.confirmType,
        amount: Math.round(amt),
        note:
          noteFromItems ||
          (live.confirmType === 'payment'
            ? live.paymentScope === 'specific_bill'
              ? liveLang === 'hi'
                ? 'विशेष बिल भुगतान'
                : 'Payment against specific bill'
              : liveLang === 'hi'
                ? 'सामान्य उधार भुगतान'
                : 'General Udhaar Payment'
            : liveLang === 'hi'
              ? 'वॉइस एंट्री'
              : 'Voice Entry'),
        lineItems:
          live.confirmType !== 'payment' && live.confirmLineItems.length > 0
            ? live.confirmLineItems
            : undefined,
        paymentScope: live.confirmType === 'payment' ? live.paymentScope : undefined,
        settledBillId:
          live.confirmType === 'payment' &&
          live.paymentScope === 'specific_bill' &&
          live.settledBillId
            ? live.settledBillId
            : undefined,
        source: 'voice',
      });

      const updatedBalance =
        live.confirmType === 'udhaar'
          ? stats.balanceDue + Math.round(amt)
          : live.confirmType === 'payment'
            ? Math.max(0, stats.balanceDue - Math.round(amt))
            : stats.balanceDue;

      const lowStockWarnings: string[] = [];
      if (live.confirmType === 'udhaar' || live.confirmType === 'cash_sale') {
        for (const li of live.confirmLineItems) {
          if (!li.productId) continue;
          const p = liveProducts.find((prod) => prod.id === li.productId);
          if (p) {
            const remaining = Math.max(0, p.stock - (li.deductQty ?? li.quantity));
            if (remaining <= p.lowStockThreshold) {
              lowStockWarnings.push(`${p.name} (${remaining} ${p.unit})`);
            }
          }
        }
      }

      const spokenMsg = buildTransactionSavedReply({
        customerName: cust.name,
        amount: Math.round(amt),
        txType: live.confirmType,
        updatedBalance,
        lowStockWarnings,
        lang: activeReplyLang,
      });

      setSavedFeedback(spokenMsg);
      setParsed(null);
      setPendingDraftKey(null);
      setConfirmationFeedback(null);
      setIsEditingDetails(false);
      setEditableRecognizedText('');
      setConfirmLineItems([]);
      activeConfirmationStateRef.current = {
        showCustomerConfirmCard: false,
        parsedIntent: '',
        hasRequiredData: false,
        isEditingDetails: false,
      };
      speakAndContinue(spokenMsg, activeReplyLang, 'command');
    } finally {
      isSavingRef.current = false;
    }
  };

  const selectedCustomerObj = customers.find((c) => c.id === selectedCustomerId);
  const currentStats = selectedCustomerObj
    ? getCustomerBalanceStats(selectedCustomerObj.id, transactions, selectedCustomerObj)
    : null;
  const customerUdhaarBills = selectedCustomerObj
    ? transactions
        .filter((t) => t.customerId === selectedCustomerObj.id && t.type === 'udhaar')
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    : [];
  const numericAmount = Number(confirmAmount) || 0;
  const isOverpayment =
    confirmType === 'payment' && currentStats !== null && numericAmount > currentStats.balanceDue;
  const projectedBalance = currentStats
    ? confirmType === 'udhaar'
      ? currentStats.balanceDue + numericAmount
      : confirmType === 'payment'
        ? Math.max(0, currentStats.balanceDue - numericAmount)
        : currentStats.balanceDue
    : 0;

  const micStateCopy = getConversationMicStateCopy(micState, listenMode, language);
  const sampleCommands = SAMPLE_COMMANDS_BY_LANG[language];
  const activeReplyMeta = getVoiceReplyLangMeta(voiceReplyLanguage);
  const detectedReplyMeta = getVoiceReplyLangMeta(detectedReplyLang);
  const isVoiceOnlyMode = voiceReplyMode === 'voice_only';
  const hideWrittenAnswer =
    isVoiceOnlyMode && !showWrittenInVoiceOnly && !ttsUnavailableNotice && !answerCard?.outstandingReport;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={language === 'hi' ? 'वॉइस AI सहायक' : 'Voice AI Assistant'}
    >
      <div className="bg-white w-full sm:max-w-2xl rounded-t-2xl sm:rounded-2xl shadow-xl border border-slate-200 max-h-[94vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl text-white flex items-center justify-center shrink-0 transition-colors ${
                micState === 'listening'
                  ? 'bg-emerald-600'
                  : micState === 'speaking'
                    ? 'bg-blue-600'
                    : micState === 'processing'
                      ? 'bg-amber-600'
                      : micState === 'paused'
                        ? 'bg-slate-600'
                        : 'bg-blue-600'
              }`}
            >
              {micState === 'processing' ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : micState === 'speaking' ? (
                <Volume2 className="w-5 h-5" />
              ) : micState === 'paused' ? (
                <Pause className="w-5 h-5" />
              ) : (
                <Mic className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-bold text-base text-slate-900 truncate">
                {language === 'hi'
                  ? 'बोलसाथी बहुभाषी वॉइस असिस्टेंट'
                  : 'BoleSaathi Multilingual Voice Assistant'}
              </h2>
              <p className="text-xs text-slate-500 truncate">
                {voiceReplyLanguage === 'auto'
                  ? `Auto Detect → ${detectedReplyMeta.nativeLabel} · Strict Confirmation`
                  : `Reply: ${activeReplyMeta.label} · Strict Confirmation`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (voiceOutputEnabled) {
                  stopTts();
                  if (micStateRef.current === 'speaking') {
                    resumeConversationAfterOutput(listenModeRef.current);
                  }
                }
                onToggleVoiceOutput();
              }}
              title={
                voiceOutputEnabled
                  ? language === 'hi'
                    ? 'आवाज़ बंद करें'
                    : 'Mute automatic voice reply'
                  : language === 'hi'
                    ? 'आवाज़ चालू करें'
                    : 'Enable automatic voice reply'
              }
              className="w-10 h-10 rounded-lg flex items-center justify-center bg-slate-100 hover:bg-slate-200 text-slate-700"
            >
              {voiceOutputEnabled ? (
                <Volume2 className="w-4 h-4 text-emerald-600" />
              ) : (
                <VolumeX className="w-4 h-4 text-slate-400" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                stopConversation();
                onClose();
              }}
              className="w-10 h-10 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              aria-label={language === 'hi' ? 'बंद करें' : 'Close voice assistant'}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Multilingual Reply Language & Output Mode Controls */}
        <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <Languages className="w-4 h-4 text-blue-700 shrink-0" />
            <span className="text-[11px] font-bold text-slate-700 whitespace-nowrap">
              {language === 'hi' ? 'जवाब भाषा:' : 'Change Reply Language:'}
            </span>
            <select
              aria-label="Change Reply Language"
              value={voiceReplyLanguage}
              onChange={(e) => {
                const nextPref = e.target.value as VoiceReplyLanguage;
                stopTts();
                setTtsUnavailableNotice(null);
                onChangeVoiceReplyLanguage?.(nextPref);
                latestRef.current.voiceReplyLanguage = nextPref;
                const nextMeta = getVoiceReplyLangMeta(nextPref);
                const nextSpeech =
                  nextPref === 'auto'
                    ? language === 'hi'
                      ? 'hi-IN'
                      : 'en-IN'
                    : nextMeta.sttLang;
                setSpeechLang(nextSpeech);
                latestRef.current.speechLang = nextSpeech;
                const nextResolved: ResolvedVoiceReplyLanguage =
                  nextPref === 'auto' ? (language === 'hi' ? 'hi' : 'en') : nextPref;
                setDetectedReplyLang(nextResolved);
                latestRef.current.activeReplyLang = nextResolved;
                if (
                  conversationActiveRef.current &&
                  !isPausedRef.current &&
                  micStateRef.current === 'listening'
                ) {
                  startVoiceRecognition(listenModeRef.current, true);
                }
              }}
              className="flex-1 min-w-0 max-w-xs min-h-[36px] px-2.5 py-1 text-xs font-semibold bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              {VOICE_REPLY_LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center bg-white border border-slate-200 p-0.5 rounded-lg text-[11px] shrink-0">
            {(
              [
                {
                  id: 'text_and_voice' as VoiceReplyMode,
                  en: 'Text + Voice',
                  hi: 'टेक्स्ट + आवाज़',
                },
                {
                  id: 'text_only' as VoiceReplyMode,
                  en: 'Text Only',
                  hi: 'सिर्फ टेक्स्ट',
                },
                {
                  id: 'voice_only' as VoiceReplyMode,
                  en: 'Voice Only',
                  hi: 'सिर्फ आवाज़',
                },
              ]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  onChangeVoiceReplyMode?.(opt.id);
                  latestRef.current.voiceReplyMode = opt.id;
                  latestRef.current.voiceOutputEnabled = opt.id !== 'text_only';
                  if (opt.id === 'text_only') {
                    stopTts();
                    setTtsUnavailableNotice(null);
                  }
                }}
                className={`px-2.5 py-1.5 rounded-md font-semibold transition-colors whitespace-nowrap ${
                  voiceReplyMode === opt.id
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                {language === 'hi' ? opt.hi : opt.en}
              </button>
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {/* Hands-Free Conversational Mic State & Controls */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col items-center text-center">
            {/* Live Mic State Banner: Listening / Processing / Speaking / Paused / Ready */}
            <div
              className={`w-full rounded-xl px-4 py-3 mb-3 border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-left transition-colors ${
                micState === 'listening'
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                  : micState === 'processing'
                    ? 'bg-amber-50 border-amber-300 text-amber-950'
                    : micState === 'speaking'
                      ? 'bg-blue-50 border-blue-300 text-blue-950'
                      : micState === 'paused'
                        ? 'bg-slate-100 border-slate-300 text-slate-800'
                        : 'bg-white border-slate-200 text-slate-800'
              }`}
              aria-live="polite"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {micState === 'listening' ? (
                  <span className="w-3 h-3 rounded-full bg-emerald-600 animate-pulse shrink-0" />
                ) : micState === 'processing' ? (
                  <Loader2 className="w-4 h-4 text-amber-700 animate-spin shrink-0" />
                ) : micState === 'speaking' ? (
                  <Volume2 className="w-4 h-4 text-blue-700 shrink-0" />
                ) : micState === 'paused' ? (
                  <Pause className="w-4 h-4 text-slate-600 shrink-0" />
                ) : (
                  <Mic className="w-4 h-4 text-slate-500 shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="text-sm font-bold truncate">{micStateCopy.label}</div>
                  <div className="text-xs opacity-85">{micStateCopy.hint}</div>
                </div>
              </div>
              <div className="text-[11px] font-mono-num font-semibold opacity-75 shrink-0">
                {speechLang}
              </div>
            </div>

            {/* Primary Conversational Action Buttons */}
            <div className="flex flex-wrap items-center justify-center gap-2.5 w-full">
              {(!conversationActive || micState === 'idle') && (
                <button
                  type="button"
                  onClick={() => startConversation('command', false)}
                  className="min-h-[52px] px-7 py-3 rounded-2xl flex items-center justify-center gap-2.5 bg-blue-600 hover:bg-blue-700 text-white shadow-md font-display font-bold text-base focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300 active:scale-[0.98]"
                >
                  <Mic className="w-5 h-5" />
                  <span>
                    {language === 'hi' ? 'सुनना शुरू करें (Start Listening)' : 'Start Listening'}
                  </span>
                </button>
              )}

              {conversationActive && micState === 'paused' && (
                <button
                  type="button"
                  onClick={resumeConversation}
                  className="min-h-[48px] px-6 py-2.5 rounded-xl flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm font-display font-bold text-sm"
                >
                  <Play className="w-4 h-4" />
                  <span>
                    {language === 'hi' ? 'सुनना जारी रखें (Resume)' : 'Resume Listening'}
                  </span>
                </button>
              )}

              {conversationActive && micState !== 'paused' && micState !== 'idle' && (
                <button
                  type="button"
                  onClick={pauseConversation}
                  className="min-h-[46px] px-5 py-2.5 rounded-xl flex items-center justify-center gap-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold text-sm shadow-sm"
                >
                  <Pause className="w-4 h-4" />
                  <span>
                    {language === 'hi' ? 'सुनना रोकें (Pause)' : 'Pause Listening'}
                  </span>
                </button>
              )}

              {conversationActive && micState !== 'idle' && (
                <button
                  type="button"
                  onClick={stopConversation}
                  className="min-h-[46px] px-5 py-2.5 rounded-xl flex items-center justify-center gap-2 bg-red-600 hover:bg-red-700 text-white font-semibold text-sm shadow-sm"
                >
                  <Square className="w-4 h-4" />
                  <span>
                    {language === 'hi' ? 'बातचीत बंद करें (Stop)' : 'Stop Conversation'}
                  </span>
                </button>
              )}

              <div className="flex sm:hidden items-center bg-white border border-slate-200 p-0.5 rounded-lg text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setSpeechLang('hi-IN');
                    latestRef.current.speechLang = 'hi-IN';
                    if (conversationActiveRef.current && !isPausedRef.current && micStateRef.current === 'listening') {
                      startVoiceRecognition(listenModeRef.current, true);
                    }
                  }}
                  className={`px-2.5 py-2 rounded-md font-semibold ${
                    speechLang === 'hi-IN' ? 'bg-blue-600 text-white' : 'text-slate-600'
                  }`}
                >
                  हिंदी / Hinglish
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSpeechLang('en-IN');
                    latestRef.current.speechLang = 'en-IN';
                    if (conversationActiveRef.current && !isPausedRef.current && micStateRef.current === 'listening') {
                      startVoiceRecognition(listenModeRef.current, true);
                    }
                  }}
                  className={`px-2.5 py-2 rounded-md font-semibold ${
                    speechLang === 'en-IN' ? 'bg-blue-600 text-white' : 'text-slate-600'
                  }`}
                >
                  EN-IN
                </button>
              </div>
            </div>

            {isAndroidBrowser() && speechSupported && (
              <p className="mt-2.5 text-[11px] text-slate-500">
                {language === 'hi'
                  ? 'Android Chrome मोड: हर वाक्य के बाद अपने आप दोबारा सुनेगा। यदि डिवाइस माइक रोके तो नीचे टेक्स्ट बॉक्स या Start Listening का उपयोग करें।'
                  : 'Android Chrome mode: automatically restarts listening between utterances. Use Start Listening or text input if device sleeps mic.'}
              </p>
            )}

            {/* Recognized Text Display (shown automatically before/during execution) + Text Input Fallback */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                processCommandText(editableRecognizedText, undefined, false);
              }}
              className="mt-4 w-full text-left space-y-1.5"
            >
              <label className="block text-[11px] font-semibold text-slate-600">
                {isListening
                  ? language === 'hi'
                    ? 'पहचानी जा रही आवाज़ (लाइव टेक्स्ट)...'
                    : 'Recognizing Speech Live...'
                  : language === 'hi'
                    ? 'पहचाना गया टेक्स्ट / मैनुअल कमांड (बोलने पर अपने आप चलेगा)'
                    : 'Recognized Speech / Text Fallback (runs automatically on speech end)'}
              </label>
              <div className="flex items-center gap-2">
                <input
                  ref={textInputRef}
                  type="text"
                  value={isListening && liveTranscript ? liveTranscript : editableRecognizedText}
                  onChange={(e) => setEditableRecognizedText(e.target.value)}
                  placeholder={
                    language === 'hi'
                      ? 'बोलें या लिखें: Ramesh ka udhaar kitna hai?'
                      : 'Speak hands-free or type: Ramesh ka udhaar kitna hai?'
                  }
                  className="flex-1 min-h-[44px] px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Send className="w-4 h-4" />
                  <span>{language === 'hi' ? 'चलाएं' : 'Run'}</span>
                </button>
              </div>
            </form>

            {/* Quick Voice Command Examples & Quick Filter */}
            <div className="mt-3 w-full text-left space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] font-medium text-slate-500">
                  {language === 'hi'
                    ? 'स्मार्ट वॉइस कमांड उदाहरण (टेस्ट करें):'
                    : 'Try voice-first commands (tap to run):'}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const quickCmd = '500 se jyada udhaar kin customers ka baki hai?';
                    setEditableRecognizedText(quickCmd);
                    processCommandText(quickCmd, undefined, false);
                  }}
                  className="text-xs px-3 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 font-bold transition-colors"
                >
                  Customers with outstanding balance above ₹500
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {sampleCommands.map((cmd) => (
                  <button
                    key={cmd}
                    type="button"
                    onClick={() => {
                      setEditableRecognizedText(cmd);
                      processCommandText(cmd, undefined, false);
                    }}
                    className="text-xs px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-blue-400 hover:text-blue-700 text-slate-700 transition-colors text-left"
                  >
                    {cmd}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Voice Playback Controls Bar (Pause, Resume, Stop, Replay) */}
          {ttsSupported && (ttsState.status !== 'idle' || Boolean(ttsState.lastText)) && (
            <div className="p-3 rounded-xl bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2.5">
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold flex items-center gap-1.5">
                  <Volume2
                    className={`w-4 h-4 shrink-0 ${
                      ttsState.status === 'speaking'
                        ? 'text-emerald-400'
                        : ttsState.status === 'paused'
                          ? 'text-amber-400'
                          : 'text-blue-400'
                    }`}
                  />
                  <span className="truncate">
                    {ttsState.status === 'speaking'
                      ? language === 'hi'
                        ? 'आवाज़ चल रही है...'
                        : 'Speaking aloud...'
                      : ttsState.status === 'paused'
                        ? language === 'hi'
                          ? 'आवाज़ रोकी गई (Paused)'
                          : 'Voice playback paused'
                        : language === 'hi'
                          ? 'अंतिम उत्तर दोबारा सुनें'
                          : 'Voice playback ready'}
                  </span>
                </div>
                <div className="text-[11px] text-slate-300 truncate mt-0.5">
                  {ttsState.activeVoiceName
                    ? `${ttsState.activeVoiceName} · ${
                        ttsState.usedHindiVoice
                          ? language === 'hi'
                            ? 'हिंदी आवाज़'
                            : 'Hindi Voice'
                          : language === 'hi'
                            ? 'उपलब्ध आवाज़'
                            : 'Active Voice'
                      }`
                    : language === 'hi'
                      ? 'ब्राउज़र हिंदी वॉइस आउटपुट'
                      : 'Browser Voice Output'}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {ttsState.status === 'speaking' && (
                  <button
                    type="button"
                    onClick={pauseTts}
                    className="px-3 py-2 min-h-[40px] rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Pause className="w-3.5 h-3.5" />
                    <span>{language === 'hi' ? 'रोकें' : 'Pause'}</span>
                  </button>
                )}

                {ttsState.status === 'paused' && (
                  <button
                    type="button"
                    onClick={resumeTts}
                    className="px-3 py-2 min-h-[40px] rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>{language === 'hi' ? 'जारी रखें' : 'Resume'}</span>
                  </button>
                )}

                {(ttsState.status === 'speaking' || ttsState.status === 'paused') && (
                  <button
                    type="button"
                    onClick={() => {
                      stopTts();
                      if (conversationActiveRef.current && !isPausedRef.current) {
                        resumeConversationAfterOutput(listenModeRef.current);
                      } else {
                        setConversationMicState(isPausedRef.current ? 'paused' : 'idle');
                      }
                    }}
                    className="px-3 py-2 min-h-[40px] rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Square className="w-3.5 h-3.5" />
                    <span>{language === 'hi' ? 'बंद करें' : 'Stop'}</span>
                  </button>
                )}

                {ttsState.lastText && (
                  <button
                    type="button"
                    onClick={() => {
                      if (conversationActiveRef.current && !isPausedRef.current) {
                        speakAndContinue(
                          ttsState.lastText,
                          latestRef.current.activeReplyLang,
                          listenModeRef.current
                        );
                      } else {
                        speakStrictly(ttsState.lastText, latestRef.current.activeReplyLang);
                      }
                    }}
                    className="px-3 py-2 min-h-[40px] rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{language === 'hi' ? 'दोबारा सुनें' : 'Replay'}</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Voice Pack Unavailable Banner (Transparently falls back to written text, never fakes English speech) */}
          {ttsUnavailableNotice && voiceReplyMode !== 'text_only' && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">
                  {language === 'hi'
                    ? 'इस भाषा की आवाज़ डिवाइस पर उपलब्ध नहीं है — लिखित उत्तर दिखाया गया है'
                    : 'Spoken Voice Unavailable for Selected Language — Written Reply Shown'}
                </div>
                <p className="mt-0.5 text-amber-900">{ttsUnavailableNotice}</p>
              </div>
            </div>
          )}

          {/* Confirmation Feedback Banner (Unclear Reply or Cancelled — never saves!) */}
          {confirmationFeedback && (
            <div
              className={`p-3.5 rounded-xl border text-sm flex items-start justify-between gap-2.5 ${
                confirmationFeedback.type === 'cancelled'
                  ? 'bg-slate-100 border-slate-300 text-slate-900'
                  : 'bg-amber-50 border-amber-300 text-amber-950'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    confirmationFeedback.type === 'cancelled' ? 'text-slate-600' : 'text-amber-700'
                  }`}
                />
                <span className="font-medium">{confirmationFeedback.text}</span>
              </div>
              {ttsSupported && voiceReplyMode !== 'text_only' && (
                <button
                  type="button"
                  onClick={() => speakStrictly(confirmationFeedback.text, detectedReplyLang)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-lg bg-white border border-slate-200 text-slate-700 text-xs font-semibold shrink-0"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>{language === 'hi' ? 'सुनें' : 'Replay'}</span>
                </button>
              )}
            </div>
          )}

          {/* Errors (never auto-spoken as answers) */}
          {micError && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-sm flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <span>{micError}</span>
            </div>
          )}

          {/* Multi-Customer Disambiguation */}
          {disambiguateCustomers.length > 1 && (
            <div className="p-4 rounded-xl bg-blue-50 border-2 border-blue-600 space-y-3">
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-start gap-2.5">
                  <Users className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="font-display font-bold text-sm text-slate-900">
                      {language === 'hi'
                        ? 'एक ही नाम के कई ग्राहक मिले — सही ग्राहक चुनें'
                        : 'Multiple Customers Matched — Select the Correct Customer'}
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {language === 'hi'
                        ? `"${editableRecognizedText}" के लिए सही ग्राहक चुनें:`
                        : `Select the exact customer for "${editableRecognizedText}":`}
                    </p>
                  </div>
                </div>
                {ttsSupported && voiceReplyMode !== 'text_only' && (
                  <button
                    type="button"
                    onClick={() =>
                      speakStrictly(
                        detectedReplyLang === 'hi'
                          ? `${disambiguateCustomers.length} ग्राहक एक ही नाम से मिले हैं। कृपया सही ग्राहक चुनें।`
                          : detectedReplyLang === 'hinglish'
                            ? `${disambiguateCustomers.length} customers ek hi naam se mile hain. Kripya sahi customer chunein.`
                            : `Found ${disambiguateCustomers.length} customers matching ${parsed?.customerQuery || 'this name'}. Please select the correct customer.`,
                        detectedReplyLang
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-white border border-blue-200 text-blue-700 text-xs font-semibold hover:bg-blue-100 shrink-0 whitespace-nowrap"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>{language === 'hi' ? 'सुनें' : 'Replay'}</span>
                  </button>
                )}
              </div>

              <div className="space-y-2">
                {disambiguateCustomers.map((cust) => {
                  const stats = getCustomerBalanceStats(cust.id, transactions, cust);
                  return (
                    <button
                      key={cust.id}
                      type="button"
                      onClick={() => handleSelectDisambiguatedCustomer(cust)}
                      className="w-full p-3 rounded-lg bg-white border border-slate-200 hover:border-blue-500 text-left flex items-center justify-between gap-3 transition-colors min-h-[48px]"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-slate-900">{cust.name}</div>
                        <div className="text-xs text-slate-500 font-mono-num">
                          {cust.id}{' '}
                          {cust.phone
                            ? `· +91 ${cust.phone}`
                            : language === 'hi'
                              ? '· मोबाइल नहीं'
                              : '· No mobile'}
                          {cust.address ? ` · ${cust.address}` : ''}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-bold font-mono-num text-amber-700">
                          {language === 'hi' ? 'बकाया:' : 'Due:'} {formatINR(stats.balanceDue)}
                        </div>
                        <div className="text-[11px] font-semibold text-blue-700">
                          {language === 'hi' ? 'चुनें →' : 'Select →'}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Saved Feedback */}
          {savedFeedback && (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 flex-1 min-w-0">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="font-semibold text-sm">
                    {language === 'hi' ? 'सफलतापूर्वक सेव किया गया' : 'Saved Successfully'}
                  </div>
                  <p className="text-sm mt-0.5">{savedFeedback}</p>
                </div>
              </div>
              {ttsSupported && voiceReplyMode !== 'text_only' && (
                <button
                  type="button"
                  onClick={() => speakStrictly(savedFeedback, detectedReplyLang)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-white border border-emerald-200 text-emerald-700 text-xs font-semibold hover:bg-emerald-100 shrink-0 whitespace-nowrap"
                  title={language === 'hi' ? 'दोबारा सुनें' : 'Replay response aloud'}
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>{language === 'hi' ? 'सुनें' : 'Replay'}</span>
                </button>
              )}
            </div>
          )}

          {/* Voice-Only Compact Spoken Reply Card (with Reveal Text toggle) */}
          {answerCard && hideWrittenAnswer && (
            <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 text-slate-900 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Volume2 className="w-5 h-5 text-blue-700 shrink-0" />
                <div>
                  <div className="text-xs font-bold text-blue-900">
                    {language === 'hi'
                      ? `सिर्फ आवाज़ मोड (${detectedReplyMeta.nativeLabel})`
                      : `Voice Only Reply (${detectedReplyMeta.nativeLabel})`}
                  </div>
                  <div className="text-xs text-slate-600">{answerCard.title}</div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {ttsSupported && (
                  <button
                    type="button"
                    onClick={() =>
                      speakStrictly(answerCard.spokenText || answerCard.body, detectedReplyLang)
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-white border border-blue-200 text-blue-700 text-xs font-semibold hover:bg-blue-100"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>{language === 'hi' ? 'सुनें' : 'Replay'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowWrittenInVoiceOnly(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>{language === 'hi' ? 'लिखित उत्तर देखें' : 'Show Text'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Read-Only Account Statement & Intelligent Answer Card */}
          {answerCard && !hideWrittenAnswer && (
            <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 text-slate-900 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-blue-700 flex flex-wrap items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{answerCard.title}</span>
                    <span className="px-1.5 py-0.5 rounded bg-white border border-blue-200 text-[10px] font-bold text-blue-800">
                      {detectedReplyMeta.nativeLabel}
                    </span>
                  </div>
                  <p className="mt-1 text-base font-bold text-slate-900">{answerCard.body}</p>
                  {answerCard.detail && (
                    <p className="mt-1 text-xs text-slate-600 font-mono-num">{answerCard.detail}</p>
                  )}
                </div>
                {ttsSupported && voiceReplyMode !== 'text_only' && (
                  <button
                    type="button"
                    onClick={() =>
                      speakStrictly(answerCard.spokenText || answerCard.body, detectedReplyLang)
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-white border border-blue-200 text-blue-700 text-xs font-semibold hover:bg-blue-100 shrink-0 whitespace-nowrap"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>{language === 'hi' ? 'सुनें' : 'Replay'}</span>
                  </button>
                )}
              </div>

              {answerCard.statementMetrics && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                  <div className="bg-white border border-blue-100 rounded-lg p-2.5 text-xs">
                    <div className="text-slate-500">
                      {language === 'hi' ? 'कुल खरीद' : 'Total Purchases'}
                    </div>
                    <div className="font-bold font-mono-num text-slate-900 mt-0.5">
                      {formatINR(answerCard.statementMetrics.totalPurchases)}
                    </div>
                  </div>
                  <div className="bg-white border border-blue-100 rounded-lg p-2.5 text-xs">
                    <div className="text-slate-500">
                      {language === 'hi' ? 'कुल भुगतान' : 'Total Payments'}
                    </div>
                    <div className="font-bold font-mono-num text-emerald-700 mt-0.5">
                      {formatINR(answerCard.statementMetrics.totalPayments)}
                    </div>
                  </div>
                  <div className="bg-white border border-blue-100 rounded-lg p-2.5 text-xs">
                    <div className="text-slate-500">
                      {language === 'hi' ? 'पिछला बकाया' : 'Previous Balance'}
                    </div>
                    <div className="font-bold font-mono-num text-slate-700 mt-0.5">
                      {formatINR(answerCard.statementMetrics.previousBalance)}
                    </div>
                  </div>
                  <div className="bg-white border border-blue-200 rounded-lg p-2.5 text-xs">
                    <div className="text-slate-500">
                      {language === 'hi' ? 'वर्तमान बकाया' : 'Outstanding Due'}
                    </div>
                    <div className="font-bold font-mono-num text-amber-700 mt-0.5">
                      {formatINR(answerCard.statementMetrics.currentBalance)}
                    </div>
                  </div>
                </div>
              )}

              {answerCard.historyEntries && answerCard.historyEntries.length > 0 && (
                <div className="pt-2 border-t border-blue-200/80 space-y-1.5">
                  <div className="text-xs font-semibold text-slate-700">
                    {language === 'hi'
                      ? `लेन-देन इतिहास (${answerCard.historyEntries.length})`
                      : `Saved Transaction History (${answerCard.historyEntries.length})`}
                  </div>
                  <div className="space-y-1.5 max-h-56 overflow-y-auto">
                    {answerCard.historyEntries.map((row) => (
                      <div
                        key={row.id}
                        className="bg-white border border-blue-100 rounded-lg px-3 py-2 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">
                            {row.itemsSummary}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {row.dateStr} · {row.typeLabel}
                          </div>
                        </div>
                        <div
                          className={`font-bold font-mono-num shrink-0 ${
                            row.type === 'payment'
                              ? 'text-emerald-700'
                              : row.type === 'udhaar'
                                ? 'text-amber-700'
                                : 'text-blue-700'
                          }`}
                        >
                          {row.type === 'payment' ? '-' : '+'}
                          {formatINR(row.amount)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {answerCard.outstandingReport && (
                <OutstandingResultsTable
                  result={answerCard.outstandingReport}
                  language={language}
                />
              )}
            </div>
          )}

          {/* Voice-Based Customer Creation: Automatic Form Autofill + Strict Confirmation Card */}
          {showCustomerConfirmCard && disambiguateCustomers.length === 0 && (
            <form
              onSubmit={handleConfirmAddCustomer}
              className="p-4 sm:p-5 rounded-xl bg-white border-2 border-blue-600 space-y-3.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <UserPlus className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-semibold text-blue-700">
                      {parsed?.intent === 'add_customer'
                        ? language === 'hi'
                          ? 'वॉइस ऑटो-फ़िल · सेव करने से पहले जांचें व पुष्टि करें'
                          : 'Voice Form Autofill · Review & Confirm Before Saving'
                        : language === 'hi'
                          ? 'ग्राहक रिकॉर्ड नहीं मिला · नया जोड़ें या मौजूदा चुनें'
                          : 'Customer Not Found · Add New or Select Existing'}
                    </div>
                    <h3 className="font-display font-bold text-base text-slate-900 mt-0.5">
                      {language === 'hi' ? 'ग्राहक सारांश:' : 'Customer Details:'}{' '}
                      <span className="font-mono-num text-blue-700">
                        {generateNextCustomerId(customers)}
                      </span>
                    </h3>
                  </div>
                </div>
                {ttsSupported && voiceReplyMode !== 'text_only' && newCustName.trim().length >= 2 && (
                  <button
                    type="button"
                    onClick={() =>
                      speakStrictly(
                        buildCustomerConfirmationSummary(
                          newCustName.trim(),
                          newCustPhone.replace(/\D/g, ''),
                          generateNextCustomerId(customers),
                          confirmLineItems,
                          detectedReplyLang,
                          newCustAddress.trim()
                        ),
                        detectedReplyLang
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-blue-50 border border-blue-200 text-blue-700 text-xs font-semibold hover:bg-blue-100 shrink-0 whitespace-nowrap"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>{language === 'hi' ? 'सुनें' : 'Replay'}</span>
                  </button>
                )}
              </div>

              {/* Autofill Status Banner */}
              {newCustName.trim().length >= 2 ? (
                <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-2 text-xs text-emerald-900">
                  <div className="flex items-center gap-2 font-medium">
                    <Sparkles className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>
                      {language === 'hi'
                        ? 'बोलकर निकाली गई जानकारी फॉर्म में अपने-आप भर दी गई है। जरूरत हो तो बदलें, फिर सेव करें।'
                        : 'Extracted details have been autofilled below. Edit any field if needed, then confirm & save.'}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-2 text-xs text-amber-950">
                  <div className="flex items-center gap-2 font-medium">
                    <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>
                      {newCustError ||
                        buildUnclearCustomerNameReply(detectedReplyLang)}
                    </span>
                  </div>
                </div>
              )}

              {customers.length > 0 && parsed?.intent !== 'add_customer' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {language === 'hi'
                      ? 'या मौजूदा ग्राहक चुनें:'
                      : 'Or pick an existing customer:'}
                  </label>
                  <select
                    value={selectedCustomerId}
                    onChange={(e) => {
                      const id = e.target.value;
                      if (!id) return;
                      const found = customers.find((c) => c.id === id);
                      if (found) handleSelectDisambiguatedCustomer(found);
                      setShowCustomerConfirmCard(false);
                    }}
                    className="w-full min-h-[42px] px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                  >
                    <option value="">
                      {language === 'hi' ? '-- मौजूदा ग्राहक चुनें --' : '-- Select existing customer --'}
                    </option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.id}
                        {c.phone ? ` · ${c.phone}` : ''})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Always-Visible Autofilled & Editable Customer Form Fields */}
              <div className="space-y-3 pt-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <label className="block text-xs font-medium text-slate-700">
                        {language === 'hi' ? 'ग्राहक का नाम *' : 'Customer Name *'}
                      </label>
                      {speechSupported && (
                        <button
                          type="button"
                          onClick={() => startConversation('followup_customer_name', false)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:text-blue-800"
                        >
                          <Mic className="w-3 h-3" />
                          <span>{language === 'hi' ? 'नाम बोलें' : 'Speak Name'}</span>
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      value={newCustName}
                      onFocus={() => stopTts()}
                      onChange={(e) => {
                        setNewCustName(e.target.value);
                        if (newCustError) setNewCustError(null);
                      }}
                      placeholder={
                        language === 'hi'
                          ? 'जैसे: दिलीप दहेल या Dilip Dahel'
                          : 'e.g. Dilip Dahel or रमेश कुमार'
                      }
                      className={`w-full min-h-[42px] px-3 py-2 text-sm rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 ${
                        newCustName.trim().length >= 2
                          ? 'bg-emerald-50/50 border border-emerald-400 text-slate-900 font-semibold'
                          : 'bg-slate-50 border border-slate-300 text-slate-900'
                      }`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {language === 'hi'
                        ? 'मोबाइल नंबर (वैकल्पिक)'
                        : 'Mobile Number (Optional)'}
                    </label>
                    <input
                      type="tel"
                      maxLength={10}
                      value={newCustPhone}
                      onFocus={() => stopTts()}
                      onChange={(e) => {
                        setNewCustPhone(e.target.value);
                        if (newCustError) setNewCustError(null);
                      }}
                      placeholder={language === 'hi' ? '10 अंकों का नंबर' : 'Optional 10-digit number'}
                      className={`w-full min-h-[42px] px-3 py-2 text-sm rounded-lg font-mono-num focus:outline-none focus:ring-2 focus:ring-blue-600 ${
                        newCustPhone.trim().length > 0
                          ? 'bg-emerald-50/50 border border-emerald-400 text-slate-900 font-semibold'
                          : 'bg-slate-50 border border-slate-300 text-slate-900'
                      }`}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {language === 'hi' ? 'पता / मोहल्ला (वैकल्पिक)' : 'Address / Mohalla (Optional)'}
                  </label>
                  <input
                    type="text"
                    value={newCustAddress}
                    onFocus={() => stopTts()}
                    onChange={(e) => setNewCustAddress(e.target.value)}
                    placeholder={
                      language === 'hi'
                        ? 'जैसे: मुख्य बाजार (बोलने पर अपने-आप भरेगा)'
                        : 'Optional address (autofilled when spoken)'
                    }
                    className={`w-full min-h-[42px] px-3 py-2 text-sm rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 ${
                      newCustAddress.trim().length > 0
                        ? 'bg-emerald-50/50 border border-emerald-400 text-slate-900 font-medium'
                        : 'bg-slate-50 border border-slate-300 text-slate-900'
                    }`}
                  />
                </div>

                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newCustConsent}
                      onChange={(e) => setNewCustConsent(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300"
                    />
                    <span>
                      {language === 'hi'
                        ? 'ग्राहक WhatsApp/SMS बिल सूचना के लिए सहमत है'
                        : 'Customer consents to WhatsApp/SMS bill & payment alerts'}
                    </span>
                  </label>
                  <select
                    value={newCustNotifChannel}
                    onChange={(e) =>
                      setNewCustNotifChannel(e.target.value as 'whatsapp' | 'sms' | 'both')
                    }
                    className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-medium"
                  >
                    <option value="whatsapp">WhatsApp</option>
                    <option value="sms">SMS</option>
                    <option value="both">{language === 'hi' ? 'दोनों' : 'Both'}</option>
                  </select>
                </div>
              </div>

              {parsed?.intent === 'add_customer' && confirmLineItems.length > 0 && (
                <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-900">
                  <span className="font-semibold">
                    {language === 'hi' ? 'पहचाने गए सामान: ' : 'Detected Items: '}
                  </span>
                  {confirmLineItems.map((li) => `${li.quantity} ${li.unit} ${li.productName}`).join(', ')}
                  {' · '}
                  {language === 'hi'
                    ? 'पहले ग्राहक सेव करें, फिर सामान व राशि की पुष्टि करें।'
                    : 'Confirm customer first, then review amount & save transaction.'}
                </div>
              )}

              {/* Explicit Voice Confirmation Prompt */}
              {newCustName.trim().length >= 2 && (
                <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-blue-950">
                    <ShieldCheck className="w-4 h-4 text-blue-700 shrink-0" />
                    <span>{confirmationQuestionText}</span>
                  </div>
                  {speechSupported && (
                    <button
                      type="button"
                      onClick={() => startConversation('confirm_decision', false)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold whitespace-nowrap shrink-0"
                    >
                      <Mic className="w-3.5 h-3.5" />
                      <span>
                        {language === 'hi' ? 'हाँ या नहीं बोलें' : 'Speak Yes / No'}
                      </span>
                    </button>
                  )}
                </div>
              )}

              {newCustError && newCustName.trim().length >= 2 && (
                <p className="text-xs font-medium text-red-600">{newCustError}</p>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleConfirmationDecision(language === 'hi' ? 'nahi' : 'no')}
                  className="px-4 py-2.5 min-h-[44px] text-xs sm:text-sm font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
                >
                  {language === 'hi' ? 'रद्द करें (नहीं)' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 min-h-[44px] text-xs sm:text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg inline-flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {language === 'hi' ? 'पुष्टि करें और सेव करें' : 'Confirm & Save'}
                  </span>
                </button>
              </div>
            </form>
          )}

          {/* Mandatory Strict Confirmation Card for Transactions & Expenses */}
          {parsed &&
            disambiguateCustomers.length <= 1 &&
            !showCustomerConfirmCard &&
            (parsed.intent === 'add_udhaar' ||
              parsed.intent === 'record_payment' ||
              parsed.intent === 'cash_sale' ||
              parsed.intent === 'add_expense') && (
              <div className="p-4 sm:p-5 rounded-xl bg-white border-2 border-blue-600 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-blue-700">
                      {language === 'hi'
                        ? 'कड़ी पुष्टि स्क्रीन — सेव करने से पहले पूरा सारांश जांचें'
                        : 'Strict Confirmation Card · Review Complete Summary Before Saving'}
                    </div>
                    <h3 className="font-display font-bold text-base text-slate-900 mt-0.5">
                      {parsed.intent === 'add_expense'
                        ? language === 'hi'
                          ? 'दुकान खर्च की पुष्टि करें'
                          : 'Confirm Shop Expense'
                        : language === 'hi'
                          ? 'लेन-देन और स्टॉक सारांश की पुष्टि करें'
                          : 'Confirm Transaction & Stock Impact'}
                    </h3>
                  </div>
                  {ttsSupported && voiceReplyMode !== 'text_only' && (
                    <button
                      type="button"
                      onClick={() => {
                        const textToSpeak =
                          parsed.intent === 'add_expense'
                            ? confirmAmount
                              ? buildExpenseConfirmationSummary(
                                  confirmNote || (language === 'hi' ? 'दुकान खर्च' : 'Shop Expense'),
                                  Number(confirmAmount),
                                  detectedReplyLang
                                )
                              : ''
                            : confirmAmount && selectedCustomerObj && currentStats
                              ? buildTransactionConfirmationSummary(
                                  confirmType,
                                  selectedCustomerObj.name,
                                  Number(confirmAmount),
                                  confirmLineItems,
                                  confirmNote,
                                  currentStats.balanceDue,
                                  projectedBalance,
                                  detectedReplyLang
                                )
                              : parsed.followUpQuestion || '';
                        if (textToSpeak) speakStrictly(textToSpeak, detectedReplyLang);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-blue-50 border border-blue-200 text-blue-700 text-xs font-semibold hover:bg-blue-100 shrink-0 whitespace-nowrap"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>{language === 'hi' ? 'सुनें' : 'Replay'}</span>
                    </button>
                  )}
                </div>

                {/* Follow-up Question when Amount is Missing */}
                {!confirmAmount && (
                  <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 font-medium flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <span>
                        {parsed.followUpQuestion ||
                          (language === 'hi'
                            ? 'राशि स्पष्ट नहीं हुई। कृपया राशि बोलें या नीचे दर्ज करें।'
                            : 'Amount was not clear in speech. Speak or enter the exact ₹ amount below (never guessed).')}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {ttsSupported && voiceReplyMode !== 'text_only' && (
                        <button
                          type="button"
                          onClick={() =>
                            speakStrictly(
                              parsed.followUpQuestion ||
                                (language === 'hi'
                                  ? 'कृपया सही राशि बोलें या दर्ज करें।'
                                  : 'Amount was not clear. Please speak or enter the exact amount.'),
                              detectedReplyLang
                            )
                          }
                          className="inline-flex items-center justify-center px-2.5 py-2 min-h-[40px] rounded-lg bg-white border border-amber-300 text-amber-800 hover:bg-amber-100"
                          aria-label="Replay question aloud"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {speechSupported && (
                        <button
                          type="button"
                          onClick={() => startConversation('followup_amount', false)}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold whitespace-nowrap"
                        >
                          <Mic className="w-3.5 h-3.5" />
                          <span>{language === 'hi' ? 'बोलकर राशि बताएं' : 'Speak Amount'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Complete Summary Card Preview (Displayed clearly before saving) */}
                {!isEditingDetails && Number(confirmAmount) > 0 && (
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                    {parsed.intent !== 'add_expense' && selectedCustomerObj && currentStats ? (
                      <>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500">
                            {language === 'hi' ? 'ग्राहक:' : 'Customer:'}
                          </span>
                          <span className="font-bold text-slate-900 text-sm">
                            {selectedCustomerObj.name} ({selectedCustomerObj.id})
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500">
                            {language === 'hi' ? 'लेन-देन प्रकार:' : 'Transaction Type:'}
                          </span>
                          <span className="font-semibold text-slate-900">
                            {confirmType === 'udhaar'
                              ? language === 'hi'
                                ? 'उधार (क्रेडिट बिक्री)'
                                : 'Udhaar (Credit Sale)'
                              : confirmType === 'payment'
                                ? language === 'hi'
                                  ? 'भुगतान जमा'
                                  : 'Payment Received'
                                : language === 'hi'
                                  ? 'नकद बिक्री'
                                  : 'Cash Sale'}
                          </span>
                        </div>
                        {confirmLineItems.length > 0 ? (
                          <div className="pt-1 border-t border-slate-200 space-y-1">
                            <div className="text-slate-500 font-medium">
                              {language === 'hi' ? 'सामान विवरण:' : 'Items & Stock Impact:'}
                            </div>
                            {confirmLineItems.map((li) => (
                              <div
                                key={li.id}
                                className="flex items-center justify-between gap-2 text-slate-800"
                              >
                                <span>
                                  • {li.quantity} {li.unit} {li.productName}
                                </span>
                                <span className="text-slate-500">
                                  {li.matchedInventoryName
                                    ? language === 'hi'
                                      ? `स्टॉक: ${li.matchedInventoryName}`
                                      : `Stock: ${li.matchedInventoryName}`
                                    : ''}
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : confirmNote ? (
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-500">
                              {language === 'hi' ? 'विवरण:' : 'Note / Items:'}
                            </span>
                            <span className="font-medium text-slate-800">{confirmNote}</span>
                          </div>
                        ) : null}
                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200">
                          <span className="text-slate-600 font-semibold">
                            {language === 'hi' ? 'कुल राशि:' : 'Total Amount:'}
                          </span>
                          <span className="font-mono-num font-bold text-base text-slate-900">
                            {formatINR(numericAmount)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-slate-600">
                          <span>
                            {language === 'hi' ? 'पिछला → नया बकाया:' : 'Previous → Updated Due:'}
                          </span>
                          <span className="font-mono-num font-bold text-blue-700">
                            {formatINR(currentStats.balanceDue)} → {formatINR(projectedBalance)}
                          </span>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500">
                            {language === 'hi' ? 'खर्च शीर्षक:' : 'Expense Title:'}
                          </span>
                          <span className="font-bold text-slate-900">{confirmNote}</span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500">
                            {language === 'hi' ? 'खर्च राशि:' : 'Expense Amount:'}
                          </span>
                          <span className="font-mono-num font-bold text-base text-amber-700">
                            {formatINR(numericAmount)}
                          </span>
                        </div>
                      </>
                    )}
                  </div>
                )}

                {/* Editable Fields (Shown when Edit Details clicked OR when required amount/customer missing) */}
                {(isEditingDetails || !confirmAmount || (parsed.intent !== 'add_expense' && !selectedCustomerId)) && (
                  <>
                    {parsed.intent !== 'add_expense' ? (
                      <>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-xs font-medium text-slate-600 mb-1">
                              {language === 'hi' ? 'लेन-देन प्रकार' : 'Transaction Type'}
                            </label>
                            <select
                              value={confirmType}
                              onChange={(e) =>
                                setConfirmType(e.target.value as ShopTransactionType)
                              }
                              className="w-full min-h-[42px] px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg font-medium"
                            >
                              <option value="udhaar">
                                {language === 'hi' ? 'उधार (क्रेडिट बिक्री)' : 'Udhaar (Credit Sale)'}
                              </option>
                              <option value="payment">
                                {language === 'hi' ? 'भुगतान जमा' : 'Payment Received (Jama)'}
                              </option>
                              <option value="cash_sale">
                                {language === 'hi' ? 'नकद बिक्री' : 'Cash Sale'}
                              </option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-xs font-medium text-slate-600 mb-1">
                              {language === 'hi' ? 'ग्राहक' : 'Customer'}
                            </label>
                            <select
                              value={selectedCustomerId}
                              onChange={(e) => setSelectedCustomerId(e.target.value)}
                              className="w-full min-h-[42px] px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg font-medium"
                            >
                              <option value="">
                                {language === 'hi' ? '-- ग्राहक चुनें --' : '-- Select Customer --'}
                              </option>
                              {customers.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name} ({c.id})
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-xs font-medium text-slate-600 mb-1">
                              {language === 'hi' ? 'कुल राशि (₹) *' : 'Total Amount (₹) *'}
                            </label>
                            <input
                              type="number"
                              min={1}
                              value={confirmAmount}
                              onChange={(e) => setConfirmAmount(e.target.value)}
                              placeholder={language === 'hi' ? '₹ राशि लिखें' : 'Enter ₹ amount'}
                              className="w-full min-h-[42px] px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg font-mono-num font-bold text-slate-900"
                            />
                          </div>
                        </div>

                        {/* Zero-Typing Quick ₹ Amount Controls + Saved Catalog Total */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          {[50, 100, 200, 500].map((inc) => (
                            <button
                              key={inc}
                              type="button"
                              onClick={() =>
                                setConfirmAmount((prev) => String((Number(prev) || 0) + inc))
                              }
                              className="px-2.5 py-1.5 min-h-[38px] rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-mono-num font-semibold"
                            >
                              +₹{inc}
                            </button>
                          ))}
                          {confirmType !== 'payment' &&
                            confirmLineItems.some((li) => li.productId) &&
                            (() => {
                              const catalogTotal = Math.round(
                                confirmLineItems.reduce((sum, li) => {
                                  const p = products.find((prod) => prod.id === li.productId);
                                  if (!p) return sum;
                                  const qtyUsed = li.deductQty ?? li.quantity;
                                  return sum + p.sellingPrice * qtyUsed;
                                }, 0)
                              );
                              return catalogTotal > 0 ? (
                                <button
                                  type="button"
                                  onClick={() => setConfirmAmount(String(catalogTotal))}
                                  className="px-3 py-1.5 min-h-[38px] rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-800 text-xs font-semibold font-mono-num"
                                >
                                  {language === 'hi'
                                    ? `लिस्ट मूल्य लगाएं (${formatINR(catalogTotal)})`
                                    : `Use Saved Item Prices (${formatINR(catalogTotal)})`}
                                </button>
                              ) : null;
                            })()}
                          {confirmAmount && (
                            <button
                              type="button"
                              onClick={() => setConfirmAmount('')}
                              className="px-2.5 py-1.5 min-h-[38px] rounded-lg text-slate-500 hover:bg-slate-100 text-xs font-medium"
                            >
                              {language === 'hi' ? 'साफ़ करें' : 'Clear'}
                            </button>
                          )}
                        </div>

                        {/* Extracted Multi-Product Line Items & Tap-Only Inventory Controls */}
                        {confirmType !== 'payment' && (
                          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-700">
                              <span className="inline-flex items-center gap-1.5">
                                <Package className="w-4 h-4 text-blue-600" />
                                <span>
                                  {language === 'hi'
                                    ? `सामान (${confirmLineItems.length}) और स्टॉक लिंक`
                                    : `Line Items (${confirmLineItems.length}) & Inventory Link`}
                                </span>
                              </span>
                              <select
                                value=""
                                onChange={(e) => {
                                  if (e.target.value) handleAddInventoryLineItem(e.target.value);
                                }}
                                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg font-medium text-blue-700"
                              >
                                <option value="">
                                  {language === 'hi' ? '+ सामान जोड़ें' : '+ Add Item'}
                                </option>
                                {products.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.name} · {formatINR(p.sellingPrice)} ({p.stock} {p.unit})
                                  </option>
                                ))}
                              </select>
                            </div>

                            {confirmLineItems.length > 0 && (
                              <div className="space-y-2">
                                {confirmLineItems.map((li) => {
                                  const linkedProd = products.find((p) => p.id === li.productId);
                                  const afterStock = linkedProd
                                    ? Math.max(
                                        0,
                                        Number(
                                          (linkedProd.stock - (li.deductQty ?? li.quantity)).toFixed(
                                            2
                                          )
                                        )
                                      )
                                    : null;
                                  return (
                                    <div
                                      key={li.id}
                                      className="bg-white border border-slate-200 rounded-lg p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                                    >
                                      <div>
                                        <div className="font-semibold text-slate-900">
                                          {li.quantity} {li.unit} · {li.productName}
                                        </div>
                                        <div className="text-[11px] text-slate-500 mt-0.5">
                                          {linkedProd
                                            ? `${language === 'hi' ? 'स्टॉक:' : 'Inventory:'} ${linkedProd.name} (${linkedProd.stock} ${linkedProd.unit} → ${afterStock} ${linkedProd.unit})`
                                            : language === 'hi'
                                              ? 'स्टॉक से लिंक नहीं'
                                              : 'Not linked to inventory'}
                                        </div>
                                      </div>
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() => handleAdjustLineItemQty(li.id, -1)}
                                          className="w-8 h-8 rounded border border-slate-200 flex items-center justify-center hover:bg-slate-100"
                                          aria-label="Decrease quantity"
                                        >
                                          <Minus className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleAdjustLineItemQty(li.id, 1)}
                                          className="w-8 h-8 rounded border border-slate-200 flex items-center justify-center hover:bg-slate-100"
                                          aria-label="Increase quantity"
                                        >
                                          <Plus className="w-3.5 h-3.5" />
                                        </button>
                                        <select
                                          value={li.productId || ''}
                                          onChange={(e) =>
                                            handleLinkLineItemProduct(li.id, e.target.value)
                                          }
                                          className="px-2 py-1.5 text-[11px] bg-slate-50 border border-slate-200 rounded"
                                        >
                                          <option value="">
                                            {language === 'hi'
                                              ? '-- स्टॉक लिंक नहीं --'
                                              : '-- No Inventory Link --'}
                                          </option>
                                          {products.map((p) => (
                                            <option key={p.id} value={p.id}>
                                              {p.name} ({p.stock} {p.unit})
                                            </option>
                                          ))}
                                        </select>
                                        <button
                                          type="button"
                                          onClick={() => handleRemoveLineItem(li.id)}
                                          className="p-1.5 text-slate-400 hover:text-red-600"
                                          aria-label="Remove item"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Payment Specific Bill vs General Outstanding Balance */}
                        {confirmType === 'payment' && selectedCustomerObj && (
                          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5">
                            <div className="text-xs font-semibold text-slate-700">
                              {language === 'hi'
                                ? 'यह भुगतान किस हिसाब के लिए है?'
                                : 'Payment Allocation: General Balance or Specific Bill?'}
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <button
                                type="button"
                                onClick={() => setPaymentScope('general')}
                                className={`px-3 py-2 rounded-lg text-xs font-semibold border text-left ${
                                  paymentScope === 'general'
                                    ? 'bg-blue-600 text-white border-blue-600'
                                    : 'bg-white text-slate-700 border-slate-200'
                                }`}
                              >
                                {language === 'hi' ? 'कुल बकाया हिसाब में' : 'General Outstanding Balance'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setPaymentScope('specific_bill');
                                  if (!settledBillId && customerUdhaarBills[0]) {
                                    setSettledBillId(customerUdhaarBills[0].id);
                                  }
                                }}
                                disabled={customerUdhaarBills.length === 0}
                                className={`px-3 py-2 rounded-lg text-xs font-semibold border text-left disabled:opacity-50 ${
                                  paymentScope === 'specific_bill'
                                    ? 'bg-blue-600 text-white border-blue-600'
                                    : 'bg-white text-slate-700 border-slate-200'
                                }`}
                              >
                                {language === 'hi'
                                  ? `किसी विशेष बिल के लिए (${customerUdhaarBills.length})`
                                  : `Against Specific Udhaar Bill (${customerUdhaarBills.length})`}
                              </button>
                            </div>

                            {paymentScope === 'specific_bill' && customerUdhaarBills.length > 0 && (
                              <select
                                value={settledBillId}
                                onChange={(e) => setSettledBillId(e.target.value)}
                                className="w-full min-h-[40px] px-3 text-xs bg-white border border-slate-300 rounded-lg"
                              >
                                {customerUdhaarBills.map((bill) => (
                                  <option key={bill.id} value={bill.id}>
                                    {new Date(bill.createdAt).toLocaleDateString('en-IN')} ·{' '}
                                    {formatINR(bill.amount)} · {bill.note}
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>
                        )}

                        <div>
                          <label className="block text-xs font-medium text-slate-600 mb-1">
                            {language === 'hi' ? 'लेन-देन विवरण / नोट' : 'Transaction Note'}
                          </label>
                          <input
                            type="text"
                            value={confirmNote}
                            onChange={(e) => setConfirmNote(e.target.value)}
                            className="w-full min-h-[42px] px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                          />
                        </div>
                      </>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-slate-600 mb-1">
                            {language === 'hi' ? 'खर्च शीर्षक' : 'Expense Title'}
                          </label>
                          <input
                            type="text"
                            value={confirmNote}
                            onChange={(e) => setConfirmNote(e.target.value)}
                            className="w-full min-h-[42px] px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-600 mb-1">
                            {language === 'hi' ? 'राशि (₹) *' : 'Amount (₹) *'}
                          </label>
                          <input
                            type="number"
                            min={1}
                            value={confirmAmount}
                            onChange={(e) => setConfirmAmount(e.target.value)}
                            placeholder={language === 'hi' ? '₹ राशि' : 'Enter ₹ amount'}
                            className="w-full min-h-[42px] px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg font-mono-num font-bold"
                          />
                        </div>
                      </div>
                    )}
                  </>
                )}

                {/* Overpayment Safety Guard (Always visible if payment > balanceDue) */}
                {isOverpayment && currentStats && (
                  <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 space-y-2">
                    <div className="flex items-start gap-2 text-xs text-amber-950 font-semibold">
                      <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <span>
                        {language === 'hi'
                          ? `भुगतान (${formatINR(numericAmount)}) ${selectedCustomerObj?.name} के कुल बकाया (${formatINR(currentStats.balanceDue)}) से अधिक है!`
                          : `Payment (${formatINR(numericAmount)}) exceeds ${selectedCustomerObj?.name}'s outstanding balance (${formatINR(currentStats.balanceDue)})!`}
                      </span>
                    </div>
                    <label className="flex items-center gap-2 text-xs text-amber-900 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={overpayConfirmed}
                        onChange={(e) => setOverpayConfirmed(e.target.checked)}
                        className="w-4 h-4 rounded border-amber-400"
                      />
                      <span>
                        {language === 'hi'
                          ? 'मैं बकाया से अधिक भुगतान दर्ज करने की पुष्टि करता हूँ।'
                          : 'I explicitly confirm recording a payment larger than the outstanding balance.'}
                      </span>
                    </label>
                  </div>
                )}

                {/* Explicit Confirmation Question Banner */}
                {Number(confirmAmount) > 0 &&
                  (parsed.intent === 'add_expense' || Boolean(selectedCustomerObj)) && (
                    <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2 text-xs font-bold text-blue-950">
                        <ShieldCheck className="w-4 h-4 text-blue-700 shrink-0" />
                        <span>{confirmationQuestionText}</span>
                      </div>
                      {speechSupported && (
                        <button
                          type="button"
                          onClick={() => startConversation('confirm_decision', false)}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold whitespace-nowrap shrink-0"
                        >
                          <Mic className="w-3.5 h-3.5" />
                          <span>
                            {language === 'hi' ? 'हाँ या नहीं बोलें' : 'Speak Yes / No'}
                          </span>
                        </button>
                      )}
                    </div>
                  )}

                {/* Action Buttons: Edit Details, Cancel, Confirm & Save */}
                <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      const nextEditing = !isEditingDetails;
                      setIsEditingDetails(nextEditing);
                      if (nextEditing) {
                        stopTts();
                      } else if (Number(confirmAmount) > 0) {
                        if (parsed.intent === 'add_expense') {
                          triggerConfirmVoicePrompt(
                            buildExpenseConfirmationSummary(
                              confirmNote || (language === 'hi' ? 'दुकान खर्च' : 'Shop Expense'),
                              Number(confirmAmount),
                              detectedReplyLang
                            ),
                            detectedReplyLang
                          );
                        } else if (selectedCustomerObj && currentStats) {
                          triggerConfirmVoicePrompt(
                            buildTransactionConfirmationSummary(
                              confirmType,
                              selectedCustomerObj.name,
                              Number(confirmAmount),
                              confirmLineItems,
                              confirmNote,
                              currentStats.balanceDue,
                              projectedBalance,
                              detectedReplyLang
                            ),
                            detectedReplyLang
                          );
                        }
                      }
                    }}
                    className="px-3.5 py-2.5 min-h-[44px] text-xs sm:text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Edit3 className="w-4 h-4" />
                    <span>
                      {isEditingDetails
                        ? language === 'hi'
                          ? 'सारांश जांचें'
                          : 'Review Summary'
                        : language === 'hi'
                          ? 'विवरण बदलें'
                          : 'Edit Details'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleConfirmationDecision(language === 'hi' ? 'nahi' : 'no')}
                    className="px-4 py-2.5 min-h-[44px] text-xs sm:text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                  >
                    {language === 'hi' ? 'रद्द करें (नहीं)' : 'Cancel'}
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmSaveTransaction}
                    disabled={isOverpayment && !overpayConfirmed}
                    className="px-5 py-2.5 min-h-[44px] text-xs sm:text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-lg inline-flex items-center gap-2 transition-colors"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {language === 'hi' ? 'पुष्टि करें और सेव करें' : 'Confirm & Save'}
                    </span>
                  </button>
                </div>
              </div>
            )}
        </div>
      </div>
    </div>
  );
};
