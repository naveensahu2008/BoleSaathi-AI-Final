import {
  Customer,
  Language,
  ParsedVoiceCommand,
  Product,
  TransactionLineItem,
  VoiceIntentType,
} from '../types';
import { parseOutstandingFilterQuery } from './balanceFilter';
import { detectVoiceReplyLanguageSwitch } from './multilingualReply';

/**
 * Offline-capable Devanagari -> Roman phonetic transliteration
 * so voice input in Hindi ("रमेश", "सुनीता") reliably matches English-stored names ("Ramesh Sharma", "Sunita Devi").
 */
const DEVANAGARI_MAP: Record<string, string> = {
  अ: 'a', आ: 'a', इ: 'i', ई: 'ee', उ: 'u', ऊ: 'oo', ए: 'e', ऐ: 'ai', ओ: 'o', औ: 'au', ऋ: 'ri',
  क: 'k', ख: 'kh', ग: 'g', घ: 'gh', च: 'ch', छ: 'chh', ज: 'j', झ: 'jh',
  ट: 't', ठ: 'th', ड: 'd', ढ: 'dh', ण: 'n', त: 't', थ: 'th', द: 'd', ध: 'dh', न: 'n',
  प: 'p', फ: 'ph', ब: 'b', भ: 'bh', म: 'm', य: 'y', र: 'r', ल: 'l', व: 'v',
  श: 'sh', ष: 'sh', स: 's', ह: 'h', क्ष: 'ksh', त्र: 'tr', ज्ञ: 'gy',
  'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au',
  'ं': 'n', 'ँ': 'n', '्': '', '़': '',
};

const DEVANAGARI_DIGITS: Record<string, string> = {
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4',
  '५': '5', '६': '6', '७': '7', '८': '8', '९': '9',
};

export const normalizeTextForMatch = (input: string): string => {
  let out = '';
  for (const ch of input.trim()) {
    if (DEVANAGARI_DIGITS[ch]) {
      out += DEVANAGARI_DIGITS[ch];
    } else if (DEVANAGARI_MAP[ch] !== undefined) {
      out += DEVANAGARI_MAP[ch];
    } else {
      out += ch.toLowerCase();
    }
  }
  return out
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

const WORD_NUMBERS: Record<string, number> = {
  aadha: 0.5, adha: 0.5, half: 0.5, आधा: 0.5,
  ek: 1, एक: 1, one: 1,
  do: 2, दो: 2, two: 2,
  teen: 3, तीन: 3, three: 3,
  char: 4, चार: 4, four: 4,
  paanch: 5, panch: 5, पांच: 5, पाँच: 5, five: 5,
  chhe: 6, छह: 6, six: 6,
  saat: 7, सात: 7, seven: 7,
  aath: 8, आठ: 8, eight: 8,
  nau: 9, नौ: 9, nine: 9,
  das: 10, दस: 10, ten: 10,
  gyarah: 11, ग्यारह: 11, eleven: 11,
  barah: 12, बारह: 12, twelve: 12,
  pandrah: 15, पंद्रह: 15, fifteen: 15,
  bees: 20, बीस: 20, twenty: 20,
  pachees: 25, pachis: 25, पच्चीस: 25,
  tees: 30, तीस: 30, thirty: 30,
  chalis: 40, चालीस: 40, forty: 40,
  pachas: 50, पचास: 50, fifty: 50,
  saath: 60, साठ: 60, sixty: 60,
  sattar: 70, सत्तर: 70, seventy: 70,
  assi: 80, अस्सी: 80, eighty: 80,
  nabbe: 90, नब्बे: 90, ninety: 90,
  sau: 100, सौ: 100, hundred: 100,
  dedh: 1.5, डेढ़: 1.5,
  dhai: 2.5, ढाई: 2.5,
  hazar: 1000, hazaar: 1000, हजार: 1000, हज़ार: 1000, thousand: 1000,
};

/**
 * Extracts explicit currency amount (rupaye / rs / ₹ or standalone total near amount context),
 * avoiding product quantities like "2 kilo chini".
 */
export const extractAmountFromSpeech = (raw: string): number | undefined => {
  let text = raw.replace(/[०-९]/g, (d) => DEVANAGARI_DIGITS[d] || d);
  text = text.replace(/(\d),(\d)/g, '$1$2');
  const withoutPhones = text.replace(/\b[6-9]\d{9}\b/g, ' ');

  // 1. Prefer explicit currency mentions ("250 rupaye", "rs 250", "₹500")
  const explicitMatches = Array.from(
    withoutPhones.matchAll(
      /(?:₹|rs\.?|inr)\s*(\d+(?:\.\d{1,2})?)|(\d+(?:\.\d{1,2})?)\s*(?:rupaye|rupee|rupees|rs\.?|inr|रुपये|रुपए|रुपया)/gi
    )
  );
  if (explicitMatches.length === 1) {
    const val = parseFloat(explicitMatches[0][1] || explicitMatches[0][2]);
    if (val > 0 && val < 10000000) return Math.round(val);
  } else if (explicitMatches.length > 1) {
    // If speaker gave item-by-item amounts (e.g. "100 rupaye ki chini aur 150 rupaye ki daal"), sum them
    const totalMarker = withoutPhones.match(/(?:total|kul|कुल)\s*(?:₹|rs\.?)?\s*(\d+(?:\.\d{1,2})?)/i);
    if (totalMarker) {
      const val = parseFloat(totalMarker[1]);
      if (val > 0 && val < 10000000) return Math.round(val);
    }
    const sum = explicitMatches.reduce((acc, m) => acc + parseFloat(m[1] || m[2] || '0'), 0);
    if (sum > 0 && sum < 10000000) return Math.round(sum);
  }

  const udhaarAmountMatch = withoutPhones.match(
    /(\d+(?:\.\d{1,2})?)\s*(?:ka|ke|ki|का|के|की)\s*(?:udhaar|udhar|cash|nakad|samaan|saman|उधार|नकद|सामान)/i
  );
  if (udhaarAmountMatch) {
    const val = parseFloat(udhaarAmountMatch[1]);
    if (val > 0 && val < 10000000) return Math.round(val);
  }

  // 2. Strip quantity+unit pairs ("2 kilo", "500 gram", "1 packet") before searching fallback digits
  const withoutQuantities = withoutPhones.replace(
    /\b\d+(?:\.\d+)?\s*(?:kilo|kg|kilogram|gram|gm|g|litre|liter|ltr|l|packet|pack|pkt|bottle|bag|pcs|piece|pieces|kilos|किलो|ग्राम|लीटर|पैकेट|बोतल|पीस)\b/gi,
    ' '
  );

  const digitMatch = withoutQuantities.match(/\b(\d+(?:\.\d{1,2})?)\b/);
  if (digitMatch) {
    const val = parseFloat(digitMatch[1]);
    if (val > 0 && val < 10000000) return Math.round(val);
  }

  // 3. Hindi/English number words near currency context ("paanch sau rupaye", "dedh sau", "do sau pachas")
  const tokens = withoutQuantities.toLowerCase().split(/\s+/);
  let total = 0;
  let current = 0;
  let foundWordNum = false;
  for (const tok of tokens) {
    const cleanTok = tok.replace(/[.,!?।]/g, '');
    const num = WORD_NUMBERS[cleanTok];
    if (num !== undefined && num > 0.5) {
      foundWordNum = true;
      if (num === 100 || num === 1000) {
        current = (current || 1) * num;
        if (num === 1000) {
          total += current;
          current = 0;
        }
      } else {
        current += num;
      }
    }
  }
  total += current;
  return foundWordNum && total > 0 ? Math.round(total) : undefined;
};

export const extractPhoneFromSpeech = (raw: string): string | undefined => {
  const digitsNormalized = raw.replace(/[०-९]/g, (d) => DEVANAGARI_DIGITS[d] || d);
  const phoneRegex = /(?:^|[^\d])(?:\+?91[\s-]*|0)?([6-9](?:[\s-]*\d){9})(?!\d)/;
  const m = digitsNormalized.match(phoneRegex);
  if (!m) return undefined;
  const clean = m[1].replace(/[\s-]+/g, '');
  return /^[6-9]\d{9}$/.test(clean) ? clean : undefined;
};

const STOP_WORDS = new Set([
  'ne', 'ka', 'ki', 'ke', 'ko', 'se', 'mein', 'par', 'pe', 'hai', 'hain', 'tha', 'thi', 'the',
  'rupaye', 'rupee', 'rupees', 'rs', 'inr', 'samaan', 'saman', 'udhaar', 'udhar', 'credit',
  'liya', 'diya', 'diye', 'jama', 'kiye', 'kiya', 'paid', 'pay', 'payment', 'received',
  'cash', 'nakad', 'kitna', 'kitni', 'baaki', 'baki', 'remaining', 'balance', 'hisab',
  'kya', 'naya', 'new', 'customer', 'grahak', 'add', 'banao', 'jodo', 'karo', 'likho',
  'naam', 'name', 'mobile', 'number', 'phone', 'aur', 'and', 'kharcha', 'expense',
  'stock', 'bacha', 'bache', 'check', 'batao', 'dikhao', 'please', 'for', 'from', 'to',
  'aaj', 'pichli', 'baar', 'kharida', 'sabse', 'zyada', 'kis', 'kaunsa', 'today', 'last',
  'ने', 'का', 'की', 'के', 'को', 'से', 'में', 'पर', 'है', 'हैं', 'था', 'थी',
  'रुपये', 'रुपए', 'रुपया', 'सामान', 'उधार', 'लिया', 'दिया', 'दिए', 'जमा', 'किए', 'किया',
  'कितना', 'कितनी', 'बाकी', 'क्या', 'नया', 'ग्राहक', 'बनाओ', 'जोड़ो', 'लिखो',
  'नाम', 'मोबाइल', 'नंबर', 'और', 'खर्च', 'नकद', 'बचा', 'बताओ', 'दिखाओ', 'हिसाब',
  'आज', 'पिछली', 'बार', 'खरीदा', 'सबसे', 'ज्यादा', 'किस',
  'एड', 'ऐड', 'एडी', 'न्यू', 'कस्टमर', 'पेमेंट', 'पैमेंट', 'कैश', 'केश', 'स्टॉक', 'बैलेंस', 'हिस्ट्री',
  'usne', 'uska', 'uski', 'usko', 'unhone', 'unka', 'unki', 'unko', 'woh', 'wo', 'he', 'she', 'him', 'her', 'his', 'they', 'them',
  'उसने', 'उसका', 'उसकी', 'उसको', 'उन्होंने', 'उनका', 'उनकी', 'उनको', 'वह', 'वो', 'दिये',
  'de', 'di', 'li', 'kar', 'दे', 'दी', 'ली', 'कर',
]);

const PRONOUN_REFERENCE_REGEX =
  /(?:^|\s)(usne|uska|uski|usko|unhone|unka|unki|unko|woh|wo|he|she|him|her|his|they|them|उसने|उसका|उसकी|उसको|उन्होंने|उनका|उनकी|उनको|वह|वो)(?:\s|$)/i;

export const hasPronounCustomerReference = (raw: string): boolean =>
  PRONOUN_REFERENCE_REGEX.test(raw.replace(/[।.,!?]+/g, ' ').trim());

const levenshtein = (a: string, b: string): number => {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
};

/**
 * Synonyms between Hindi/Hinglish product names and English store inventory items
 */
const PRODUCT_SYNONYMS: Record<string, string[]> = {
  chini: ['sugar', 'chini', 'cheeni', 'shakkar', 'चीनी', 'शक्कर'],
  cheeni: ['sugar', 'chini', 'cheeni', 'shakkar', 'चीनी'],
  shakkar: ['sugar', 'chini', 'cheeni', 'shakkar', 'शक्कर'],
  sugar: ['sugar', 'chini', 'cheeni', 'चीनी'],
  daal: ['dal', 'daal', 'toor', 'arhar', 'moong', 'masoor', 'दाल', 'तूर'],
  dal: ['dal', 'daal', 'toor', 'arhar', 'दाल'],
  atta: ['atta', 'aata', 'ata', 'flour', 'aashirvaad', 'आटा'],
  aata: ['atta', 'aata', 'ata', 'flour', 'aashirvaad', 'आटा'],
  ata: ['atta', 'aata', 'ata', 'flour', 'aashirvaad', 'आटा'],
  oil: ['oil', 'tel', 'mustard', 'fortune', 'sarson', 'तेल', 'सरसों'],
  tel: ['oil', 'tel', 'mustard', 'fortune', 'sarson', 'तेल'],
  sarson: ['oil', 'mustard', 'fortune', 'sarson', 'सरसों'],
  chai: ['tea', 'chai', 'chay', 'tata', 'चाय'],
  chay: ['tea', 'chai', 'chay', 'tata', 'चाय'],
  tea: ['tea', 'chai', 'chay', 'tata', 'चाय'],
  doodh: ['milk', 'doodh', 'dudh', 'amul', 'taaza', 'दूध'],
  dudh: ['milk', 'doodh', 'dudh', 'amul', 'taaza', 'दूध'],
  milk: ['milk', 'doodh', 'dudh', 'amul', 'दूध'],
  surf: ['surf', 'srph', 'detergent', 'excel', 'wash', 'सर्फ'],
  srph: ['surf', 'srph', 'detergent', 'excel', 'wash', 'सर्फ'],
  rice: ['rice', 'chawal', 'chavl', 'basmati', 'चावल'],
  chawal: ['rice', 'chawal', 'chavl', 'basmati', 'चावल'],
  chavl: ['rice', 'chawal', 'chavl', 'basmati', 'चावल'],
  namak: ['salt', 'namak', 'nmk', 'tata salt', 'नमक'],
  nmk: ['salt', 'namak', 'nmk', 'tata salt', 'नमक'],
  sabun: ['soap', 'sabun', 'साबुन'],
  ghee: ['ghee', 'ghi', 'घी'],
  ghi: ['ghee', 'ghi', 'घी'],
};

const UNIT_NORMALIZATION: Record<string, string> = {
  kilo: 'kg', kg: 'kg', kilogram: 'kg', kilos: 'kg', किलो: 'kg', किलोग्राम: 'kg',
  gram: 'g', gm: 'g', g: 'g', grams: 'g', ग्राम: 'g',
  litre: 'L', liter: 'L', ltr: 'L', l: 'L', लीटर: 'L',
  packet: 'pack', pack: 'pack', pkt: 'pack', पैकेट: 'pack',
  bottle: 'bottle', बोतल: 'bottle',
  bag: 'bag', bori: 'bag', बोरा: 'bag',
  pcs: 'pcs', pc: 'pcs', piece: 'pcs', pieces: 'pcs', पीस: 'pcs',
};

export const matchProductInInventory = (
  spokenItemName: string,
  products: Product[]
): Product | undefined => {
  const normItem = normalizeTextForMatch(spokenItemName);
  if (!normItem) return undefined;

  const words = normItem.split(' ').filter((w) => w.length >= 2);
  const expandedTerms = new Set<string>(words);
  for (const w of words) {
    const syns = PRODUCT_SYNONYMS[w];
    if (syns) syns.forEach((s) => expandedTerms.add(normalizeTextForMatch(s)));
  }

  let best: { product: Product; score: number } | null = null;
  for (const prod of products) {
    const pNorm = normalizeTextForMatch(prod.name);
    let score = 0;
    for (const term of expandedTerms) {
      if (term.length >= 3 && pNorm.includes(term)) {
        score += 10;
      }
    }
    if (score > 0 && (!best || score > best.score)) {
      best = { product: prod, score };
    }
  }
  return best?.product;
};

const computeInventoryDeductQty = (qty: number, spokenUnit: string, product?: Product): number => {
  if (!product) return 0;
  const su = spokenUnit.toLowerCase();
  const pu = product.unit.toLowerCase();
  if ((su === 'g' || su === 'gm' || su === 'gram') && pu === 'kg') {
    return Number((qty / 1000).toFixed(2));
  }
  return qty;
};

/**
 * Extracts multi-product line items from Hindi/Hinglish/English sentences such as:
 * "Ramesh ko 2 kilo chini aur 1 kilo daal, 250 rupaye ka udhaar diya"
 */
export const extractLineItemsFromSpeech = (
  raw: string,
  products: Product[]
): TransactionLineItem[] => {
  let text = raw.replace(/[०-९]/g, (d) => DEVANAGARI_DIGITS[d] || d);

  // Strip leading customer-creation or customer-connector phrases ("Ramesh ko", "एडी कस्टमर राम,")
  text = text.replace(
    /^(?:naya|new|add|एड|ऐड|एडी|नया|न्यू)?\s*(?:customer|grahak|khata|कस्टमर|ग्राहक|खाता)\s+(?:banao|jodo|add|kholo|karo|बनाओ|जोड़ो|खोलो|करो)?[^,]*,\s*/i,
    ''
  );
  text = text.replace(/^.+?\s+(?:ko|ne|को|ने)\s+/i, '');
  // Strip trailing or inline currency phrases ("250 rupaye ka udhaar diya", "₹500") before item splitting
  text = text.replace(
    /[,\s]*(?:₹|rs\.?|inr)\s*\d+(?:\.\d+)?\b/gi,
    ' '
  );
  text = text.replace(
    /[,\s]*(?:\d+(?:\.\d+)?|ek|do|teen|char|paanch|panch|sau|hazar|hazaar)\s*(?:rupaye|rupee|rupees|rs\.?|inr|रुपये|रुपए|रुपया)\b(?:\s+(?:ka|ke|ki|mein|se|for|का|के|की|में))?/gi,
    ' '
  );
  text = text.replace(
    /\b(?:udhaar|udhar|cash|nakad|liya|diya|diye|kharida|khata|mein|likho|hai|hain|उधार|नकद|लिया|दिया|दिए|लिखो|है|हैं)\b/gi,
    ' '
  );

  const segments = text
    .split(/\s*(?:,|aur|and|\+|और|तथा)\s*/i)
    .map((s) => s.trim())
    .filter(Boolean);

  const items: TransactionLineItem[] = [];

  for (let idx = 0; idx < segments.length; idx++) {
    const seg = segments[idx];
    // Look for pattern: <qty> <unit?> <itemName>
    const m = seg.match(
      /^(?:(\d+(?:\.\d+)?|aadha|adha|half|ek|do|teen|char|paanch|panch|chhe|saat|aath|nau|das|bees|एक|दो|तीन|चार|पांच|पाँच|छह|सात|आठ|नौ|दस|बीस|आधा|डेढ़|ढाई)\s+)?(?:(kilo|kg|kilogram|kilos|gram|gm|g|litre|liter|ltr|l|packet|pack|pkt|bottle|bag|pcs|pc|piece|pieces|किलो|ग्राम|लीटर|पैकेट|बोतल|पीस)\s+)?(.+)$/i
    );
    if (!m) continue;

    const rawQty = m[1];
    const rawUnit = m[2];
    let itemName = (m[3] || '').trim();

    // Clean leftover stopwords from item name
    itemName = itemName
      .replace(/\b(ka|ki|ke|samaan|saman|rupaye|rupee|rupees|rs|inr|का|की|के|सामान|रुपये|रुपए|रुपया)\b/gi, '')
      .trim();

    if (!itemName || itemName.length < 2) continue;
    // Skip generic placeholders like "samaan" or currency words alone
    if (/^(samaan|saman|items?|goods|rupaye|rupees?|सामान|रुपये|रुपए)$/i.test(itemName)) continue;

    let qty = 1;
    if (rawQty) {
      const n = parseFloat(rawQty);
      if (!isNaN(n)) qty = n;
      else if (WORD_NUMBERS[rawQty.toLowerCase()] !== undefined) {
        qty = WORD_NUMBERS[rawQty.toLowerCase()];
      }
    } else if (!rawUnit) {
      // If neither quantity nor unit was spoken and it's just random prose, check if it matches a product
      const directMatch = matchProductInInventory(itemName, products);
      if (!directMatch) continue;
    }

    const normUnit = rawUnit ? UNIT_NORMALIZATION[rawUnit.toLowerCase()] || rawUnit : 'pcs';
    const matchedProd = matchProductInInventory(itemName, products);
    const titleItem = itemName
      .split(/\s+/)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');

    items.push({
      id: `LI-${Date.now()}-${idx}`,
      productId: matchedProd?.id,
      productName: titleItem,
      quantity: qty,
      unit: normUnit,
      matchedInventoryName: matchedProd?.name,
      deductQty: computeInventoryDeductQty(qty, normUnit, matchedProd),
    });
  }

  return items;
};

export const matchCustomerFromText = (
  queryCandidate: string,
  fullText: string,
  customers: Customer[]
): { customer?: Customer; matchedCustomers: Customer[]; extractedName?: string } => {
  const normFull = normalizeTextForMatch(fullText);
  const normCand = normalizeTextForMatch(queryCandidate);

  const exactFullMatches: Customer[] = [];
  const firstNameMatches: Customer[] = [];
  const fuzzyMatches: { customer: Customer; score: number }[] = [];

  for (const cust of customers) {
    const normName = normalizeTextForMatch(cust.name);
    const firstName = normName.split(' ')[0];

    if (normFull.includes(normName) || (normCand && normCand === normName)) {
      exactFullMatches.push(cust);
      continue;
    }
    if (firstName.length >= 3 && normFull.split(' ').includes(firstName)) {
      firstNameMatches.push(cust);
      continue;
    }

    const tokens = (normCand || normFull)
      .split(' ')
      .filter((t) => t.length >= 3 && !STOP_WORDS.has(t));
    for (const tok of tokens) {
      const dist = levenshtein(tok, firstName);
      const maxAllowed = firstName.length >= 5 ? 2 : 1;
      if (dist <= maxAllowed) {
        const score = 100 - dist * 20;
        fuzzyMatches.push({ customer: cust, score });
        break;
      }
    }
  }

  if (exactFullMatches.length > 0) {
    return {
      customer: exactFullMatches.length === 1 ? exactFullMatches[0] : undefined,
      matchedCustomers: exactFullMatches,
      extractedName: exactFullMatches[0].name,
    };
  }

  if (firstNameMatches.length > 0) {
    return {
      customer: firstNameMatches.length === 1 ? firstNameMatches[0] : undefined,
      matchedCustomers: firstNameMatches,
      extractedName: queryCandidate || firstNameMatches[0].name.split(' ')[0],
    };
  }

  if (fuzzyMatches.length > 0) {
    fuzzyMatches.sort((a, b) => b.score - a.score);
    const topScore = fuzzyMatches[0].score;
    const topCustomers = fuzzyMatches
      .filter((m) => m.score >= topScore - 10)
      .map((m) => m.customer);
    return {
      customer: topCustomers.length === 1 ? topCustomers[0] : undefined,
      matchedCustomers: topCustomers,
      extractedName: topCustomers[0].name,
    };
  }

  if (queryCandidate) {
    const titleCased = queryCandidate
      .replace(/[।.,!?]+$/g, '')
      .trim()
      .split(/\s+/)
      .filter((w) => !STOP_WORDS.has(w.toLowerCase()) && !/^\d+$/.test(w))
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
    if (titleCased) {
      return { matchedCustomers: [], extractedName: titleCased };
    }
  }

  return { matchedCustomers: [] };
};

const CUSTOMER_NOISE_WORDS = new Set([
  'naya', 'naye', 'new', 'add', 'create', 'open', 'register', 'customer', 'grahak', 'khata', 'account',
  'banao', 'jodo', 'jodna', 'kholo', 'karo', 'kijiye', 'likho', 'naam', 'name', 'named', 'called',
  'whose', 'jiska', 'jinka', 'is', 'hai', 'hain', 'ka', 'ke', 'ki', 'ko', 'ne', 'of', 'for', 'a', 'an', 'the',
  'mobile', 'phone', 'number', 'no', 'contact', 'pata', 'address', 'mohalla', 'gaon', 'gali', 'ward',
  'and', 'aur', 'with', 'please', 'kripya',
  'नया', 'नये', 'नए', 'न्यू', 'एड', 'ऐड', 'एडी', 'कस्टमर', 'ग्राहक', 'खाता',
  'बनाओ', 'बनाना', 'जोड़ो', 'जोड़ना', 'खोलो', 'करो', 'कीजिए', 'लिखो',
  'नाम', 'जिसका', 'जिनका', 'है', 'हैं', 'का', 'के', 'की', 'को', 'ने',
  'मोबाइल', 'फोन', 'नंबर', 'पता', 'मोहल्ला', 'गाँव', 'गली', 'और', 'कृपया',
]);

const formatPreservedCustomerName = (rawName: string): string => {
  const cleaned = rawName
    .replace(/[।.,;!?:"'()]+$/g, '')
    .replace(/^[।.,;!?:"'()\s]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';

  const tokens = cleaned.split(/\s+/).filter((w) => {
    if (!w || /^\d+$/.test(w)) return false;
    return !CUSTOMER_NOISE_WORDS.has(w.toLowerCase());
  });

  if (tokens.length === 0) return '';

  // Preserve original script (Devanagari / regional scripts stay untouched; Roman gets clean word casing without translating)
  const formatted = tokens
    .slice(0, 4)
    .map((w) => {
      if (/[\u0900-\u0DFF]/.test(w)) return w;
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join(' ')
    .trim();

  return formatted.length >= 2 ? formatted : '';
};

const stripPhoneAndAddressClauses = (input: string): string => {
  let out = input.replace(/[०-९]/g, (d) => DEVANAGARI_DIGITS[d] || d);
  // Remove phone segments ("mobile number 9876543210", "phone is +91 98765 43210", etc.)
  out = out.replace(
    /(?:[,।;]|\s)*(?:\b(?:with|and|aur)\b|\s|और)*(?:\b(?:mobile|phone|contact|mob|tel)\b|मोबाइल|फोन|संपर्क)?\s*(?:\b(?:number|no\.?|num)\b|नंबर)?\s*(?:\b(?:is|hai|hain)\b|है|हैं|:|-)?\s*(?:\+?91[\s-]*|0)?[6-9](?:[\s-]*\d){9}\b/gi,
    ' '
  );
  // Remove address clauses stopping cleanly before comma/end or name/phone markers
  out = out.replace(
    /(?:[,।;]|\s)*(?:\b(?:and|aur)\b|\s|और)*(?:\b(?:pata|address|mohalla|gaon|ward|gali)\b|पता|मोहल्ला|गाँव|गली)\s*(?::|-|\b(?:is|hai|hain)\b|है|हैं)?\s*[^,।;]*?(?=(?:\s+(?:mobile|phone|number|contact|naam|name|named|called|मोबाइल|नंबर|फोन|नाम)(?=\s|$))|[,।;]|$)/gi,
    ' '
  );
  return out.replace(/\s+/g, ' ').trim();
};

const truncateAtCustomerFieldBoundary = (rawSegment: string): string => {
  // Split at punctuation or boundary connectors (using Unicode-safe spacing lookaheads for Devanagari + ASCII)
  const cut = rawSegment.split(
    /[,।;!?]|(?:\s+(?:mobile|phone|number|contact|mob|pata|address|mohalla|gaon|ward|gali|hai|hain|is|and|aur|with|ka|ke|ki|ko|ne|मोबाइल|नंबर|फोन|पता|मोहल्ला|गाँव|गली|है|हैं|और|का|के|की|को|ने)(?=\s|$))|(?=\s+(?:\d+|ek|do|teen|char|paanch|panch|एक|दो|तीन|चार|पांच|पाँच)\s+(?:kilo|kg|kilogram|gram|litre|liter|packet|pack|bottle|bag|pcs|किलो|ग्राम|लीटर|पैकेट|बोतल)(?=\s|$))/i
  )[0];
  return (cut || '').trim();
};

/**
 * Extracts customer name, mobile number, and address for voice customer creation phrases like:
 * - "Naya customer jodo, naam Dilip Dahel."
 * - "नया ग्राहक जोड़ो, नाम दिलीप दहेल।"
 * - "Add new customer named Dilip Dahel."
 * - "Add customer Ramesh Kumar, mobile number 9876543210."
 * Preserves Indian names in the user's spoken script without translating or altering them.
 */
export const extractNewCustomerDetails = (
  trimmed: string
): { name: string; phone?: string; address?: string } => {
  const cleanInput = trimmed.replace(/[।.,!?]+$/g, '').trim();
  const phone = extractPhoneFromSpeech(cleanInput);
  let address: string | undefined;

  const addrMatch = cleanInput.match(
    /(?:^|[\s,।;])(?:pata|address|mohalla|gaon|gali|पता|मोहल्ला|गाँव|गली)\s*(?::|-|is|hai|hain|है)?\s+([a-zA-Z0-9\u0900-\u0CFF\s,.-]+?)(?=(?:\s+(?:mobile|phone|number|contact|naam|name|named|called|मोबाइल|नंबर|फोन|नाम)(?=\s|$))|[,।;]|$)/i
  );
  if (addrMatch && addrMatch[1]) {
    const cleanedAddr = addrMatch[1]
      .replace(/(?:^|\s)(?:hai|hain|is|है|हैं)(?=\s|$)/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleanedAddr.length >= 2) {
      address = cleanedAddr;
    }
  }

  const withoutPhoneAddr = stripPhoneAndAddressClauses(cleanInput);
  let rawNameCandidate = '';

  // 1. Explicit name introducers: "naam Dilip Dahel", "नाम दिलीप दहेल", "named Dilip Dahel", "whose name is ...", "jiska naam ..."
  const explicitNameMatch = withoutPhoneAddr.match(
    /(?:jiska\s+naam|jinka\s+naam|whose\s+name\s+is|customer\s+name|grahak\s+ka\s+naam|naam|name|named|called|नाम)\s*(?::|-|is|hai|hain|है)?\s+([a-zA-Z\u0900-\u0CFF][a-zA-Z\u0900-\u0CFF.'\s-]*)/i
  );
  if (explicitNameMatch && explicitNameMatch[1]) {
    rawNameCandidate = truncateAtCustomerFieldBoundary(explicitNameMatch[1]);
  } else {
    // 2. Prefix command without explicit "naam": "Add customer Ramesh Kumar, mobile number 9876543210"
    const beforeItems = withoutPhoneAddr.split(
      /(?=\s+(?:\d+|ek|do|teen|char|paanch|panch|एक|दो|तीन|चार|पांच|पाँच)\s+(?:kilo|kg|kilogram|gram|litre|liter|packet|pack|bottle|bag|pcs|किलो|ग्राम|लीटर|पैकेट|बोतल)(?=\s|$))/i
    )[0];

    const strippedPrefix = beforeItems
      .replace(
        /^(?:please|kripya|कृपया)?\s*(?:naya|naye|new|add|create|open|register|एड|ऐड|एडी|नया|नये|नए|न्यू)?\s*(?:a\s+|new\s+)?(?:customer|grahak|khata|account|कस्टमर|ग्राहक|खाता)\s*(?:banao|jodo|jodna|add|create|kholo|karo|kijiye|likho|register|बनाओ|बनाना|जोड़ो|जोड़ना|खोलो|करो|कीजिए|लिखो)?(?:\s+(?:banao|jodo|add|karo|of|for|ka|ke|ki|ko|बनाओ|जोड़ो|करो|का|के|की|को))?[\s,:-]*/i,
        ''
      )
      .trim();

    if (strippedPrefix && strippedPrefix !== beforeItems) {
      rawNameCandidate = truncateAtCustomerFieldBoundary(strippedPrefix);
    } else {
      // 3. Name before command: "Ramesh Kumar ka naya khata kholo"
      const beforeCommand = beforeItems.match(
        /^([a-zA-Z\u0900-\u0CFF][a-zA-Z\u0900-\u0CFF.'\s-]+?)\s+(?:ka|ke|ki|का|के|की)?\s*(?:naya|naye|new)?\s*(?:customer|grahak|khata|कस्टमर|ग्राहक|खाता)\s+(?:banao|jodo|kholo|add|karo|बनाओ|जोड़ो|खोलो|करो)/i
      );
      if (beforeCommand && beforeCommand[1]) {
        rawNameCandidate = truncateAtCustomerFieldBoundary(beforeCommand[1]);
      }
    }
  }

  const finalName = formatPreservedCustomerName(rawNameCandidate);
  return { name: finalName, phone, address };
};

/**
 * Extracts customer name/phone/address when user replies to an unclear-name follow-up prompt
 * (accepts bare names like "दिलीप दहेल", "Dilip Dahel", or full phrases like "Naam Dilip Dahel hai").
 */
export const extractCustomerFollowupDetails = (
  raw: string
): { name: string; phone?: string; address?: string } => {
  const cleanInput = raw.replace(/[।.,!?]+$/g, '').trim();
  const parsedFull = extractNewCustomerDetails(cleanInput);
  if (parsedFull.name) {
    return parsedFull;
  }
  const withoutPhoneAddr = stripPhoneAndAddressClauses(cleanInput);
  const direct = formatPreservedCustomerName(truncateAtCustomerFieldBoundary(withoutPhoneAddr));
  return {
    name: direct,
    phone: parsedFull.phone,
    address: parsedFull.address,
  };
};

export const parseConfirmationDecision = (
  rawText: string
): 'confirm' | 'cancel' | 'unclear' => {
  const cleaned = rawText
    .trim()
    .toLowerCase()
    .replace(/[।.,!?]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return 'unclear';

  // If speaker clearly says "haan ya nahi" / "yes or no", always treat as unclear
  if (/(?:haan|han|yes)\s+(?:ya|or)\s+(?:nahi|nahin|no)/i.test(cleaned) || /(?:हाँ|हां)\s+या\s+(?:नहीं|नही)/.test(cleaned)) {
    return 'unclear';
  }

  const hasCancel =
    /(?:^|\s)(nahi|nahin|nahiin|na|naa|no|nope|cancel|mat|mat karo|ruko|band karo|rehne do|dont|don't|do not|koni|nakko|kaadu|illa|नहीं|नही|ना|मत|मत करो|रद्द|रद्द करो|कैंसल|रहने दो|नो|कोनी|नाही|નહીં|ਨਹੀਂ|না|இல்லை|కాదు)(?:\s|$)/.test(
      cleaned
    );
  // Ignore action verbs when negated (e.g. "मत सेव करो", "don't save", "save mat karo")
  const cleanedWithoutNegatedVerb = cleaned
    .replace(/\b(?:mat|dont|don't|do not|nahi|nahin)\s+(?:save|confirm|kar|karo|kardo|kijiye)(?:\s+(?:karo|kardo|kar))?\b/gi, '')
    .replace(/\b(?:save|confirm)\s+(?:mat|nahi|nahin|not)(?:\s+(?:karo|karna))?\b/gi, '')
    .replace(/(?:^|\s)(?:मत|नहीं|नही)\s+(?:सेव|कन्फर्म|करो|कर|करना)(?:\s+(?:करो|कर दो|करना))?(?=\s|$)/g, '')
    .replace(/(?:^|\s)(?:सेव|कन्फर्म)\s+(?:मत|नहीं|नही)(?:\s+(?:करो|करना))?(?=\s|$)/g, '')
    .trim();

  const hasConfirm =
    Boolean(cleanedWithoutNegatedVerb) &&
    /(?:^|\s)(haan|han|ha|haanji|hanji|yes|yeah|yep|yup|confirm|confirmed|save|save karo|seve karo|kar do|kardo|ok|okay|theek hai|thik hai|sahi hai|bilkul|ji|ji haan|ji han|ho|avunu|aam|hya|हाँ|हां|हाँजी|हांजी|जी|जी हाँ|जी हां|सेव कर दो|सेव करो|कर दो|ठीक है|यस|कन्फर्म|सही है|हो|हा|હા|ਹਾਂ|হ্যাঁ|ஆம்|అవును)(?:\s|$)/.test(
      cleanedWithoutNegatedVerb
    );

  if (hasConfirm && hasCancel) return 'unclear';
  if (hasCancel) return 'cancel';
  if (hasConfirm) return 'confirm';
  return 'unclear';
};

export const parseShopkeeperVoiceCommand = (
  rawText: string,
  customers: Customer[],
  products: Product[],
  language: Language = 'hi',
  contextCustomerId?: string
): ParsedVoiceCommand => {
  const trimmed = rawText.replace(/[।.,!?]+$/g, '').trim();
  const norm = normalizeTextForMatch(trimmed);
  const lower = trimmed.toLowerCase();

  // Explicit user request to switch reply/assistant language (supports all 11 options)
  const detectedLangSwitch = detectVoiceReplyLanguageSwitch(trimmed);
  if (detectedLangSwitch) {
    return {
      rawText: rawText.trim(),
      intent: 'change_language',
      targetLanguage:
        detectedLangSwitch === 'hi' || detectedLangSwitch === 'en'
          ? detectedLangSwitch
          : undefined,
      targetVoiceReplyLanguage: detectedLangSwitch,
      confidence: 'high',
    };
  }

  const wantsHindiLang =
    /(?:change|switch|set).*(?:language|bhasha).*(?:to\s+)?(?:hindi|हिन्दी|हिंदी)|(?:hindi|हिंदी|हिन्दी)\s*(?:mein|me|mode|language|bhasha|में)\s*(?:baat|bolo|karo|set|chalu|बोलो|करो)/.test(
      lower
    );
  const wantsEnglishLang =
    /(?:change|switch|set).*(?:language|bhasha).*(?:to\s+)?(?:english|angrezi|अंग्रेजी|इंग्लिश)|(?:english|इंग्लिश|अंग्रेजी)\s*(?:mein|me|mode|language|bhasha|में)\s*(?:baat|bolo|karo|set|chalu|बोलो|करो)/.test(
      lower
    );
  if (wantsHindiLang && !wantsEnglishLang) {
    return {
      rawText: rawText.trim(),
      intent: 'change_language',
      targetLanguage: 'hi',
      targetVoiceReplyLanguage: 'hi',
      confidence: 'high',
    };
  }
  if (wantsEnglishLang && !wantsHindiLang) {
    return {
      rawText: rawText.trim(),
      intent: 'change_language',
      targetLanguage: 'en',
      targetVoiceReplyLanguage: 'en',
      confidence: 'high',
    };
  }

  const outstandingFilter = parseOutstandingFilterQuery(trimmed);
  if (outstandingFilter) {
    return {
      rawText: rawText.trim(),
      intent: 'filter_outstanding',
      outstandingFilter,
      confidence: 'high',
    };
  }

  const amount = extractAmountFromSpeech(trimmed);
  const phone = extractPhoneFromSpeech(trimmed);

  // Intelligent Question Intents first
  const isHighestUdhaar =
    /(sabse zyada|sabse jyada|highest|maximum|most udhaar|सबसे ज्यादा|किस ग्राहक का सबसे)/.test(lower) ||
    /(sabse zyada|sabse jyada|highest|sabse baki)/.test(norm);

  const isCustomerHistory =
    /(hisab batao|hisaab batao|hisab dikhao|hisaab dikhao|account batao|account dikhao|account details|account statement|poori history|puri history|kya kya kharida|purchase history|transaction history|khata dikhao|khata batao|history batao|show.*account|हिसाब बताओ|हिसाब दिखाओ|खाता बताओ|खाता दिखाओ|क्या क्या खरीदा|पूरी हिस्ट्री|हिस्ट्री बताओ)/.test(
      lower
    ) ||
    /(hisab batao|hisaab batao|khata batao|khata dikhao|history batao|kya kya kharida|purchase history|transaction history|account details)/.test(
      norm
    );

  const isLastPurchase =
    !isCustomerHistory &&
    (/(pichli baar|pichhli baar|last time|last purchase|kya kharida|kya liya tha|पिछली बार|क्या खरीदा)/.test(lower) ||
      /(pichli bar|pichhli bar|last purchase|kya kharida)/.test(norm));

  const isTodayUdhaar =
    /(aaj|today).*(udhaar|udhar|credit|उधार)/.test(lower) ||
    /(udhaar|udhar|उधार).*(aaj|today|आज)/.test(lower) ||
    /(aaj kitna udhaar|आज कितना उधार)/.test(lower);

  const isTodaySales =
    /(aaj|today).*(bikri|sale|sales|बिक्री)/.test(lower) ||
    /(bikri|sale|sales|बिक्री).*(aaj|today|आज)/.test(lower);

  const isBalanceQuery =
    /(kitna|kitni|baaki|baki|balance|hisab|hisaab|owe|owes|due|remaining|बाकी|कितना|कितनी|हिसाब|बकाया|बैलेंस)/.test(lower) ||
    /(kitna|kitni|baaki|baki|balance|hisab|hisaab)/.test(norm);

  const isStockQuery =
    /(stock|bacha|bache|inventory|low stock|स्टॉक|स्टोक|बचा)/.test(lower) ||
    /(stock|bacha|bache|inventory)/.test(norm);

  const isAddCustomer =
    /(?:\b(?:naya|naye|new|add|create|open|register)\s+(?:a\s+|new\s+)?(?:customer|grahak|khata|account)\b|\b(?:customer|grahak|khata)\s+(?:banao|jodo|jodna|add|create|kholo|karo|likho)\b|(?:एड|ऐड|एडी|नया|नये|नए|न्यू)\s*(?:कस्टमर|ग्राहक|खाता)|(?:कस्टमर|ग्राहक|खाता)\s*(?:बनाओ|बनाना|जोड़ो|जोड़ना|खोलो|एड|ऐड|लिखो|रजिस्टर))/.test(
      lower
    ) ||
    /(naya customer|naye customer|new customer|add customer|add new customer|create customer|naya grahak|new grahak|add grahak|customer banao|customer jodo|grahak jodo|grahak banao|khata kholo|naya khata|edi kstmr|aid kstmr|ed kstmr|nya kstmr|nya grhk)/.test(
      norm
    );

  const isExpense =
    /(kharcha|kharch|expense|bill|rent|bijli|खर्च|खर्चा|बिल)/.test(lower) ||
    /(kharcha|kharch|expense)/.test(norm);

  const isPayment =
    /(jama|paid|pay|payment|wapas|vaapas|जमा|वापस|पेमेंट|पैमेंट)/.test(lower) ||
    /(jama|paid|payment|wapas)/.test(norm) ||
    (/(?:\b(?:diya|diye|diyo)\b|दिया|दिए|दिये)/.test(lower) &&
      !/(udhaar|udhar|उधार|kilo|kg|packet|bottle|litre|किलो|ग्राम|लीटर|पैकेट|बोतल)/i.test(lower));

  const isCashSale =
    /(cash|nakad|नकद|कैश|केश)/.test(lower) || /(cash|nakad|kaish)/.test(norm);

  const isUdhaar =
    /(udhaar|udhar|credit|khata|baaki likho|उधार|खाता)/.test(lower) ||
    /(udhaar|udhar|credit|khata)/.test(norm);

  let intent: VoiceIntentType = 'unknown';

  if (isAddCustomer) {
    intent = 'add_customer';
  } else if (isHighestUdhaar) {
    intent = 'highest_udhaar';
  } else if (isCustomerHistory) {
    intent = 'customer_history';
  } else if (isLastPurchase) {
    intent = 'last_purchase';
  } else if (isTodayUdhaar) {
    intent = 'today_udhaar';
  } else if (isTodaySales) {
    intent = 'today_sales';
  } else if (isStockQuery && !amount) {
    intent = 'check_stock';
  } else if (isBalanceQuery && (!amount || /(kitna|kitni|how much|what is|बाकी|कितना|कितनी|बकाया)/.test(lower))) {
    intent = 'check_balance';
  } else if (isExpense && amount) {
    intent = 'add_expense';
  } else if (isPayment && !isUdhaar) {
    intent = 'record_payment';
  } else if (isCashSale) {
    intent = 'cash_sale';
  } else if (isUdhaar) {
    intent = 'add_udhaar';
  } else if (amount && /(liya|diya|kharida|bought|लिया|दिया|खरीदा)/.test(lower)) {
    intent = 'add_udhaar';
  }

  // Handle voice customer creation (and preserve any items/amount spoken in the same phrase!)
  if (intent === 'add_customer') {
    const details = extractNewCustomerDetails(trimmed);
    let textForItems = stripPhoneAndAddressClauses(trimmed);
    if (details.name) {
      textForItems = textForItems.replace(details.name, ' ');
    }
    const spokenItems = extractLineItemsFromSpeech(textForItems, products);
    const itemNote =
      spokenItems.length > 0
        ? spokenItems.map((li) => `${li.quantity} ${li.unit} ${li.productName}`).join(', ')
        : undefined;
    return {
      rawText: rawText.trim(),
      intent: 'add_customer',
      customerQuery: details.name || undefined,
      phone: details.phone,
      address: details.address,
      amount,
      lineItems: spokenItems,
      note: itemNote,
      matchedCustomers: [],
      followUpQuestion: !details.name
        ? language === 'hi'
          ? 'ग्राहक का नाम स्पष्ट नहीं हुआ। कृपया ग्राहक का नाम बोलें या लिखें।'
          : 'Customer name was unclear. Please speak or enter the customer name.'
        : spokenItems.length > 0 && !amount
          ? language === 'hi'
            ? 'ग्राहक जोड़ने के बाद कृपया इस सामान की कुल राशि (₹) बोलें या चुनें।'
            : 'After confirming the customer, please speak or enter the total amount in rupees.'
          : undefined,
      confidence: details.name ? 'high' : 'medium',
    };
  }

  // Extract customer name candidate
  let nameCandidate = '';
  const beforeConnector = trimmed.match(/^(.+?)\s+(?:ne|ko|ka|ki|ke|ने|को|का|की|के|'s)\b/i);
  if (beforeConnector) {
    nameCandidate = beforeConnector[1];
  } else {
    const afterKeyword = trimmed.match(
      /(?:customer|grahak|from|to|for|of|show|ग्राहक)\s+([a-zA-Z\u0900-\u097F]+(?:\s+[a-zA-Z\u0900-\u097F]+)?)/i
    );
    if (afterKeyword) {
      nameCandidate = afterKeyword[1];
    } else {
      nameCandidate = trimmed
        .split(/\s+/)
        .filter((w) => !STOP_WORDS.has(w.toLowerCase()) && !/^\d+$/.test(w))
        .slice(0, 2)
        .join(' ');
    }
  }

  nameCandidate = nameCandidate
    .replace(/\b(naya|new|add|customer|grahak|show|get|tell|नया|ग्राहक)\b/gi, '')
    .split(/\s+/)
    .filter((w) => !STOP_WORDS.has(w.toLowerCase()))
    .join(' ')
    .trim();

  let { customer, matchedCustomers, extractedName } = matchCustomerFromText(
    nameCandidate,
    trimmed,
    customers
  );

  // Follow-up pronoun resolution ("Usne 200 rupaye de diye.", "Unka hisab batao")
  if (
    !customer &&
    matchedCustomers.length === 0 &&
    contextCustomerId &&
    (!nameCandidate || hasPronounCustomerReference(trimmed))
  ) {
    const ctxCust = customers.find((c) => c.id === contextCustomerId);
    if (ctxCust) {
      customer = ctxCust;
      matchedCustomers = [ctxCust];
      extractedName = ctxCust.name;
    }
  }

  // Extract structured line items for sales/udhaar
  const lineItems =
    intent === 'add_udhaar' || intent === 'cash_sale'
      ? extractLineItemsFromSpeech(trimmed, products)
      : [];

  // Build readable note
  let note = '';
  if (lineItems.length > 0) {
    note = lineItems.map((li) => `${li.quantity} ${li.unit} ${li.productName}`).join(', ');
  } else {
    const itemPhrase = trimmed.match(
      /(?:ka|ke|ki|for|का|के|की)\s+([a-zA-Z0-9\u0900-\u097F\s]+?)(?:\s+(?:udhaar|udhar|cash|nakad|liya|diya|jama|उधार|लिया|जमा)|$)/i
    );
    if (itemPhrase && itemPhrase[1]) {
      const cleanedItem = itemPhrase[1]
        .replace(/\b(rupaye|rupees|rs|samaan|saman|रुपये|रुपए|सामान)\b/gi, '')
        .trim();
      if (cleanedItem && cleanedItem.length >= 2) {
        note = cleanedItem;
      }
    }
  }
  if (!note) {
    if (intent === 'add_udhaar') note = language === 'hi' ? 'उधार एंट्री' : 'Credit Sale (Udhaar)';
    else if (intent === 'record_payment') note = language === 'hi' ? 'भुगतान जमा' : 'Payment Received';
    else if (intent === 'cash_sale') note = language === 'hi' ? 'नकद बिक्री' : 'Cash Sale';
    else if (intent === 'add_expense') note = trimmed;
  }

  // Follow-up question if critical data is missing (never guess amount!)
  let followUpQuestion: string | undefined;
  if (
    (intent === 'add_udhaar' || intent === 'record_payment' || intent === 'cash_sale') &&
    !amount
  ) {
    followUpQuestion =
      intent === 'record_payment'
        ? language === 'hi'
          ? 'कितने रुपये जमा हुए हैं? कृपया सही राशि बोलें या दर्ज करें।'
          : 'How many rupees were paid? Please speak or enter the exact amount.'
        : language === 'hi'
          ? 'कुल कितने रुपये का हिसाब लिखना है? कृपया सही राशि बोलें या दर्ज करें।'
          : 'What is the total amount in rupees? Please speak or enter the exact amount.';
  }

  let productQuery: string | undefined;
  if (intent === 'check_stock') {
    const matchedProd =
      matchProductInInventory(trimmed, products) ||
      products.find((p) => {
        const pNorm = normalizeTextForMatch(p.name);
        return pNorm.split(' ').some((word) => word.length >= 3 && norm.includes(word));
      });
    productQuery = matchedProd ? matchedProd.name : undefined;
  }

  const confidence: ParsedVoiceCommand['confidence'] =
    intent !== 'unknown' &&
    (matchedCustomers.length > 0 ||
      amount ||
      lineItems.length > 0 ||
      intent === 'check_stock' ||
      intent === 'today_udhaar' ||
      intent === 'today_sales' ||
      intent === 'highest_udhaar')
      ? 'high'
      : intent !== 'unknown'
        ? 'medium'
        : 'low';

  return {
    rawText: rawText.trim(),
    intent,
    customerQuery: extractedName || nameCandidate || undefined,
    matchedCustomerId: customer?.id,
    matchedCustomerName: customer?.name,
    matchedCustomers,
    amount,
    phone,
    note,
    lineItems,
    productQuery,
    followUpQuestion,
    confidence,
  };
};

export { speakResponse, isSpeechSynthesisSupported } from './tts';

export const isSpeechRecognitionSupported = (): boolean => {
  if (typeof window === 'undefined') return false;
  return Boolean(
    (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
      .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition
  );
};

