import {
  Customer,
  CustomerOutstandingRow,
  Language,
  OutstandingComparisonOp,
  OutstandingFilterCriteria,
  ShopTransaction,
} from '../types';
import { formatINR, getCustomerBalanceStats } from './storage';

const DEVANAGARI_DIGITS: Record<string, string> = {
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4',
  '५': '5', '६': '6', '७': '7', '८': '8', '९': '9',
};

const WORD_NUMBERS: Record<string, number> = {
  zero: 0, shunya: 0, शून्य: 0,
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
  bees: 20, बीस: 20, twenty: 20,
  pachees: 25, pachis: 25, पच्चीस: 25,
  tees: 30, तीस: 30, thirty: 30,
  chalis: 40, चालीस: 40, forty: 40,
  pachas: 50, पचास: 50, fifty: 50,
  sau: 100, सौ: 100, hundred: 100,
  hazar: 1000, hazaar: 1000, हजार: 1000, हज़ार: 1000, thousand: 1000,
};

function normalizeDigits(raw: string): string {
  return raw
    .replace(/[०-९]/g, (d) => DEVANAGARI_DIGITS[d] || d)
    .replace(/(\d),(\d)/g, '$1$2')
    .trim();
}

function extractFilterThresholdAmount(raw: string): number | undefined {
  const clean = normalizeDigits(raw);
  const numMatch = clean.match(/(\d+(?:\.\d{1,2})?)/);
  if (numMatch) {
    const val = Number(numMatch[1]);
    if (!Number.isNaN(val) && val >= 0 && val <= 100000000) {
      return Math.round(val);
    }
  }

  const tokens = clean.toLowerCase().split(/\s+/);
  let total = 0;
  let current = 0;
  let found = false;
  for (const tok of tokens) {
    const w = tok.replace(/[.,!?।₹]/g, '');
    const val = WORD_NUMBERS[w];
    if (val !== undefined) {
      found = true;
      if (val === 100 || val === 1000) {
        current = (current || 1) * val;
        if (val === 1000) {
          total += current;
          current = 0;
        }
      } else {
        current += val;
      }
    }
  }
  total += current;
  return found ? Math.round(total) : undefined;
}

/**
 * Detects whether a user query (Hindi, Hinglish, or English) is asking to filter
 * or list customers by outstanding Udhaar balance using >, >=, <, <=, =, or "all due".
 */
export function parseOutstandingFilterQuery(rawText: string): OutstandingFilterCriteria | null {
  const normalized = normalizeDigits(rawText);
  const lower = normalized.toLowerCase();

  // Exclude single-customer credit/payment entry commands like "Ramesh ne 500 rupaye jama kiye"
  // or "Ramesh ko 500 rupaye udhaar diya"
  const isActionTransaction =
    /\b(?:jama|paid|pay|payment|cash sale|nakad|kharch|kharcha|expense|naya customer|add customer|customer banao)\b/i.test(
      lower
    ) ||
    (/(?:\b(?:liya|diya|diye)\b|लिया|दिया|दिए)/.test(lower) &&
      !/(?:kin|kaun|kaunse|wale|customers|grahak|ग्राहकों|किन|कौन)/i.test(lower));

  if (isActionTransaction) {
    return null;
  }

  const hasCustomerPluralOrFilterCue =
    /(?:kin\s*(?:customer|customers|grahak|logon)|kaun\s*(?:customer|customers|grahak)|customers?\s*(?:with|having|ka|ke|par|wale|batao|dikhao|list|above|below|under|over|more|less|equal)|baki\s*wale|udhaar\s*wale|kitne\s*customers|total\s*(?:kitne|customers)|kis\s*customer\s*ka\s*kitna|all\s*(?:customers|due|pending|outstanding)|किन\s*(?:कस्टमर|ग्राहक|ग्राहकों)|कितने\s*(?:कस्टमर|ग्राहक)|बाकी\s*वाले|किस\s*(?:कस्टमर|ग्राहक)\s*का\s*कितना)/i.test(
      lower
    );

  const hasComparisonCue =
    /(?:>=|<=|>|<|=|se\s*(?:jyada|zyada|adhik|upar|kam|niche|nichhe)|ya\s*(?:usse|us\s*se)?\s*(?:jyada|zyada|adhik|kam)|kam\s*se\s*kam|jyada\s*se\s*jyada|above|more\s*than|greater\s*than|at\s*least|below|less\s*than|under|at\s*most|up\s*to|equal\s*to|equals|exact(?:ly)?|barabar|jitna|से\s*(?:ज्यादा|ज़्यादा|अधिक|ऊपर|कम|नीचे)|या\s*(?:उससे\s*)?(?:ज्यादा|ज़्यादा|अधिक|कम)|कम\s*से\s*कम|के\s*बराबर|बराबर)/i.test(
      lower
    );

  const hasBalanceDomainCue =
    /(?:udhaar|udhar|baki|baaki|bakaya|outstanding|due|balance|pending|उधार|बाकी|बकाया|बैलेंस|हिसाब)/i.test(
      lower
    );

  if (!hasCustomerPluralOrFilterCue && !(hasComparisonCue && hasBalanceDomainCue)) {
    return null;
  }

  // "Sabse jyada udhaar kis customer ka hai?" should continue routing to highest_udhaar unless a numeric threshold exists
  const isHighestOnly =
    /(?:sabse\s*(?:jyada|zyada)|highest|maximum|सबसे\s*(?:ज्यादा|ज़्यादा))/.test(lower) &&
    extractFilterThresholdAmount(normalized) === undefined;
  if (isHighestOnly) {
    return null;
  }

  const amount = extractFilterThresholdAmount(normalized);

  // Check explicit all-due / count / breakdown queries without a threshold number
  if (
    amount === undefined &&
    /(?:kis\s*customer\s*ka\s*kitna|total\s*kitne\s*customers|kitne\s*customers\s*par|all\s*outstanding|all\s*due|sabhi\s*(?:ka|customers)|list\s*all|किस\s*(?:कस्टमर|ग्राहक)\s*का\s*कितना|कुल\s*कितने\s*(?:कस्टमर|ग्राहक)|कितने\s*(?:कस्टमर|ग्राहक)\s*पर)/i.test(
      lower
    )
  ) {
    return {
      operator: 'all_due',
      amount: 0,
      labelEn: 'All customers with pending balance (> ₹0)',
      labelHi: 'बकाया राशि वाले सभी ग्राहक (> ₹0)',
    };
  }

  if (amount === undefined) {
    return null;
  }

  let operator: OutstandingComparisonOp = '>';

  if (
    /(?:>=|ya\s*(?:usse|us\s*se)?\s*(?:jyada|zyada|adhik)|kam\s*se\s*kam|at\s*least|or\s*more|ya\s*upar|या\s*(?:उससे\s*)?(?:ज्यादा|ज़्यादा|अधिक)|कम\s*से\s*कम)/i.test(
      lower
    )
  ) {
    operator = '>=';
  } else if (
    /(?:<=|ya\s*(?:usse|us\s*se)?\s*kam|jyada\s*se\s*jyada|at\s*most|up\s*to|upto|or\s*less|या\s*(?:उससे\s*)?kam|या\s*(?:उससे\s*)?कम|अधिकतम)/i.test(
      lower
    )
  ) {
    operator = '<=';
  } else if (
    /(?:>|se\s*(?:jyada|zyada|adhik|upar|bada)|above|more\s*than|greater\s*than|over|exceeding|से\s*(?:ज्यादा|ज़्यादा|अधिक|ऊपर|बड़ा))/i.test(
      lower
    )
  ) {
    operator = '>';
  } else if (
    /(?:<|se\s*(?:kam|niche|nichhe|chota)|below|less\s*than|under|से\s*(?:कम|नीचे|छोटा))/i.test(
      lower
    )
  ) {
    operator = '<';
  } else if (
    /(?:=|barabar|jitna|exact(?:ly)?|equal\s*to|equals|के\s*बराबर|बराबर|जितना|सटीक)/i.test(
      lower
    )
  ) {
    operator = '=';
  } else if (hasCustomerPluralOrFilterCue && hasBalanceDomainCue) {
    operator = '=';
  } else {
    return null;
  }

  return buildOutstandingFilterLabels(operator, amount);
}

export function buildOutstandingFilterLabels(
  operator: OutstandingComparisonOp,
  amount: number,
  includeZero = false
): OutstandingFilterCriteria {
  const formatted = formatINR(amount);
  switch (operator) {
    case '>':
      return {
        operator,
        amount,
        includeZero,
        labelEn: `Outstanding balance > ${formatted}`,
        labelHi: `${formatted} से ज्यादा बकाया`,
      };
    case '>=':
      return {
        operator,
        amount,
        includeZero,
        labelEn: `Outstanding balance >= ${formatted}`,
        labelHi: `${formatted} या उससे ज्यादा बकाया`,
      };
    case '<':
      return {
        operator,
        amount,
        includeZero,
        labelEn: `Outstanding balance < ${formatted}`,
        labelHi: `${formatted} से कम बकाया`,
      };
    case '<=':
      return {
        operator,
        amount,
        includeZero,
        labelEn: `Outstanding balance <= ${formatted}`,
        labelHi: `${formatted} या उससे कम बकाया`,
      };
    case '=':
      return {
        operator,
        amount,
        includeZero,
        labelEn: `Outstanding balance = ${formatted}`,
        labelHi: `${formatted} के बराबर बकाया`,
      };
    case 'all_due':
    default:
      return {
        operator: 'all_due',
        amount: 0,
        includeZero,
        labelEn: 'All customers with pending balance (> ₹0)',
        labelHi: 'बकाया राशि वाले सभी ग्राहक (> ₹0)',
      };
  }
}

export interface OutstandingFilterResult {
  rows: CustomerOutstandingRow[];
  matchingCount: number;
  totalOutstanding: number;
  criteria: OutstandingFilterCriteria;
}

/**
 * Pure read-only balance filter across the currently authenticated user's customer and transaction records.
 * Sorts results from highest outstanding balance to lowest.
 */
export function filterCustomersByOutstanding(
  customers: Customer[],
  transactions: ShopTransaction[],
  criteria: OutstandingFilterCriteria
): OutstandingFilterResult {
  if (!Array.isArray(customers) || customers.length === 0) {
    return {
      rows: [],
      matchingCount: 0,
      totalOutstanding: 0,
      criteria,
    };
  }

  const safeTxs = Array.isArray(transactions) ? transactions : [];
  const allRows: CustomerOutstandingRow[] = customers.map((cust) => {
    const stats = getCustomerBalanceStats(cust.id, safeTxs, cust);
    return {
      customerId: cust.id,
      customerName: cust.name || 'Unnamed Customer',
      phone: cust.phone || '',
      totalPurchases: stats.totalPurchases,
      totalCreditPurchases: stats.totalCreditPurchases,
      totalPayments: stats.totalPaid,
      openingBalance: stats.openingBalance,
      balanceAdjustment: stats.balanceAdjustment,
      outstandingBalance: stats.balanceDue,
    };
  });

  const matching = allRows.filter((row) => {
    const due = row.outstandingBalance;
    switch (criteria.operator) {
      case '>':
        return due > criteria.amount;
      case '>=':
        return due >= criteria.amount;
      case '<':
        return criteria.includeZero ? due < criteria.amount : due > 0 && due < criteria.amount;
      case '<=':
        return criteria.includeZero ? due <= criteria.amount : due > 0 && due <= criteria.amount;
      case '=':
        return due === criteria.amount;
      case 'all_due':
      default:
        return due > 0;
    }
  });

  matching.sort((a, b) => {
    if (b.outstandingBalance !== a.outstandingBalance) {
      return b.outstandingBalance - a.outstandingBalance;
    }
    return a.customerName.localeCompare(b.customerName);
  });

  const totalOutstanding = matching.reduce((sum, r) => sum + r.outstandingBalance, 0);

  return {
    rows: matching,
    matchingCount: matching.length,
    totalOutstanding,
    criteria,
  };
}

export function buildOutstandingFilterSpeechAndSummary(
  result: OutstandingFilterResult,
  language: Language
): { title: string; body: string; spokenText: string; noMatch: boolean } {
  const { rows, matchingCount, totalOutstanding, criteria } = result;

  if (matchingCount === 0) {
    const title =
      language === 'hi'
        ? `बकाया खोज · ${criteria.labelHi}`
        : `Outstanding Filter · ${criteria.labelEn}`;
    const body =
      language === 'hi'
        ? 'इस राशि से मेल खाने वाला कोई ग्राहक नहीं मिला। (No customers found matching this amount.)'
        : 'No customers found matching this amount.';
    const spokenText =
      language === 'hi'
        ? 'इस राशि से मेल खाने वाला कोई ग्राहक नहीं मिला।'
        : 'No customers found matching this amount.';
    return { title, body, spokenText, noMatch: true };
  }

  const namesList = rows
    .slice(0, 5)
    .map((r) =>
      language === 'hi'
        ? `${r.customerName} (${r.outstandingBalance} रुपये)`
        : `${r.customerName} (${r.outstandingBalance} rupees)`
    )
    .join(', ');
  const moreSuffix =
    rows.length > 5
      ? language === 'hi'
        ? ` और ${rows.length - 5} अन्य ग्राहक`
        : ` and ${rows.length - 5} more customers`
      : '';

  if (language === 'hi') {
    const body = `${criteria.labelHi}: कुल ${matchingCount} ग्राहक मिले, कुल बकाया ${formatINR(totalOutstanding)} है।`;
    const spokenText = `${criteria.labelHi} के अनुसार ${matchingCount} ग्राहक मिले हैं और कुल बकाया ${totalOutstanding} रुपये है। ${namesList}${moreSuffix}।`;
    return {
      title: `बकाया खोज रिपोर्ट (${matchingCount})`,
      body,
      spokenText,
      noMatch: false,
    };
  }

  const body = `${criteria.labelEn}: ${matchingCount} matching customer${matchingCount === 1 ? '' : 's'}, total outstanding ${formatINR(totalOutstanding)}.`;
  const spokenText = `Found ${matchingCount} customer${matchingCount === 1 ? '' : 's'} with total outstanding balance of ${totalOutstanding} rupees: ${namesList}${moreSuffix}.`;
  return {
    title: `Outstanding Balance Report (${matchingCount})`,
    body,
    spokenText,
    noMatch: false,
  };
}
