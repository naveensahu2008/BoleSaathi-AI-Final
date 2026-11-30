import { Product } from '../types';
import { formatINR } from './storage';

export type TranslatorLanguageId =
  | 'hi'
  | 'en'
  | 'gu'
  | 'pa'
  | 'mr'
  | 'bn'
  | 'ta'
  | 'te'
  | 'kn'
  | 'ml';

export type CustomerLanguageSelection = 'auto' | TranslatorLanguageId;

export interface TranslatorLanguageMeta {
  id: TranslatorLanguageId;
  bcp47: string;
  englishName: string;
  nativeName: string;
  samplePhrase: string;
}

export const SUPPORTED_TRANSLATOR_LANGUAGES: TranslatorLanguageMeta[] = [
  { id: 'hi', bcp47: 'hi-IN', englishName: 'Hindi', nativeName: 'हिन्दी', samplePhrase: 'चीनी का भाव क्या है?' },
  { id: 'en', bcp47: 'en-IN', englishName: 'English', nativeName: 'English', samplePhrase: 'What is the price of sugar?' },
  { id: 'gu', bcp47: 'gu-IN', englishName: 'Gujarati', nativeName: 'ગુજરાતી', samplePhrase: 'ખાંડ નો ભાવ શું છે?' },
  { id: 'pa', bcp47: 'pa-IN', englishName: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', samplePhrase: 'ਖੰਡ ਦਾ ਕੀ ਰੇਟ ਹੈ?' },
  { id: 'mr', bcp47: 'mr-IN', englishName: 'Marathi', nativeName: 'मराठी', samplePhrase: 'साखर किती रुपये किलो आहे?' },
  { id: 'bn', bcp47: 'bn-IN', englishName: 'Bengali', nativeName: 'বাংলা', samplePhrase: 'চিনির দাম কত?' },
  { id: 'ta', bcp47: 'ta-IN', englishName: 'Tamil', nativeName: 'தமிழ்', samplePhrase: 'சர்க்கரை விலை என்ன?' },
  { id: 'te', bcp47: 'te-IN', englishName: 'Telugu', nativeName: 'తెలుగు', samplePhrase: 'చక్కెర ధర ఎంత?' },
  { id: 'kn', bcp47: 'kn-IN', englishName: 'Kannada', nativeName: 'ಕನ್ನಡ', samplePhrase: 'ಸಕ್ಕರೆ ಬೆಲೆ ಎಷ್ಟು?' },
  { id: 'ml', bcp47: 'ml-IN', englishName: 'Malayalam', nativeName: 'മലയാളം', samplePhrase: 'പഞ്ചസാരയുടെ വില എത്രയാണ്?' },
];

export function getTranslatorLangMeta(id: TranslatorLanguageId): TranslatorLanguageMeta {
  return SUPPORTED_TRANSLATOR_LANGUAGES.find((l) => l.id === id) || SUPPORTED_TRANSLATOR_LANGUAGES[0];
}

export interface DetectedLanguageResult {
  lang: TranslatorLanguageId;
  confidence: 'script' | 'lexicon' | 'hint';
  scriptLabel: string;
}

const SCRIPT_DETECTORS: Array<{
  lang: TranslatorLanguageId;
  regex: RegExp;
  label: string;
}> = [
  { lang: 'gu', regex: /[\u0A80-\u0AFF]/, label: 'Gujarati script' },
  { lang: 'pa', regex: /[\u0A00-\u0A7F]/, label: 'Gurmukhi (Punjabi) script' },
  { lang: 'bn', regex: /[\u0980-\u09FF]/, label: 'Bengali script' },
  { lang: 'ta', regex: /[\u0B80-\u0BFF]/, label: 'Tamil script' },
  { lang: 'te', regex: /[\u0C00-\u0C7F]/, label: 'Telugu script' },
  { lang: 'kn', regex: /[\u0C80-\u0CFF]/, label: 'Kannada script' },
  { lang: 'ml', regex: /[\u0D00-\u0D7F]/, label: 'Malayalam script' },
];

const MARATHI_DEVANAGARI_CUES =
  /(?:आहे|नाही|मला|तुम्ही|किती|पाहिजे|द्या|घ्या|हवे|हवी|काय|सांगा|साखर|तेल|तांदूळ|गहू|पीठ|रुपये|बाकी|हिशोब)/;

const ROMAN_LEXICON_CUES: Array<{ lang: TranslatorLanguageId; regex: RegExp }> = [
  { lang: 'gu', regex: /\b(?:kem cho|ketla|khand|bhav su|su bhav|chhe|aapo|joiye|rupiya|maru|tame)\b/i },
  { lang: 'pa', regex: /\b(?:sat sri akal|ki rate|kini|khand|chahida|tusi|hega|dass|paise)\b/i },
  { lang: 'mr', regex: /\b(?:kasa ahat|kiti|pahije|aahe|nahi|mala|dya|sakhar|taandul|bhav kay)\b/i },
  { lang: 'bn', regex: /\b(?:kemon achen|koto|daam|chhini|lagbe|din|achen|taka)\b/i },
  { lang: 'ta', regex: /\b(?:vanakkam|evvalavu|ennai|sarkkarai|arisi|venum|vilai|irukka|kudunga)\b/i },
  { lang: 'te', regex: /\b(?:namaskaram|entha|dhara|kavali|ivvandi|biyyam|chakkera|undi)\b/i },
  {
    lang: 'hi',
    regex:
      /\b(?:namaste|bhaiya|kya|kitna|kitne|kitni|bhav|rate|chini|daal|atta|aata|chawal|udhaar|baki|baaki|jama|chahiye|de do|dijiye|rupaye|hai|hain|mil|sakta)\b/i,
  },
];

export function detectLanguageFromText(
  rawText: string,
  fallbackHint: TranslatorLanguageId = 'hi'
): DetectedLanguageResult {
  const clean = rawText.trim();
  if (!clean) {
    return { lang: fallbackHint, confidence: 'hint', scriptLabel: getTranslatorLangMeta(fallbackHint).nativeName };
  }

  for (const s of SCRIPT_DETECTORS) {
    if (s.regex.test(clean)) {
      return { lang: s.lang, confidence: 'script', scriptLabel: s.label };
    }
  }

  if (/[\u0900-\u097F]/.test(clean)) {
    if (MARATHI_DEVANAGARI_CUES.test(clean)) {
      return { lang: 'mr', confidence: 'lexicon', scriptLabel: 'Devanagari (Marathi)' };
    }
    return { lang: 'hi', confidence: 'script', scriptLabel: 'Devanagari (Hindi)' };
  }

  for (const r of ROMAN_LEXICON_CUES) {
    if (r.regex.test(clean)) {
      return { lang: r.lang, confidence: 'lexicon', scriptLabel: `Romanized ${getTranslatorLangMeta(r.lang).englishName}` };
    }
  }

  if (/[a-zA-Z]/.test(clean)) {
    return { lang: 'en', confidence: 'script', scriptLabel: 'Latin (English)' };
  }

  return { lang: fallbackHint, confidence: 'hint', scriptLabel: getTranslatorLangMeta(fallbackHint).nativeName };
}

/* ==================== INVENTORY-GROUNDED PRODUCT MATCHING ==================== */

interface ProductSynonymGroup {
  canonical: string;
  terms: string[];
  translations: Record<TranslatorLanguageId, string>;
}

const PRODUCT_SYNONYM_GROUPS: ProductSynonymGroup[] = [
  {
    canonical: 'sugar',
    terms: ['sugar', 'chini', 'cheeni', 'चीनी', 'शक्कर', 'ખાંડ', 'khand', 'ਖੰਡ', 'साखर', 'sakhar', 'চিনি', 'சர்க்கரை', 'sarkkarai', 'చక్కెర', 'chakkera', 'ಸಕ್ಕರೆ', 'പഞ്ചസാര'],
    translations: {
      hi: 'चीनी', en: 'Sugar', gu: 'ખાંડ', pa: 'ਖੰਡ', mr: 'साखर', bn: 'চিনি', ta: 'சர்க்கரை', te: 'చక్కెర', kn: 'ಸಕ್ಕರೆ', ml: 'പഞ്ചസാര',
    },
  },
  {
    canonical: 'rice',
    terms: ['rice', 'chawal', 'basmati', 'चावल', 'बासमती', 'ચોખા', 'chokha', 'ਚੌਲ', 'तांदूळ', 'taandul', 'চাল', 'chal', 'அரிசி', 'arisi', 'బియ్యం', 'biyyam', 'ಅಕ್ಕಿ', 'അരി'],
    translations: {
      hi: 'चावल', en: 'Rice', gu: 'ચોખા', pa: 'ਚੌਲ', mr: 'तांदूळ', bn: 'চাল', ta: 'அரிசி', te: 'బియ్యం', kn: 'ಅಕ್ಕಿ', ml: 'അരി',
    },
  },
  {
    canonical: 'atta',
    terms: ['atta', 'aata', 'flour', 'aashirvaad', 'आटा', 'गेहूं का आटा', 'લોટ', 'lot', 'ਆਟਾ', 'पीठ', 'गव्हाचे पीठ', 'আটা', 'கோதுமை மாவு', 'గోధుమ పిండి', 'ಗೋಧಿ ಹಿಟ್ಟು', 'ഗോതമ്പ് പൊടി'],
    translations: {
      hi: 'आटा', en: 'Wheat Flour (Atta)', gu: 'ઘઉંનો લોટ', pa: 'ਆਟਾ', mr: 'गव्हाचे पीठ', bn: 'আটা', ta: 'கோதுமை மாவு', te: 'గోధుమ పిండి', kn: 'ಗೋಧಿ ಹಿಟ್ಟು', ml: 'ഗോതമ്പ് പൊടി',
    },
  },
  {
    canonical: 'dal',
    terms: ['dal', 'daal', 'toor', 'lentil', 'दाल', 'तूर दाल', 'દાળ', 'दाल', 'ਦਾਲ', 'तूर डाळ', 'डाळ', 'ডাল', 'பருப்பு', 'paruppu', 'పప్పు', 'pappu', 'ಬೇಳೆ', 'പരിപ്പ്'],
    translations: {
      hi: 'दाल', en: 'Dal / Lentils', gu: 'દાળ', pa: 'ਦਾਲ', mr: 'डाळ', bn: 'ডাল', ta: 'பருப்பு', te: 'పప్పు', kn: 'ಬೇಳೆ', ml: 'പരിപ്പ്',
    },
  },
  {
    canonical: 'oil',
    terms: ['oil', 'tel', 'fortune', 'mustard', 'तेल', 'સરસવનું તેલ', 'તેલ', 'ਤੇਲ', 'तेल', 'তেল', 'எண்ணெய்', 'ennai', 'నూనె', 'nune', 'ಎಣ್ಣೆ', 'എണ്ണ'],
    translations: {
      hi: 'खाना पकाने का तेल', en: 'Cooking Oil', gu: 'તેલ', pa: 'ਤੇਲ', mr: 'तेल', bn: 'তেল', ta: 'எண்ணெய்', te: 'నూనె', kn: 'ಎಣ್ಣೆ', ml: 'എണ്ണ',
    },
  },
  {
    canonical: 'tea',
    terms: ['tea', 'chai', 'tata tea', 'चाय', 'पत्ती', 'ચા', 'cha', 'ਚਾਹ', 'चहा', 'chaha', 'চা', 'தேநீர்', 'டீ', 'టీ', 'ಚಹಾ', 'ചായ'],
    translations: {
      hi: 'चाय पत्ती', en: 'Tea', gu: 'ચા', pa: 'ਚਾਹ', mr: 'चहा', bn: 'চা', ta: 'தேநீர்', te: 'టీ పొడి', kn: 'ಚಹಾ', ml: 'ചായ',
    },
  },
  {
    canonical: 'milk',
    terms: ['milk', 'doodh', 'dudh', 'दूध', 'દૂધ', 'ਦੁੱਧ', 'दूध', 'দুধ', 'பால்', 'paal', 'పాలు', 'palu', 'ಹಾಲು', 'പാൽ'],
    translations: {
      hi: 'दूध', en: 'Milk', gu: 'દૂધ', pa: 'ਦੁੱਧ', mr: 'दूध', bn: 'দুধ', ta: 'பால்', te: 'పాలు', kn: 'ಹಾಲು', ml: 'പാൽ',
    },
  },
  {
    canonical: 'salt',
    terms: ['salt', 'namak', 'नमक', 'મીઠું', 'mithu', 'ਨਮਕ', 'मीठ', 'লবণ', 'নুন', 'உப்பு', 'uppu', 'ఉప్పు', 'ಉಪ್ಪು', 'ഉപ്പ്'],
    translations: {
      hi: 'नमक', en: 'Salt', gu: 'મીઠું', pa: 'ਨਮਕ', mr: 'मीठ', bn: 'লবণ', ta: 'உப்பு', te: 'ఉప్పు', kn: 'ಉಪ್ಪು', ml: 'ഉപ്പ്',
    },
  },
  {
    canonical: 'soap',
    terms: ['soap', 'sabun', 'surf', 'detergent', 'साबुन', 'સફાઈ સાબુ', 'સાબુ', 'ਸਾਬਣ', 'साबण', 'সাবান', 'சோப்பு', 'సబ్బు', 'ಸಾಬೂನು', 'സോപ്പ്'],
    translations: {
      hi: 'साबुन / डिटर्जेंट', en: 'Soap / Detergent', gu: 'સાબુ', pa: 'ਸਾਬਣ', mr: 'साबण', bn: 'সাবান', ta: 'சோப்பு', te: 'సబ్బు', kn: 'ಸಾಬೂನು', ml: 'സോപ്പ്',
    },
  },
  {
    canonical: 'ghee',
    terms: ['ghee', 'घी', 'ઘી', 'ਘਿਓ', 'तूप', 'ઘી', 'ঘি', 'நெய்', 'నెయ్యి', 'ತುಪ್ಪ', 'നെയ്യ്'],
    translations: {
      hi: 'घी', en: 'Ghee', gu: 'ઘી', pa: 'ਘਿਓ', mr: 'तूप', bn: 'ঘি', ta: 'நெய்', te: 'నెయ్యి', kn: 'ತುಪ್ಪ', ml: 'നെയ്യ്',
    },
  },
];

export interface InventoryProductLookupResult {
  askedAboutProduct: boolean;
  matchedProducts: Product[];
  unmatchedTerm?: string;
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function containsWholeTerm(haystackLower: string, termLower: string): boolean {
  if (!termLower) return false;
  if (/^[a-z0-9\s-]+$/i.test(termLower)) {
    const re = new RegExp(`(?:^|[^a-z0-9])${escapeRegex(termLower)}(?:$|[^a-z0-9])`, 'i');
    return re.test(haystackLower);
  }
  return haystackLower.includes(termLower);
}

export function lookupSavedProductsFromSpeech(
  rawText: string,
  savedProducts: Product[]
): InventoryProductLookupResult {
  const lower = rawText.toLowerCase();
  const matched: Product[] = [];
  const matchedIds = new Set<string>();
  let detectedTerm: string | undefined;

  // 1. Direct match against saved product names
  for (const prod of savedProducts) {
    const tokens = prod.name.toLowerCase().split(/\s+/).filter((t) => t.length >= 3);
    if (tokens.some((tok) => containsWholeTerm(lower, tok))) {
      if (!matchedIds.has(prod.id)) {
        matched.push(prod);
        matchedIds.add(prod.id);
      }
    }
  }

  // 2. Cross-language synonym group match -> saved inventory
  for (const group of PRODUCT_SYNONYM_GROUPS) {
    const termFound = group.terms.find((term) => containsWholeTerm(lower, term.toLowerCase()));
    if (termFound) {
      detectedTerm = detectedTerm || termFound;
      for (const prod of savedProducts) {
        const pLower = prod.name.toLowerCase();
        const catLower = prod.category.toLowerCase();
        if (
          group.terms.some((t) => containsWholeTerm(pLower, t.toLowerCase())) ||
          containsWholeTerm(pLower, group.canonical) ||
          containsWholeTerm(catLower, group.canonical)
        ) {
          if (!matchedIds.has(prod.id)) {
            matched.push(prod);
            matchedIds.add(prod.id);
          }
        }
      }
    }
  }

  const hasProductQuestionCue =
    /(?:price|rate|cost|how much|available|in stock|stock|bhav|daam|kimat|kitna|kitne|mil|भाव|दाम|कीमत|उपलब्ध|स्टॉक|ભાવ|રેટ|दर|দাম|விலை|ధర|ಬೆಲೆ|വില)/i.test(
      lower
    );

  return {
    askedAboutProduct: hasProductQuestionCue || Boolean(detectedTerm) || matched.length > 0,
    matchedProducts: matched,
    unmatchedTerm: matched.length === 0 ? detectedTerm : undefined,
  };
}

export function formatInventoryFactInLanguage(
  product: Product,
  lang: TranslatorLanguageId
): string {
  const priceStr = formatINR(product.sellingPrice);
  const stockStr = `${product.stock} ${product.unit}`;
  const available = product.stock > 0;

  switch (lang) {
    case 'hi':
      return available
        ? `${product.name}: कीमत ${priceStr} प्रति ${product.unit}, स्टॉक में ${stockStr} उपलब्ध है।`
        : `${product.name}: कीमत ${priceStr} प्रति ${product.unit}, अभी स्टॉक समाप्त (0 ${product.unit}) है।`;
    case 'gu':
      return available
        ? `${product.name}: ભાવ ${priceStr} પ્રતિ ${product.unit}, સ્ટોકમાં ${stockStr} ઉપલબ્ધ છે.`
        : `${product.name}: ભાવ ${priceStr} પ્રતિ ${product.unit}, હાલમાં સ્ટોકમાં નથી (0 ${product.unit}).`;
    case 'pa':
      return available
        ? `${product.name}: ਰੇਟ ${priceStr} ਪ੍ਰਤੀ ${product.unit}, ਸਟਾਕ ਵਿੱਚ ${stockStr} ਉਪਲਬਧ ਹੈ।`
        : `${product.name}: ਰੇਟ ${priceStr} ਪ੍ਰਤੀ ${product.unit}, ਫਿਲਹਾਲ ਸਟਾਕ ਖਤਮ (0 ${product.unit}) ਹੈ।`;
    case 'mr':
      return available
        ? `${product.name}: किंमत ${priceStr} प्रति ${product.unit}, स्टॉकमध्ये ${stockStr} उपलब्ध आहे.`
        : `${product.name}: किंमत ${priceStr} प्रति ${product.unit}, सध्या स्टॉक उपलब्ध नाही (0 ${product.unit}).`;
    case 'bn':
      return available
        ? `${product.name}: দাম ${priceStr} প্রতি ${product.unit}, স্টকে ${stockStr} আছে।`
        : `${product.name}: দাম ${priceStr} প্রতি ${product.unit}, বর্তমানে স্টক শেষ (0 ${product.unit})।`;
    case 'ta':
      return available
        ? `${product.name}: விலை ${priceStr} (${product.unit}), கையிருப்பு ${stockStr} உள்ளது.`
        : `${product.name}: விலை ${priceStr} (${product.unit}), தற்போது கையிருப்பு இல்லை (0 ${product.unit}).`;
    case 'te':
      return available
        ? `${product.name}: ధర ${priceStr} (${product.unit}), స్టాక్‌లో ${stockStr} ఉంది.`
        : `${product.name}: ధర ${priceStr} (${product.unit}), ప్రస్తుతం స్టాక్ లేదు (0 ${product.unit}).`;
    case 'kn':
      return available
        ? `${product.name}: ಬೆಲೆ ${priceStr} (${product.unit}), ಸ್ಟಾಕ್‌ನಲ್ಲಿ ${stockStr} ಲಭ್ಯವಿದೆ.`
        : `${product.name}: ಬೆಲೆ ${priceStr} (${product.unit}), ಸದ್ಯಕ್ಕೆ ಸ್ಟಾಕ್ ಇಲ್ಲ.`;
    case 'ml':
      return available
        ? `${product.name}: വില ${priceStr} (${product.unit}), സ്റ്റോക്കിൽ ${stockStr} ലഭ്യമാണ്.`
        : `${product.name}: വില ${priceStr} (${product.unit}), ഇപ്പോൾ സ്റ്റോക്ക് ഇല്ല.`;
    case 'en':
    default:
      return available
        ? `${product.name}: Price ${priceStr} per ${product.unit}, In Stock (${stockStr}).`
        : `${product.name}: Price ${priceStr} per ${product.unit}, Out of Stock (0 ${product.unit}).`;
  }
}

export function formatProductNotInInventoryText(
  term: string | undefined,
  lang: TranslatorLanguageId
): string {
  const item = term || (lang === 'en' ? 'this item' : 'यह सामान');
  switch (lang) {
    case 'hi':
      return `सेव की गई इन्वेंटरी में "${item}" का रिकॉर्ड नहीं मिला। कृपया दुकानदार से जांच करें।`;
    case 'gu':
      return `સેવ કરેલ ઇન્વેન્ટરીમાં "${item}" નો રેકોર્ડ મળ્યો નથી. કૃપા કરીને દુકાનદારને પૂછો.`;
    case 'pa':
      return `ਸੇਵ ਕੀਤੀ ਇਨਵੈਂਟਰੀ ਵਿੱਚ "${item}" ਦਾ ਰਿਕਾਰਡ ਨਹੀਂ ਮਿਲਿਆ। ਕਿਰਪਾ ਕਰਕੇ ਦੁਕਾਨਦਾਰ ਤੋਂ ਪੁੱਛੋ।`;
    case 'mr':
      return `सेव्ह केलेल्या इन्व्हेंटरीमध्ये "${item}" ची नोंद सापडली नाही. कृपया दुकानदाराशी खात्री करा.`;
    case 'bn':
      return `সংরক্ষিত ইনভেন্টরিতে "${item}" পাওয়া যায়নি। দয়া করে দোকানদারের কাছ থেকে জেনে নিন।`;
    case 'ta':
      return `சேமிக்கப்பட்ட சரக்கில் "${item}" இல்லை. கடைக்காரரிடம் சரிபார்க்கவும்.`;
    case 'te':
      return `సేవ్ చేసిన ఇన్వెంటరీలో "${item}" లేదు. దయచేసి దుకాణదారుని అడగండి.`;
    case 'en':
    default:
      return `"${item}" was not found in your saved inventory records. Prices and stock are never guessed.`;
  }
}

/* ==================== DETERMINISTIC ZERO-KEY TRANSLATION ENGINE ==================== */

interface PhrasePattern {
  id: string;
  match: RegExp;
  render: (
    targetLang: TranslatorLanguageId,
    ctx: { raw: string; numberVal?: string; itemName?: string }
  ) => string;
}

function localizeItemName(raw: string, targetLang: TranslatorLanguageId): string | undefined {
  const lower = raw.toLowerCase();
  for (const grp of PRODUCT_SYNONYM_GROUPS) {
    if (grp.terms.some((t) => lower.includes(t.toLowerCase()))) {
      return grp.translations[targetLang] || grp.translations.en;
    }
  }
  return undefined;
}

const PHRASE_TEMPLATES: PhrasePattern[] = [
  {
    id: 'greeting',
    match: /^(?:namaste|namaskar|hello|hi|hey|vanakkam|namaskaram|sat sri akal|kem cho|nomoshkar|नमस्ते|नमस्कार|કેમ છો|ਸਤ ਸ੍ਰੀ ਅਕਾਲ|নমস্কার|வணக்கம்|నమస్కారం)[\s!.,।?]*$/i,
    render: (t) =>
      ({
        hi: 'नमस्ते! बताइए आपको क्या सामान चाहिए?',
        en: 'Namaste! How can I help you today?',
        gu: 'નમસ્તે! કહો તમારે શું સામાન જોઈએ છે?',
        pa: 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ! ਦੱਸੋ ਤੁਹਾਨੂੰ ਕੀ ਸਮਾਨ ਚਾਹੀਦਾ ਹੈ?',
        mr: 'नमस्कार! सांगा तुम्हाला कोणते सामान हवे आहे?',
        bn: 'নমস্কার! বলুন আপনার কী জিনিস লাগবে?',
        ta: 'வணக்கம்! உங்களுக்கு என்ன பொருள் வேண்டும்?',
        te: 'నమస్కారం! మీకు ఏ వస్తువులు కావాలి?',
        kn: 'ನಮಸ್ಕಾರ! ನಿಮಗೆ ಏನು ಸಾಮಾನು ಬೇಕು?',
        ml: 'നമസ്കാരം! നിങ്ങൾക്ക് എന്ത് സാധനം വേണം?',
      })[t],
  },
  {
    id: 'ask_price',
    match:
      /(?:price|rate|cost|how much|bhav|daam|kimat|kitna|kitne|ketla|koto|kiti|evvalavu|entha|भाव|दाम|कीमत|कितना|कितने|ભાવ|રેટ|ਰੇਟ|किंमत|किती|দাম|কত|விலை|என்ன|ధర|ఎంత)/i,
    render: (t, ctx) => {
      const item = ctx.itemName;
      if (item) {
        return {
          hi: `${item} का भाव क्या है?`,
          en: `What is the price of ${item}?`,
          gu: `${item} નો ભાવ શું છે?`,
          pa: `${item} ਦਾ ਕੀ ਰੇਟ ਹੈ?`,
          mr: `${item} चा दर काय आहे?`,
          bn: `${item}-এর দাম কত?`,
          ta: `${item} விலை என்ன?`,
          te: `${item} ధర ఎంత?`,
          kn: `${item} ಬೆಲೆ ಎಷ್ಟು?`,
          ml: `${item} വില എത്രയാണ്?`,
        }[t];
      }
      return {
        hi: 'इस सामान की कीमत क्या है?',
        en: 'What is the price of this item?',
        gu: 'આ વસ્તુનો ભાવ શું છે?',
        pa: 'ਇਸ ਸਮਾਨ ਦਾ ਕੀ ਰੇਟ ਹੈ?',
        mr: 'या सामानाचा दर काय आहे?',
        bn: 'এই জিনিসটির দাম কত?',
        ta: 'இந்தப் பொருளின் விலை என்ன?',
        te: 'ఈ వస్తువు ధర ఎంత?',
        kn: 'ಈ ವಸ್ತುವಿನ ಬೆಲೆ ಎಷ್ಟು?',
        ml: 'ഈ സാധനത്തിന്റെ വില എത്രയാണ്?',
      }[t];
    },
  },
  {
    id: 'ask_stock',
    match:
      /(?:available|in stock|stock|hai kya|milega|chhe|hega|aahe|ache|irukka|unda|उपलब्ध|स्टॉक|मिलेगा|છે|ਹੈਗਾ|आहे का|আছে|இருக்கா|ఉందా)/i,
    render: (t, ctx) => {
      const item = ctx.itemName || ({ hi: 'सामान', en: 'this item', gu: 'સામાન', pa: 'ਸਮਾਨ', mr: 'सामान', bn: 'জিনিস', ta: 'பொருள்', te: 'వస్తువు', kn: 'ವಸ್ತು', ml: 'സാധനം' }[t]);
      return {
        hi: `क्या दुकान में ${item} उपलब्ध है?`,
        en: `Is ${item} available in stock?`,
        gu: `શું દુકાનમાં ${item} ઉપલબ્ધ છે?`,
        pa: `ਕੀ ਦੁਕਾਨ ਵਿੱਚ ${item} ਉਪਲਬਧ ਹੈ?`,
        mr: `दुकानात ${item} उपलब्ध आहे का?`,
        bn: `দোকানে কি ${item} পাওয়া যাবে?`,
        ta: `கடையில் ${item} உள்ளதா?`,
        te: `షాపులో ${item} ఉందా?`,
        kn: `ಅಂಗಡಿಯಲ್ಲಿ ${item} ಲಭ್ಯವಿದೆಯೇ?`,
        ml: `കടയിൽ ${item} ലഭ്യമാണോ?`,
      }[t];
    },
  },
  {
    id: 'quote_price',
    match: /(?:rupaye|rupees|rs\.?|₹|રुपિયા|ਰੁਪਏ|रुपये|টাকা|ரூபாய்|రూపాయలు)/i,
    render: (t, ctx) => {
      const amt = ctx.numberVal || '';
      const item = ctx.itemName;
      if (item && amt) {
        return {
          hi: `${item} की कीमत ${amt} रुपये है।`,
          en: `${item} costs ${amt} rupees.`,
          gu: `${item} નો ભાવ ${amt} રૂપિયા છે.`,
          pa: `${item} ਦਾ ਰੇਟ ${amt} ਰੁਪਏ ਹੈ।`,
          mr: `${item} ची किंमत ${amt} रुपये आहे.`,
          bn: `${item}-এর দাম ${amt} টাকা।`,
          ta: `${item} விலை ${amt} ரூபாய்.`,
          te: `${item} ధర ${amt} రూపాయలు.`,
          kn: `${item} ಬೆಲೆ ${amt} ರೂಪಾಯಿ.`,
          ml: `${item} വില ${amt} രൂപയാണ്.`,
        }[t];
      }
      if (amt) {
        return {
          hi: `कुल राशि ${amt} रुपये है।`,
          en: `The amount is ${amt} rupees.`,
          gu: `કુલ રકમ ${amt} રૂપિયા છે.`,
          pa: `ਕੁੱਲ ਰਕਮ ${amt} ਰੁਪਏ ਹੈ।`,
          mr: `एकूण रक्कम ${amt} रुपये आहे.`,
          bn: `মোট পরিমাণ ${amt} টাকা।`,
          ta: `மொத்தத் தொகை ${amt} ரூபாய்.`,
          te: `మొత్తం ${amt} రూపాయలు.`,
          kn: `ಒಟ್ಟು ಮೊತ್ತ ${amt} ರೂಪಾಯಿ.`,
          ml: `ആകെ തുക ${amt} രൂപയാണ്.`,
        }[t];
      }
      return ctx.raw;
    },
  },
  {
    id: 'want_to_buy',
    match:
      /(?:chahiye|de do|dijiye|give me|want|need|buy|purchase|joiye|chahida|pahije|hava|lagbe|venum|kavali|चाहिए|दे दो|दीजिए|જોઈએ|આપો|ਚਾਹੀਦਾ|पाहिजे|द्या|লাগবে|দিন|வேண்டும்|கொடுங்கள்|కావాలి|ఇవ్వండి)/i,
    render: (t, ctx) => {
      const item = ctx.itemName || ({ hi: 'सामान', en: 'these items', gu: 'સામાન', pa: 'ਸਮਾਨ', mr: 'सामान', bn: 'জিনিস', ta: 'பொருட்கள்', te: 'వస్తువులు', kn: 'ಸಾಮಾನು', ml: 'സാധനങ്ങൾ' }[t]);
      return {
        hi: `कृपया ${item} दे दीजिए।`,
        en: `Please give me ${item}.`,
        gu: `કૃપા કરીને મને ${item} આપો.`,
        pa: `ਕਿਰਪਾ ਕਰਕੇ ਮੈਨੂੰ ${item} ਦੇ ਦਿਓ।`,
        mr: `कृपया मला ${item} द्या.`,
        bn: `দয়া করে আমাকে ${item} দিন।`,
        ta: `தயவுசெய்து எனக்கு ${item} கொடுங்கள்.`,
        te: `దయచేసి నాకు ${item} ఇవ్వండి.`,
        kn: `ದಯವಿಟ್ಟು ನನಗೆ ${item} ಕೊಡಿ.`,
        ml: `ദയവായി എനിക്ക് ${item} തരൂ.`,
      }[t];
    },
  },
  {
    id: 'udhaar_request',
    match: /(?:udhaar|udhar|credit|khata|baki|baaki|उधार|खाता|बाकी|ઉધાર|ખાતા|ਉਧਾਰ|उधारी|বাকি|கடன்|అప్పు)/i,
    render: (t) =>
      ({
        hi: 'कृपया इसे उधार खाते में लिख लें।',
        en: 'Please record this in my Udhaar credit account.',
        gu: 'કૃપા કરીને આ મારા ઉધાર ખાતામાં લખો.',
        pa: 'ਕਿਰਪਾ ਕਰਕੇ ਇਸਨੂੰ ਮੇਰੇ ਉਧਾਰ ਖਾਤੇ ਵਿੱਚ ਲਿਖ ਲਓ।',
        mr: 'कृपया ही नोंद माझ्या उधार खात्यात लिहा.',
        bn: 'দয়া করে এটি আমার বাকি খাতায় লিখে রাখুন।',
        ta: 'தயவுசெய்து இதை என் கடன் கணக்கில் பதிவு செய்யவும்.',
        te: 'దయచేసి దీన్ని నా అప్పు ఖాతాలో రాయండి.',
        kn: 'ದಯವಿಟ್ಟು ಇದನ್ನು ನನ್ನ ಉದರಿ ಖಾತೆಯಲ್ಲಿ ಬರೆಯಿರಿ.',
        ml: 'ദയവായി ഇത് എന്റെ കടം അക്കൗണ്ടിൽ രേഖപ്പെടുത്തുക.',
      })[t],
  },
  {
    id: 'payment_notice',
    match: /(?:jama|pay|paid|payment|upi|cash|जमा|भुगतान|પેમેન્ટ|ભર્યા|ਭੁਗਤਾਨ|पैसे दिले|জমা|பணம்|చెల్లింపు)/i,
    render: (t, ctx) => {
      const amt = ctx.numberVal;
      if (amt) {
        return {
          hi: `मैं ${amt} रुपये भुगतान जमा कर रहा हूँ।`,
          en: `I am paying ${amt} rupees towards the account.`,
          gu: `હું ખાતામાં ${amt} રૂપિયા જમા કરું છું.`,
          pa: `ਮੈਂ ਖਾਤੇ ਵਿੱਚ ${amt} ਰੁਪਏ ਜਮਾ ਕਰ ਰਿਹਾ ਹਾਂ।`,
          mr: `मी खात्यात ${amt} रुपये जमा करत आहे.`,
          bn: `আমি অ্যাকাউন্টে ${amt} টাকা জমা দিচ্ছি।`,
          ta: `நான் கணக்கில் ${amt} ரூபாய் செலுத்துகிறேன்.`,
          te: `నేను ఖాతాలో ${amt} రూపాయలు జమ చేస్తున్నాను.`,
          kn: `ನಾನು ಖಾತೆಗೆ ${amt} ರೂಪಾಯಿ ಪಾವತಿಸುತ್ತಿದ್ದೇನೆ.`,
          ml: `ഞാൻ അക്കൗണ്ടിലേക്ക് ${amt} രൂപ അടയ്ക്കുന്നു.`,
        }[t];
      }
      return {
        hi: 'मैं अभी भुगतान कर रहा हूँ।',
        en: 'I am making the payment now.',
        gu: 'હું હમણાં પેમેન્ટ કરું છું.',
        pa: 'ਮੈਂ ਹੁਣੇ ਭੁਗਤਾਨ ਕਰ ਰਿਹਾ ਹਾਂ।',
        mr: 'मी आता पैसे जमा करत आहे.',
        bn: 'আমি এখনই পেমেন্ট করছি।',
        ta: 'நான் இப்போது பணம் செலுத்துகிறேன்.',
        te: 'నేను ఇప్పుడు చెల్లింపు చేస్తున్నాను.',
        kn: 'ನಾನು ಈಗ ಪಾವತಿ ಮಾಡುತ್ತಿದ್ದೇನೆ.',
        ml: 'ഞാൻ ഇപ്പോൾ പണം അടയ്ക്കുന്നു.',
      }[t];
    },
  },
  {
    id: 'yes_confirm',
    match: /^(?:haan|ha|yes|ok|okay|theek hai|thik hai|ji|savd|sahi hai|बराबर|हां|हाँ|ठीक है|હા|ਹਾਂ|हो|হ্যাঁ|ஆம்|అవును)[\s!.,।?]*$/i,
    render: (t) =>
      ({
        hi: 'जी हाँ, बिल्कुल ठीक है।',
        en: 'Yes, that is fine.',
        gu: 'જી હા, બરાબર છે.',
        pa: 'ਜੀ ਹਾਂ, ਬਿਲਕੁਲ ਠੀਕ ਹੈ।',
        mr: 'होय, अगदी बरोबर आहे.',
        bn: 'হ্যাঁ, ঠিক আছে।',
        ta: 'ஆம், சரியாக உள்ளது.',
        te: 'అవును, సరే.',
        kn: 'ಹೌದು, ಸರಿ ಇದೆ.',
        ml: 'അതെ, ശരിയാണ്.',
      })[t],
  },
  {
    id: 'thank_you',
    match: /(?:dhanyawad|shukriya|thanks|thank you|aabhar|aavjo|धन्यवाद|शुक्रिया|આભાર|ਧੰਨਵਾਦ|आभार|ধন্যবাদ|நன்றி|ధన్యవాదాలు)/i,
    render: (t) =>
      ({
        hi: 'आपका बहुत धन्यवाद!',
        en: 'Thank you very much!',
        gu: 'તમારો ખૂબ આભાર!',
        pa: 'ਤੁਹਾਡਾ ਬਹੁਤ ਧੰਨਵਾਦ!',
        mr: 'तुमचे खूप आभार!',
        bn: 'আপনাকে অনেক ধন্যবাদ!',
        ta: 'மிக்க நன்றி!',
        te: 'చాలా ధన్యవాదాలు!',
        kn: 'ತುಂಬಾ ಧನ್ಯವಾದಗಳು!',
        ml: 'വളരെ നന്ദി!',
      })[t],
  },
];

export interface TranslateResult {
  translatedText: string;
  detectedSourceLang: TranslatorLanguageId;
  detectionConfidence: DetectedLanguageResult['confidence'];
  engine: 'external_ai' | 'offline_dictionary';
  usedFallbackNotice?: string;
  matchedInventory: Product[];
  unmatchedProductTerm?: string;
  inventoryAnswerText?: string;
  hasTransactionCue: boolean;
  transactionCueSummary?: string;
}

export function detectTransactionCueInText(rawText: string): {
  hasCue: boolean;
  summaryHint?: string;
} {
  const lower = rawText.toLowerCase();
  const hasFinancialVerb =
    /(?:udhaar|udhar|credit|jama|pay|paid|payment|rupaye|rupees|रुपये|उधार|जमा|khata|ખાતા|ਉਧਾਰ|उधारी|বাকি|கடன்|అప్పు)/i.test(
      lower
    );
  const hasAmount = /\d+/.test(lower);
  if (hasFinancialVerb && hasAmount) {
    return {
      hasCue: true,
      summaryHint: rawText.trim(),
    };
  }
  return { hasCue: false };
}

export function translateLocallyZeroKey(params: {
  text: string;
  sourceLang: CustomerLanguageSelection;
  targetLang: TranslatorLanguageId;
  savedProducts: Product[];
}): TranslateResult {
  const clean = params.text.trim();
  const detection =
    params.sourceLang === 'auto'
      ? detectLanguageFromText(clean, 'hi')
      : {
          lang: params.sourceLang,
          confidence: 'hint' as const,
          scriptLabel: getTranslatorLangMeta(params.sourceLang).nativeName,
        };

  const sourceId = detection.lang;
  const invLookup = lookupSavedProductsFromSpeech(clean, params.savedProducts);
  const txCue = detectTransactionCueInText(clean);

  const numMatch = clean.match(/\b(\d+(?:\.\d{1,2})?)\b/);
  const numberVal = numMatch?.[1];
  const itemName = localizeItemName(clean, params.targetLang);

  let translatedText = clean;
  let templateMatched = false;

  if (sourceId === params.targetLang) {
    translatedText = clean;
    templateMatched = true;
  } else {
    for (const tpl of PHRASE_TEMPLATES) {
      if (tpl.match.test(clean)) {
        translatedText = tpl.render(params.targetLang, {
          raw: clean,
          numberVal,
          itemName,
        });
        templateMatched = true;
        break;
      }
    }
  }

  let inventoryAnswerText: string | undefined;
  if (invLookup.askedAboutProduct) {
    if (invLookup.matchedProducts.length > 0) {
      inventoryAnswerText = invLookup.matchedProducts
        .slice(0, 3)
        .map((p) => formatInventoryFactInLanguage(p, params.targetLang))
        .join(' ');
    } else if (invLookup.unmatchedTerm) {
      inventoryAnswerText = formatProductNotInInventoryText(
        invLookup.unmatchedTerm,
        params.targetLang
      );
    }
  }

  const notice =
    !templateMatched && sourceId !== params.targetLang
      ? 'Translated via built-in shopkeeper dictionary (free offline mode). Review or tap Edit if this sentence needs refinement.'
      : undefined;

  return {
    translatedText,
    detectedSourceLang: sourceId,
    detectionConfidence: detection.confidence,
    engine: 'offline_dictionary',
    usedFallbackNotice: notice,
    matchedInventory: invLookup.matchedProducts,
    unmatchedProductTerm: invLookup.unmatchedTerm,
    inventoryAnswerText,
    hasTransactionCue: txCue.hasCue,
    transactionCueSummary: txCue.summaryHint,
  };
}

export async function translateUtteranceWithOptionalApi(params: {
  text: string;
  sourceLang: CustomerLanguageSelection;
  targetLang: TranslatorLanguageId;
  savedProducts: Product[];
}): Promise<TranslateResult> {
  const localResult = translateLocallyZeroKey(params);
  if (
    localResult.detectedSourceLang === params.targetLang &&
    params.sourceLang !== 'auto'
  ) {
    return localResult;
  }

  try {
    const resp = await fetch('/api/translator/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: params.text.trim(),
        sourceLang: params.sourceLang,
        targetLang: params.targetLang,
        productsContext: params.savedProducts.slice(0, 40).map((p) => ({
          name: p.name,
          unit: p.unit,
          sellingPrice: p.sellingPrice,
          stock: p.stock,
        })),
      }),
    });

    if (!resp.ok) {
      return {
        ...localResult,
        usedFallbackNotice:
          localResult.usedFallbackNotice ||
          'External translation server unreachable — using built-in offline translator.',
      };
    }

    const data = (await resp.json()) as {
      configured?: boolean;
      translatedText?: string;
      detectedLang?: TranslatorLanguageId;
    };

    if (data.configured && data.translatedText && data.translatedText.trim()) {
      const detectedLang =
        data.detectedLang && SUPPORTED_TRANSLATOR_LANGUAGES.some((l) => l.id === data.detectedLang)
          ? data.detectedLang
          : localResult.detectedSourceLang;
      return {
        ...localResult,
        translatedText: data.translatedText.trim(),
        detectedSourceLang: detectedLang,
        engine: 'external_ai',
        usedFallbackNotice: undefined,
      };
    }

    return localResult;
  } catch {
    return {
      ...localResult,
      usedFallbackNotice:
        localResult.usedFallbackNotice ||
        'Network issue detected — using built-in offline shopkeeper translator.',
    };
  }
}

export interface TranslatorBackendStatus {
  externalAiConfigured: boolean;
  providerLabel: string;
  freeOfflineEngineReady: boolean;
}

export async function fetchTranslatorStatus(): Promise<TranslatorBackendStatus> {
  try {
    const resp = await fetch('/api/translator/status');
    if (!resp.ok) {
      return {
        externalAiConfigured: false,
        providerLabel: 'Built-in Offline Shopkeeper Translator',
        freeOfflineEngineReady: true,
      };
    }
    return (await resp.json()) as TranslatorBackendStatus;
  } catch {
    return {
      externalAiConfigured: false,
      providerLabel: 'Built-in Offline Shopkeeper Translator',
      freeOfflineEngineReady: true,
    };
  }
}
