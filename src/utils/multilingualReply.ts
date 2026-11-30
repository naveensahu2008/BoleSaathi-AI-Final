import {
  Language,
  ResolvedVoiceReplyLanguage,
  ShopTransactionType,
  TransactionLineItem,
  VoiceReplyLanguage,
} from '../types';
import { formatINR } from './storage';
import { OutstandingFilterResult } from './balanceFilter';

export interface VoiceReplyLanguageMeta {
  id: VoiceReplyLanguage;
  label: string;
  nativeLabel: string;
  sttLang: string;
  ttsPrefixes: string[];
  experimentalSupport?: boolean;
  supportNote?: string;
}

export const VOICE_REPLY_LANGUAGE_OPTIONS: VoiceReplyLanguageMeta[] = [
  {
    id: 'auto',
    label: 'Auto Detect Language',
    nativeLabel: 'Auto Detect',
    sttLang: 'hi-IN',
    ttsPrefixes: ['hi-in', 'hi', 'en-in', 'en'],
  },
  {
    id: 'hi',
    label: 'Hindi (हिन्दी)',
    nativeLabel: 'हिन्दी',
    sttLang: 'hi-IN',
    ttsPrefixes: ['hi-in', 'hi'],
  },
  {
    id: 'hinglish',
    label: 'Hinglish (Hindi + English)',
    nativeLabel: 'Hinglish',
    sttLang: 'hi-IN',
    ttsPrefixes: ['hi-in', 'hi'],
  },
  {
    id: 'en',
    label: 'English',
    nativeLabel: 'English',
    sttLang: 'en-IN',
    ttsPrefixes: ['en-in', 'en-gb', 'en-us', 'en'],
  },
  {
    id: 'gu',
    label: 'Gujarati (ગુજરાતી)',
    nativeLabel: 'ગુજરાતી',
    sttLang: 'gu-IN',
    ttsPrefixes: ['gu-in', 'gu'],
  },
  {
    id: 'pa',
    label: 'Punjabi (ਪੰਜਾਬੀ)',
    nativeLabel: 'ਪੰਜਾਬੀ',
    sttLang: 'pa-IN',
    ttsPrefixes: ['pa-in', 'pa'],
  },
  {
    id: 'mr',
    label: 'Marathi (मराठी)',
    nativeLabel: 'मराठी',
    sttLang: 'mr-IN',
    ttsPrefixes: ['mr-in', 'mr'],
  },
  {
    id: 'bn',
    label: 'Bengali (বাংলা)',
    nativeLabel: 'বাংলা',
    sttLang: 'bn-IN',
    ttsPrefixes: ['bn-in', 'bn-bd', 'bn'],
  },
  {
    id: 'ta',
    label: 'Tamil (தமிழ்)',
    nativeLabel: 'தமிழ்',
    sttLang: 'ta-IN',
    ttsPrefixes: ['ta-in', 'ta'],
  },
  {
    id: 'te',
    label: 'Telugu (తెలుగు)',
    nativeLabel: 'తెలుగు',
    sttLang: 'te-IN',
    ttsPrefixes: ['te-in', 'te'],
  },
  {
    id: 'raj',
    label: 'Rajasthani (राजस्थानी - where supported)',
    nativeLabel: 'राजस्थानी',
    sttLang: 'hi-IN',
    ttsPrefixes: ['raj-in', 'raj'],
    experimentalSupport: true,
    supportNote: 'Browser speech voices rarely support Rajasthani directly; written replies are shown cleanly.',
  },
];

export function getVoiceReplyLangMeta(id: VoiceReplyLanguage): VoiceReplyLanguageMeta {
  return VOICE_REPLY_LANGUAGE_OPTIONS.find((o) => o.id === id) || VOICE_REPLY_LANGUAGE_OPTIONS[0];
}

const SCRIPT_MATCHERS: Array<{ lang: ResolvedVoiceReplyLanguage; regex: RegExp; label: string }> = [
  { lang: 'gu', regex: /[\u0A80-\u0AFF]/, label: 'Gujarati' },
  { lang: 'pa', regex: /[\u0A00-\u0A7F]/, label: 'Punjabi' },
  { lang: 'bn', regex: /[\u0980-\u09FF]/, label: 'Bengali' },
  { lang: 'ta', regex: /[\u0B80-\u0BFF]/, label: 'Tamil' },
  { lang: 'te', regex: /[\u0C00-\u0C7F]/, label: 'Telugu' },
];

const MARATHI_DEVANAGARI_REGEX =
  /(?:आहे|आहेत|नाही|मला|तुम्ही|किती|पाहिजे|द्या|घ्या|हवे|हवी|काय|सांगा|साखर|तांदूळ|गहू|पीठ|हिशोब|नवीन)/;

const RAJASTHANI_DEVANAGARI_REGEX =
  /(?:खम्मा|घणी|पधारो|म्हारो|थारो|म्हारे|थारे|कतरा|काँई|कांई|छै|कोनी|बाकी छै|बणायो|लिख द्यो)/;

const RAJASTHANI_ROMAN_REGEX =
  /\b(?:khamma|ghani|padharo|mharo|tharo|mhare|thare|katra|koni|chhe|baisa|banna|likh dyo)\b/i;

const HINGLISH_ROMAN_LEXICON = new Set([
  'namaste', 'kya', 'kitna', 'kitne', 'kitni', 'kaun', 'kin', 'kis', 'kiska', 'kisko',
  'udhaar', 'udhar', 'baki', 'baaki', 'bakaya', 'jama', 'nakad', 'khata', 'khate',
  'grahak', 'dukaan', 'samaan', 'saman', 'bikri', 'hisab', 'kul', 'naya', 'banao',
  'jodo', 'likh', 'likho', 'batao', 'dikhao', 'karo', 'diya', 'liya', 'kiye', 'kiya',
  'rupaye', 'rupaya', 'paise', 'jyada', 'zyada', 'adhik', 'kam', 'barabar', 'sabse',
  'aaj', 'kal', 'pichli', 'baar', 'kharida', 'chini', 'cheeni', 'daal', 'dal', 'atta',
  'aata', 'chawal', 'tel', 'namak', 'chai', 'doodh', 'haan', 'han', 'nahi', 'naa',
  'ka', 'ki', 'ke', 'ko', 'ne', 'se', 'me', 'mein', 'par', 'pe', 'hai', 'hain', 'ho',
  'tha', 'thi', 'the', 'wala', 'wale', 'wali', 'chahiye', 'de', 'do', 'dijiye', 'kar',
  'kardo', 'bhi', 'aur', 'ya', 'abhi', 'kitnaa', 'baat', 'jawab', 'bolo',
]);

const REGIONAL_ROMAN_CUES: Array<{ lang: ResolvedVoiceReplyLanguage; regex: RegExp }> = [
  { lang: 'gu', regex: /\b(?:kem cho|ketla|khand|bhav su|su bhav|chhe|aapo|joiye|rupiya|maru|tame|baki che)\b/i },
  { lang: 'pa', regex: /\b(?:sat sri akal|ki rate|kini|chahida|tusi|hega|dass|baaki hai|udhaar dasso)\b/i },
  { lang: 'mr', regex: /\b(?:kasa ahat|kiti|pahije|aahe|nahi|mala|dya|sakhar|taandul|hisob|baki aahe)\b/i },
  { lang: 'bn', regex: /\b(?:kemon achen|koto|daam|chhini|lagbe|din|achen|taka|baki ache)\b/i },
  { lang: 'ta', regex: /\b(?:vanakkam|evvalavu|sarkkarai|arisi|venum|vilai|irukka|kudunga|baaki)\b/i },
  { lang: 'te', regex: /\b(?:namaskaram|entha|dhara|kavali|ivvandi|biyyam|chakkera|undi|baki entha)\b/i },
];

export interface DetectedVoiceLanguageResult {
  lang: ResolvedVoiceReplyLanguage;
  confidence: 'script' | 'lexicon' | 'fallback';
  label: string;
}

export function detectVoiceReplyLanguage(
  rawText: string,
  fallbackLang: ResolvedVoiceReplyLanguage = 'hinglish'
): DetectedVoiceLanguageResult {
  const clean = rawText.trim();
  if (!clean) {
    return {
      lang: fallbackLang,
      confidence: 'fallback',
      label: getVoiceReplyLangMeta(fallbackLang).nativeLabel,
    };
  }

  for (const s of SCRIPT_MATCHERS) {
    if (s.regex.test(clean)) {
      return { lang: s.lang, confidence: 'script', label: s.label };
    }
  }

  if (/[\u0900-\u097F]/.test(clean)) {
    if (RAJASTHANI_DEVANAGARI_REGEX.test(clean)) {
      return { lang: 'raj', confidence: 'lexicon', label: 'राजस्थानी' };
    }
    if (MARATHI_DEVANAGARI_REGEX.test(clean)) {
      return { lang: 'mr', confidence: 'lexicon', label: 'मराठी' };
    }
    return { lang: 'hi', confidence: 'script', label: 'हिन्दी' };
  }

  if (RAJASTHANI_ROMAN_REGEX.test(clean)) {
    return { lang: 'raj', confidence: 'lexicon', label: 'Rajasthani' };
  }

  for (const r of REGIONAL_ROMAN_CUES) {
    if (r.regex.test(clean)) {
      return {
        lang: r.lang,
        confidence: 'lexicon',
        label: getVoiceReplyLangMeta(r.lang).nativeLabel,
      };
    }
  }

  const tokens = clean
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  let hinglishHits = 0;
  for (const tok of tokens) {
    if (HINGLISH_ROMAN_LEXICON.has(tok)) {
      hinglishHits += 1;
    }
  }

  // Even a single strong Hinglish word combined with Indian shop/balance phrasing triggers Hinglish
  if (
    hinglishHits >= 2 ||
    (hinglishHits === 1 &&
      /\b(?:udhaar|udhar|baki|baaki|bakaya|jama|khata|khate|rupaye|banao|batao|dikhao|jodo|namaste|haan|nahi)\b/i.test(
        clean
      ))
  ) {
    return { lang: 'hinglish', confidence: 'lexicon', label: 'Hinglish' };
  }

  if (/[a-zA-Z]/.test(clean)) {
    return { lang: 'en', confidence: 'script', label: 'English' };
  }

  return {
    lang: fallbackLang,
    confidence: 'fallback',
    label: getVoiceReplyLangMeta(fallbackLang).nativeLabel,
  };
}

export function resolveEffectiveReplyLanguage(
  preference: VoiceReplyLanguage,
  userUtterance: string,
  appLanguage: Language
): ResolvedVoiceReplyLanguage {
  if (preference !== 'auto') {
    return preference;
  }
  return detectVoiceReplyLanguage(userUtterance, appLanguage === 'hi' ? 'hi' : 'en').lang;
}

export function detectVoiceReplyLanguageSwitch(rawText: string): VoiceReplyLanguage | null {
  const lower = rawText.toLowerCase().trim();
  const hasSwitchCue =
    /\b(?:language|bhasha|reply|speak|bol|bolo|baat|jawab|switch|change|set|karo|kardo|kar do|badlo)\b|भाषा|बोलो|जवाब|बदलो/i.test(
      lower
    );
  if (!hasSwitchCue) return null;

  if (/\b(?:auto\s*detect|automatic|अपने आप|ऑटो)\b/i.test(lower)) return 'auto';
  if (/\b(?:hinglish|हिंग्लिश|roman\s*hindi)\b/i.test(lower)) return 'hinglish';
  if (/\b(?:gujarati|ગુજરાતી|गुजराती)\b/i.test(lower)) return 'gu';
  if (/\b(?:punjabi|ਪੰਜਾਬੀ|पंजाबी)\b/i.test(lower)) return 'pa';
  if (/\b(?:marathi|मराठी)\b/i.test(lower)) return 'mr';
  if (/\b(?:bengali|bangla|বাংলা|बंगाली|बांग्ला)\b/i.test(lower)) return 'bn';
  if (/\b(?:tamil|தமிழ்|तमिल)\b/i.test(lower)) return 'ta';
  if (/\b(?:telugu|తెలుగు|तेलुगु)\b/i.test(lower)) return 'te';
  if (/\b(?:rajasthani|marwari|राजस्थानी|मारवाड़ी)\b/i.test(lower)) return 'raj';
  if (/\b(?:hindi|हिन्दी|हिंदी)\b/i.test(lower)) return 'hi';
  if (/\b(?:english|अंग्रेजी|अंग्रेज़ी|इंग्लिश)\b/i.test(lower)) return 'en';

  return null;
}

export function isUiHindiPreference(lang: ResolvedVoiceReplyLanguage, appLang: Language): boolean {
  if (lang === 'hi') return true;
  if (lang === 'en' || lang === 'hinglish') return false;
  return appLang === 'hi';
}

/* ==================== DETERMINISTIC MULTILINGUAL REPLY FORMATTERS ==================== */

export function getConfirmationQuestionText(lang: ResolvedVoiceReplyLanguage): string {
  switch (lang) {
    case 'hi':
      return 'क्या मैं इसे सेव कर दूँ? हाँ या नहीं?';
    case 'hinglish':
      return 'Kya main ise save kar doon? Haan ya Nahi?';
    case 'gu':
      return 'શું હું આ સેવ કરી દઉં? હા કે ના?';
    case 'pa':
      return 'ਕੀ ਮੈਂ ਇਹ ਸੇਵ ਕਰ ਦਿਆਂ? ਹਾਂ ਜਾਂ ਨਹੀਂ?';
    case 'mr':
      return 'मी हे सेव्ह करू का? हो किंवा नाही?';
    case 'bn':
      return 'আমি কি এটি সেভ করব? হ্যাঁ না না?';
    case 'ta':
      return 'இதை சேமிக்கவா? ஆம் அல்லது இல்லை?';
    case 'te':
      return 'దీన్ని సేవ్ చేయమంటారా? అవును లేదా కాదు?';
    case 'raj':
      return 'काँई मैं इने सेव कर द्यूँ? हाँ या कोनी?';
    case 'en':
    default:
      return 'Should I save this? Yes or No?';
  }
}

export function getCancelledReplyText(lang: ResolvedVoiceReplyLanguage): string {
  switch (lang) {
    case 'hi':
      return 'रद्द कर दिया गया — कुछ भी सेव नहीं किया गया।';
    case 'hinglish':
      return 'Cancel kar diya gaya — kuch bhi save nahi kiya gaya.';
    case 'gu':
      return 'રદ કરવામાં આવ્યું — કંઈ પણ સેવ થયું નથી.';
    case 'pa':
      return 'ਰੱਦ ਕਰ ਦਿੱਤਾ ਗਿਆ — ਕੁਝ ਵੀ ਸੇਵ ਨਹੀਂ ਕੀਤਾ ਗਿਆ।';
    case 'mr':
      return 'रद्द केले आहे — काहीही सेव्ह केले नाही.';
    case 'bn':
      return 'বাতিল করা হয়েছে — কিছুই সেভ করা হয়নি।';
    case 'ta':
      return 'ரத்து செய்யப்பட்டது — எதுவும் சேமிக்கப்படவில்லை.';
    case 'te':
      return 'రద్దు చేయబడింది — ఏమీ సేవ్ చేయబడలేదు.';
    case 'raj':
      return 'रद्द कर दियो गयो — कांई भी सेव कोनी करयो।';
    case 'en':
    default:
      return 'Cancelled — nothing was saved.';
  }
}

export function getUnclearConfirmationText(lang: ResolvedVoiceReplyLanguage): string {
  switch (lang) {
    case 'hi':
      return 'स्पष्ट समझ नहीं आया। कृपया "हाँ" या "नहीं" बोलें, या नीचे बटन दबाएं।';
    case 'hinglish':
      return 'Saaf samajh nahi aaya. Kripya "Haan" ya "Nahi" bolein, ya neeche button dabayein.';
    case 'gu':
      return 'સ્પષ્ટ સમજાયું નહીં. કૃપા કરીને "હા" અથવા "ના" બોલો, અથવા નીચેનું બટન દબાવો.';
    case 'pa':
      return 'ਸਾਫ਼ ਸਮਝ ਨਹੀਂ ਆਇਆ। ਕਿਰਪਾ ਕਰਕੇ "ਹਾਂ" ਜਾਂ "ਨਹੀਂ" ਬੋਲੋ, ਜਾਂ ਹੇਠਾਂ ਬਟਨ ਦਬਾਓ।';
    case 'mr':
      return 'स्पष्ट समजले नाही. कृपया "हो" किंवा "नाही" बोला, किंवा खालील बटण दाबा.';
    case 'bn':
      return 'পরিষ্কার বোঝা যায়নি। অনুগ্রহ করে "হ্যাঁ" বা "না" বলুন, অথবা নিচের বোতামে চাপ দিন।';
    case 'ta':
      return 'தெளிவாகப் புரியவில்லை. "ஆம்" அல்லது "இல்லை" எனச் சொல்லவும், அல்லது கீழே உள்ள பொத்தானை அழுத்தவும்.';
    case 'te':
      return 'స్పష్టంగా అర్థం కాలేదు. దయచేసి "అవును" లేదా "కాదు" అని చెప్పండి, లేదా క్రింది బటన్ నొక్కండి.';
    case 'raj':
      return 'साफ़ समझ कोनी आयो। कृपया "हाँ" या "कोनी" बोलो, या नीचे बटन दबाओ।';
    case 'en':
    default:
      return 'Your response was unclear. Please say "Yes" or "No", or tap Confirm or Cancel below.';
  }
}

export function buildUnclearCustomerNameReply(lang: ResolvedVoiceReplyLanguage): string {
  switch (lang) {
    case 'hi':
      return 'ग्राहक का नाम स्पष्ट नहीं हुआ। कृपया ग्राहक का नाम दोबारा बोलें या नीचे लिखें।';
    case 'hinglish':
      return 'Customer ka naam saaf nahi hua. Kripya customer ka naam dobara bolein ya neeche likhein.';
    case 'gu':
      return 'ગ્રાહકનું નામ સ્પષ્ટ થયું નથી. કૃપા કરીને ગ્રાહકનું નામ ફરી બોલો અથવા નીચે લખો.';
    case 'pa':
      return 'ਗਾਹਕ ਦਾ ਨਾਮ ਸਾਫ਼ ਨਹੀਂ ਹੋਇਆ। ਕਿਰਪਾ ਕਰਕੇ ਗਾਹਕ ਦਾ ਨਾਮ ਦੁਬਾਰਾ ਬੋਲੋ ਜਾਂ ਹੇਠਾਂ ਲਿਖੋ।';
    case 'mr':
      return 'ग्राहकाचे नाव स्पष्ट झाले नाही. कृपया ग्राहकाचे नाव पुन्हा बोला किंवा खाली टाइप करा.';
    case 'bn':
      return 'গ্রাহকের নাম পরিষ্কার বোঝা যায়নি। অনুগ্রহ করে গ্রাহকের নাম আবার বলুন বা নিচে লিখুন।';
    case 'ta':
      return 'வாடிக்கையாளர் பெயர் தெளிவாக இல்லை. தயவுசெய்து பெயரை மீண்டும் சொல்லவும் அல்லது கீழே தட்டச்சு செய்யவும்.';
    case 'te':
      return 'కస్టమర్ పేరు స్పష్టంగా లేదు. దయచేసి పేరును మళ్లీ చెప్పండి లేదా క్రింద టైప్ చేయండి.';
    case 'raj':
      return 'ग्राहक रो नाम साफ़ कोनी सुण्यो। कृपया ग्राहक रो नाम फेर सूं बोलो या नीचे लिखो।';
    case 'en':
    default:
      return 'Customer name was unclear. Please repeat the customer name or type it below.';
  }
}

export function buildCustomerSummaryReply(params: {
  custName: string;
  phoneNum: string;
  nextCustId: string;
  pendingItems: TransactionLineItem[];
  lang: ResolvedVoiceReplyLanguage;
  address?: string;
}): string {
  const { custName, phoneNum, nextCustId, pendingItems, lang, address } = params;
  const ask = getConfirmationQuestionText(lang);
  const itemsList = pendingItems.map((i) => `${i.quantity} ${i.unit} ${i.productName}`).join(', ');
  const cleanAddr = address?.trim() || '';

  switch (lang) {
    case 'hi': {
      const m = phoneNum ? `मोबाइल नंबर ${phoneNum}` : 'बिना मोबाइल नंबर';
      const a = cleanAddr ? `, पता: ${cleanAddr}` : '';
      const it = itemsList ? ` साथ में सामान: ${itemsList}।` : '';
      return `नया ग्राहक ${custName} (${nextCustId}), ${m}${a} जोड़ना है।${it} ${ask}`;
    }
    case 'hinglish': {
      const m = phoneNum ? `mobile number ${phoneNum}` : 'bina mobile number';
      const a = cleanAddr ? `, pata: ${cleanAddr}` : '';
      const it = itemsList ? ` Saath mein samaan: ${itemsList}.` : '';
      return `Naya customer ${custName} (${nextCustId}), ${m}${a} jodna hai.${it} ${ask}`;
    }
    case 'gu':
      return `નવો ગ્રાહક ${custName} (${nextCustId}), ${phoneNum ? `મોબાઇલ ${phoneNum}` : 'મોબાઇલ વગર'}${cleanAddr ? `, સરનામું: ${cleanAddr}` : ''} ઉમેરવાનો છે. ${ask}`;
    case 'pa':
      return `ਨਵਾਂ ਗਾਹਕ ${custName} (${nextCustId}), ${phoneNum ? `ਮੋਬਾਈਲ ${phoneNum}` : 'ਬਿਨਾਂ ਮੋਬਾਈਲ'}${cleanAddr ? `, ਪਤਾ: ${cleanAddr}` : ''} ਜੋੜਨਾ ਹੈ। ${ask}`;
    case 'mr':
      return `नवीन ग्राहक ${custName} (${nextCustId}), ${phoneNum ? `मोबाईल ${phoneNum}` : 'मोबाईलशिवाय'}${cleanAddr ? `, पत्ता: ${cleanAddr}` : ''} जोडायचा आहे. ${ask}`;
    case 'bn':
      return `নতুন গ্রাহক ${custName} (${nextCustId}), ${phoneNum ? `মোবাইল ${phoneNum}` : 'মোবাইল ছাড়া'}${cleanAddr ? `, ঠিকানা: ${cleanAddr}` : ''} যোগ করতে হবে। ${ask}`;
    case 'ta':
      return `புதிய வாடிக்கையாளர் ${custName} (${nextCustId}), ${phoneNum ? `மொபைல் ${phoneNum}` : 'மொபைல் இல்லாமல்'}${cleanAddr ? `, முகவரி: ${cleanAddr}` : ''} சேர்க்க வேண்டும். ${ask}`;
    case 'te':
      return `కొత్త కస్టమర్ ${custName} (${nextCustId}), ${phoneNum ? `మొబైల్ ${phoneNum}` : 'మొబైల్ లేకుండా'}${cleanAddr ? `, చిరునామా: ${cleanAddr}` : ''} జోడించాలి. ${ask}`;
    case 'raj':
      return `नयो ग्राहक ${custName} (${nextCustId}), ${phoneNum ? `मोबाइल ${phoneNum}` : 'बिना मोबाइल'}${cleanAddr ? `, पतो: ${cleanAddr}` : ''} जोड़णो छै। ${ask}`;
    case 'en':
    default: {
      const m = phoneNum ? `mobile number ${phoneNum}` : 'without mobile number';
      const a = cleanAddr ? `, address: ${cleanAddr}` : '';
      const it = itemsList ? ` With items: ${itemsList}.` : '';
      return `New customer ${custName} (${nextCustId}), ${m}${a}.${it} ${ask}`;
    }
  }
}

export function buildTransactionSummaryReply(params: {
  txType: ShopTransactionType;
  customerName: string;
  amountNum: number;
  items: TransactionLineItem[];
  noteText: string;
  prevBalance: number;
  nextBalance: number;
  lang: ResolvedVoiceReplyLanguage;
}): string {
  const { txType, customerName, amountNum, items, noteText, prevBalance, nextBalance, lang } = params;
  const itemsSummary =
    items.length > 0 ? items.map((li) => `${li.quantity} ${li.unit} ${li.productName}`).join(', ') : noteText || '';
  const ask = getConfirmationQuestionText(lang);

  switch (lang) {
    case 'hi': {
      const typeLabel = txType === 'udhaar' ? 'उधार बिक्री' : txType === 'payment' ? 'भुगतान जमा' : 'नकद बिक्री';
      const balPart =
        txType === 'cash_sale'
          ? `ग्राहक का बाकी ${nextBalance} रुपये ही रहेगा।`
          : `पिछला बकाया ${prevBalance} रुपये था और नया बकाया ${nextBalance} रुपये होगा।`;
      return `${customerName} के लिए ${amountNum} रुपये की ${typeLabel}${itemsSummary ? `, विवरण: ${itemsSummary}` : ''}। ${balPart} ${ask}`;
    }
    case 'hinglish': {
      const typeLabel = txType === 'udhaar' ? 'Udhaar bikri' : txType === 'payment' ? 'payment jama' : 'cash bikri';
      const balPart =
        txType === 'cash_sale'
          ? `Customer ka baki ₹${nextBalance} hi rahega.`
          : `Pichla bakaya ₹${prevBalance} tha aur naya bakaya ₹${nextBalance} hoga.`;
      return `${customerName} ke liye ₹${amountNum} ki ${typeLabel}${itemsSummary ? `, items: ${itemsSummary}` : ''}. ${balPart} ${ask}`;
    }
    case 'gu': {
      const typeLabel = txType === 'udhaar' ? 'ઉધાર' : txType === 'payment' ? 'ચુકવણી જમા' : 'રોકડ વેચાણ';
      return `${customerName} માટે ₹${amountNum} ની ${typeLabel} એન્ટ્રી. નવું બાકી: ₹${nextBalance}. ${ask}`;
    }
    case 'pa': {
      const typeLabel = txType === 'udhaar' ? 'ਉਧਾਰ' : txType === 'payment' ? 'ਭੁਗਤਾਨ ਜਮ੍ਹਾ' : 'ਨਕਦ ਵਿਕਰੀ';
      return `${customerName} ਲਈ ₹${amountNum} ਦੀ ${typeLabel} ਐਂਟਰੀ। ਨਵਾਂ ਬਕਾਇਆ: ₹${nextBalance}। ${ask}`;
    }
    case 'mr': {
      const typeLabel = txType === 'udhaar' ? 'उधारी' : txType === 'payment' ? 'पैसे जमा' : 'रोख विक्री';
      return `${customerName} साठी ₹${amountNum} ची ${typeLabel} नोंद. नवीन बाकी: ₹${nextBalance}. ${ask}`;
    }
    case 'bn': {
      const typeLabel = txType === 'udhaar' ? 'বাকি' : txType === 'payment' ? 'জমা' : 'নগদ বিক্রি';
      return `${customerName}-এর জন্য ₹${amountNum} ${typeLabel} এন্ট্রি। নতুন বাকি: ₹${nextBalance}। ${ask}`;
    }
    case 'ta': {
      const typeLabel = txType === 'udhaar' ? 'கடன்' : txType === 'payment' ? 'பணம் வரவு' : 'ரொக்க விற்பனை';
      return `${customerName} பெயரில் ₹${amountNum} ${typeLabel} பதிவு. புதிய பாக்கி: ₹${nextBalance}. ${ask}`;
    }
    case 'te': {
      const typeLabel = txType === 'udhaar' ? 'అప్పు' : txType === 'payment' ? 'చెల్లింపు జమ' : 'నగదు అమ్మకం';
      return `${customerName} కోసం ₹${amountNum} ${typeLabel} నమోదు. కొత్త బాకీ: ₹${nextBalance}. ${ask}`;
    }
    case 'raj': {
      const typeLabel = txType === 'udhaar' ? 'उधार' : txType === 'payment' ? 'जमा' : 'नकद बिक्री';
      return `${customerName} रै खाते में ₹${amountNum} की ${typeLabel} एंट्री। नयो बाकी: ₹${nextBalance}। ${ask}`;
    }
    case 'en':
    default: {
      const typeLabel = txType === 'udhaar' ? 'Udhaar credit sale' : txType === 'payment' ? 'payment' : 'cash sale';
      const balPart =
        txType === 'cash_sale'
          ? `Remaining Udhaar stays ₹${nextBalance}.`
          : `Previous balance was ₹${prevBalance} and updated balance will be ₹${nextBalance}.`;
      return `${typeLabel} of ₹${amountNum} for ${customerName}${itemsSummary ? `, items: ${itemsSummary}` : ''}. ${balPart} ${ask}`;
    }
  }
}

export function buildExpenseSummaryReply(
  title: string,
  amountNum: number,
  lang: ResolvedVoiceReplyLanguage
): string {
  const ask = getConfirmationQuestionText(lang);
  switch (lang) {
    case 'hi':
      return `दुकान खर्च "${title}", राशि ${amountNum} रुपये। ${ask}`;
    case 'hinglish':
      return `Dukaan kharch "${title}", rashi ₹${amountNum}. ${ask}`;
    case 'en':
      return `Shop expense "${title}" for ₹${amountNum}. ${ask}`;
    default:
      return `${title}: ₹${amountNum}. ${ask}`;
  }
}

export function buildCustomerBalanceReply(params: {
  customerName: string;
  customerId: string;
  balanceDue: number;
  totalPurchases: number;
  totalPaid: number;
  previousBalance: number;
  lang: ResolvedVoiceReplyLanguage;
}): { title: string; body: string; detail: string; spokenText: string } {
  const { customerName, customerId, balanceDue, totalPurchases, totalPaid, previousBalance, lang } = params;

  switch (lang) {
    case 'hi': {
      const body =
        balanceDue > 0
          ? `${customerName} जी का कुल बकाया ${balanceDue} रुपये है।`
          : `${customerName} जी का कोई बकाया नहीं है (0 रुपये)।`;
      return {
        title: `${customerName} · ${customerId} खाता विवरण`,
        body,
        spokenText: body,
        detail: `कुल खरीद: ${formatINR(totalPurchases)} · कुल भुगतान: ${formatINR(totalPaid)} · पिछला बकाया: ${formatINR(previousBalance)}`,
      };
    }
    case 'hinglish': {
      const body =
        balanceDue > 0
          ? `${customerName} ji ka kul bakaya ${formatINR(balanceDue)} hai.`
          : `${customerName} ji ka koi bakaya nahi hai (₹0).`;
      return {
        title: `${customerName} · ${customerId} Khata Details`,
        body,
        spokenText: body,
        detail: `Kul Kharid: ${formatINR(totalPurchases)} · Kul Jama: ${formatINR(totalPaid)} · Pichla Bakaya: ${formatINR(previousBalance)}`,
      };
    }
    case 'gu': {
      const body =
        balanceDue > 0
          ? `${customerName} નું કુલ બાકી ${formatINR(balanceDue)} છે.`
          : `${customerName} નું કોઈ બાકી નથી (₹0).`;
      return {
        title: `${customerName} · ${customerId} ખાતાની વિગત`,
        body,
        spokenText: body,
        detail: `કુલ ખરીદી: ${formatINR(totalPurchases)} · કુલ જમા: ${formatINR(totalPaid)}`,
      };
    }
    case 'pa': {
      const body =
        balanceDue > 0
          ? `${customerName} ਦਾ ਕੁੱਲ ਬਕਾਇਆ ${formatINR(balanceDue)} ਹੈ।`
          : `${customerName} ਦਾ ਕੋਈ ਬਕਾਇਆ ਨਹੀਂ ਹੈ (₹0)।`;
      return {
        title: `${customerName} · ${customerId} ਖਾਤਾ ਵੇਰਵਾ`,
        body,
        spokenText: body,
        detail: `ਕੁੱਲ ਖਰੀਦ: ${formatINR(totalPurchases)} · ਕੁੱਲ ਜਮ੍ਹਾ: ${formatINR(totalPaid)}`,
      };
    }
    case 'mr': {
      const body =
        balanceDue > 0
          ? `${customerName} यांची एकूण बाकी ${formatINR(balanceDue)} आहे.`
          : `${customerName} यांची कोणतीही बाकी नाही (₹0).`;
      return {
        title: `${customerName} · ${customerId} खाते तपशील`,
        body,
        spokenText: body,
        detail: `एकूण खरेदी: ${formatINR(totalPurchases)} · एकूण जमा: ${formatINR(totalPaid)}`,
      };
    }
    case 'bn': {
      const body =
        balanceDue > 0
          ? `${customerName}-এর মোট বাকি ${formatINR(balanceDue)}।`
          : `${customerName}-এর কোনো বাকি নেই (₹0)।`;
      return {
        title: `${customerName} · ${customerId} হিসাব`,
        body,
        spokenText: body,
        detail: `মোট কেনা: ${formatINR(totalPurchases)} · মোট জমা: ${formatINR(totalPaid)}`,
      };
    }
    case 'ta': {
      const body =
        balanceDue > 0
          ? `${customerName} அவர்களின் மொத்த பாக்கி ${formatINR(balanceDue)} உள்ளது.`
          : `${customerName} அவர்களுக்கு எந்த பாக்கியும் இல்லை (₹0).`;
      return {
        title: `${customerName} · ${customerId} கணக்கு விவரம்`,
        body,
        spokenText: body,
        detail: `மொத்த கொள்முதல்: ${formatINR(totalPurchases)} · செலுத்தியது: ${formatINR(totalPaid)}`,
      };
    }
    case 'te': {
      const body =
        balanceDue > 0
          ? `${customerName} గారి మొత్తం బాకీ ${formatINR(balanceDue)} ఉంది.`
          : `${customerName} గారికి ఎలాంటి బాకీ లేదు (₹0).`;
      return {
        title: `${customerName} · ${customerId} ఖాతా వివరాలు`,
        body,
        spokenText: body,
        detail: `మొత్తం కొనుగోలు: ${formatINR(totalPurchases)} · చెల్లింపులు: ${formatINR(totalPaid)}`,
      };
    }
    case 'raj': {
      const body =
        balanceDue > 0
          ? `${customerName} जी रो कुल बाकी ${formatINR(balanceDue)} छै।`
          : `${customerName} जी रो कोई बाकी कोनी छै (₹0)।`;
      return {
        title: `${customerName} · ${customerId} खातो हिसाब`,
        body,
        spokenText: body,
        detail: `कुल खरीद: ${formatINR(totalPurchases)} · कुल जमा: ${formatINR(totalPaid)}`,
      };
    }
    case 'en':
    default: {
      const body =
        balanceDue > 0
          ? `${customerName}'s total outstanding balance is ${balanceDue} rupees.`
          : `${customerName} has zero outstanding balance.`;
      return {
        title: `${customerName} · ${customerId} Account Balance`,
        body,
        spokenText: body,
        detail: `Total Purchases: ${formatINR(totalPurchases)} · Payments: ${formatINR(totalPaid)} · Previous Balance: ${formatINR(previousBalance)}`,
      };
    }
  }
}

export function buildOutstandingFilterMultilingualSummary(
  result: OutstandingFilterResult,
  lang: ResolvedVoiceReplyLanguage
): { title: string; body: string; spokenText: string } {
  const { criteria, rows, totalOutstanding } = result;
  const isZero = rows.length === 0;
  const topNames = rows.slice(0, 5).map((r) => `${r.customerName} (${formatINR(r.outstandingBalance)})`).join(', ');

  if (lang === 'hinglish') {
    const title = `Outstanding Filter · ${criteria.labelEn}`;
    if (isZero) {
      const body = `Aapke saved records mein ${criteria.labelEn} shart ke saath koi customer nahi mila.`;
      return { title, body, spokenText: body };
    }
    const body = `${rows.length} customer${rows.length === 1 ? '' : 's'} ka baki ${criteria.labelEn} hai — kul baki ${formatINR(totalOutstanding)}: ${topNames}.`;
    return { title, body, spokenText: body };
  }

  if (lang === 'hi') {
    const title = `बकाया फ़िल्टर · ${criteria.labelHi}`;
    if (isZero) {
      const body = `आपके सेव किए गए रिकॉर्ड में "${criteria.labelHi}" शर्त वाला कोई ग्राहक नहीं मिला।`;
      return { title, body, spokenText: body };
    }
    const spokenNames = rows.slice(0, 5).map((r) => `${r.customerName}: ${r.outstandingBalance} रुपये`).join(', ');
    const body = `${criteria.labelHi} वाले ${rows.length} ग्राहक मिले हैं — कुल बकाया ${formatINR(totalOutstanding)}।`;
    return {
      title,
      body,
      spokenText: `${criteria.labelHi} वाले ${rows.length} ग्राहक हैं, कुल बकाया ${totalOutstanding} रुपये: ${spokenNames}।`,
    };
  }

  if (lang === 'en') {
    const title = `Balance Report · ${criteria.labelEn}`;
    if (isZero) {
      const body = `No customers matched "${criteria.labelEn}" in your saved records.`;
      return { title, body, spokenText: body };
    }
    const body = `Found ${rows.length} customer${rows.length === 1 ? '' : 's'} with ${criteria.labelEn}. Total outstanding is ${formatINR(totalOutstanding)}.`;
    return {
      title,
      body,
      spokenText: `Found ${rows.length} customer${rows.length === 1 ? '' : 's'} with ${criteria.labelEn}, totaling ${totalOutstanding} rupees: ${topNames}.`,
    };
  }

  // Regional concise summaries
  const regionalEmpty: Record<string, string> = {
    gu: `તમારા સેવ કરેલા રેકોર્ડમાં આ શરત મુજબ કોઈ ગ્રાહક મળ્યો નથી.`,
    pa: `ਤੁਹਾਡੇ ਸੇਵ ਕੀਤੇ ਰਿਕਾਰਡ ਵਿੱਚ ਇਸ ਸ਼ਰਤ ਅਨੁਸਾਰ ਕੋਈ ਗਾਹਕ ਨਹੀਂ ਮਿਲਿਆ।`,
    mr: `तुमच्या सेव्ह केलेल्या रेकॉर्डमध्ये या अटीनुसार कोणताही ग्राहक सापडला नाही.`,
    bn: `আপনার সেভ করা রেকর্ডে এই শর্তে কোনো গ্রাহক পাওয়া যায়নি।`,
    ta: `உங்கள் சேமித்த பதிவுகளில் இந்த நிபந்தனைக்கு ஏற்ப வாடிக்கையாளர் யாரும் இல்லை.`,
    te: `మీరు సేవ్ చేసిన రికార్డులలో ఈ షరతుకు సరిపోయే కస్టమర్లు ఎవరూ లేరు.`,
    raj: `आपरे सेव रिकॉर्ड में इण शर्त सूं कोई ग्राहक कोनी मिल्यो।`,
  };

  if (isZero) {
    const msg = regionalEmpty[lang] || `No matching customers found.`;
    return { title: criteria.labelEn, body: msg, spokenText: msg };
  }

  const regionalFound: Record<string, string> = {
    gu: `${rows.length} ગ્રાહકો મળ્યા છે, કુલ બાકી ${formatINR(totalOutstanding)}: ${topNames}.`,
    pa: `${rows.length} ਗਾਹਕ ਮਿਲੇ ਹਨ, ਕੁੱਲ ਬਕਾਇਆ ${formatINR(totalOutstanding)}: ${topNames}।`,
    mr: `${rows.length} ग्राहक सापडले आहेत, एकूण बाकी ${formatINR(totalOutstanding)}: ${topNames}.`,
    bn: `${rows.length} জন গ্রাহক পাওয়া গেছে, মোট বাকি ${formatINR(totalOutstanding)}: ${topNames}।`,
    ta: `${rows.length} வாடிக்கையாளர்கள் உள்ளனர், மொத்த பாக்கி ${formatINR(totalOutstanding)}: ${topNames}.`,
    te: `${rows.length} కస్టమర్లు ఉన్నారు, మొత్తం బాకీ ${formatINR(totalOutstanding)}: ${topNames}.`,
    raj: `${rows.length} ग्राहक मिल्या छै, कुल बाकी ${formatINR(totalOutstanding)}: ${topNames}।`,
  };
  const msg = regionalFound[lang] || `${rows.length} customers, total ${formatINR(totalOutstanding)}.`;
  return { title: criteria.labelEn, body: msg, spokenText: msg };
}

export function buildCustomerSavedReply(
  name: string,
  id: string,
  lang: ResolvedVoiceReplyLanguage
): string {
  switch (lang) {
    case 'hi':
      return `नया ग्राहक ${name} (${id}) सफलतापूर्वक सेव हो गया।`;
    case 'hinglish':
      return `Naya customer ${name} (${id}) safaltapurvak save ho gaya hai.`;
    case 'gu':
      return `નવો ગ્રાહક ${name} (${id}) સફળતાપૂર્વক સેવ થઈ ગયો છે.`;
    case 'pa':
      return `ਨਵਾਂ ਗਾਹਕ ${name} (${id}) ਸਫਲਤਾਪੂਰਵਕ ਸੇਵ ਹੋ ਗਿਆ ਹੈ।`;
    case 'mr':
      return `नवीन ग्राहक ${name} (${id}) यशस्वीरित्या सेव्ह झाला आहे.`;
    case 'bn':
      return `নতুন গ্রাহক ${name} (${id}) সফলভাবে সেভ হয়েছে।`;
    case 'ta':
      return `புதிய வாடிக்கையாளர் ${name} (${id}) வெற்றிகரமாக சேமிக்கப்பட்டது.`;
    case 'te':
      return `కొత్త కస్టమర్ ${name} (${id}) విజయవంతంగా సేవ్ చేయబడింది.`;
    case 'raj':
      return `नयो ग्राहक ${name} (${id}) सही तरीके सूं सेव हो गयो छै।`;
    case 'en':
    default:
      return `New customer ${name} (${id}) saved successfully.`;
  }
}

export function buildTransactionSavedReply(params: {
  customerName: string;
  amount: number;
  txType: ShopTransactionType;
  updatedBalance: number;
  lowStockWarnings: string[];
  lang: ResolvedVoiceReplyLanguage;
}): string {
  const { customerName, amount, txType, updatedBalance, lowStockWarnings, lang } = params;
  const lowNote = lowStockWarnings.length > 0 ? ` Low stock: ${lowStockWarnings.join(', ')}.` : '';

  switch (lang) {
    case 'hi': {
      const label = txType === 'udhaar' ? 'उधार' : txType === 'payment' ? 'जमा' : 'नकद बिक्री';
      const lowHi = lowStockWarnings.length > 0 ? ` कम स्टॉक चेतावनी: ${lowStockWarnings.join(', ')}।` : '';
      return `${customerName} जी के खाते में ${amount} रुपये ${label} सफलतापूर्वक सेव हो गए। नया कुल बकाया ${updatedBalance} रुपये है।${lowHi}`;
    }
    case 'hinglish': {
      const label = txType === 'udhaar' ? 'udhaar' : txType === 'payment' ? 'jama' : 'cash bikri';
      return `${customerName} ji ke khate mein ₹${amount} ${label} safaltapurvak save ho gaya. Naya kul bakaya ₹${updatedBalance} hai.${lowNote}`;
    }
    case 'gu':
      return `${customerName} ના ખાતામાં ₹${amount} સેવ થઈ ગયા છે. નવું બાકી ₹${updatedBalance} છે.${lowNote}`;
    case 'pa':
      return `${customerName} ਦੇ ਖਾਤੇ ਵਿੱਚ ₹${amount} ਸੇਵ ਹੋ ਗਏ ਹਨ। ਨਵਾਂ ਬਕਾਇਆ ₹${updatedBalance} ਹੈ।${lowNote}`;
    case 'mr':
      return `${customerName} यांच्या खात्यात ₹${amount} सेव्ह झाले आहेत. नवीन बाकी ₹${updatedBalance} आहे.${lowNote}`;
    case 'bn':
      return `${customerName}-এর হিসাবে ₹${amount} সেভ হয়েছে। নতুন বাকি ₹${updatedBalance}।${lowNote}`;
    case 'ta':
      return `${customerName} கணக்கில் ₹${amount} சேமிக்கப்பட்டது. புதிய பாக்கி ₹${updatedBalance}.${lowNote}`;
    case 'te':
      return `${customerName} ఖాతాలో ₹${amount} సేవ్ చేయబడింది. కొత్త బాకీ ₹${updatedBalance}.${lowNote}`;
    case 'raj':
      return `${customerName} जी रै खाते में ₹${amount} सेव हो ग्या। नयो कुल बाकी ₹${updatedBalance} छै।${lowNote}`;
    case 'en':
    default:
      return `Saved ${amount} rupees ${txType.replace('_', ' ')} for ${customerName}. Updated outstanding balance is ${updatedBalance} rupees.${lowNote}`;
  }
}

export function buildLanguageSwitchedReply(nextPref: VoiceReplyLanguage): string {
  const meta = getVoiceReplyLangMeta(nextPref);
  switch (nextPref) {
    case 'auto':
      return 'Auto-detect language active hai. Aap jis bhasha mein bolenge, main usi mein jawab dunga.';
    case 'hi':
      return 'जवाब की भाषा हिंदी कर दी गई है। अब सभी जवाब हिंदी में होंगे।';
    case 'hinglish':
      return 'Reply language Hinglish set kar di gayi hai. Ab main aapse natural Hinglish mein baat karunga.';
    case 'en':
      return 'Voice reply language switched to English.';
    case 'gu':
      return 'જવાબની ભાષા ગુજરાતી સેટ કરવામાં આવી છે.';
    case 'pa':
      return 'ਜਵਾਬ ਦੀ ਭਾਸ਼ਾ ਪੰਜਾਬੀ ਸੈੱਟ ਕਰ ਦਿੱਤੀ ਗਈ ਹੈ।';
    case 'mr':
      return 'उत्तराची भाषा मराठी निवडली आहे.';
    case 'bn':
      return 'উত্তরের ভাষা বাংলা সেট করা হয়েছে।';
    case 'ta':
      return 'பதில் மொழி தமிழ் என அமைக்கப்பட்டது.';
    case 'te':
      return 'సమాధాన భాష తెలుగుకి మార్చబడింది.';
    case 'raj':
      return 'जवाब री भाषा राजस्थानी सेट कर दी गई छै।';
    default:
      return `Reply language set to ${meta.label}.`;
  }
}

/**
 * Optionally refines a structured reply into a regional language using /api/voice/localize-reply
 * (server-side Gemini 4 Hydrogen when available). Falls back immediately to deterministic text
 * so it never requires paid API keys or blocks offline usage.
 */
export async function localizeReplyWithOptionalServer(params: {
  baseText: string;
  targetLang: ResolvedVoiceReplyLanguage;
}): Promise<string> {
  if (params.targetLang === 'hi' || params.targetLang === 'hinglish' || params.targetLang === 'en') {
    return params.baseText;
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch('/api/voice/localize-reply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: params.baseText,
        targetLang: params.targetLang,
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return params.baseText;
    const data = (await res.json()) as { ok?: boolean; localizedText?: string };
    if (data.ok && data.localizedText && data.localizedText.trim()) {
      return data.localizedText.trim();
    }
    return params.baseText;
  } catch {
    return params.baseText;
  }
}

export function buildMissingCustomerReply(
  name: string | undefined,
  lang: ResolvedVoiceReplyLanguage
): string {
  const n = name || (lang === 'hi' ? 'यह ग्राहक' : lang === 'hinglish' ? 'Yeh customer' : 'This customer');
  switch (lang) {
    case 'hi':
      return `${name || 'यह ग्राहक'} खाते में नहीं मिला। पहले नया ग्राहक जोड़ें या नीचे लिस्ट से चुनें।`;
    case 'hinglish':
      return `${n} khate mein nahi mila. Pehle naya customer jodein ya neeche list se chunein.`;
    case 'gu':
      return `${name || 'આ ગ્રાહક'} ખાતામાં મળ્યો નથી. પહેલા નવો ગ્રાહક ઉમેરો અથવા નીચેથી પસંદ કરો.`;
    case 'pa':
      return `${name || 'ਇਹ ਗਾਹਕ'} ਖਾਤੇ ਵਿੱਚ ਨਹੀਂ ਮਿਲਿਆ। ਪਹਿਲਾਂ ਨਵਾਂ ਗਾਹਕ ਜੋੜੋ ਜਾਂ ਹੇਠਾਂ ਤੋਂ ਚੁਣੋ।`;
    case 'mr':
      return `${name || 'हा ग्राहक'} खात्यात सापडला नाही. आधी नवीन ग्राहक जोडा किंवा खालील यादीतून निवडा.`;
    case 'bn':
      return `${name || 'এই গ্রাহক'} রেকর্ডে পাওয়া যায়নি। আগে নতুন গ্রাহক যোগ করুন বা তালিকা থেকে বেছে নিন।`;
    case 'ta':
      return `${name || 'இந்த வாடிக்கையாளர்'} பதிவில் இல்லை. புதிய வாடிக்கையாளரை சேர்க்கவும் அல்லது பட்டியலில் இருந்து தேர்ந்தெடுக்கவும்.`;
    case 'te':
      return `${name || 'ఈ కస్టమర్'} రికార్డులో కనుగొనబడలేదు. ముందుగా కొత్త కస్టమర్‌ను జోడించండి లేదా జాబితా నుండి ఎంచుకోండి.`;
    case 'raj':
      return `${name || 'ओ ग्राहक'} खाते में कोनी मिल्यो। पेली नयो ग्राहक जोड़ो या नीचे सूची सूं चुणो।`;
    case 'en':
    default:
      return `${name || 'This customer'} was not found in your records. Add them as a new customer or select an existing customer.`;
  }
}

export function buildCustomerNotFoundReply(
  query: string,
  lang: ResolvedVoiceReplyLanguage
): { title: string; body: string } {
  switch (lang) {
    case 'hi':
      return {
        title: 'ग्राहक रिकॉर्ड नहीं मिला',
        body: `"${query}" नाम का कोई ग्राहक रिकॉर्ड में नहीं मिला।`,
      };
    case 'hinglish':
      return {
        title: 'Customer Record Nahi Mila',
        body: `"${query}" naam ka koi customer aapke saved records mein nahi mila.`,
      };
    case 'gu':
      return {
        title: 'ગ્રાહક મળ્યો નથી',
        body: `"${query}" નામનો કોઈ ગ્રાહક તમારા રેકોર્ડમાં મળ્યો નથી.`,
      };
    case 'pa':
      return {
        title: 'ਗਾਹਕ ਰਿਕਾਰਡ ਨਹੀਂ ਮਿਲਿਆ',
        body: `"${query}" ਨਾਮ ਦਾ ਕੋਈ ਗਾਹਕ ਤੁਹਾਡੇ ਰਿਕਾਰਡ ਵਿੱਚ ਨਹੀਂ ਮਿਲਿਆ।`,
      };
    case 'mr':
      return {
        title: 'ग्राहक सापडला नाही',
        body: `"${query}" नावाचा कोणताही ग्राहक तुमच्या रेकॉर्डमध्ये सापडला नाही.`,
      };
    case 'bn':
      return {
        title: 'গ্রাহক পাওয়া যায়নি',
        body: `"${query}" নামে কোনো গ্রাহক আপনার রেকর্ডে পাওয়া যায়নি।`,
      };
    case 'ta':
      return {
        title: 'வாடிக்கையாளர் இல்லை',
        body: `"${query}" என்ற பெயரில் எந்த வாடிக்கையாளரும் பதிவில் இல்லை.`,
      };
    case 'te':
      return {
        title: 'కస్టమర్ కనుగొనబడలేదు',
        body: `"${query}" పేరుతో కస్టమర్ రికార్డులలో లేరు.`,
      };
    case 'raj':
      return {
        title: 'ग्राहक कोनी मिल्यो',
        body: `"${query}" नाम रो कोई ग्राहक आपरे रिकॉर्ड में कोनी मिल्यो।`,
      };
    case 'en':
    default:
      return {
        title: 'Customer Not Found',
        body: `No existing customer matched "${query}". No record or balance was invented.`,
      };
  }
}

export function buildTodayUdhaarReply(
  total: number,
  count: number,
  lang: ResolvedVoiceReplyLanguage
): { title: string; body: string; emptyDetail: string } {
  switch (lang) {
    case 'hi':
      return {
        title: 'आज का उधार हिसाब',
        body: `आज कुल ${total} रुपये का उधार दिया गया है (${count} एंट्री)।`,
        emptyDetail: 'आज अभी तक कोई उधार दर्ज नहीं है।',
      };
    case 'hinglish':
      return {
        title: 'Aaj Ka Udhaar Hisab',
        body: `Aaj kul ${formatINR(total)} ka udhaar diya gaya hai (${count} entries).`,
        emptyDetail: 'Aaj abhi tak koi udhaar entry nahi hui hai.',
      };
    case 'gu':
      return {
        title: 'આજનો ઉધાર હિસાબ',
        body: `આજે કુલ ${formatINR(total)} નો ઉધાર આપવામાં આવ્યો છે (${count} એન્ટ્રી).`,
        emptyDetail: 'આજે હજુ સુધી કોઈ ઉધાર નોંધાયેલ નથી.',
      };
    case 'pa':
      return {
        title: 'ਅੱਜ ਦਾ ਉਧਾਰ ਹਿਸਾਬ',
        body: `ਅੱਜ ਕੁੱਲ ${formatINR(total)} ਦਾ ਉਧਾਰ ਦਿੱਤਾ ਗਿਆ ਹੈ (${count} ਐਂਟਰੀਆਂ)।`,
        emptyDetail: 'ਅੱਜ ਹੁਣ ਤੱਕ ਕੋਈ ਉਧਾਰ ਦਰਜ ਨਹੀਂ ਹੋਇਆ।',
      };
    case 'mr':
      return {
        title: 'आजचा उधारी हिशोब',
        body: `आज एकूण ${formatINR(total)} उधारी दिली आहे (${count} नोंदी).`,
        emptyDetail: 'आज अजून कोणतीही उधारी नोंदवलेली नाही.',
      };
    case 'bn':
      return {
        title: 'আজকের বাকি হিসাব',
        body: `আজ মোট ${formatINR(total)} বাকি দেওয়া হয়েছে (${count}টি এন্ট্রি)।`,
        emptyDetail: 'আজ এখনো কোনো বাকি লেখা হয়নি।',
      };
    case 'ta':
      return {
        title: 'இன்றைய கடன் கணக்கு',
        body: `இன்று மொத்தம் ${formatINR(total)} கடன் வழங்கப்பட்டுள்ளது (${count} பதிவுகள்).`,
        emptyDetail: 'இன்று இன்னும் எந்த கடனும் பதிவு செய்யப்படவில்லை.',
      };
    case 'te':
      return {
        title: 'నేటి అప్పు లెక్క',
        body: `ఈరోజు మొత్తం ${formatINR(total)} అప్పు ఇవ్వబడింది (${count} ఎంట్రీలు).`,
        emptyDetail: 'ఈరోజు ఇంకా ఎలాంటి అప్పు నమోదు కాలేదు.',
      };
    case 'raj':
      return {
        title: 'आज रो उधार हिसाब',
        body: `आज कुल ${formatINR(total)} रो उधार दियो गयो छै (${count} एंट्री)।`,
        emptyDetail: 'आज हाल तक कोई उधार दर्ज कोनी।',
      };
    case 'en':
    default:
      return {
        title: "Today's Udhaar Summary",
        body: `Today's total Udhaar given is ${total} rupees across ${count} entries.`,
        emptyDetail: 'No Udhaar recorded today yet.',
      };
  }
}

export function buildTodaySalesReply(
  total: number,
  count: number,
  lang: ResolvedVoiceReplyLanguage
): { title: string; body: string } {
  switch (lang) {
    case 'hi':
      return {
        title: 'आज की कुल बिक्री',
        body: `आज की कुल बिक्री ${total} रुपये है (${count} बिल)।`,
      };
    case 'hinglish':
      return {
        title: 'Aaj Ki Kul Bikri',
        body: `Aaj ki kul bikri ${formatINR(total)} hai (${count} bills).`,
      };
    case 'gu':
      return { title: 'આજનું કુલ વેચાણ', body: `આજનું કુલ વેચાણ ${formatINR(total)} છે (${count} બિલ).` };
    case 'pa':
      return { title: 'ਅੱਜ ਦੀ ਕੁੱਲ ਵਿਕਰੀ', body: `ਅੱਜ ਦੀ ਕੁੱਲ ਵਿਕਰੀ ${formatINR(total)} ਹੈ (${count} ਬਿੱਲ)।` };
    case 'mr':
      return { title: 'आजची एकूण विक्री', body: `आजची एकूण विक्री ${formatINR(total)} आहे (${count} बिले).` };
    case 'bn':
      return { title: 'আজকের মোট বিক্রি', body: `আজকের মোট বিক্রি ${formatINR(total)} (${count}টি বিল)।` };
    case 'ta':
      return { title: 'இன்றைய மொத்த விற்பனை', body: `இன்றைய மொத்த விற்பனை ${formatINR(total)} (${count} பில்கள்).` };
    case 'te':
      return { title: 'నేటి మొత్తం అమ్మకాలు', body: `ఈరోజు మొత్తం అమ్మకాలు ${formatINR(total)} (${count} బిల్లులు).` };
    case 'raj':
      return { title: 'आज री कुल बिक्री', body: `आज री कुल बिक्री ${formatINR(total)} छै (${count} बिल)।` };
    case 'en':
    default:
      return {
        title: "Today's Total Sales",
        body: `Today's total sales stand at ${total} rupees across ${count} bills.`,
      };
  }
}

export function buildHighestUdhaarReply(params: {
  top?: { customerName: string; customerId: string; outstandingBalance: number };
  lang: ResolvedVoiceReplyLanguage;
}): { title: string; body: string } {
  const { top, lang } = params;
  if (!top) {
    switch (lang) {
      case 'hi':
        return { title: 'सबसे ज्यादा बकाया', body: 'किसी भी ग्राहक का कोई उधार बाकी नहीं है।' };
      case 'hinglish':
        return { title: 'Sabse Jyada Bakaya', body: 'Kisi bhi customer ka koi udhaar baki nahi hai.' };
      case 'gu':
        return { title: 'સૌથી વધુ બાકી', body: 'કોઈપણ ગ્રાહકનું ઉધાર બાકી નથી.' };
      case 'pa':
        return { title: 'ਸਭ ਤੋਂ ਵੱਧ ਬਕਾਇਆ', body: 'ਕਿਸੇ ਵੀ ਗਾਹਕ ਦਾ ਕੋਈ ਉਧਾਰ ਬਕਾਇਆ ਨਹੀਂ ਹੈ।' };
      case 'mr':
        return { title: 'सर्वात जास्त बाकी', body: 'कोणत्याही ग्राहकाची उधारी बाकी नाही.' };
      case 'bn':
        return { title: 'সর্বোচ্চ বাকি', body: 'কোনো গ্রাহকের বাকি নেই।' };
      case 'ta':
        return { title: 'அதிகபட்ச பாக்கி', body: 'எந்த வாடிக்கையாளருக்கும் கடன் பாக்கி இல்லை.' };
      case 'te':
        return { title: 'అత్యధిక బాకీ', body: 'ఏ కస్టమర్‌కు అప్పు బాకీ లేదు.' };
      case 'raj':
        return { title: 'सबसे घणो बाकी', body: 'किणी भी ग्राहक रो उधार बाकी कोनी छै।' };
      case 'en':
      default:
        return { title: 'Highest Outstanding Balance', body: 'No customer currently has any pending Udhaar balance.' };
    }
  }

  switch (lang) {
    case 'hi':
      return {
        title: 'सबसे ज्यादा बकाया',
        body: `सबसे ज्यादा बकाया ${top.customerName} (${top.customerId}) का है — कुल ${top.outstandingBalance} रुपये बाकी हैं।`,
      };
    case 'hinglish':
      return {
        title: 'Sabse Jyada Bakaya',
        body: `Sabse jyada baki ${top.customerName} (${top.customerId}) ka hai — kul ${formatINR(top.outstandingBalance)} baki hain.`,
      };
    case 'gu':
      return {
        title: 'સૌથી વધુ બાકી',
        body: `સૌથી વધુ બાકી ${top.customerName} (${top.customerId}) નું છે — કુલ ${formatINR(top.outstandingBalance)}.`,
      };
    case 'pa':
      return {
        title: 'ਸਭ ਤੋਂ ਵੱਧ ਬਕਾਇਆ',
        body: `ਸਭ ਤੋਂ ਵੱਧ ਬਕਾਇਆ ${top.customerName} (${top.customerId}) ਦਾ ਹੈ — ਕੁੱਲ ${formatINR(top.outstandingBalance)}।`,
      };
    case 'mr':
      return {
        title: 'सर्वात जास्त बाकी',
        body: `सर्वात जास्त बाकी ${top.customerName} (${top.customerId}) यांची आहे — एकूण ${formatINR(top.outstandingBalance)}.`,
      };
    case 'bn':
      return {
        title: 'সর্বোচ্চ বাকি',
        body: `সর্বোচ্চ বাকি ${top.customerName} (${top.customerId})-এর — মোট ${formatINR(top.outstandingBalance)}।`,
      };
    case 'ta':
      return {
        title: 'அதிகபட்ச பாக்கி',
        body: `அதிக பாக்கி ${top.customerName} (${top.customerId}) — மொத்தம் ${formatINR(top.outstandingBalance)}.`,
      };
    case 'te':
      return {
        title: 'అత్యధిక బాకీ',
        body: `అత్యధిక బాకీ ${top.customerName} (${top.customerId}) — మొత్తం ${formatINR(top.outstandingBalance)}.`,
      };
    case 'raj':
      return {
        title: 'सबसे घणो बाकी',
        body: `सबसे घणो बाकी ${top.customerName} (${top.customerId}) रो छै — कुल ${formatINR(top.outstandingBalance)}।`,
      };
    case 'en':
    default:
      return {
        title: 'Highest Pending Balance',
        body: `${top.customerName} (${top.customerId}) has the highest outstanding balance of ${top.outstandingBalance} rupees.`,
      };
  }
}

export function buildStockStatusReply(params: {
  product?: { name: string; stock: number; unit: string; sellingPrice: number; lowStockThreshold: number };
  lowItemsCount: number;
  lowItemsSummary: string;
  totalProducts: number;
  lang: ResolvedVoiceReplyLanguage;
}): { title: string; body: string; detail?: string } {
  const { product, lowItemsCount, lowItemsSummary, totalProducts, lang } = params;
  if (product) {
    switch (lang) {
      case 'hi':
        return {
          title: product.name,
          body: `${product.name} के ${product.stock} ${product.unit} स्टॉक में उपलब्ध हैं।`,
          detail: `बिक्री मूल्य: ${formatINR(product.sellingPrice)} · न्यूनतम स्तर: ${product.lowStockThreshold} ${product.unit}`,
        };
      case 'hinglish':
        return {
          title: product.name,
          body: `${product.name} ke ${product.stock} ${product.unit} stock mein uplabdh hain.`,
          detail: `Selling Price: ${formatINR(product.sellingPrice)} · Low Limit: ${product.lowStockThreshold} ${product.unit}`,
        };
      case 'en':
        return {
          title: product.name,
          body: `${product.name} has ${product.stock} ${product.unit} remaining in stock.`,
          detail: `Selling Price: ${formatINR(product.sellingPrice)} · Threshold: ${product.lowStockThreshold} ${product.unit}`,
        };
      default:
        return {
          title: product.name,
          body: `${product.name}: ${product.stock} ${product.unit} (Price: ${formatINR(product.sellingPrice)})`,
          detail: `Threshold: ${product.lowStockThreshold} ${product.unit}`,
        };
    }
  }

  if (lowItemsCount > 0) {
    switch (lang) {
      case 'hi':
        return {
          title: 'स्टॉक स्थिति',
          body: `${lowItemsCount} सामान का स्टॉक कम है: ${lowItemsSummary}।`,
        };
      case 'hinglish':
        return {
          title: 'Stock Status',
          body: `${lowItemsCount} items ka stock kam hai: ${lowItemsSummary}.`,
        };
      default:
        return {
          title: 'Inventory Status',
          body: `${lowItemsCount} items are low on stock: ${lowItemsSummary}.`,
        };
    }
  }

  switch (lang) {
    case 'hi':
      return { title: 'स्टॉक स्थिति', body: `सभी ${totalProducts} सामान पर्याप्त स्टॉक में उपलब्ध हैं।` };
    case 'hinglish':
      return { title: 'Stock Status', body: `Sabhi ${totalProducts} products ka stock poora uplabdh hai.` };
    default:
      return { title: 'Inventory Status', body: `All ${totalProducts} products are well stocked.` };
  }
}

export function buildLastPurchaseReply(params: {
  customerName: string;
  last?: { dateStr: string; amount: number; itemsText: string; typeLabel: string };
  currentBalance: number;
  lang: ResolvedVoiceReplyLanguage;
}): { title: string; body: string; detail?: string } {
  const { customerName, last, currentBalance, lang } = params;
  if (!last) {
    switch (lang) {
      case 'hi':
        return {
          title: `${customerName} · पिछली खरीदारी`,
          body: `${customerName} जी की पिछली कोई खरीदारी रिकॉर्ड में नहीं मिली।`,
        };
      case 'hinglish':
        return {
          title: `${customerName} · Pichli Kharidari`,
          body: `${customerName} ji ki pichli koi kharidari record mein nahi mili.`,
        };
      default:
        return {
          title: `${customerName} · Last Purchase`,
          body: `No previous purchase found in saved records for ${customerName}.`,
        };
    }
  }

  switch (lang) {
    case 'hi':
      return {
        title: `${customerName} · पिछली खरीदारी (${last.dateStr})`,
        body: `${customerName} जी ने पिछली बार ${last.dateStr} को ${last.amount} रुपये का ${last.itemsText} खरीदा था। अभी कुल बकाया ${currentBalance} रुपये है।`,
        detail: `${last.typeLabel} · ${formatINR(last.amount)} · वर्तमान बकाया: ${formatINR(currentBalance)}`,
      };
    case 'hinglish':
      return {
        title: `${customerName} · Pichli Kharidari (${last.dateStr})`,
        body: `${customerName} ji ne pichli baar ${last.dateStr} ko ${formatINR(last.amount)} ka ${last.itemsText} kharida tha. Abhi kul baki ${formatINR(currentBalance)} hai.`,
        detail: `${last.typeLabel} · ${formatINR(last.amount)} · Current Due: ${formatINR(currentBalance)}`,
      };
    default:
      return {
        title: `${customerName} · Last Purchase (${last.dateStr})`,
        body: `On ${last.dateStr}, ${customerName} purchased ${last.itemsText} for ${last.amount} rupees (${last.typeLabel}). Current outstanding balance is ${currentBalance} rupees.`,
        detail: `${last.typeLabel} · ${formatINR(last.amount)} · Current Due: ${formatINR(currentBalance)}`,
      };
  }
}

export function buildCustomerHistoryReply(params: {
  customerName: string;
  customerId: string;
  balanceDue: number;
  totalPurchases: number;
  totalPaid: number;
  previousBalance: number;
  entriesCount: number;
  recentSpokenItems: string;
  lang: ResolvedVoiceReplyLanguage;
}): { title: string; body: string; spokenText: string } {
  const {
    customerName,
    customerId,
    balanceDue,
    totalPurchases,
    totalPaid,
    previousBalance,
    entriesCount,
    recentSpokenItems,
    lang,
  } = params;

  if (entriesCount === 0) {
    switch (lang) {
      case 'hi':
        return {
          title: `${customerName} · पूरा खाता हिसाब`,
          body: `${customerName} जी के खाते में अभी कोई लेन-देन दर्ज नहीं है। कुल बकाया 0 रुपये है।`,
          spokenText: `${customerName} जी के खाते में अभी कोई लेन-देन दर्ज नहीं है। कुल बकाया 0 रुपये है।`,
        };
      case 'hinglish':
        return {
          title: `${customerName} · Poora Khata Hisab`,
          body: `${customerName} ji ke khate mein abhi koi transaction nahi hai. Kul baki ₹0 hai.`,
          spokenText: `${customerName} ji ke khate mein abhi koi transaction nahi hai. Kul baki 0 rupaye hai.`,
        };
      default:
        return {
          title: `${customerName} · Account Statement`,
          body: `No transactions are saved yet for ${customerName} (${customerId}). Current outstanding balance is 0 rupees.`,
          spokenText: `No transactions are saved yet for ${customerName}. Current outstanding balance is 0 rupees.`,
        };
    }
  }

  switch (lang) {
    case 'hi': {
      const body = `${customerName} जी का कुल बकाया ${balanceDue} रुपये है। कुल खरीद ${totalPurchases} रुपये, कुल भुगतान ${totalPaid} रुपये और पिछला बकाया ${previousBalance} रुपये है।`;
      return {
        title: `${customerName} (${customerId}) · पूरा खाता हिसाब`,
        body,
        spokenText: `${body} कुल ${entriesCount} लेन-देन दर्ज हैं: ${recentSpokenItems}।`,
      };
    }
    case 'hinglish': {
      const body = `${customerName} ji ka kul baki ${formatINR(balanceDue)} hai. Kul kharid ${formatINR(totalPurchases)}, kul jama ${formatINR(totalPaid)}, aur pichla bakaya ${formatINR(previousBalance)} hai.`;
      return {
        title: `${customerName} (${customerId}) · Poora Khata Hisab`,
        body,
        spokenText: `${body} Kul ${entriesCount} entries hain: ${recentSpokenItems}.`,
      };
    }
    default: {
      const body = `${customerName}'s total outstanding balance is ${balanceDue} rupees. Total purchases are ${totalPurchases} rupees, total payments are ${totalPaid} rupees, and previous balance was ${previousBalance} rupees.`;
      return {
        title: `${customerName} (${customerId}) · Complete Account Statement`,
        body,
        spokenText: `${body} ${entriesCount} saved transactions: ${recentSpokenItems}.`,
      };
    }
  }
}

export function buildUnknownCommandReply(lang: ResolvedVoiceReplyLanguage): string {
  switch (lang) {
    case 'hi':
      return 'कमांड स्पष्ट नहीं हो पाया। कृपया ग्राहक का नाम, सामान/राशि या सवाल स्पष्ट बोलें या नीचे टेक्स्ट एडिट करें।';
    case 'hinglish':
      return 'Command saaf samajh nahi aaya. Kripya customer ka naam, samaan ya rashi saaf bolein ya neeche text edit karein.';
    case 'gu':
      return 'આદેશ સ્પષ્ટ સમજાયો નહીં. કૃપા કરીને ગ્રાહકનું નામ, સામાન/રકમ સ્પષ્ટ બોલો અથવા નીચે લખો.';
    case 'pa':
      return 'ਕਮਾਂਡ ਸਾਫ਼ ਸਮਝ ਨਹੀਂ ਆਈ। ਕਿਰਪਾ ਕਰਕੇ ਗਾਹਕ ਦਾ ਨਾਮ, ਸਮਾਨ ਜਾਂ ਰਕਮ ਸਾਫ਼ ਬੋਲੋ ਜਾਂ ਹੇਠਾਂ ਲਿਖੋ।';
    case 'mr':
      return 'आदेश स्पष्ट समजला नाही. कृपया ग्राहकाचे नाव, सामान किंवा रक्कम स्पष्ट बोला किंवा खाली टाइप करा.';
    case 'bn':
      return 'কমান্ড পরিষ্কার বোঝা যায়নি। অনুগ্রহ করে গ্রাহকের নাম, জিনিস বা পরিমাণ স্পষ্ট বলুন বা নিচে লিখুন।';
    case 'ta':
      return 'கட்டளை தெளிவாகப் புரியவில்லை. வாடிக்கையாளர் பெயர், பொருள் அல்லது தொகையைத் தெளிவாகச் சொல்லவும் அல்லது கீழே தட்டச்சு செய்யவும்.';
    case 'te':
      return 'ఆదేశం స్పష్టంగా అర్థం కాలేదు. దయచేసి కస్టమర్ పేరు, వస్తువులు లేదా మొత్తాన్ని స్పష్టంగా చెప్పండి లేదా క్రింద టైప్ చేయండి.';
    case 'raj':
      return 'बात साफ़ समझ कोनी आई। कृपया ग्राहक रो नाम, सामान या रकम साफ़ बोलो या नीचे लिखो।';
    case 'en':
    default:
      return 'Could not clearly understand the command. Please speak customer name, items/amount, or question clearly, or edit the text below.';
  }
}

export function buildExpenseSavedReply(amount: number, lang: ResolvedVoiceReplyLanguage): string {
  switch (lang) {
    case 'hi':
      return `${amount} रुपये का खर्च सफलतापूर्वक सेव हो गया।`;
    case 'hinglish':
      return `${formatINR(amount)} ka kharch safaltapurvak save ho gaya.`;
    case 'gu':
      return `${formatINR(amount)} નો ખર્ચ સફળતાપૂર્વક સેવ થયો.`;
    case 'pa':
      return `${formatINR(amount)} ਦਾ ਖਰਚ ਸਫਲਤਾਪੂਰਵਕ ਸੇਵ ਹੋ ਗਿਆ।`;
    case 'mr':
      return `${formatINR(amount)} चा खर्च यशस्वीरित्या सेव्ह झाला.`;
    case 'bn':
      return `${formatINR(amount)} খরচ সফলভাবে সেভ হয়েছে।`;
    case 'ta':
      return `${formatINR(amount)} செலவு வெற்றிகரமாக சேமிக்கப்பட்டது.`;
    case 'te':
      return `${formatINR(amount)} ఖర్చు విజయవంతంగా సేవ్ చేయబడింది.`;
    case 'raj':
      return `${formatINR(amount)} रो खर्च सही तरीके सूं सेव हो गयो छै।`;
    case 'en':
    default:
      return `Expense of ${amount} rupees saved successfully.`;
  }
}

