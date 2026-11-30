import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Mic,
  X,
  Volume2,
  Pause,
  Play,
  Square,
  ArrowLeftRight,
  Edit3,
  Check,
  Send,
  AlertCircle,
  Package,
  ShieldCheck,
  Languages,
  Loader2,
  Sparkles,
  WifiOff,
  CheckCircle2,
} from 'lucide-react';
import { Language, Product } from '../types';
import { formatINR } from '../utils/storage';
import {
  CustomerLanguageSelection,
  SUPPORTED_TRANSLATOR_LANGUAGES,
  TranslatorBackendStatus,
  TranslatorLanguageId,
  fetchTranslatorStatus,
  formatInventoryFactInLanguage,
  getTranslatorLangMeta,
  translateUtteranceWithOptionalApi,
} from '../utils/liveTranslator';
import { isSpeechRecognitionSupported, isSpeechSynthesisSupported } from '../utils/voiceNlp';
import {
  TtsState,
  getAvailableTtsVoiceForLang,
  getTtsState,
  pauseTts,
  resumeTts,
  speakTextInLanguage,
  stopTts,
  subscribeTtsState,
} from '../utils/tts';
import {
  SILENCE_FINALIZE_MS,
  VoiceResultDeduplicator,
  getRecognitionRestartDelayMs,
  isAndroidBrowser,
  shouldUseContinuousRecognition,
} from '../utils/voiceConversation';

type TranslatorSpeaker = 'customer' | 'shopkeeper';
type TranslatorSessionState = 'idle' | 'listening' | 'translating' | 'speaking' | 'paused';

interface TranslatorTurn {
  id: string;
  speaker: TranslatorSpeaker;
  originalText: string;
  translatedText: string;
  sourceLang: TranslatorLanguageId;
  targetLang: TranslatorLanguageId;
  engine: 'external_ai' | 'offline_dictionary';
  usedFallbackNotice?: string;
  matchedInventory: Product[];
  unmatchedProductTerm?: string;
  inventoryAnswerText?: string;
  hasTransactionCue: boolean;
  isEdited?: boolean;
  createdAt: string;
}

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

interface LiveTranslatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  shopLanguage: Language;
  products: Product[];
  onPrepareTransactionForConfirmation: (commandText: string) => void;
}

export const LiveTranslatorModal: React.FC<LiveTranslatorModalProps> = ({
  isOpen,
  onClose,
  shopLanguage,
  products,
  onPrepareTransactionForConfirmation,
}) => {
  const [customerLangSelection, setCustomerLangSelection] =
    useState<CustomerLanguageSelection>('auto');
  const [detectedCustomerLang, setDetectedCustomerLang] =
    useState<TranslatorLanguageId>('gu');
  const [shopkeeperLang, setShopkeeperLang] = useState<TranslatorLanguageId>(
    shopLanguage === 'hi' ? 'hi' : 'en'
  );
  const [activeSpeaker, setActiveSpeaker] = useState<TranslatorSpeaker>('customer');
  const [sessionActive, setSessionActive] = useState(false);
  const [sessionState, setSessionState] = useState<TranslatorSessionState>('idle');
  const [autoSpeakTranslations, setAutoSpeakTranslations] = useState(true);

  const [liveTranscript, setLiveTranscript] = useState('');
  const [manualInput, setManualInput] = useState('');
  const [turns, setTurns] = useState<TranslatorTurn[]>([]);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [ttsNotice, setTtsNotice] = useState<string | null>(null);
  const [backendStatus, setBackendStatus] = useState<TranslatorBackendStatus>({
    externalAiConfigured: false,
    providerLabel: 'Built-in Offline Shopkeeper Translator',
    freeOfflineEngineReady: true,
  });

  // Inline correction state
  const [editingTurnId, setEditingTurnId] = useState<string | null>(null);
  const [editingDraftText, setEditingDraftText] = useState('');

  const [ttsState, setTtsState] = useState<TtsState>(() => getTtsState());

  const speechSupported = isSpeechRecognitionSupported();
  const ttsSupported = isSpeechSynthesisSupported();

  // Refs for clean async SpeechRecognition / TTS callbacks
  const isOpenRef = useRef(isOpen);
  isOpenRef.current = isOpen;
  const sessionActiveRef = useRef(false);
  const pausedRef = useRef(false);
  const sessionStateRef = useRef<TranslatorSessionState>('idle');
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const recognitionSessionRef = useRef(0);
  const intentionalStopRef = useRef(false);
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const restartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const interimBufferRef = useRef('');
  const dedupRef = useRef(new VoiceResultDeduplicator());
  const turnsEndRef = useRef<HTMLDivElement | null>(null);

  const latestRef = useRef({
    customerLangSelection,
    detectedCustomerLang,
    shopkeeperLang,
    activeSpeaker,
    autoSpeakTranslations,
    products,
    shopLanguage,
  });
  latestRef.current = {
    customerLangSelection,
    detectedCustomerLang,
    shopkeeperLang,
    activeSpeaker,
    autoSpeakTranslations,
    products,
    shopLanguage,
  };

  const effectiveCustomerLang: TranslatorLanguageId =
    customerLangSelection === 'auto' ? detectedCustomerLang : customerLangSelection;

  const customerVoiceAvailability = useMemo(
    () => getAvailableTtsVoiceForLang(getTranslatorLangMeta(effectiveCustomerLang).bcp47),
    [effectiveCustomerLang, ttsState.voicesCount]
  );

  const shopVoiceAvailability = useMemo(
    () => getAvailableTtsVoiceForLang(getTranslatorLangMeta(shopkeeperLang).bcp47),
    [shopkeeperLang, ttsState.voicesCount]
  );

  useEffect(() => {
    setShopkeeperLang(shopLanguage === 'hi' ? 'hi' : 'en');
  }, [shopLanguage]);

  useEffect(() => {
    return subscribeTtsState(setTtsState);
  }, []);

  useEffect(() => {
    if (isOpen) {
      void fetchTranslatorStatus().then(setBackendStatus);
    }
  }, [isOpen]);

  useEffect(() => {
    if (turns.length > 0) {
      turnsEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [turns.length]);

  const setTranslatorState = (next: TranslatorSessionState) => {
    sessionStateRef.current = next;
    setSessionState(next);
  };

  const clearTimers = () => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (resumeTimerRef.current) {
      clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
  };

  const abortRecognition = () => {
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
    if (!isOpen) {
      clearTimers();
      abortRecognition();
      stopTts();
      sessionActiveRef.current = false;
      pausedRef.current = false;
      setSessionActive(false);
      setTranslatorState('idle');
      setLiveTranscript('');
      dedupRef.current.resetAll();
    }
  }, [isOpen]);

  useEffect(() => {
    return () => {
      clearTimers();
      abortRecognition();
      stopTts();
    };
  }, []);

  if (!isOpen) return null;

  const getRecognitionBcp47 = (): string => {
    const live = latestRef.current;
    if (live.activeSpeaker === 'shopkeeper') {
      return getTranslatorLangMeta(live.shopkeeperLang).bcp47;
    }
    if (live.customerLangSelection === 'auto') {
      // When auto-detecting on device, use currently selected/detected customer locale or hi-IN multi-Indian ASR
      return getTranslatorLangMeta(live.detectedCustomerLang || 'hi').bcp47;
    }
    return getTranslatorLangMeta(live.customerLangSelection).bcp47;
  };

  const resumeListeningAfterOutput = () => {
    if (!isOpenRef.current) return;
    if (!sessionActiveRef.current) {
      setTranslatorState('idle');
      return;
    }
    if (pausedRef.current) {
      setTranslatorState('paused');
      return;
    }
    if (!speechSupported) {
      setTranslatorState('idle');
      return;
    }
    dedupRef.current.advanceTurn();
    const delay = getRecognitionRestartDelayMs();
    if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
    restartTimerRef.current = setTimeout(() => {
      if (!isOpenRef.current || !sessionActiveRef.current || pausedRef.current) return;
      startSpeechCapture(true);
    }, delay);
  };

  const speakTranslatedTurn = (
    textToSpeak: string,
    targetLangId: TranslatorLanguageId,
    continueListeningAfter: boolean
  ) => {
    const targetMeta = getTranslatorLangMeta(targetLangId);
    setTtsNotice(null);

    if (!ttsSupported) {
      if (continueListeningAfter) resumeListeningAfterOutput();
      return;
    }

    clearTimers();
    abortRecognition();
    setLiveTranscript('');

    const settled = () => {
      if (continueListeningAfter) {
        resumeListeningAfterOutput();
      } else {
        setTranslatorState(pausedRef.current ? 'paused' : 'idle');
      }
    };

    const started = speakTextInLanguage(textToSpeak, targetMeta.bcp47, {
      onEnd: settled,
      onError: () => {
        setTtsNotice(
          latestRef.current.shopLanguage === 'hi'
            ? `${targetMeta.englishName} (${targetMeta.nativeName}) के लिए इस डिवाइस पर वॉइस पैक उपलब्ध नहीं है — अनुवादित टेक्स्ट स्क्रीन पर पढ़ें।`
            : `Native TTS voice for ${targetMeta.englishName} is unavailable on this browser — read the translated text on screen.`
        );
        settled();
      },
      onUnavailableVoice: () => {
        setTtsNotice(
          latestRef.current.shopLanguage === 'hi'
            ? `ध्यान दें: आपके ब्राउज़र में ${targetMeta.englishName} का अलग वॉइस पैक इंस्टॉल नहीं है, सिस्टम डिफ़ॉल्ट आवाज़ आज़माई जा रही है।`
            : `Note: Dedicated ${targetMeta.englishName} TTS voice is not installed on this device; using system fallback voice.`
        );
      },
    });

    if (started) {
      setTranslatorState('speaking');
    } else if (continueListeningAfter) {
      resumeTimerRef.current = setTimeout(resumeListeningAfterOutput, 220);
    } else {
      setTranslatorState(pausedRef.current ? 'paused' : 'idle');
    }
  };

  const processUtterance = async (
    rawText: string,
    speakerOverride?: TranslatorSpeaker
  ) => {
    const clean = rawText.trim();
    if (!clean) return;

    const live = latestRef.current;
    const speaker = speakerOverride || live.activeSpeaker;

    clearTimers();
    abortRecognition();
    setStatusError(null);
    setLiveTranscript('');
    setTranslatorState('translating');

    const sourceSelection: CustomerLanguageSelection =
      speaker === 'customer' ? live.customerLangSelection : live.shopkeeperLang;
    const targetLangId: TranslatorLanguageId =
      speaker === 'customer'
        ? live.shopkeeperLang
        : live.customerLangSelection === 'auto'
          ? live.detectedCustomerLang
          : live.customerLangSelection;

    const result = await translateUtteranceWithOptionalApi({
      text: clean,
      sourceLang: sourceSelection,
      targetLang: targetLangId,
      savedProducts: live.products,
    });

    if (speaker === 'customer' && live.customerLangSelection === 'auto') {
      setDetectedCustomerLang(result.detectedSourceLang);
      latestRef.current.detectedCustomerLang = result.detectedSourceLang;
    }

    const newTurn: TranslatorTurn = {
      id: `TRN-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      speaker,
      originalText: clean,
      translatedText: result.translatedText,
      sourceLang: result.detectedSourceLang,
      targetLang: targetLangId,
      engine: result.engine,
      usedFallbackNotice: result.usedFallbackNotice,
      matchedInventory: result.matchedInventory,
      unmatchedProductTerm: result.unmatchedProductTerm,
      inventoryAnswerText: result.inventoryAnswerText,
      hasTransactionCue: result.hasTransactionCue,
      createdAt: new Date().toISOString(),
    };

    setTurns((prev) => [...prev, newTurn]);

    if (live.autoSpeakTranslations) {
      speakTranslatedTurn(
        result.translatedText,
        targetLangId,
        sessionActiveRef.current && !pausedRef.current
      );
    } else if (sessionActiveRef.current && !pausedRef.current) {
      resumeListeningAfterOutput();
    } else {
      setTranslatorState(pausedRef.current ? 'paused' : 'idle');
    }
  };

  const startSpeechCapture = (silentOnBlocked = false) => {
    clearTimers();
    abortRecognition();
    stopTts();
    setStatusError(null);
    interimBufferRef.current = '';

    const uiHi = latestRef.current.shopLanguage === 'hi';

    if (!speechSupported) {
      sessionActiveRef.current = false;
      pausedRef.current = false;
      setSessionActive(false);
      setTranslatorState('idle');
      if (!silentOnBlocked) {
        setStatusError(
          uiHi
            ? 'इस ब्राउज़र में लाइव वॉइस पहचान (SpeechRecognition) उपलब्ध नहीं है। कृपया नीचे टेक्स्ट बॉक्स से संवाद करें।'
            : 'Browser Speech Recognition is not supported here. You can still use live two-way typed translation below.'
        );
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

      const bcp47 = getRecognitionBcp47();
      recognition.lang = bcp47;
      recognition.continuous = shouldUseContinuousRecognition();
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onresult = (event) => {
        if (mySession !== recognitionSessionRef.current) return;
        if (!isOpenRef.current || pausedRef.current) return;

        let interim = '';
        let finalText = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          const text = res[0]?.transcript || '';
          if (res.isFinal) {
            if (!dedupRef.current.hasProcessedIndex(dedupInstanceId, i)) {
              dedupRef.current.markIndexProcessed(dedupInstanceId, i);
              finalText += (finalText ? ' ' : '') + text;
            }
          } else {
            interim += (interim ? ' ' : '') + text;
          }
        }

        if (interim.trim()) {
          const cleanInterim = interim.trim();
          interimBufferRef.current = cleanInterim;
          setLiveTranscript(cleanInterim);

          if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
          silenceTimerRef.current = setTimeout(() => {
            if (mySession !== recognitionSessionRef.current) return;
            const buffered = interimBufferRef.current.trim();
            if (buffered && dedupRef.current.tryClaimTranscript(buffered)) {
              interimBufferRef.current = '';
              void processUtterance(buffered);
            }
          }, SILENCE_FINALIZE_MS);
        }

        if (finalText.trim()) {
          if (silenceTimerRef.current) {
            clearTimeout(silenceTimerRef.current);
            silenceTimerRef.current = null;
          }
          const cleanFinal = finalText.trim();
          if (dedupRef.current.tryClaimTranscript(cleanFinal)) {
            interimBufferRef.current = '';
            void processUtterance(cleanFinal);
          }
        }
      };

      recognition.onerror = (event) => {
        if (mySession !== recognitionSessionRef.current) return;
        if (event.error === 'aborted') return;

        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          sessionActiveRef.current = false;
          pausedRef.current = false;
          setSessionActive(false);
          setTranslatorState('idle');
          setStatusError(
            uiHi
              ? 'माइक्रोफ़ोन अनुमति नहीं मिली। कृपया ब्राउज़र में माइक अनुमति दें या नीचे टाइप करके अनुवाद करें।'
              : 'Microphone permission was denied. Allow microphone access in browser settings or use the typed input below.'
          );
          return;
        }

        if (event.error === 'audio-capture') {
          sessionActiveRef.current = false;
          pausedRef.current = false;
          setSessionActive(false);
          setTranslatorState('idle');
          setStatusError(
            uiHi
              ? 'कोई काम करने वाला माइक्रोफ़ोन नहीं मिला। कृपया माइक जांचें या नीचे टाइप करें।'
              : 'No active microphone hardware detected. Check your mic or use typed translation below.'
          );
          return;
        }

        if (event.error === 'language-not-supported') {
          sessionActiveRef.current = false;
          pausedRef.current = false;
          setSessionActive(false);
          setTranslatorState('idle');
          setStatusError(
            uiHi
              ? `इस डिवाइस/ब्राउज़र पर "${bcp47}" के लिए स्पीच पहचान उपलब्ध नहीं है। कृपया टाइप करके अनुवाद करें या भाषा बदलें।`
              : `Speech recognition for "${bcp47}" is not supported by this browser/device. Switch language or type below.`
          );
          return;
        }

        if (event.error === 'network') {
          sessionActiveRef.current = false;
          pausedRef.current = false;
          setSessionActive(false);
          setTranslatorState('idle');
          setStatusError(
            uiHi
              ? 'ब्राउज़र वॉइस पहचान के लिए इंटरनेट संपर्क टूटा है। ऑफ़लाइन टेक्स्ट अनुवाद नीचे चालू है।'
              : 'Speech recognition requires network access on this browser. Offline text translation still works below.'
          );
          return;
        }

        if (event.error === 'no-speech' && sessionActiveRef.current && !pausedRef.current) {
          // Wait quietly and let onend restart listening
          return;
        }
      };

      recognition.onend = () => {
        if (mySession !== recognitionSessionRef.current) return;
        recognitionRef.current = null;

        const buffered = interimBufferRef.current.trim();
        if (buffered && !intentionalStopRef.current && !pausedRef.current) {
          if (dedupRef.current.tryClaimTranscript(buffered)) {
            interimBufferRef.current = '';
            void processUtterance(buffered);
            return;
          }
        }

        if (
          isOpenRef.current &&
          sessionActiveRef.current &&
          !pausedRef.current &&
          !intentionalStopRef.current &&
          sessionStateRef.current === 'listening'
        ) {
          const delay = getRecognitionRestartDelayMs();
          restartTimerRef.current = setTimeout(() => {
            if (
              isOpenRef.current &&
              sessionActiveRef.current &&
              !pausedRef.current &&
              sessionStateRef.current === 'listening'
            ) {
              startSpeechCapture(true);
            }
          }, delay);
        } else if (sessionStateRef.current === 'listening') {
          setTranslatorState(pausedRef.current ? 'paused' : 'idle');
        }
      };

      recognitionRef.current = recognition;
      setLiveTranscript('');
      setTranslatorState('listening');
      recognition.start();
    } catch {
      sessionActiveRef.current = false;
      pausedRef.current = false;
      setSessionActive(false);
      setTranslatorState('idle');
      setStatusError(
        uiHi
          ? 'माइक शुरू नहीं हो सका। कृपया नीचे टेक्स्ट बॉक्स से संवाद करें।'
          : 'Could not start speech recognition. Please use the text input below.'
      );
    }
  };

  const handleStart = (speakerToStart?: TranslatorSpeaker) => {
    if (speakerToStart) {
      setActiveSpeaker(speakerToStart);
      latestRef.current.activeSpeaker = speakerToStart;
    }
    sessionActiveRef.current = true;
    pausedRef.current = false;
    setSessionActive(true);
    dedupRef.current.advanceTurn();
    startSpeechCapture(false);
  };

  const handlePause = () => {
    clearTimers();
    abortRecognition();
    pausedRef.current = true;
    setLiveTranscript('');
    if (ttsState.status === 'speaking') pauseTts();
    setTranslatorState('paused');
  };

  const handleResume = () => {
    if (!sessionActiveRef.current) {
      handleStart();
      return;
    }
    pausedRef.current = false;
    if (ttsState.status === 'paused') {
      resumeTts();
    }
    dedupRef.current.advanceTurn();
    startSpeechCapture(false);
  };

  const handleStop = () => {
    clearTimers();
    abortRecognition();
    stopTts();
    sessionActiveRef.current = false;
    pausedRef.current = false;
    setSessionActive(false);
    setLiveTranscript('');
    setTranslatorState('idle');
  };

  const handleSwitchSpeaker = (nextSpeaker: TranslatorSpeaker) => {
    setActiveSpeaker(nextSpeaker);
    latestRef.current.activeSpeaker = nextSpeaker;
    if (sessionActiveRef.current && !pausedRef.current && sessionStateRef.current === 'listening') {
      startSpeechCapture(true);
    }
  };

  const handleSaveEditedTranslation = (turnId: string) => {
    const clean = editingDraftText.trim();
    if (!clean) return;
    setTurns((prev) =>
      prev.map((t) =>
        t.id === turnId
          ? {
              ...t,
              translatedText: clean,
              isEdited: true,
            }
          : t
      )
    );
    setEditingTurnId(null);
    setEditingDraftText('');
  };

  const uiHi = shopLanguage === 'hi';
  const customerMeta = getTranslatorLangMeta(effectiveCustomerLang);
  const shopMeta = getTranslatorLangMeta(shopkeeperLang);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={uiHi ? 'लाइव दो-तरफ़ा वॉइस अनुवादक' : 'Live Two-Way AI Voice Translator'}
    >
      <div className="bg-white w-full sm:max-w-3xl rounded-t-2xl sm:rounded-2xl shadow-2xl border border-slate-200 max-h-[95vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-white">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl text-white flex items-center justify-center shrink-0 ${
                sessionState === 'listening'
                  ? 'bg-emerald-600'
                  : sessionState === 'speaking'
                    ? 'bg-blue-600'
                    : sessionState === 'translating'
                      ? 'bg-amber-600'
                      : sessionState === 'paused'
                        ? 'bg-slate-600'
                        : 'bg-blue-600'
              }`}
            >
              {sessionState === 'translating' ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <Languages className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-bold text-base sm:text-lg text-slate-900 truncate">
                {uiHi ? 'लाइव दो-तरफ़ा AI वॉइस अनुवादक' : 'Live Two-Way AI Voice Translator'}
              </h2>
              <p className="text-xs text-slate-500 truncate">
                {backendStatus.providerLabel} ·{' '}
                {uiHi
                  ? 'इन्वेंटरी-आधारित (बिना कोई दाम/स्टॉक बनाए)'
                  : 'Grounded in saved products · Zero paid API required'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              handleStop();
              onClose();
            }}
            className="w-10 h-10 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-900 shrink-0"
            aria-label="Close live translator"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1">
          {/* Language Pair Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-11 gap-2.5 items-center bg-slate-50 border border-slate-200 rounded-xl p-3.5">
            <div className="sm:col-span-5">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                {uiHi ? 'ग्राहक की भाषा (Customer Language)' : 'Customer Language'}
              </label>
              <select
                value={customerLangSelection}
                onChange={(e) => {
                  const val = e.target.value as CustomerLanguageSelection;
                  setCustomerLangSelection(val);
                  if (val !== 'auto') {
                    setDetectedCustomerLang(val);
                  }
                }}
                className="w-full min-h-[42px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg font-medium text-slate-900"
              >
                <option value="auto">
                  {uiHi
                    ? `Auto-Detect (पहचानी गई: ${customerMeta.nativeName})`
                    : `Auto-Detect (Active: ${customerMeta.englishName})`}
                </option>
                {SUPPORTED_TRANSLATOR_LANGUAGES.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.nativeName} · {l.englishName}
                  </option>
                ))}
              </select>
              {ttsSupported && !customerVoiceAvailability.exactMatch && (
                <p className="text-[11px] text-amber-700 mt-1">
                  {uiHi
                    ? `इस डिवाइस पर ${customerMeta.englishName} TTS आवाज़ पैक सीमित है (टेक्स्ट अनुवाद पूरा चलेगा)।`
                    : `Device TTS voice pack for ${customerMeta.englishName} is unavailable; text output works fully.`}
                </p>
              )}
            </div>

            <div className="sm:col-span-1 flex justify-center">
              <div className="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-500">
                <ArrowLeftRight className="w-4 h-4" />
              </div>
            </div>

            <div className="sm:col-span-5">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                {uiHi ? 'दुकानदार की भाषा (Shopkeeper Language)' : 'Shopkeeper Language'}
              </label>
              <select
                value={shopkeeperLang}
                onChange={(e) => setShopkeeperLang(e.target.value as TranslatorLanguageId)}
                className="w-full min-h-[42px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg font-medium text-slate-900"
              >
                {SUPPORTED_TRANSLATOR_LANGUAGES.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.nativeName} · {l.englishName}
                  </option>
                ))}
              </select>
              {ttsSupported && !shopVoiceAvailability.exactMatch && (
                <p className="text-[11px] text-amber-700 mt-1">
                  {uiHi
                    ? `इस डिवाइस पर ${shopMeta.englishName} TTS आवाज़ सीमित है।`
                    : `Device TTS voice for ${shopMeta.englishName} unavailable; text works.`}
                </p>
              )}
            </div>
          </div>

          {/* Active Speaker Selector & Start / Pause / Stop Controls */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl flex-1">
                <button
                  type="button"
                  onClick={() => handleSwitchSpeaker('customer')}
                  className={`min-h-[42px] px-3 py-2 rounded-lg text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
                    activeSpeaker === 'customer'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-700 hover:bg-white/70'
                  }`}
                >
                  {uiHi
                    ? `ग्राहक बोल रहा है (${customerMeta.nativeName})`
                    : `Customer Speaking (${customerMeta.englishName})`}
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchSpeaker('shopkeeper')}
                  className={`min-h-[42px] px-3 py-2 rounded-lg text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
                    activeSpeaker === 'shopkeeper'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-700 hover:bg-white/70'
                  }`}
                >
                  {uiHi
                    ? `दुकानदार जवाब (${shopMeta.nativeName})`
                    : `Shopkeeper Reply (${shopMeta.englishName})`}
                </button>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer px-2 shrink-0">
                <input
                  type="checkbox"
                  checked={autoSpeakTranslations}
                  onChange={(e) => setAutoSpeakTranslations(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-blue-600"
                />
                <span>{uiHi ? 'अनुवाद बोलकर सुनाएं (TTS)' : 'Speak Translations (TTS)'}</span>
              </label>
            </div>

            {/* Session Status Banner */}
            <div
              className={`rounded-xl px-4 py-2.5 border flex items-center justify-between gap-2 text-xs font-semibold ${
                sessionState === 'listening'
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                  : sessionState === 'translating'
                    ? 'bg-amber-50 border-amber-300 text-amber-950'
                    : sessionState === 'speaking'
                      ? 'bg-blue-50 border-blue-300 text-blue-950'
                      : sessionState === 'paused'
                        ? 'bg-slate-100 border-slate-300 text-slate-800'
                        : 'bg-slate-50 border-slate-200 text-slate-700'
              }`}
              aria-live="polite"
            >
              <span>
                {sessionState === 'listening'
                  ? uiHi
                    ? `सुन रहा है (${activeSpeaker === 'customer' ? customerMeta.nativeName : shopMeta.nativeName}) — बोलने के बाद अपने आप अनुवाद होगा`
                    : `Listening (${activeSpeaker === 'customer' ? customerMeta.englishName : shopMeta.englishName}) — auto-translates when you finish`
                  : sessionState === 'translating'
                    ? uiHi
                      ? 'अनुवाद किया जा रहा है...'
                      : 'Translating speech...'
                    : sessionState === 'speaking'
                      ? uiHi
                        ? 'अनुवाद बोलकर सुनाया जा रहा है...'
                        : 'Speaking translation aloud...'
                      : sessionState === 'paused'
                        ? uiHi
                          ? 'लाइव अनुवादक रोका गया (Paused)'
                          : 'Live Translator Paused'
                        : uiHi
                          ? 'Start बटन दबाएं या नीचे संदेश टाइप करें'
                          : 'Tap Start to begin live voice translation, or type below'}
              </span>
              <span className="font-mono-num opacity-75">{getRecognitionBcp47()}</span>
            </div>

            {/* Start / Pause / Stop Buttons */}
            <div className="flex flex-wrap items-center gap-2">
              {(!sessionActive || sessionState === 'idle') && (
                <button
                  type="button"
                  onClick={() => handleStart()}
                  className="min-h-[46px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap"
                >
                  <Mic className="w-4 h-4" />
                  <span>{uiHi ? 'अनुवाद शुरू करें (Start)' : 'Start Live Translator'}</span>
                </button>
              )}

              {sessionActive && sessionState === 'paused' && (
                <button
                  type="button"
                  onClick={handleResume}
                  className="min-h-[46px] px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap"
                >
                  <Play className="w-4 h-4" />
                  <span>{uiHi ? 'जारी रखें (Resume)' : 'Resume'}</span>
                </button>
              )}

              {sessionActive && sessionState !== 'paused' && sessionState !== 'idle' && (
                <button
                  type="button"
                  onClick={handlePause}
                  className="min-h-[46px] px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap"
                >
                  <Pause className="w-4 h-4" />
                  <span>{uiHi ? 'रोकें (Pause)' : 'Pause'}</span>
                </button>
              )}

              {sessionActive && sessionState !== 'idle' && (
                <button
                  type="button"
                  onClick={handleStop}
                  className="min-h-[46px] px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap"
                >
                  <Square className="w-4 h-4" />
                  <span>{uiHi ? 'बंद करें (Stop)' : 'Stop'}</span>
                </button>
              )}

              {isAndroidBrowser() && speechSupported && (
                <span className="text-[11px] text-slate-500 ml-auto">
                  {uiHi ? 'Android Chrome ऑटो-रीस्टार्ट सक्रिय' : 'Android Chrome safe-restart active'}
                </span>
              )}
            </div>

            {/* Typed Text / Voice Transcript Fallback Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!manualInput.trim()) return;
                const val = manualInput.trim();
                setManualInput('');
                void processUtterance(val);
              }}
              className="flex flex-col sm:flex-row gap-2 pt-1"
            >
              <input
                type="text"
                value={sessionState === 'listening' && liveTranscript ? liveTranscript : manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder={
                  activeSpeaker === 'customer'
                    ? uiHi
                      ? `ग्राहक (${customerMeta.nativeName}) की बात बोलें या टाइप करें...`
                      : `Speak or type customer message (${customerMeta.englishName} / any script)...`
                    : uiHi
                      ? `दुकानदार (${shopMeta.nativeName}) का जवाब बोलें या टाइप करें...`
                      : `Speak or type shopkeeper reply (${shopMeta.englishName})...`
                }
                className="flex-1 min-h-[44px] px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <button
                type="submit"
                className="min-h-[44px] px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Send className="w-4 h-4" />
                <span>{uiHi ? 'अनुवाद करें' : 'Translate'}</span>
              </button>
            </form>

            {/* Quick Cross-Language Test Phrases (No Paid API Required) */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[11px] font-semibold text-slate-500 mr-1">
                {uiHi ? 'त्वरित उदाहरण:' : 'Try Phrases:'}
              </span>
              {(['gu', 'pa', 'mr', 'bn', 'ta', 'te'] as TranslatorLanguageId[]).map((lid) => {
                const m = getTranslatorLangMeta(lid);
                return (
                  <button
                    key={lid}
                    type="button"
                    onClick={() => {
                      setActiveSpeaker('customer');
                      latestRef.current.activeSpeaker = 'customer';
                      void processUtterance(m.samplePhrase, 'customer');
                    }}
                    className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-50 hover:text-blue-700 text-slate-700 font-medium transition-colors"
                    title={m.samplePhrase}
                  >
                    {m.englishName}: {m.samplePhrase}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Errors / Honest Unsupported Warnings */}
          {statusError && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <span>{statusError}</span>
            </div>
          )}

          {ttsNotice && (
            <div className="p-3 rounded-xl bg-slate-100 border border-slate-200 text-slate-800 text-xs flex items-start gap-2">
              <WifiOff className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" />
              <span>{ttsNotice}</span>
            </div>
          )}

          {/* Conversation Turns Feed (Original + Translated + Editable + Inventory Grounding) */}
          <div className="space-y-3">
            {turns.length === 0 ? (
              <div className="p-8 rounded-xl bg-slate-50 border border-slate-200 text-center space-y-1.5">
                <Sparkles className="w-6 h-6 text-blue-600 mx-auto" />
                <div className="font-display font-bold text-sm text-slate-900">
                  {uiHi
                    ? 'दो-तरफ़ा लाइव अनुवाद तैयार है'
                    : 'Ready for Live Customer ↔ Shopkeeper Translation'}
                </div>
                <p className="text-xs text-slate-600 max-w-md mx-auto">
                  {uiHi
                    ? 'ग्राहक गुजराती, पंजाबी, मराठी, बंगाली, तमिल, तेलुगु, हिंदी या अंग्रेजी में बोलें — यह दुकानदार की भाषा में अनुवाद करेगा और जवाब वापस ग्राहक की भाषा में बोलेगा।'
                    : 'Customers can speak in Gujarati, Punjabi, Marathi, Bengali, Tamil, Telugu, Hindi, or English. Your reply is translated and spoken back in the customer’s language.'}
                </p>
              </div>
            ) : (
              turns.map((turn) => {
                const srcMeta = getTranslatorLangMeta(turn.sourceLang);
                const tgtMeta = getTranslatorLangMeta(turn.targetLang);
                const isCustomer = turn.speaker === 'customer';
                const isEditingThis = editingTurnId === turn.id;

                return (
                  <div
                    key={turn.id}
                    className={`rounded-xl border p-4 space-y-3 ${
                      isCustomer
                        ? 'bg-blue-50/40 border-blue-200'
                        : 'bg-emerald-50/40 border-emerald-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="font-bold text-slate-900">
                        {isCustomer
                          ? uiHi
                            ? 'ग्राहक (Customer)'
                            : 'Customer'
                          : uiHi
                            ? 'दुकानदार (Shopkeeper)'
                            : 'Shopkeeper'}{' '}
                        ·{' '}
                        <span className="text-blue-700">
                          {srcMeta.nativeName} → {tgtMeta.nativeName}
                        </span>
                        {turn.isEdited && (
                          <span className="ml-2 text-emerald-700 font-semibold">
                            ({uiHi ? 'संपादित' : 'Edited'})
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono-num">
                        {turn.engine === 'external_ai' ? 'Gemini AI' : 'Offline Dictionary'}
                      </div>
                    </div>

                    {/* Original Speech + Translated Text Side-by-Side */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-500">
                          <span>
                            {uiHi ? 'मूल संवाद' : 'Original'} ({srcMeta.englishName})
                          </span>
                          {ttsSupported && (
                            <button
                              type="button"
                              onClick={() => speakTranslatedTurn(turn.originalText, turn.sourceLang, false)}
                              className="inline-flex items-center gap-1 text-blue-700 hover:underline"
                            >
                              <Volume2 className="w-3.5 h-3.5" />
                              <span>{uiHi ? 'सुनें' : 'Speak'}</span>
                            </button>
                          )}
                        </div>
                        <p className="text-sm font-medium text-slate-900">{turn.originalText}</p>
                      </div>

                      <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-500">
                          <span>
                            {uiHi ? 'अनुवाद' : 'Translation'} ({tgtMeta.englishName})
                          </span>
                          <div className="flex items-center gap-2.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTurnId(turn.id);
                                setEditingDraftText(turn.translatedText);
                              }}
                              className="inline-flex items-center gap-1 text-slate-600 hover:text-blue-700"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>{uiHi ? 'सुधारें' : 'Edit'}</span>
                            </button>
                            {ttsSupported && (
                              <button
                                type="button"
                                onClick={() =>
                                  speakTranslatedTurn(turn.translatedText, turn.targetLang, false)
                                }
                                className="inline-flex items-center gap-1 text-emerald-700 hover:underline"
                              >
                                <Volume2 className="w-3.5 h-3.5" />
                                <span>{uiHi ? 'सुनें' : 'Speak'}</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {isEditingThis ? (
                          <div className="space-y-2">
                            <textarea
                              rows={2}
                              value={editingDraftText}
                              onChange={(e) => setEditingDraftText(e.target.value)}
                              className="w-full px-2.5 py-1.5 text-sm border border-blue-400 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                            />
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingTurnId(null)}
                                className="px-2.5 py-1 text-xs font-semibold text-slate-600 bg-slate-100 rounded-md"
                              >
                                {uiHi ? 'रद्द' : 'Cancel'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSaveEditedTranslation(turn.id)}
                                className="px-2.5 py-1 text-xs font-semibold text-white bg-blue-600 rounded-md inline-flex items-center gap-1"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>{uiHi ? 'सेव करें' : 'Save Edit'}</span>
                              </button>
                            </div>
                          </div>
                        ) : (
                          <p className="text-sm font-bold text-slate-900">{turn.translatedText}</p>
                        )}
                      </div>
                    </div>

                    {turn.usedFallbackNotice && (
                      <div className="text-[11px] text-slate-600">{turn.usedFallbackNotice}</div>
                    )}

                    {/* Inventory-Grounded Business Facts (Never Hallucinated!) */}
                    {turn.matchedInventory.length > 0 && (
                      <div className="p-3 rounded-lg bg-white border border-emerald-200 space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs font-bold text-emerald-900">
                          <span className="inline-flex items-center gap-1.5">
                            <Package className="w-4 h-4 text-emerald-700" />
                            <span>
                              {uiHi
                                ? 'आपके सेव स्टॉक से वास्तविक दाम व मात्रा (बिना अनुमान के):'
                                : 'Verified From Your Saved Inventory (Never Invented):'}
                            </span>
                          </span>
                          {isCustomer && (
                            <button
                              type="button"
                              onClick={() => {
                                const replyInShopLang = turn.matchedInventory
                                  .slice(0, 2)
                                  .map((p) => formatInventoryFactInLanguage(p, shopkeeperLang))
                                  .join(' ');
                                setActiveSpeaker('shopkeeper');
                                latestRef.current.activeSpeaker = 'shopkeeper';
                                void processUtterance(replyInShopLang, 'shopkeeper');
                              }}
                              className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold whitespace-nowrap"
                            >
                              {uiHi
                                ? `ग्राहक को ${customerMeta.nativeName} में बताएं`
                                : `Reply in ${customerMeta.englishName}`}
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {turn.matchedInventory.slice(0, 4).map((p) => (
                            <div
                              key={p.id}
                              className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between text-xs"
                            >
                              <span className="font-semibold text-slate-900 truncate">{p.name}</span>
                              <span className="font-mono-num text-slate-700 shrink-0 ml-2">
                                {formatINR(p.sellingPrice)}/{p.unit} ·{' '}
                                <span
                                  className={
                                    p.stock <= p.lowStockThreshold
                                      ? 'text-red-600 font-bold'
                                      : 'text-emerald-700 font-bold'
                                  }
                                >
                                  {p.stock} {p.unit}
                                </span>
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {turn.unmatchedProductTerm && turn.inventoryAnswerText && (
                      <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-950">
                        {turn.inventoryAnswerText}
                      </div>
                    )}

                    {/* Strict Confirmation Gate Before Saving Any Financial Transaction */}
                    {turn.hasTransactionCue && (
                      <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="flex items-start gap-2 text-xs text-blue-950">
                          <ShieldCheck className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                          <span>
                            {uiHi
                              ? 'उधार/खरीद या पेमेंट सेव करने से पहले आपकी पुष्टि ज़रूरी है।'
                              : 'Explicit confirmation is required before saving any purchase, Udhaar, or payment.'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            handleStop();
                            onPrepareTransactionForConfirmation(
                              turn.targetLang === 'hi' || turn.targetLang === 'en'
                                ? turn.translatedText
                                : turn.originalText
                            );
                          }}
                          className="px-3 py-2 min-h-[38px] rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>
                            {uiHi ? 'पुष्टि स्क्रीन खोलें' : 'Review & Confirm Entry'}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
            <div ref={turnsEndRef} />
          </div>
        </div>
      </div>
    </div>
  );
};
