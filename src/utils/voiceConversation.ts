import { Language } from '../types';

export type ConversationMicState =
  | 'idle'
  | 'listening'
  | 'processing'
  | 'speaking'
  | 'paused';

export type ListenMode =
  | 'command'
  | 'followup_amount'
  | 'followup_customer_name'
  | 'confirm_decision';

export interface SpeechErrorDecision {
  kind:
    | 'permission_denied'
    | 'audio_capture'
    | 'network'
    | 'no_speech'
    | 'language_not_supported'
    | 'aborted'
    | 'other';
  fatal: boolean;
  shouldAutoRestart: boolean;
  showUserMessage: boolean;
  message: string;
}

export const SILENCE_FINALIZE_MS = 1400;
export const ANDROID_RESTART_DELAY_MS = 220;
export const DESKTOP_RESTART_DELAY_MS = 140;

export function isAndroidBrowser(userAgent?: string): boolean {
  const ua =
    userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  return /android/i.test(ua);
}

export function isAndroidChromeBrowser(userAgent?: string): boolean {
  const ua =
    userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  return /android/i.test(ua) && /chrome/i.test(ua);
}

/**
 * Android Chrome Web Speech API has a well-known quirk where `continuous = true`
 * frequently repeats finalized chunks or stops delivering `onresult`.
 * Using single-utterance mode + controlled auto-restart on Android Chrome,
 * and `continuous = true` on Desktop browsers, provides reliable hands-free behavior.
 */
export function shouldUseContinuousRecognition(userAgent?: string): boolean {
  return !isAndroidBrowser(userAgent);
}

export function getRecognitionRestartDelayMs(userAgent?: string): number {
  return isAndroidBrowser(userAgent)
    ? ANDROID_RESTART_DELAY_MS
    : DESKTOP_RESTART_DELAY_MS;
}

function normalizeDedupKey(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[।.,!?]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Prevents the same SpeechRecognition result (via repeated `resultIndex`,
 * Android Chrome duplicate `isFinal` bursts, or silence-timer + late `isFinal` race)
 * from ever being processed more than once.
 */
export class VoiceResultDeduplicator {
  private turnId = 0;
  private instanceId = 0;
  private processedIndexesInInstance = new Set<number>();
  private processedKeysInTurn = new Set<string>();
  private lastCommittedKey = '';
  private lastCommittedTurn = -1;
  private lastCommittedAt = 0;

  public startNewInstance(): number {
    this.instanceId += 1;
    this.processedIndexesInInstance.clear();
    return this.instanceId;
  }

  public advanceTurn(): number {
    this.turnId += 1;
    this.processedKeysInTurn.clear();
    return this.turnId;
  }

  public resetAll(): void {
    this.turnId += 1;
    this.instanceId += 1;
    this.processedIndexesInInstance.clear();
    this.processedKeysInTurn.clear();
    this.lastCommittedKey = '';
    this.lastCommittedTurn = -1;
    this.lastCommittedAt = 0;
  }

  /**
   * Returns true if this recognition index within the active instance was already handled.
   */
  public hasProcessedIndex(instanceId: number, resultIndex: number): boolean {
    if (instanceId !== this.instanceId) return true;
    return this.processedIndexesInInstance.has(resultIndex);
  }

  public markIndexProcessed(instanceId: number, resultIndex: number): void {
    if (instanceId !== this.instanceId) return;
    this.processedIndexesInInstance.add(resultIndex);
  }

  /**
   * Attempts to claim a finalized/silence-committed transcript for processing.
   * Returns `true` ONLY if it has not already been processed in this turn or
   * within the rapid-duplicate echo window.
   */
  public tryClaimTranscript(
    rawText: string,
    nowMs: number = Date.now(),
    sameTurnCooldownMs = 2400,
    crossTurnEchoWindowMs = 850
  ): boolean {
    const key = normalizeDedupKey(rawText);
    if (!key) return false;

    if (this.processedKeysInTurn.has(key)) {
      return false;
    }

    if (this.lastCommittedKey === key) {
      const elapsed = nowMs - this.lastCommittedAt;
      if (this.lastCommittedTurn === this.turnId && elapsed < sameTurnCooldownMs) {
        return false;
      }
      if (elapsed < crossTurnEchoWindowMs) {
        return false;
      }
    }

    this.processedKeysInTurn.add(key);
    this.lastCommittedKey = key;
    this.lastCommittedTurn = this.turnId;
    this.lastCommittedAt = nowMs;
    return true;
  }
}

export function classifySpeechRecognitionError(
  errorCode: string,
  language: Language,
  options: {
    conversationActive: boolean;
    consecutiveNetworkErrors: number;
  }
): SpeechErrorDecision {
  if (errorCode === 'not-allowed' || errorCode === 'service-not-allowed') {
    return {
      kind: 'permission_denied',
      fatal: true,
      shouldAutoRestart: false,
      showUserMessage: true,
      message:
        language === 'hi'
          ? 'माइक्रोफोन की अनुमति नहीं मिली। कृपया ब्राउज़र सेटिंग से माइक की अनुमति दें या नीचे टेक्स्ट बॉक्स में लिखें।'
          : 'Microphone permission denied. Allow microphone access in your browser settings or use the text input fallback below.',
    };
  }

  if (errorCode === 'audio-capture') {
    return {
      kind: 'audio_capture',
      fatal: true,
      shouldAutoRestart: false,
      showUserMessage: true,
      message:
        language === 'hi'
          ? 'माइक्रोफोन उपलब्ध नहीं है या किसी अन्य ऐप में उपयोग हो रहा है। कृपया माइक जांचें या नीचे टेक्स्ट लिखें।'
          : 'No working microphone detected or mic is busy in another app. Check your microphone or type below.',
    };
  }

  if (errorCode === 'aborted') {
    return {
      kind: 'aborted',
      fatal: false,
      shouldAutoRestart: false,
      showUserMessage: false,
      message: '',
    };
  }

  if (errorCode === 'no-speech') {
    if (options.conversationActive) {
      return {
        kind: 'no_speech',
        fatal: false,
        shouldAutoRestart: true,
        showUserMessage: false,
        message: '',
      };
    }
    return {
      kind: 'no_speech',
      fatal: false,
      shouldAutoRestart: false,
      showUserMessage: true,
      message:
        language === 'hi'
          ? 'कोई आवाज़ सुनाई नहीं दी। कृपया "सुनना शुरू करें" दबाएं या नीचे टाइप करें।'
          : 'No speech detected. Tap "Start Listening" or type your command below.',
    };
  }

  if (errorCode === 'network') {
    const canRetryOnce = options.conversationActive && options.consecutiveNetworkErrors < 1;
    return {
      kind: 'network',
      fatal: !canRetryOnce,
      shouldAutoRestart: canRetryOnce,
      showUserMessage: !canRetryOnce,
      message:
        language === 'hi'
          ? 'स्पीच पहचान में नेटवर्क त्रुटि आई। कृपया इंटरनेट जांचें या नीचे टेक्स्ट बॉक्स से कमांड चलाएं।'
          : 'Speech recognition network error. Check your internet connection or use the text input below.',
    };
  }

  if (errorCode === 'language-not-supported') {
    return {
      kind: 'language_not_supported',
      fatal: false,
      shouldAutoRestart: true,
      showUserMessage: true,
      message:
        language === 'hi'
          ? 'इस भाषा का लाइव माइक इस ब्राउज़र में उपलब्ध नहीं है — hi-IN पर स्विच कर रहे हैं या नीचे टाइप करें।'
          : 'Live microphone speech recognition for this language is not supported by your browser — switching mic to hi-IN / en-IN or type below.',
    };
  }

  return {
    kind: 'other',
    fatal: true,
    shouldAutoRestart: false,
    showUserMessage: true,
    message:
      language === 'hi'
        ? `वॉइस पहचान त्रुटि (${errorCode})। कृपया दोबारा "सुनना शुरू करें" दबाएं या नीचे टाइप करें।`
        : `Voice recognition error (${errorCode}). Tap "Start Listening" to retry or use the text input below.`,
  };
}

export function getConversationMicStateCopy(
  micState: ConversationMicState,
  listenMode: ListenMode,
  language: Language
): { label: string; hint: string } {
  if (micState === 'listening') {
    if (listenMode === 'confirm_decision') {
      return language === 'hi'
        ? {
            label: 'सुन रहे हैं (Listening) · हाँ या नहीं बोलें',
            hint: 'सेव करने के लिए "हाँ" या रद्द करने के लिए "नहीं" बोलें',
          }
        : {
            label: 'Listening · Say Yes or No',
            hint: 'Say "Yes" to confirm & save, or "No" to cancel',
          };
    }
    if (listenMode === 'followup_amount') {
      return language === 'hi'
        ? {
            label: 'सुन रहे हैं (Listening) · राशि बोलें',
            hint: 'कृपया रुपये में राशि बोलें (जैसे "250 रुपये")',
          }
        : {
            label: 'Listening · Speak Amount',
            hint: 'Please speak the total amount in rupees',
          };
    }
    if (listenMode === 'followup_customer_name') {
      return language === 'hi'
        ? {
            label: 'सुन रहे हैं (Listening) · ग्राहक का नाम बोलें',
            hint: 'कृपया ग्राहक का नाम बोलें (जैसे "दिलीप दहेल" या "Dilip Dahel")',
          }
        : {
            label: 'Listening · Speak Customer Name',
            hint: 'Please speak the customer name (e.g. "Dilip Dahel")',
          };
    }
    return language === 'hi'
      ? {
          label: 'सुन रहे हैं (Listening)',
          hint: 'अब बोलें — बोलना बंद करते ही अपने आप समझ कर जवाब देगा',
        }
      : {
          label: 'Listening',
          hint: 'Speak naturally — command processes automatically when you finish speaking',
        };
  }

  if (micState === 'processing') {
    return language === 'hi'
      ? {
          label: 'समझ रहे हैं (Processing)',
          hint: 'आपकी बात पढ़ी और जांची जा रही है...',
        }
      : {
          label: 'Processing',
          hint: 'Analyzing your recognized command...',
        };
  }

  if (micState === 'speaking') {
    return language === 'hi'
      ? {
          label: 'बोल रहे हैं (Speaking)',
          hint: 'उत्तर बोलने के बाद माइक अपने आप फिर सुनने लगेगा',
        }
      : {
          label: 'Speaking',
          hint: 'Listening will resume automatically once speaking finishes',
        };
  }

  if (micState === 'paused') {
    return language === 'hi'
      ? {
          label: 'रुका हुआ (Paused)',
          hint: 'बातचीत रुकी है — आगे बोलने के लिए Resume दबाएं',
        }
      : {
          label: 'Paused',
          hint: 'Listening is paused — press Resume Listening to continue',
        };
  }

  return language === 'hi'
    ? {
        label: 'तैयार (Idle)',
        hint: 'हैंड्स-फ़्री बातचीत शुरू करने के लिए "Start Listening" दबाएं',
      }
    : {
        label: 'Ready',
        hint: 'Press "Start Listening" for hands-free voice conversation',
      };
}
