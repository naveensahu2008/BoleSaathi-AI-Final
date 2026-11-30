import { Language, ResolvedVoiceReplyLanguage } from '../types';
import { getVoiceReplyLangMeta } from './multilingualReply';

export type TtsStatus = 'idle' | 'speaking' | 'paused';

export interface TtsState {
  supported: boolean;
  status: TtsStatus;
  currentText: string;
  lastText: string;
  activeVoiceName: string | null;
  activeVoiceLang: string | null;
  usedHindiVoice: boolean;
  isFallbackVoice: boolean;
  voiceUnavailableForLang: ResolvedVoiceReplyLanguage | null;
  errorMessage: string | null;
  voicesCount: number;
}

const DEVANAGARI_REGEX = /[\u0900-\u097F]/;

const HINGLISH_WORDS = new Set([
  'namaste', 'rupaye', 'baaki', 'baki', 'jama', 'chini', 'daal', 'atta', 'chawal',
  'aaj', 'pichli', 'baar', 'kharida', 'sabse', 'zyada', 'grahak', 'khata', 'dukaan',
  'samaan', 'kitna', 'kitni', 'bikri', 'hisab', 'kul', 'naya', 'banao', 'diya', 'liya',
  'kiye', 'kiya', 'ka', 'ki', 'ke', 'ne', 'ko', 'hai', 'hain', 'tha',
]);

function isHinglishSentence(text: string): boolean {
  const tokens = text.toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(Boolean);
  let hits = 0;
  for (const t of tokens) {
    if (HINGLISH_WORDS.has(t)) hits++;
    if (hits >= 2) return true;
  }
  return false;
}

const INTERNAL_ERROR_REGEX =
  /^(error:|typeerror|referenceerror|syntaxerror|uncaught|failed to fetch|networkerror|internal server error|voice capture error|speechrecognition|not-allowed|service-not-allowed|undefined|null|nan)/i;

export const isSpeechSynthesisSupported = (): boolean => {
  if (typeof window === 'undefined') return false;
  return 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
};

export function shouldSpeakAsAnswer(text?: string | null): boolean {
  if (!text) return false;
  const clean = text.trim();
  if (clean.length < 2) return false;
  if (INTERNAL_ERROR_REGEX.test(clean)) return false;
  return true;
}

function normalizeCurrencyForSpeech(text: string, preferHindi: boolean): string {
  return text
    .replace(/₹\s*(\d[\d,]*)/g, (_m, num: string) => {
      const cleanNum = num.replace(/,/g, '');
      return preferHindi ? `${cleanNum} रुपये` : `${cleanNum} rupees`;
    })
    .replace(/·/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function selectBestVoice(
  voices: SpeechSynthesisVoice[],
  preferHindi: boolean,
  isHinglish: boolean
): { voice: SpeechSynthesisVoice | null; usedHindiVoice: boolean; isFallbackVoice: boolean } {
  if (!voices || voices.length === 0) {
    return { voice: null, usedHindiVoice: preferHindi, isFallbackVoice: false };
  }

  const normLang = (v: SpeechSynthesisVoice) => v.lang.toLowerCase().replace('_', '-');

  const hindiVoices = voices.filter((v) => {
    const l = normLang(v);
    return l === 'hi-in' || l.startsWith('hi-') || l === 'hi';
  });

  if (preferHindi || isHinglish) {
    if (hindiVoices.length > 0) {
      const bestHi =
        hindiVoices.find((v) => normLang(v) === 'hi-in' && /google|natural|swara|madhur/i.test(v.name)) ||
        hindiVoices.find((v) => normLang(v) === 'hi-in') ||
        hindiVoices[0];
      return { voice: bestHi, usedHindiVoice: true, isFallbackVoice: false };
    }

    // Strict guarantee: NEVER pick an English voice when Hindi or Hinglish is selected
    return {
      voice: null,
      usedHindiVoice: false,
      isFallbackVoice: true,
    };
  }

  // English mode: prefer Indian English -> any English -> default -> first
  const enIn =
    voices.find((v) => normLang(v) === 'en-in' && /google|natural/i.test(v.name)) ||
    voices.find((v) => normLang(v) === 'en-in');
  const bestEn =
    enIn ||
    voices.find((v) => normLang(v).startsWith('en-')) ||
    voices.find((v) => v.default) ||
    voices[0];

  return {
    voice: bestEn || null,
    usedHindiVoice: false,
    isFallbackVoice: !bestEn || !normLang(bestEn).startsWith('en'),
  };
}

let ttsState: TtsState = {
  supported: isSpeechSynthesisSupported(),
  status: 'idle',
  currentText: '',
  lastText: '',
  activeVoiceName: null,
  activeVoiceLang: null,
  usedHindiVoice: false,
  isFallbackVoice: false,
  voiceUnavailableForLang: null,
  errorMessage: null,
  voicesCount: 0,
};

type Listener = (state: TtsState) => void;
const listeners = new Set<Listener>();

function emitTtsState(patch: Partial<TtsState>) {
  ttsState = { ...ttsState, ...patch };
  for (const l of listeners) {
    l(ttsState);
  }
}

export function getTtsState(): TtsState {
  return ttsState;
}

export function subscribeTtsState(listener: Listener): () => void {
  listeners.add(listener);
  listener(ttsState);
  return () => {
    listeners.delete(listener);
  };
}

let cachedVoices: SpeechSynthesisVoice[] = [];
let activeUtteranceRef: SpeechSynthesisUtterance | null = null;
let speakDelayTimer: ReturnType<typeof setTimeout> | null = null;
let pauseCheckTimer: ReturnType<typeof setTimeout> | null = null;
let watchdogTimer: ReturnType<typeof setInterval> | null = null;

// Soft-pause tracking for Android Chrome builds where native pause() does nothing
let activeSpeakFullText = '';
let activeSpeakLang: Language = 'hi';
let lastCharIndex = 0;
let softPausedRemainingText: string | null = null;
let sessionNonce = 0;
let activeOnEndCallback: (() => void) | null = null;

let activeOnErrorCallback: (() => void) | null = null;

function clearTimers() {
  if (speakDelayTimer) {
    clearTimeout(speakDelayTimer);
    speakDelayTimer = null;
  }
  if (pauseCheckTimer) {
    clearTimeout(pauseCheckTimer);
    pauseCheckTimer = null;
  }
  if (watchdogTimer) {
    clearInterval(watchdogTimer);
    watchdogTimer = null;
  }
}

function refreshVoices(): SpeechSynthesisVoice[] {
  if (!isSpeechSynthesisSupported()) return [];
  try {
    const list = window.speechSynthesis.getVoices();
    if (list && list.length > 0) {
      cachedVoices = list;
      if (ttsState.voicesCount !== list.length) {
        emitTtsState({ voicesCount: list.length });
      }
    }
    return cachedVoices;
  } catch {
    return cachedVoices;
  }
}

if (typeof window !== 'undefined' && isSpeechSynthesisSupported()) {
  refreshVoices();
  try {
    window.speechSynthesis.addEventListener?.('voiceschanged', () => {
      refreshVoices();
    });
  } catch {
    // ignore if listener not supported
  }
}

function isAndroidDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /android/i.test(navigator.userAgent);
}

function startDesktopChromeWatchdog() {
  if (isAndroidDevice()) return;
  if (watchdogTimer) clearInterval(watchdogTimer);
  watchdogTimer = setInterval(() => {
    if (!isSpeechSynthesisSupported()) return;
    const synth = window.speechSynthesis;
    if (synth.speaking && !synth.paused && ttsState.status === 'speaking') {
      try {
        synth.pause();
        synth.resume();
      } catch {
        // ignore
      }
    }
  }, 10000);
}

function speakPreparedInternal(
  spokenChunk: string,
  originalDisplayText: string,
  lang: Language,
  nonce: number,
  onEndCallback?: (() => void) | null,
  onErrorCallback?: (() => void) | null
) {
  if (!isSpeechSynthesisSupported()) {
    onErrorCallback?.();
    return;
  }
  const synth = window.speechSynthesis;

  const voices = refreshVoices();
  const hasDevanagari = DEVANAGARI_REGEX.test(spokenChunk);
  // Keep strict selected language unless explicitly speaking Devanagari in Hindi
  const isHinglish = lang === 'hi' ? isHinglishSentence(spokenChunk) : false;
  const preferHindi = lang === 'hi' || hasDevanagari;

  const { voice, usedHindiVoice, isFallbackVoice } = selectBestVoice(
    voices,
    preferHindi,
    isHinglish
  );

  // Strict language guarantee: if voices are loaded and Hindi voice is absent, do NOT speak via English fallback
  if (voices.length > 0 && (preferHindi || isHinglish) && !usedHindiVoice) {
    emitTtsState({
      supported: true,
      status: 'idle',
      currentText: '',
      lastText: originalDisplayText,
      activeVoiceName: null,
      activeVoiceLang: null,
      usedHindiVoice: false,
      isFallbackVoice: false,
      voiceUnavailableForLang: 'hi',
      errorMessage:
        'Hindi (hi-IN) voice pack is not installed in this browser/device. Showing written reply instead.',
      voicesCount: voices.length,
    });
    onErrorCallback?.();
    return;
  }

  const utterance = new SpeechSynthesisUtterance(spokenChunk);
  if (voice) {
    utterance.voice = voice;
    utterance.lang = voice.lang;
  } else {
    utterance.lang = preferHindi || isHinglish ? 'hi-IN' : 'en-IN';
  }
  utterance.rate = 0.96;
  utterance.pitch = 1;
  utterance.volume = 1;

  activeSpeakFullText = spokenChunk;
  activeSpeakLang = lang;
  lastCharIndex = 0;
  softPausedRemainingText = null;
  activeUtteranceRef = utterance;
  activeOnEndCallback = onEndCallback || null;
  activeOnErrorCallback = onErrorCallback || null;

  emitTtsState({
    supported: true,
    status: 'speaking',
    currentText: originalDisplayText,
    lastText: originalDisplayText,
    activeVoiceName: voice?.name || (utterance.lang === 'hi-IN' ? 'System Hindi (hi-IN)' : 'System English (en-IN)'),
    activeVoiceLang: voice?.lang || utterance.lang,
    usedHindiVoice,
    isFallbackVoice,
    errorMessage: null,
    voicesCount: voices.length,
  });

  utterance.onboundary = (event) => {
    if (nonce !== sessionNonce) return;
    if (typeof event.charIndex === 'number' && event.charIndex >= 0) {
      lastCharIndex = event.charIndex;
    }
  };

  utterance.onpause = () => {
    if (nonce !== sessionNonce) return;
    emitTtsState({ status: 'paused' });
  };

  utterance.onresume = () => {
    if (nonce !== sessionNonce) return;
    emitTtsState({ status: 'speaking' });
  };

  utterance.onend = () => {
    if (nonce !== sessionNonce) return;
    if (softPausedRemainingText !== null) return;
    clearTimers();
    activeUtteranceRef = null;
    const cb = activeOnEndCallback;
    activeOnEndCallback = null;
    activeOnErrorCallback = null;
    emitTtsState({ status: 'idle', currentText: '' });
    if (cb) {
      try {
        cb();
      } catch {
        // ignore callback errors
      }
    }
  };

  utterance.onerror = (event) => {
    if (nonce !== sessionNonce) return;
    if (softPausedRemainingText !== null) return;
    // 'interrupted' and 'canceled' happen normally on stop/new speak
    if (event.error === 'interrupted' || event.error === 'canceled') {
      clearTimers();
      activeUtteranceRef = null;
      activeOnEndCallback = null;
      activeOnErrorCallback = null;
      emitTtsState({ status: 'idle', currentText: '' });
      return;
    }
    clearTimers();
    activeUtteranceRef = null;
    const errCb = activeOnErrorCallback;
    activeOnEndCallback = null;
    activeOnErrorCallback = null;
    emitTtsState({
      status: 'idle',
      currentText: '',
      errorMessage: 'Browser voice playback was interrupted.',
    });
    if (errCb) {
      try {
        errCb();
      } catch {
        // ignore callback errors
      }
    }
  };

  // Android Chrome fix: ensure audio engine isn't stuck in paused state before speaking
  try {
    if (synth.paused) synth.resume();
    synth.speak(utterance);
    startDesktopChromeWatchdog();
  } catch {
    const errCb = activeOnErrorCallback;
    activeOnEndCallback = null;
    activeOnErrorCallback = null;
    emitTtsState({
      status: 'idle',
      currentText: '',
      errorMessage: 'Speech output could not start on this device.',
    });
    errCb?.();
  }
}

export interface SpeakResponseOptions {
  onEnd?: () => void;
  onError?: () => void;
}

export const speakResponse = (
  text: string,
  lang: Language = 'hi',
  options?: SpeakResponseOptions
): boolean => {
  if (!isSpeechSynthesisSupported()) return false;
  if (!shouldSpeakAsAnswer(text)) return false;

  const cleanText = text.trim();
  const hasDevanagari = DEVANAGARI_REGEX.test(cleanText);
  const preferHindi = lang === 'hi' || hasDevanagari;
  const normalizedForSpeech = normalizeCurrencyForSpeech(cleanText, preferHindi);

  clearTimers();
  softPausedRemainingText = null;
  activeOnEndCallback = null;
  activeOnErrorCallback = null;
  sessionNonce += 1;
  const myNonce = sessionNonce;

  const synth = window.speechSynthesis;
  const needsCancelDelay = synth.speaking || synth.pending || synth.paused;

  if (needsCancelDelay) {
    try {
      synth.cancel();
    } catch {
      // ignore
    }
    // Brief delay prevents Android Chrome from canceling the newly queued utterance
    speakDelayTimer = setTimeout(() => {
      if (myNonce !== sessionNonce) return;
      speakPreparedInternal(
        normalizedForSpeech,
        cleanText,
        lang,
        myNonce,
        options?.onEnd,
        options?.onError
      );
    }, 55);
  } else {
    speakPreparedInternal(
      normalizedForSpeech,
      cleanText,
      lang,
      myNonce,
      options?.onEnd,
      options?.onError
    );
  }
  return true;
};

export const pauseTts = (): void => {
  if (!isSpeechSynthesisSupported()) return;
  if (ttsState.status !== 'speaking') return;

  const synth = window.speechSynthesis;
  try {
    synth.pause();
  } catch {
    // fallback handled below
  }

  if (pauseCheckTimer) clearTimeout(pauseCheckTimer);
  pauseCheckTimer = setTimeout(() => {
    if (ttsState.status !== 'speaking') return;
    if (synth.paused) {
      emitTtsState({ status: 'paused' });
      return;
    }
    // Android Chrome fallback: snapshot remaining text and cancel active utterance cleanly
    const sliceAt = Math.min(lastCharIndex, activeSpeakFullText.length);
    const remaining = activeSpeakFullText.slice(sliceAt).trim();
    softPausedRemainingText = remaining || activeSpeakFullText;
    sessionNonce += 1;
    clearTimers();
    try {
      synth.cancel();
    } catch {
      // ignore
    }
    emitTtsState({ status: 'paused' });
  }, 80);
};

export const resumeTts = (): void => {
  if (!isSpeechSynthesisSupported()) return;
  if (ttsState.status !== 'paused') return;

  const synth = window.speechSynthesis;
  if (softPausedRemainingText !== null) {
    const remaining = softPausedRemainingText;
    const displayText = ttsState.lastText || remaining;
    const cb = activeOnEndCallback;
    softPausedRemainingText = null;
    sessionNonce += 1;
    const myNonce = sessionNonce;
    speakPreparedInternal(remaining, displayText, activeSpeakLang, myNonce, cb);
    return;
  }

  try {
    synth.resume();
    emitTtsState({ status: 'speaking' });
  } catch {
    if (ttsState.lastText) {
      speakResponse(ttsState.lastText, activeSpeakLang, {
        onEnd: activeOnEndCallback || undefined,
      });
    }
  }
};

export const stopTts = (): void => {
  if (!isSpeechSynthesisSupported()) return;
  sessionNonce += 1;
  clearTimers();
  softPausedRemainingText = null;
  activeUtteranceRef = null;
  activeOnEndCallback = null;
  activeOnErrorCallback = null;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
  emitTtsState({ status: 'idle', currentText: '' });
};

export const replayLastTts = (lang: Language = 'hi'): void => {
  if (!ttsState.lastText) return;
  speakResponse(ttsState.lastText, lang);
};

export interface VoiceAvailabilityCheck {
  browserSupportsTts: boolean;
  voicesLoaded: boolean;
  available: boolean;
  matchedVoice: SpeechSynthesisVoice | null;
  reason?: string;
}

export function checkVoiceAvailabilityForReplyLang(
  replyLang: ResolvedVoiceReplyLanguage
): VoiceAvailabilityCheck {
  if (!isSpeechSynthesisSupported()) {
    return {
      browserSupportsTts: false,
      voicesLoaded: false,
      available: false,
      matchedVoice: null,
      reason: 'Speech output (Text-to-Speech) is not supported in this browser. Showing written reply.',
    };
  }

  const voices = refreshVoices();
  const meta = getVoiceReplyLangMeta(replyLang);
  const norm = (v: SpeechSynthesisVoice) => v.lang.toLowerCase().replace('_', '-');

  if (replyLang === 'raj') {
    const rajVoice = voices.find((v) => meta.ttsPrefixes.some((p) => norm(v).startsWith(p))) || null;
    if (!rajVoice) {
      return {
        browserSupportsTts: true,
        voicesLoaded: voices.length > 0,
        available: false,
        matchedVoice: null,
        reason:
          'Rajasthani Text-to-Speech voice is unavailable on this browser/device. Showing written Rajasthani reply instead.',
      };
    }
    return { browserSupportsTts: true, voicesLoaded: true, available: true, matchedVoice: rajVoice };
  }

  if (voices.length === 0) {
    // Voices list not yet populated by browser; allow utterance attempt using explicit BCP-47 lang
    return {
      browserSupportsTts: true,
      voicesLoaded: false,
      available: true,
      matchedVoice: null,
    };
  }

  const prefixes = meta.ttsPrefixes;
  const exact =
    voices.find((v) => prefixes.some((p) => norm(v) === p) && /google|natural|swara|madhur/i.test(v.name)) ||
    voices.find((v) => prefixes.some((p) => norm(v) === p)) ||
    voices.find((v) => prefixes.some((p) => norm(v).startsWith(`${p}-`) || norm(v).startsWith(p))) ||
    null;

  if (!exact) {
    return {
      browserSupportsTts: true,
      voicesLoaded: true,
      available: false,
      matchedVoice: null,
      reason:
        replyLang === 'hi' || replyLang === 'hinglish'
          ? 'Hindi (hi-IN) voice pack is unavailable on this browser/device, so English speech was blocked. Showing written reply instead.'
          : `${meta.label} voice is unavailable on this browser/device. Showing written reply instead.`,
    };
  }

  return {
    browserSupportsTts: true,
    voicesLoaded: true,
    available: true,
    matchedVoice: exact,
  };
}

export interface SpeakMultilingualResult {
  started: boolean;
  voiceUnavailable: boolean;
  unavailableReason?: string;
}

export function speakMultilingualReply(
  text: string,
  replyLang: ResolvedVoiceReplyLanguage,
  options?: SpeakResponseOptions
): SpeakMultilingualResult {
  if (!shouldSpeakAsAnswer(text)) {
    options?.onEnd?.();
    return { started: false, voiceUnavailable: false };
  }

  const check = checkVoiceAvailabilityForReplyLang(replyLang);
  if (!check.browserSupportsTts || !check.available) {
    emitTtsState({
      supported: check.browserSupportsTts,
      status: 'idle',
      currentText: '',
      lastText: text.trim(),
      activeVoiceName: null,
      activeVoiceLang: null,
      usedHindiVoice: false,
      isFallbackVoice: false,
      voiceUnavailableForLang: replyLang,
      errorMessage: check.reason || 'Voice unavailable for selected language.',
      voicesCount: refreshVoices().length,
    });
    options?.onError?.();
    return {
      started: false,
      voiceUnavailable: true,
      unavailableReason: check.reason,
    };
  }

  const cleanText = text.trim();
  const isHiLike = replyLang === 'hi' || replyLang === 'hinglish';
  const normalizedForSpeech = isHiLike
    ? cleanText
        .replace(/₹\s*(\d[\d,]*)/g, (_m, num: string) => `${num.replace(/,/g, '')} रुपये`)
        .replace(/\brupaye\b/gi, 'रुपये')
        .replace(/·/g, ', ')
        .replace(/\s+/g, ' ')
        .trim()
    : cleanText
        .replace(/₹\s*(\d[\d,]*)/g, (_m, num: string) => `${num.replace(/,/g, '')} rupees`)
        .replace(/·/g, ', ')
        .replace(/\s+/g, ' ')
        .trim();

  const targetBcp47 = check.matchedVoice?.lang || getVoiceReplyLangMeta(replyLang).ttsPrefixes[0] || 'hi-IN';

  clearTimers();
  softPausedRemainingText = null;
  activeOnEndCallback = null;
  activeOnErrorCallback = null;
  sessionNonce += 1;
  const myNonce = sessionNonce;

  const synth = window.speechSynthesis;
  const startUtterance = () => {
    if (myNonce !== sessionNonce) return;
    const utterance = new SpeechSynthesisUtterance(normalizedForSpeech);
    if (check.matchedVoice) {
      utterance.voice = check.matchedVoice;
      utterance.lang = check.matchedVoice.lang;
    } else {
      utterance.lang = targetBcp47;
    }
    utterance.rate = 0.96;
    utterance.pitch = 1;
    utterance.volume = 1;

    activeSpeakFullText = normalizedForSpeech;
    activeSpeakLang = isHiLike ? 'hi' : 'en';
    lastCharIndex = 0;
    softPausedRemainingText = null;
    activeUtteranceRef = utterance;
    activeOnEndCallback = options?.onEnd || null;
    activeOnErrorCallback = options?.onError || null;

    emitTtsState({
      supported: true,
      status: 'speaking',
      currentText: cleanText,
      lastText: cleanText,
      activeVoiceName: check.matchedVoice?.name || `System (${utterance.lang})`,
      activeVoiceLang: utterance.lang,
      usedHindiVoice: isHiLike,
      isFallbackVoice: false,
      voiceUnavailableForLang: null,
      errorMessage: null,
      voicesCount: refreshVoices().length,
    });

    utterance.onboundary = (event) => {
      if (myNonce !== sessionNonce) return;
      if (typeof event.charIndex === 'number' && event.charIndex >= 0) {
        lastCharIndex = event.charIndex;
      }
    };
    utterance.onpause = () => {
      if (myNonce !== sessionNonce) return;
      emitTtsState({ status: 'paused' });
    };
    utterance.onresume = () => {
      if (myNonce !== sessionNonce) return;
      emitTtsState({ status: 'speaking' });
    };
    utterance.onend = () => {
      if (myNonce !== sessionNonce || softPausedRemainingText !== null) return;
      clearTimers();
      activeUtteranceRef = null;
      const cb = activeOnEndCallback;
      activeOnEndCallback = null;
      activeOnErrorCallback = null;
      emitTtsState({ status: 'idle', currentText: '' });
      cb?.();
    };
    utterance.onerror = (event) => {
      if (myNonce !== sessionNonce || softPausedRemainingText !== null) return;
      if (event.error === 'interrupted' || event.error === 'canceled') {
        clearTimers();
        activeUtteranceRef = null;
        activeOnEndCallback = null;
        activeOnErrorCallback = null;
        emitTtsState({ status: 'idle', currentText: '' });
        return;
      }
      clearTimers();
      activeUtteranceRef = null;
      const errCb = activeOnErrorCallback;
      activeOnEndCallback = null;
      activeOnErrorCallback = null;
      emitTtsState({
        status: 'idle',
        currentText: '',
        voiceUnavailableForLang: replyLang,
        errorMessage: `Voice output unavailable for ${getVoiceReplyLangMeta(replyLang).label}. Showing written reply.`,
      });
      errCb?.();
    };

    try {
      if (synth.paused) synth.resume();
      synth.speak(utterance);
      startDesktopChromeWatchdog();
    } catch {
      const errCb = activeOnErrorCallback;
      activeOnEndCallback = null;
      activeOnErrorCallback = null;
      emitTtsState({
        status: 'idle',
        currentText: '',
        voiceUnavailableForLang: replyLang,
        errorMessage: 'Speech output could not start on this device.',
      });
      errCb?.();
    }
  };

  if (synth.speaking || synth.pending || synth.paused) {
    try {
      synth.cancel();
    } catch {
      // ignore
    }
    speakDelayTimer = setTimeout(startUtterance, 55);
  } else {
    startUtterance();
  }

  return { started: true, voiceUnavailable: false };
}

export function getAvailableTtsVoiceForLang(bcp47Lang: string): {
  supported: boolean;
  voice: SpeechSynthesisVoice | null;
  exactMatch: boolean;
} {
  if (!isSpeechSynthesisSupported()) {
    return { supported: false, voice: null, exactMatch: false };
  }
  const voices = refreshVoices();
  const target = bcp47Lang.toLowerCase().replace('_', '-');
  const base = target.split('-')[0];
  const norm = (v: SpeechSynthesisVoice) => v.lang.toLowerCase().replace('_', '-');

  const exact =
    voices.find((v) => norm(v) === target && /google|natural/i.test(v.name)) ||
    voices.find((v) => norm(v) === target) ||
    voices.find((v) => norm(v).startsWith(`${base}-`) || norm(v) === base) ||
    null;

  if (exact) {
    return { supported: true, voice: exact, exactMatch: true };
  }
  return {
    supported: voices.length > 0,
    voice: null,
    exactMatch: false,
  };
}

export const speakTextInLanguage = (
  text: string,
  bcp47Lang: string,
  options?: SpeakResponseOptions & { onUnavailableVoice?: () => void }
): boolean => {
  if (!isSpeechSynthesisSupported()) {
    options?.onError?.();
    return false;
  }
  if (!shouldSpeakAsAnswer(text)) {
    options?.onEnd?.();
    return false;
  }

  const base = bcp47Lang.toLowerCase().split('-')[0];
  if (base === 'hi' || base === 'en') {
    return speakResponse(text, base === 'hi' ? 'hi' : 'en', options);
  }

  const cleanText = text.trim();
  const match = getAvailableTtsVoiceForLang(bcp47Lang);
  if (!match.exactMatch && refreshVoices().length > 0) {
    options?.onUnavailableVoice?.();
    emitTtsState({
      supported: true,
      status: 'idle',
      currentText: '',
      lastText: cleanText,
      activeVoiceName: null,
      activeVoiceLang: null,
      usedHindiVoice: false,
      isFallbackVoice: false,
      errorMessage: `Voice output is unavailable for ${bcp47Lang} on this browser/device.`,
      voicesCount: refreshVoices().length,
    });
    options?.onError?.();
    return false;
  }

  const normalizedForSpeech = cleanText
    .replace(/₹\s*(\d[\d,]*)/g, (_m, num: string) => `${num.replace(/,/g, '')} rupees`)
    .replace(/·/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();

  clearTimers();
  softPausedRemainingText = null;
  activeOnEndCallback = null;
  activeOnErrorCallback = null;
  sessionNonce += 1;
  const myNonce = sessionNonce;

  const synth = window.speechSynthesis;
  const runUtterance = () => {
    if (myNonce !== sessionNonce) return;
    const utterance = new SpeechSynthesisUtterance(normalizedForSpeech);
    if (match.voice && match.exactMatch) {
      utterance.voice = match.voice;
      utterance.lang = match.voice.lang;
    } else {
      utterance.lang = bcp47Lang;
    }
    utterance.rate = 0.96;
    utterance.pitch = 1;
    utterance.volume = 1;

    activeSpeakFullText = normalizedForSpeech;
    activeSpeakLang = 'en';
    lastCharIndex = 0;
    softPausedRemainingText = null;
    activeUtteranceRef = utterance;
    activeOnEndCallback = options?.onEnd || null;
    activeOnErrorCallback = options?.onError || null;

    emitTtsState({
      supported: true,
      status: 'speaking',
      currentText: cleanText,
      lastText: cleanText,
      activeVoiceName: match.exactMatch && match.voice ? match.voice.name : `System (${bcp47Lang})`,
      activeVoiceLang: utterance.lang,
      usedHindiVoice: false,
      isFallbackVoice: !match.exactMatch,
      voiceUnavailableForLang: null,
      errorMessage: null,
      voicesCount: refreshVoices().length,
    });

    utterance.onboundary = (event) => {
      if (myNonce !== sessionNonce) return;
      if (typeof event.charIndex === 'number' && event.charIndex >= 0) {
        lastCharIndex = event.charIndex;
      }
    };

    utterance.onend = () => {
      if (myNonce !== sessionNonce || softPausedRemainingText !== null) return;
      clearTimers();
      activeUtteranceRef = null;
      const cb = activeOnEndCallback;
      activeOnEndCallback = null;
      activeOnErrorCallback = null;
      emitTtsState({ status: 'idle', currentText: '' });
      cb?.();
    };

    utterance.onerror = (event) => {
      if (myNonce !== sessionNonce || softPausedRemainingText !== null) return;
      if (event.error === 'interrupted' || event.error === 'canceled') {
        clearTimers();
        activeUtteranceRef = null;
        activeOnEndCallback = null;
        activeOnErrorCallback = null;
        emitTtsState({ status: 'idle', currentText: '' });
        return;
      }
      clearTimers();
      activeUtteranceRef = null;
      const errCb = activeOnErrorCallback;
      activeOnEndCallback = null;
      activeOnErrorCallback = null;
      emitTtsState({
        status: 'idle',
        currentText: '',
        errorMessage: `Voice playback unavailable for ${bcp47Lang}.`,
      });
      errCb?.();
    };

    try {
      if (synth.paused) synth.resume();
      synth.speak(utterance);
      startDesktopChromeWatchdog();
    } catch {
      const errCb = activeOnErrorCallback;
      activeOnEndCallback = null;
      activeOnErrorCallback = null;
      emitTtsState({ status: 'idle', currentText: '', errorMessage: 'Speech output could not start.' });
      errCb?.();
    }
  };

  if (synth.speaking || synth.pending || synth.paused) {
    try {
      synth.cancel();
    } catch {
      // ignore
    }
    speakDelayTimer = setTimeout(runUtterance, 55);
  } else {
    runUtterance();
  }
  return true;
};

