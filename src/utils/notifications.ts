import {
  Customer,
  CustomerNotificationPreferences,
  Language,
  NotificationDeliveryStatus,
  NotificationLanguage,
  Product,
  ShopNotificationSettings,
  ShopTransaction,
} from '../types';
import { formatINR } from './storage';

export interface GatewayStatus {
  whatsappConfigured: boolean;
  smsConfigured: boolean;
  smsProvider: 'twilio' | 'custom_https_gateway' | 'none';
}

export interface ApiSendResponse {
  acceptedByGateway: boolean;
  duplicate?: boolean;
  fallbackRequired?: boolean;
  status: 'sent_via_api' | 'not_configured' | 'failed';
  provider?: string;
  providerMessageId?: string;
  sentAt?: string;
  error?: string;
  honestStatusMessage: string;
}

export const DEFAULT_SHOP_NOTIFICATION_SETTINGS: ShopNotificationSettings = {
  shopName: 'BoleSaathi Kirana Store',
  autoSendEnabled: false,
  previewConfirmed: false,
  defaultChannel: 'whatsapp',
  defaultLanguage: 'en',
};

export function getCustomerNotificationPrefs(
  customer: Customer,
  shopDefaults: ShopNotificationSettings = DEFAULT_SHOP_NOTIFICATION_SETTINGS
): CustomerNotificationPreferences {
  return (
    customer.notificationPrefs || {
      enabled: true,
      consentGiven: false,
      channel: shopDefaults.defaultChannel,
      language: shopDefaults.defaultLanguage,
    }
  );
}

export function sanitizeIndianPhone10(phone?: string): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) return digits;
  if (digits.length === 12 && digits.startsWith('91') && /^[6-9]\d{9}$/.test(digits.slice(2))) {
    return digits.slice(2);
  }
  return null;
}

function formatLineItemsForMessage(
  tx: ShopTransaction,
  products: Product[],
  lang: 'hi' | 'en'
): string {
  if (tx.type === 'payment') {
    const scopeLabel =
      tx.paymentScope === 'specific_bill'
        ? lang === 'hi'
          ? 'विशेष बिल भुगतान'
          : 'Specific Bill Payment'
        : lang === 'hi'
          ? 'खाता उधार भुगतान'
          : 'Account Payment';
    return `• ${scopeLabel}${tx.note ? ` (${tx.note})` : ''}: ${formatINR(tx.amount)}`;
  }

  if (tx.lineItems && tx.lineItems.length > 0) {
    return tx.lineItems
      .map((li) => {
        const matchedProd = li.productId
          ? products.find((p) => p.id === li.productId)
          : undefined;
        const unitPrice = li.unitPrice ?? matchedProd?.sellingPrice;
        const qtyUsed = li.deductQty ?? li.quantity;
        const computedLineTotal =
          li.lineTotal ?? (unitPrice !== undefined ? Math.round(unitPrice * qtyUsed) : undefined);

        if (unitPrice !== undefined && computedLineTotal !== undefined) {
          return `• ${li.productName} (${li.quantity} ${li.unit} × ${formatINR(unitPrice)}) = ${formatINR(computedLineTotal)}`;
        }
        return `• ${li.productName} (${li.quantity} ${li.unit})`;
      })
      .join('\n');
  }

  const desc = tx.note?.trim() || (tx.type === 'udhaar' ? 'Credit Purchase' : 'Cash Purchase');
  return `• ${desc}: ${formatINR(tx.amount)}`;
}

export interface BuildNotificationMessageInput {
  transaction: ShopTransaction;
  customer: Customer;
  products: Product[];
  previousBalance: number;
  updatedBalance: number;
  language: NotificationLanguage;
  shopName: string;
}

export function buildTransactionNotificationMessage({
  transaction,
  customer,
  products,
  previousBalance,
  updatedBalance,
  language,
  shopName,
}: BuildNotificationMessageInput): string {
  const dt = new Date(transaction.createdAt);
  const dateStr = dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const timeStr = dt.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });

  const safeShop = shopName.trim() || DEFAULT_SHOP_NOTIFICATION_SETTINGS.shopName;
  const isPayment = transaction.type === 'payment';
  const txTypeEn =
    transaction.type === 'udhaar'
      ? 'Credit Purchase (Udhaar)'
      : transaction.type === 'cash_sale'
        ? 'Cash Purchase Receipt'
        : 'Payment Receipt';
  const txTypeHi =
    transaction.type === 'udhaar'
      ? 'उधार खरीदारी सूचना'
      : transaction.type === 'cash_sale'
        ? 'नकद खरीदारी रसीद'
        : 'भुगतान रसीद (जमा)';

  const itemsHi = formatLineItemsForMessage(transaction, products, 'hi');
  const itemsEn = formatLineItemsForMessage(transaction, products, 'en');

  const hindiBlock = [
    `🙏 नमस्ते ${customer.name} जी (${customer.id})`,
    `दुकान: ${safeShop}`,
    `सूचना: ${txTypeHi}`,
    `तारीख व समय: ${dateStr}, ${timeStr}`,
    isPayment ? `भुगतान विवरण:` : `सामान विवरण:`,
    itemsHi,
    `कुल राशि: ${formatINR(transaction.amount)}`,
    `पिछला बाकी: ${formatINR(previousBalance)}`,
    `नया कुल बाकी: ${formatINR(updatedBalance)}`,
    `धन्यवाद!`,
  ].join('\n');

  const englishBlock = [
    `Hello ${customer.name} (${customer.id}),`,
    `Shop: ${safeShop}`,
    `Notice: ${txTypeEn}`,
    `Date & Time: ${dateStr}, ${timeStr}`,
    isPayment ? `Payment Details:` : `Items:`,
    itemsEn,
    `Transaction Total: ${formatINR(transaction.amount)}`,
    `Previous Balance: ${formatINR(previousBalance)}`,
    `Updated Balance Due: ${formatINR(updatedBalance)}`,
    `Thank you!`,
  ].join('\n');

  if (language === 'hi') return hindiBlock;
  if (language === 'en') return englishBlock;
  return `${hindiBlock}\n\n---\n\n${englishBlock}`;
}

export function buildWhatsAppShareUrl(phone: string, message: string): string {
  const clean10 = sanitizeIndianPhone10(phone);
  const encoded = encodeURIComponent(message);
  return clean10 ? `https://wa.me/91${clean10}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function buildSmsShareUrl(phone: string, message: string): string {
  const clean10 = sanitizeIndianPhone10(phone);
  const encoded = encodeURIComponent(message);
  return clean10 ? `sms:+91${clean10}?body=${encoded}` : `sms:?body=${encoded}`;
}

export function getStatusLabel(
  status: NotificationDeliveryStatus,
  language: Language = 'en'
): {
  label: string;
  tone: 'emerald' | 'blue' | 'amber' | 'red' | 'slate';
} {
  if (language === 'hi') {
    switch (status) {
      case 'sent_via_api':
        return { label: 'गेटवे API द्वारा स्वीकार किया गया', tone: 'emerald' };
      case 'shared_via_wa_link':
        return { label: 'WhatsApp शेयर खोला गया', tone: 'blue' };
      case 'shared_via_sms_link':
        return { label: 'SMS ऐप खोला गया', tone: 'blue' };
      case 'copied':
        return { label: 'मैनुअल भेजने के लिए कॉपी किया गया', tone: 'blue' };
      case 'ready_for_manual_share':
        return { label: 'भेजने के लिए तैयार (API सेट नहीं)', tone: 'amber' };
      case 'skipped_no_consent':
        return { label: 'रुका हुआ: ग्राहक की सहमति आवश्यक है', tone: 'amber' };
      case 'skipped_disabled':
        return { label: 'बंद: इस ग्राहक के लिए सूचनाएं बंद हैं', tone: 'slate' };
      case 'skipped_no_phone':
        return { label: 'नहीं भेजा जा सकता: मोबाइल नंबर दर्ज नहीं', tone: 'slate' };
      case 'failed':
        return { label: 'गेटवे विफल (मैनुअल शेयर उपलब्ध)', tone: 'red' };
    }
  }
  switch (status) {
    case 'sent_via_api':
      return { label: 'Accepted by Gateway API (Pending Handset Receipt)', tone: 'emerald' };
    case 'shared_via_wa_link':
      return { label: 'Opened WhatsApp Share', tone: 'blue' };
    case 'shared_via_sms_link':
      return { label: 'Opened SMS App', tone: 'blue' };
    case 'copied':
      return { label: 'Copied for Manual Send', tone: 'blue' };
    case 'ready_for_manual_share':
      return { label: 'Ready to Share (API Not Configured)', tone: 'amber' };
    case 'skipped_no_consent':
      return { label: 'Hold: Customer Consent Required', tone: 'amber' };
    case 'skipped_disabled':
      return { label: 'Paused: Disabled for Customer', tone: 'slate' };
    case 'skipped_no_phone':
      return { label: 'Cannot Send: No Valid Mobile Number', tone: 'slate' };
    case 'failed':
      return { label: 'Gateway Send Failed (Manual Share Available)', tone: 'red' };
  }
}

export async function fetchNotificationGatewayStatus(): Promise<GatewayStatus> {
  try {
    const resp = await fetch('/api/notifications/status');
    if (!resp.ok) {
      return { whatsappConfigured: false, smsConfigured: false, smsProvider: 'none' };
    }
    return (await resp.json()) as GatewayStatus;
  } catch {
    return { whatsappConfigured: false, smsConfigured: false, smsProvider: 'none' };
  }
}

export async function sendNotificationViaApi(payload: {
  transactionId: string;
  channel: 'whatsapp' | 'sms';
  to: string;
  message: string;
  customerName: string;
  eventType: 'purchase_credit' | 'payment_receipt';
}): Promise<ApiSendResponse> {
  try {
    const resp = await fetch('/api/notifications/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await resp.json().catch(() => null)) as ApiSendResponse | null;
    if (data && typeof data.acceptedByGateway === 'boolean') {
      return data;
    }
    return {
      acceptedByGateway: false,
      fallbackRequired: true,
      status: 'failed',
      error: `Unexpected server response (${resp.status})`,
      honestStatusMessage: `Unexpected server response (${resp.status})`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network error';
    return {
      acceptedByGateway: false,
      fallbackRequired: true,
      status: 'failed',
      error: msg,
      honestStatusMessage: `Could not reach notification server: ${msg}`,
    };
  }
}
