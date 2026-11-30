import React, { useMemo, useState } from 'react';
import {
  Bell,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  MessageSquare,
  Phone,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UserCheck,
  Volume2,
  X,
  AlertCircle,
  Eye,
} from 'lucide-react';
import {
  Customer,
  CustomerNotificationPreferences,
  Language,
  NotificationChannel,
  NotificationDeliveryStatus,
  NotificationLanguage,
  NotificationLogEntry,
  Product,
  ShopNotificationSettings,
  ShopTransaction,
} from '../types';
import { formatINR, getCustomerBalanceStats } from '../utils/storage';
import {
  DEFAULT_SHOP_NOTIFICATION_SETTINGS,
  GatewayStatus,
  buildSmsShareUrl,
  buildTransactionNotificationMessage,
  buildWhatsAppShareUrl,
  getCustomerNotificationPrefs,
  getStatusLabel,
  sanitizeIndianPhone10,
} from '../utils/notifications';
import { speakResponse } from '../utils/voiceNlp';

interface TransactionNotificationDispatchModalProps {
  isOpen: boolean;
  onClose: () => void;
  language: Language;
  customer: Customer;
  transaction: ShopTransaction;
  products: Product[];
  previousBalance: number;
  updatedBalance: number;
  logs: NotificationLogEntry[];
  shopSettings: ShopNotificationSettings;
  gatewayStatus: GatewayStatus;
  onSaveCustomerPrefs: (customerId: string, prefs: CustomerNotificationPreferences) => void;
  onUpdateLogEntry: (logId: string, patch: Partial<NotificationLogEntry>) => void;
  onCreateOrRetryLogAndSend: (
    channel: 'whatsapp' | 'sms',
    msgLang: NotificationLanguage,
    viaApi: boolean
  ) => Promise<void>;
}

export const TransactionNotificationDispatchModal: React.FC<
  TransactionNotificationDispatchModalProps
> = ({
  isOpen,
  onClose,
  language,
  customer,
  transaction,
  products,
  previousBalance,
  updatedBalance,
  logs,
  shopSettings,
  gatewayStatus,
  onSaveCustomerPrefs,
  onUpdateLogEntry,
  onCreateOrRetryLogAndSend,
}) => {
  const prefs = getCustomerNotificationPrefs(customer, shopSettings);
  const [editEnabled, setEditEnabled] = useState<boolean>(prefs.enabled);
  const [editConsent, setEditConsent] = useState<boolean>(prefs.consentGiven);
  const [editChannel, setEditChannel] = useState<NotificationChannel>(prefs.channel);
  const [editMsgLang, setEditMsgLang] = useState<NotificationLanguage>(
    prefs.language === 'both' ? language : prefs.language
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [sendingChannel, setSendingChannel] = useState<'whatsapp' | 'sms' | null>(null);

  if (!isOpen) return null;

  const validPhone10 = sanitizeIndianPhone10(customer.phone);
  const activeChannels: Array<'whatsapp' | 'sms'> =
    editChannel === 'both' ? ['whatsapp', 'sms'] : [editChannel];

  const previewMessage = buildTransactionNotificationMessage({
    transaction,
    customer,
    products,
    previousBalance,
    updatedBalance,
    language: editMsgLang,
    shopName: shopSettings.shopName,
  });

  const handleSavePrefsInline = () => {
    onSaveCustomerPrefs(customer.id, {
      enabled: editEnabled,
      consentGiven: editConsent,
      consentUpdatedAt: new Date().toISOString(),
      channel: editChannel,
      language: editMsgLang,
    });
  };

  const handleCopy = async (text: string, log?: NotificationLogEntry) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard fallback ignored if blocked
    }
    if (log && log.status !== 'sent_via_api') {
      onUpdateLogEntry(log.id, {
        status: 'copied',
        statusDetail: 'Message copied to clipboard for manual send.',
        updatedAt: new Date().toISOString(),
      });
    }
    setCopiedKey(log?.id || 'preview');
    setTimeout(() => setCopiedKey(null), 2500);
  };

  const handleManualShareClick = (
    channel: 'whatsapp' | 'sms',
    log?: NotificationLogEntry
  ) => {
    if (!log) return;
    if (log.status !== 'sent_via_api') {
      onUpdateLogEntry(log.id, {
        status: channel === 'whatsapp' ? 'shared_via_wa_link' : 'shared_via_sms_link',
        statusDetail:
          channel === 'whatsapp'
            ? 'Opened WhatsApp Share composer with customer details.'
            : 'Opened device SMS composer with customer details.',
        updatedAt: new Date().toISOString(),
      });
    }
  };

  const handleSendApi = async (channel: 'whatsapp' | 'sms') => {
    setSendingChannel(channel);
    try {
      await onCreateOrRetryLogAndSend(channel, editMsgLang, true);
    } finally {
      setSendingChannel(null);
    }
  };

  const isPayment = transaction.type === 'payment';

  return (
    <div
      className="fixed inset-0 z-[60] bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Customer Notification Dispatch"
    >
      <div className="bg-white w-full sm:max-w-xl rounded-t-2xl sm:rounded-2xl shadow-xl border border-slate-200 max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <Bell className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-bold text-base text-slate-900 truncate">
                {isPayment
                  ? language === 'hi'
                    ? 'ग्राहक भुगतान रसीद सूचना'
                    : 'Real-Time Payment Receipt Notification'
                  : language === 'hi'
                    ? 'ग्राहक खाता / उधार सूचना'
                    : 'Real-Time Account Notification'}
              </h2>
              <p className="text-xs text-slate-500 truncate">
                {customer.name} ({customer.id}) ·{' '}
                {customer.phone
                  ? `+91 ${customer.phone}`
                  : language === 'hi'
                    ? 'मोबाइल नंबर सेव नहीं है'
                    : 'No mobile saved'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100"
            aria-label={language === 'hi' ? 'सूचना विंडो बंद करें' : 'Close notification window'}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {/* Exact Saved Account Snapshot */}
          <div className="grid grid-cols-3 gap-2.5 bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs">
            <div>
              <div className="text-slate-500">
                {language === 'hi' ? 'पिछला बकाया' : 'Previous Due'}
              </div>
              <div className="font-bold font-mono-num text-slate-900 mt-0.5">
                {formatINR(previousBalance)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">
                {isPayment
                  ? language === 'hi'
                    ? 'पेमेंट प्राप्त'
                    : 'Payment Received'
                  : language === 'hi'
                    ? 'लेन-देन कुल'
                    : 'Transaction Total'}
              </div>
              <div
                className={`font-bold font-mono-num mt-0.5 ${
                  isPayment ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {isPayment ? '-' : '+'}
                {formatINR(transaction.amount)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">
                {language === 'hi' ? 'नया बकाया' : 'Updated Due'}
              </div>
              <div className="font-bold font-mono-num text-blue-700 mt-0.5">
                {formatINR(updatedBalance)}
              </div>
            </div>
          </div>

          {/* Consent & Per-Customer Preference Box */}
          <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                <UserCheck className="w-4 h-4 text-blue-600" />
                <span>
                  {language === 'hi'
                    ? 'ग्राहक सहमति और प्राथमिकताएं'
                    : 'Customer Consent & Preferences'}
                </span>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editEnabled}
                  onChange={(e) => setEditEnabled(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300"
                />
                <span>{language === 'hi' ? 'सूचना चालू' : 'Enable Alerts'}</span>
              </label>
            </div>

            <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer bg-slate-50 p-2.5 rounded-lg border border-slate-100">
              <input
                type="checkbox"
                checked={editConsent}
                onChange={(e) => setEditConsent(e.target.checked)}
                className="w-4 h-4 mt-0.5 rounded border-slate-300"
              />
              <span>
                {language === 'hi'
                  ? `ग्राहक (${customer.name}) ने WhatsApp / SMS पर खाता सूचना और रसीद पाने की सहमति दी है।`
                  : `Customer (${customer.name}) gave consent to receive account alerts & payment receipts via WhatsApp / SMS.`}
              </span>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  {language === 'hi' ? 'पसंदीदा माध्यम' : 'Preferred Channel'}
                </label>
                <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg text-xs">
                  {(['whatsapp', 'sms', 'both'] as const).map((ch) => (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => setEditChannel(ch)}
                      className={`py-1.5 rounded font-semibold capitalize ${
                        editChannel === ch ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                      }`}
                    >
                      {ch === 'both' ? (language === 'hi' ? 'दोनों' : 'Both') : ch}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  {language === 'hi' ? 'संदेश की भाषा' : 'Message Language'}
                </label>
                <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg text-xs">
                  {(
                    [
                      { id: 'hi', label: 'हिंदी' },
                      { id: 'en', label: 'English' },
                      { id: 'both', label: language === 'hi' ? 'दोनों' : 'Both' },
                    ] as const
                  ).map((lang) => (
                    <button
                      key={lang.id}
                      type="button"
                      onClick={() => setEditMsgLang(lang.id)}
                      className={`py-1.5 rounded font-semibold ${
                        editMsgLang === lang.id
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600'
                      }`}
                    >
                      {lang.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {(editEnabled !== prefs.enabled ||
              editConsent !== prefs.consentGiven ||
              editChannel !== prefs.channel ||
              editMsgLang !== prefs.language) && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleSavePrefsInline}
                  className="px-3.5 py-2 min-h-[38px] rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>
                    {language === 'hi' ? 'सहमति व सेटिंग सेव करें' : 'Save Consent & Preferences'}
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* Honest Channel Delivery Status Rows */}
          <div className="space-y-2">
            {activeChannels.map((ch) => {
              const log = logs.find(
                (l) => l.transactionId === transaction.id && l.channel === ch
              );
              const configured =
                ch === 'whatsapp'
                  ? gatewayStatus.whatsappConfigured
                  : gatewayStatus.smsConfigured;
              const statusInfo = log
                ? getStatusLabel(log.status, language)
                : {
                    label: !validPhone10
                      ? language === 'hi'
                        ? 'भेज नहीं सकते: सही मोबाइल नंबर नहीं है'
                        : 'Cannot Send: No Valid Mobile Number'
                      : !editEnabled
                        ? language === 'hi'
                          ? 'रुका हुआ: ग्राहक के लिए सूचना बंद है'
                          : 'Paused: Disabled for Customer'
                        : !editConsent
                          ? language === 'hi'
                            ? 'ऑटो-सेंड से पहले ग्राहक सहमति जरूरी'
                            : 'Consent Needed Before Automatic Send'
                          : configured
                            ? language === 'hi'
                              ? 'आधिकारिक API से भेजने के लिए तैयार'
                              : 'Ready to Send via Official API'
                            : language === 'hi'
                              ? 'शेयर के लिए तैयार (API कॉन्फ़िगर नहीं)'
                              : 'Ready to Share (API Not Configured)',
                    tone: (!validPhone10 || !editEnabled
                      ? 'slate'
                      : configured && editConsent
                        ? 'blue'
                        : 'amber') as 'slate' | 'blue' | 'amber',
                  };

              return (
                <div
                  key={ch}
                  className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                      {ch === 'whatsapp' ? (
                        <MessageSquare className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <Smartphone className="w-4 h-4 text-blue-600 shrink-0" />
                      )}
                      <span>
                        {ch === 'whatsapp' ? 'WhatsApp' : 'SMS'} · {statusInfo.label}
                      </span>
                    </div>
                    <p className="text-slate-600 mt-0.5">
                      {log?.statusDetail ||
                        (configured
                          ? language === 'hi'
                            ? 'इस माध्यम के लिए आधिकारिक सर्वर गेटवे सक्रिय है।'
                            : 'Official server gateway is configured for this channel.'
                          : language === 'hi'
                            ? 'API क्रेडेंशियल सेट नहीं हैं — नीचे Share या Copy का उपयोग करें।'
                            : 'API credentials not configured — use Share or Copy below.')}
                    </p>
                    {log?.providerMessageId && (
                      <p className="text-[11px] font-mono-num text-emerald-700 mt-0.5">
                        Gateway Ref: {log.providerMessageId}
                      </p>
                    )}
                  </div>

                  {configured &&
                    validPhone10 &&
                    editEnabled &&
                    editConsent &&
                    log?.status !== 'sent_via_api' && (
                      <button
                        type="button"
                        disabled={sendingChannel === ch}
                        onClick={() => handleSendApi(ch)}
                        className="px-3 py-2 min-h-[38px] rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>
                          {sendingChannel === ch
                            ? language === 'hi'
                              ? 'भेज रहे हैं...'
                              : 'Sending...'
                            : language === 'hi'
                              ? `${ch === 'whatsapp' ? 'WhatsApp' : 'SMS'} API से भेजें`
                              : `Send ${ch === 'whatsapp' ? 'WhatsApp' : 'SMS'} API`}
                        </span>
                      </button>
                    )}
                </div>
              );
            })}
          </div>

          {/* Ready-to-Send Message Preview Built from Actual Saved Data */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700">
                {language === 'hi'
                  ? 'तैयार संदेश (वास्तविक सेव डेटा से)'
                  : 'Generated Message (From Actual Saved Record)'}
              </span>
              <button
                type="button"
                onClick={() => speakResponse(previewMessage, editMsgLang === 'en' ? 'en' : 'hi')}
                className="text-xs font-semibold text-blue-700 hover:text-blue-800 inline-flex items-center gap-1"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>{language === 'hi' ? 'बोलकर सुनें' : 'Read Aloud'}</span>
              </button>
            </div>
            <pre className="p-3.5 rounded-xl bg-slate-900 text-slate-100 text-xs whitespace-pre-wrap font-sans leading-relaxed max-h-52 overflow-y-auto">
              {previewMessage}
            </pre>
          </div>

          {/* Ready-to-Send Manual Share & Copy Options */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <a
              href={buildWhatsAppShareUrl(customer.phone, previewMessage)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                const waLog = logs.find(
                  (l) => l.transactionId === transaction.id && l.channel === 'whatsapp'
                );
                if (waLog) handleManualShareClick('whatsapp', waLog);
                else void onCreateOrRetryLogAndSend('whatsapp', editMsgLang, false);
              }}
              className="flex-1 min-w-[150px] min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <ExternalLink className="w-4 h-4" />
              <span>{language === 'hi' ? 'WhatsApp शेयर' : 'WhatsApp Share'}</span>
            </a>

            <a
              href={buildSmsShareUrl(customer.phone, previewMessage)}
              onClick={() => {
                const smsLog = logs.find(
                  (l) => l.transactionId === transaction.id && l.channel === 'sms'
                );
                if (smsLog) handleManualShareClick('sms', smsLog);
                else void onCreateOrRetryLogAndSend('sms', editMsgLang, false);
              }}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <Phone className="w-4 h-4" />
              <span>{language === 'hi' ? 'SMS ऐप' : 'SMS App'}</span>
            </a>

            <button
              type="button"
              onClick={() => {
                const primaryLog = logs.find((l) => l.transactionId === transaction.id);
                void handleCopy(previewMessage, primaryLog);
              }}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap"
            >
              {copiedKey ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              <span>
                {copiedKey
                  ? language === 'hi'
                    ? 'कॉपी हुआ'
                    : 'Copied'
                  : language === 'hi'
                    ? 'कॉपी करें'
                    : 'Copy'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface ShopNotificationsTabProps {
  language: Language;
  customers: Customer[];
  transactions: ShopTransaction[];
  products: Product[];
  notifications: NotificationLogEntry[];
  settings: ShopNotificationSettings;
  gatewayStatus: GatewayStatus;
  onUpdateSettings: (next: ShopNotificationSettings) => void;
  onSaveCustomerPrefs: (customerId: string, prefs: CustomerNotificationPreferences) => void;
  onUpdateLogEntry: (logId: string, patch: Partial<NotificationLogEntry>) => void;
  onSendExistingLogViaApi: (log: NotificationLogEntry) => Promise<void>;
}

export const ShopNotificationsTab: React.FC<ShopNotificationsTabProps> = ({
  language,
  customers,
  transactions,
  products,
  notifications,
  settings,
  gatewayStatus,
  onUpdateSettings,
  onSaveCustomerPrefs,
  onUpdateLogEntry,
  onSendExistingLogViaApi,
}) => {
  const [historyFilter, setHistoryFilter] = useState<'all' | 'whatsapp' | 'sms' | 'pending'>('all');
  const [showSamplePreviewModal, setShowSamplePreviewModal] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [retryingLogId, setRetryingLogId] = useState<string | null>(null);
  const [shopNameInput, setShopNameInput] = useState(settings.shopName);

  // Build real sample preview from actual saved customer + transaction records
  const sampleData = useMemo(() => {
    const sampleCust = customers[0] || {
      id: 'BS-CUST-000',
      name: 'Customer',
      phone: '',
      createdAt: new Date().toISOString(),
    };
    const sampleSaleTx = transactions.find(
      (t) => t.customerId === sampleCust.id && t.type !== 'payment'
    ) ||
      transactions.find((t) => t.type !== 'payment') || {
        id: 'PREVIEW-SALE',
        customerId: sampleCust.id,
        customerName: sampleCust.name,
        type: 'udhaar' as const,
        amount: products[0]?.sellingPrice || 250,
        note: products[0]?.name || 'Shop Items',
        source: 'manual' as const,
        createdAt: new Date().toISOString(),
      };
    const stats = getCustomerBalanceStats(sampleCust.id, transactions);
    const prevBal = Math.max(0, stats.balanceDue - sampleSaleTx.amount);
    const updatedBal = prevBal + sampleSaleTx.amount;

    const samplePaymentTx: ShopTransaction = transactions.find((t) => t.type === 'payment') || {
      id: 'PREVIEW-PAY',
      customerId: sampleCust.id,
      customerName: sampleCust.name,
      type: 'payment',
      amount: Math.min(500, Math.max(100, updatedBal || 500)),
      note: 'Cash Payment Received',
      source: 'manual',
      createdAt: new Date().toISOString(),
    };

    const saleHi = buildTransactionNotificationMessage({
      transaction: sampleSaleTx,
      customer: sampleCust,
      products,
      previousBalance: prevBal,
      updatedBalance: updatedBal,
      language: 'hi',
      shopName: settings.shopName,
    });
    const saleEn = buildTransactionNotificationMessage({
      transaction: sampleSaleTx,
      customer: sampleCust,
      products,
      previousBalance: prevBal,
      updatedBalance: updatedBal,
      language: 'en',
      shopName: settings.shopName,
    });
    const payHi = buildTransactionNotificationMessage({
      transaction: samplePaymentTx,
      customer: sampleCust,
      products,
      previousBalance: updatedBal,
      updatedBalance: Math.max(0, updatedBal - samplePaymentTx.amount),
      language: 'hi',
      shopName: settings.shopName,
    });

    return { sampleCust, saleHi, saleEn, payHi };
  }, [customers, transactions, products, settings.shopName]);

  const filteredLogs = useMemo(() => {
    return notifications
      .filter((entry) => {
        if (historyFilter === 'whatsapp') return entry.channel === 'whatsapp';
        if (historyFilter === 'sms') return entry.channel === 'sms';
        if (historyFilter === 'pending')
          return (
            entry.status === 'ready_for_manual_share' ||
            entry.status === 'skipped_no_consent' ||
            entry.status === 'failed'
          );
        return true;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [notifications, historyFilter]);

  const handleToggleAutoSend = () => {
    if (!settings.autoSendEnabled) {
      if (!settings.previewConfirmed) {
        setShowSamplePreviewModal(true);
        return;
      }
      onUpdateSettings({ ...settings, autoSendEnabled: true });
    } else {
      onUpdateSettings({ ...settings, autoSendEnabled: false });
    }
  };

  const handleConfirmPreviewAndEnable = () => {
    onUpdateSettings({
      ...settings,
      previewConfirmed: true,
      previewConfirmedAt: new Date().toISOString(),
      autoSendEnabled: true,
    });
    setShowSamplePreviewModal(false);
  };

  const handleCopyLog = async (entry: NotificationLogEntry) => {
    try {
      await navigator.clipboard.writeText(entry.message);
    } catch {
      // ignore
    }
    if (entry.status !== 'sent_via_api') {
      onUpdateLogEntry(entry.id, {
        status: 'copied',
        statusDetail: 'Copied message from notification history.',
        updatedAt: new Date().toISOString(),
      });
    }
    setCopiedId(entry.id);
    setTimeout(() => setCopiedId(null), 2200);
  };

  const consentedCount = customers.filter(
    (c) => getCustomerNotificationPrefs(c, settings).consentGiven
  ).length;
  const enabledCount = customers.filter(
    (c) => getCustomerNotificationPrefs(c, settings).enabled
  ).length;

  return (
    <div className="space-y-6">
      {/* Top Gateway & Auto-Send Configuration */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-base text-slate-900">
                {language === 'hi'
                  ? 'रियल-टाइम ग्राहक सूचना सेटिंग्स'
                  : 'Real-Time Customer Notification Controls'}
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                {language === 'hi'
                  ? 'हर पक्की खरीद, उधार या पेमेंट रसीद पर WhatsApp व SMS सूचना।'
                  : 'Automatic WhatsApp & SMS alerts after every confirmed purchase, Udhaar, or payment receipt.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowSamplePreviewModal(true)}
              className="px-3 py-2 min-h-[38px] rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{language === 'hi' ? 'संदेश प्रीव्यू देखें' : 'Preview Messages'}</span>
            </button>
          </div>

          {/* Gateway Configuration Readout (Honest) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5">
                  <MessageSquare className="w-4 h-4 text-emerald-600" />
                  WhatsApp Business Cloud API
                </span>
                <span
                  className={`text-xs font-semibold ${
                    gatewayStatus.whatsappConfigured ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {gatewayStatus.whatsappConfigured
                    ? language === 'hi'
                      ? 'कॉन्फ़िगर है'
                      : 'Configured'
                    : language === 'hi'
                      ? 'मैन्युअल शेयर मोड'
                      : 'Manual Share Mode'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                {gatewayStatus.whatsappConfigured
                  ? language === 'hi'
                    ? 'सर्वर Meta Cloud API टोकन सक्रिय है। सहमति वाले ग्राहकों को सीधे API से भेज सकते हैं।'
                    : 'Server Meta Cloud API token detected. Consented customers can receive direct API dispatches.'
                  : language === 'hi'
                    ? 'API टोकन सेट नहीं है — WhatsApp Share और Copy के लिए तैयार संदेश बनता है।'
                    : 'Server API token not configured — generates ready-to-send WhatsApp Share & Copy messages.'}
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5">
                  <Smartphone className="w-4 h-4 text-blue-600" />
                  {language === 'hi' ? 'SMS गेटवे' : 'SMS Gateway'}
                </span>
                <span
                  className={`text-xs font-semibold ${
                    gatewayStatus.smsConfigured ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {gatewayStatus.smsConfigured
                    ? `${gatewayStatus.smsProvider === 'twilio' ? 'Twilio' : 'HTTPS'} ${language === 'hi' ? 'तैयार' : 'Ready'}`
                    : language === 'hi'
                      ? 'मैन्युअल SMS मोड'
                      : 'Manual SMS Mode'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                {gatewayStatus.smsConfigured
                  ? language === 'hi'
                    ? 'सहमति वाले ग्राहकों को रसीद भेजने के लिए SMS गेटवे सक्रिय है।'
                    : 'SMS gateway credentials active on server for consented customer receipts.'
                  : language === 'hi'
                    ? 'SMS गेटवे सेट नहीं है — सीधे फोन का SMS ऐप या कॉपी उपयोग करें।'
                    : 'SMS gateway credentials not set — opens SMS composer or copies receipt cleanly.'}
              </p>
            </div>
          </div>

          {/* Shop Name + Defaults */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {language === 'hi' ? 'रसीद पर दुकान का नाम' : 'Shop Name on Receipts'}
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={shopNameInput}
                  onChange={(e) => setShopNameInput(e.target.value)}
                  className="w-full min-h-[40px] px-3 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                />
                {shopNameInput.trim() && shopNameInput.trim() !== settings.shopName && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({ ...settings, shopName: shopNameInput.trim() })
                    }
                    className="px-2.5 min-h-[40px] rounded-lg bg-slate-900 text-white text-xs font-semibold whitespace-nowrap"
                  >
                    {language === 'hi' ? 'सेव' : 'Save'}
                  </button>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {language === 'hi' ? 'डिफ़ॉल्ट माध्यम' : 'Default Channel'}
              </label>
              <select
                value={settings.defaultChannel}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    defaultChannel: e.target.value as NotificationChannel,
                  })
                }
                className="w-full min-h-[40px] px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg font-medium"
              >
                <option value="whatsapp">WhatsApp</option>
                <option value="sms">SMS</option>
                <option value="both">{language === 'hi' ? 'दोनों (WhatsApp + SMS)' : 'Both (WhatsApp + SMS)'}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {language === 'hi' ? 'डिफ़ॉल्ट संदेश भाषा' : 'Default Language'}
              </label>
              <select
                value={settings.defaultLanguage}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    defaultLanguage: e.target.value as NotificationLanguage,
                  })
                }
                className="w-full min-h-[40px] px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg font-medium"
              >
                <option value="hi">हिंदी (Hindi)</option>
                <option value="en">English</option>
                <option value="both">{language === 'hi' ? 'दोनों (हिंदी + English)' : 'Bilingual (Hindi + English)'}</option>
              </select>
            </div>
          </div>

          {/* Automatic Sending Toggle (Requires Preview Confirmation) */}
          <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-blue-700" />
                <span>
                  {language === 'hi' ? 'ऑटोमैटिक भेजना:' : 'Automatic Sending:'}{' '}
                  <span className={settings.autoSendEnabled ? 'text-emerald-700' : 'text-slate-600'}>
                    {settings.autoSendEnabled
                      ? language === 'hi'
                        ? 'चालू'
                        : 'Enabled'
                      : language === 'hi'
                        ? 'बंद (पहले प्रीव्यू देखें)'
                        : 'Off (Manual Preview First)'}
                  </span>
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-0.5">
                {settings.previewConfirmed
                  ? language === 'hi'
                    ? `नमूना प्रीव्यू जांचा गया${
                        settings.previewConfirmedAt
                          ? ` (${new Date(settings.previewConfirmedAt).toLocaleDateString('hi-IN')})`
                          : ''
                      }। केवल सहमति वाले ग्राहकों को ऑटोमैटिक सूचना जाती है।`
                    : `Sample preview verified${
                        settings.previewConfirmedAt
                          ? ` on ${new Date(settings.previewConfirmedAt).toLocaleDateString('en-IN')}`
                          : ''
                      }. Only consented customers receive automatic sends.`
                  : language === 'hi'
                    ? 'ऑटोमैटिक सूचना चालू करने से पहले सटीक हिंदी और अंग्रेजी टेम्पलेट प्रीव्यू देखें।'
                    : 'You must preview the exact Hindi & English message template before enabling automatic sending.'}
              </p>
            </div>

            <button
              type="button"
              onClick={handleToggleAutoSend}
              className={`px-4 py-2.5 min-h-[42px] rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                settings.autoSendEnabled
                  ? 'bg-slate-900 hover:bg-slate-800 text-white'
                  : 'bg-emerald-600 hover:bg-emerald-700 text-white'
              }`}
            >
              {settings.autoSendEnabled
                ? language === 'hi'
                  ? 'ऑटो-सेंड रोकें'
                  : 'Pause Auto-Send'
                : settings.previewConfirmed
                  ? language === 'hi'
                    ? 'ऑटो-सेंड चालू करें'
                    : 'Enable Auto-Send'
                  : language === 'hi'
                    ? 'प्रीव्यू देखें व चालू करें'
                    : 'Preview & Enable Auto-Send'}
            </button>
          </div>
        </div>

        {/* Summary Stats Column */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div>
            <h3 className="font-display font-bold text-base text-slate-900">
              {language === 'hi' ? 'सूचना तैयारी स्थिति' : 'Notification Readiness'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {language === 'hi'
                ? 'बिना डुप्लीकेट · केवल वास्तविक सेव लेन-देन और बकाया'
                : 'Zero duplicate guarantee · Actual transaction totals & balances only'}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-xs text-slate-500">
                {language === 'hi' ? 'ग्राहक सहमति' : 'Customer Consent'}
              </div>
              <div className="text-xl font-bold font-mono-num text-blue-700 mt-1">
                {consentedCount} / {customers.length}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {language === 'hi'
                  ? `${enabledCount} ग्राहकों के लिए चालू`
                  : `${enabledCount} notifications enabled`}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-xs text-slate-500">
                {language === 'hi' ? 'दर्ज सूचनाएं' : 'Logged Alerts'}
              </div>
              <div className="text-xl font-bold font-mono-num text-slate-900 mt-1">
                {notifications.length}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {notifications.filter((n) => n.status === 'sent_via_api').length}{' '}
                {language === 'hi' ? 'API द्वारा स्वीकृत' : 'API accepted'}
              </div>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>
              {language === 'hi' ? (
                <>
                  सही रिपोर्टिंग नीति: आधिकारिक API संदेश को{' '}
                  <strong>गेटवे API द्वारा स्वीकृत</strong> के रूप में दर्ज किया जाता है। मैन्युअल शेयर को कभी भी डिलीवर नहीं बताया जाता।
                </>
              ) : (
                <>
                  Honest reporting policy: Official API sends are logged as{' '}
                  <strong>Accepted by Gateway API</strong> until carrier webhooks confirm receipt. Manual shares are never marked as delivered.
                </>
              )}
            </span>
          </div>
        </div>
      </div>

      {/* Customer Consent & Per-Customer Toggle Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display font-bold text-base text-slate-900">
              {language === 'hi'
                ? `ग्राहक सहमति और सूचना सेटिंग (${customers.length})`
                : `Customer Consent & Notification Preferences (${customers.length})`}
            </h3>
            <p className="text-xs text-slate-500">
              {language === 'hi'
                ? 'प्रत्येक ग्राहक के लिए सूचना चालू/बंद करें, सहमति सेव करें और WhatsApp/SMS व भाषा चुनें।'
                : 'Enable or disable alerts per customer, record consent, and choose WhatsApp / SMS & Hindi / English.'}
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[740px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">{language === 'hi' ? 'ग्राहक' : 'Customer'}</th>
                <th className="py-3 px-4">{language === 'hi' ? 'सूचनाएं' : 'Notifications'}</th>
                <th className="py-3 px-4">{language === 'hi' ? 'ग्राहक सहमति' : 'Customer Consent'}</th>
                <th className="py-3 px-4">{language === 'hi' ? 'माध्यम' : 'Channel'}</th>
                <th className="py-3 px-4">{language === 'hi' ? 'भाषा' : 'Language'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {customers.map((c) => {
                const prefs = getCustomerNotificationPrefs(c, settings);
                const hasPhone = Boolean(sanitizeIndianPhone10(c.phone));
                return (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{c.name}</div>
                      <div className="text-[11px] text-slate-500 font-mono-num">
                        {c.id} ·{' '}
                        {c.phone
                          ? `+91 ${c.phone}`
                          : language === 'hi'
                            ? 'मोबाइल नंबर नहीं'
                            : 'No mobile number'}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() =>
                          onSaveCustomerPrefs(c.id, {
                            ...prefs,
                            enabled: !prefs.enabled,
                          })
                        }
                        className={`px-3 py-1.5 min-h-[34px] rounded-lg font-semibold transition-colors whitespace-nowrap ${
                          prefs.enabled
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                            : 'bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200'
                        }`}
                      >
                        {prefs.enabled
                          ? language === 'hi'
                            ? 'चालू'
                            : 'Enabled'
                          : language === 'hi'
                            ? 'बंद'
                            : 'Disabled'}
                      </button>
                    </td>
                    <td className="py-3 px-4">
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={prefs.consentGiven}
                          onChange={(e) =>
                            onSaveCustomerPrefs(c.id, {
                              ...prefs,
                              consentGiven: e.target.checked,
                              consentUpdatedAt: new Date().toISOString(),
                            })
                          }
                          className="w-4 h-4 rounded border-slate-300"
                        />
                        <span
                          className={
                            prefs.consentGiven
                              ? 'text-emerald-700 font-semibold'
                              : 'text-amber-700 font-medium'
                          }
                        >
                          {prefs.consentGiven
                            ? language === 'hi'
                              ? 'सहमति सेव है'
                              : 'Consent Saved'
                            : language === 'hi'
                              ? 'सहमति जरूरी'
                              : 'Needs Consent'}
                        </span>
                      </label>
                      {!hasPhone && (
                        <div className="text-[11px] text-red-600 mt-0.5">
                          {language === 'hi' ? 'भेजने के लिए मोबाइल जोड़ें' : 'Add mobile to send'}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <select
                        value={prefs.channel}
                        onChange={(e) =>
                          onSaveCustomerPrefs(c.id, {
                            ...prefs,
                            channel: e.target.value as NotificationChannel,
                          })
                        }
                        className="px-2.5 py-1.5 min-h-[34px] bg-white border border-slate-200 rounded-lg font-medium"
                      >
                        <option value="whatsapp">WhatsApp</option>
                        <option value="sms">SMS</option>
                        <option value="both">{language === 'hi' ? 'दोनों' : 'Both'}</option>
                      </select>
                    </td>
                    <td className="py-3 px-4">
                      <select
                        value={prefs.language}
                        onChange={(e) =>
                          onSaveCustomerPrefs(c.id, {
                            ...prefs,
                            language: e.target.value as NotificationLanguage,
                          })
                        }
                        className="px-2.5 py-1.5 min-h-[34px] bg-white border border-slate-200 rounded-lg font-medium"
                      >
                        <option value="hi">हिंदी</option>
                        <option value="en">English</option>
                        <option value="both">{language === 'hi' ? 'हिंदी + English' : 'Hindi + English'}</option>
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Notification History & Delivery Status */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display font-bold text-base text-slate-900">
              {language === 'hi'
                ? `सूचना इतिहास और डिलीवरी स्थिति (${filteredLogs.length})`
                : `Notification History & Delivery Status (${filteredLogs.length})`}
            </h3>
            <p className="text-xs text-slate-500">
              {language === 'hi'
                ? 'हर पक्की खरीद, उधार और पेमेंट की सूचना बिना डुप्लीकेट के ट्रैक होती है।'
                : 'Every confirmed purchase, credit, and payment notice is tracked with deduplication per transaction.'}
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg text-xs">
            {(
              [
                { id: 'all', label: language === 'hi' ? 'सभी' : 'All' },
                { id: 'whatsapp', label: 'WhatsApp' },
                { id: 'sms', label: 'SMS' },
                { id: 'pending', label: language === 'hi' ? 'कार्रवाई बाकी' : 'Action Needed' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setHistoryFilter(f.id)}
                className={`px-3 py-1.5 rounded-md font-semibold ${
                  historyFilter === f.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            {language === 'hi'
              ? 'अभी कोई सूचना लॉग नहीं है। रीयल-टाइम खाता सूचना बनाने के लिए कोई खरीद, उधार या पेमेंट दर्ज करें।'
              : 'No notification logs recorded yet. Record a purchase, Udhaar, or customer payment to trigger a real-time account notification.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredLogs.map((entry) => {
              const statusInfo = getStatusLabel(entry.status, language);
              const canRetryApi =
                ((entry.channel === 'whatsapp' && gatewayStatus.whatsappConfigured) ||
                  (entry.channel === 'sms' && gatewayStatus.smsConfigured)) &&
                entry.status !== 'sent_via_api' &&
                Boolean(sanitizeIndianPhone10(entry.customerPhone));

              const statusColor =
                statusInfo.tone === 'emerald'
                  ? 'text-emerald-700'
                  : statusInfo.tone === 'blue'
                    ? 'text-blue-700'
                    : statusInfo.tone === 'amber'
                      ? 'text-amber-700'
                      : statusInfo.tone === 'red'
                        ? 'text-red-700'
                        : 'text-slate-600';

              return (
                <div key={entry.id} className="p-5 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-bold text-slate-900 text-sm">
                          {entry.customerName}
                        </span>
                        <span className="text-slate-500 font-mono-num">
                          {entry.customerId}
                          {entry.customerPhone ? ` · +91 ${entry.customerPhone}` : ''}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="font-semibold text-slate-700 uppercase">
                          {entry.channel}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-600">
                          {entry.transactionType === 'payment'
                            ? language === 'hi'
                              ? 'पेमेंट रसीद'
                              : 'Payment Receipt'
                            : entry.transactionType === 'udhaar'
                              ? language === 'hi'
                                ? 'उधार सूचना'
                                : 'Credit (Udhaar) Notice'
                              : language === 'hi'
                                ? 'नकद खरीद रसीद'
                                : 'Cash Purchase Receipt'}
                        </span>
                      </div>
                      <div className={`text-xs font-semibold mt-1 ${statusColor}`}>
                        {statusInfo.label}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {entry.statusDetail}
                        {entry.providerMessageId ? ` · Ref: ${entry.providerMessageId}` : ''}
                      </div>
                    </div>

                    <div className="text-left sm:text-right shrink-0">
                      <div className="text-xs font-mono-num font-semibold text-slate-900">
                        {language === 'hi' ? 'राशि' : 'Txn'}: {formatINR(entry.transactionTotal)} ·{' '}
                        {language === 'hi' ? 'बकाया' : 'Bal'}: {formatINR(entry.previousBalance)} →{' '}
                        {formatINR(entry.updatedBalance)}
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono-num mt-0.5">
                        {entry.transactionId} ·{' '}
                        {new Date(entry.createdAt).toLocaleString(
                          language === 'hi' ? 'hi-IN' : 'en-IN',
                          {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          }
                        )}
                      </div>
                    </div>
                  </div>

                  <pre className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 whitespace-pre-wrap font-sans leading-relaxed">
                    {entry.message}
                  </pre>

                  <div className="flex flex-wrap items-center gap-2">
                    {canRetryApi && (
                      <button
                        type="button"
                        disabled={retryingLogId === entry.id}
                        onClick={async () => {
                          setRetryingLogId(entry.id);
                          try {
                            await onSendExistingLogViaApi(entry);
                          } finally {
                            setRetryingLogId(null);
                          }
                        }}
                        className="px-3 py-2 min-h-[38px] rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>
                          {retryingLogId === entry.id
                            ? language === 'hi'
                              ? 'भेज रहे हैं...'
                              : 'Sending...'
                            : language === 'hi'
                              ? 'आधिकारिक API से भेजें'
                              : 'Send via Official API'}
                        </span>
                      </button>
                    )}

                    <a
                      href={buildWhatsAppShareUrl(entry.customerPhone, entry.message)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => {
                        if (entry.status !== 'sent_via_api') {
                          onUpdateLogEntry(entry.id, {
                            status: 'shared_via_wa_link',
                            statusDetail: 'Opened WhatsApp Share composer from notification log.',
                            updatedAt: new Date().toISOString(),
                          });
                        }
                      }}
                      className="px-3 py-2 min-h-[38px] rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>{language === 'hi' ? 'WhatsApp शेयर' : 'WhatsApp Share'}</span>
                    </a>

                    <a
                      href={buildSmsShareUrl(entry.customerPhone, entry.message)}
                      onClick={() => {
                        if (entry.status !== 'sent_via_api') {
                          onUpdateLogEntry(entry.id, {
                            status: 'shared_via_sms_link',
                            statusDetail: 'Opened device SMS composer from notification log.',
                            updatedAt: new Date().toISOString(),
                          });
                        }
                      }}
                      className="px-3 py-2 min-h-[38px] rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>{language === 'hi' ? 'SMS खोलें' : 'Open SMS'}</span>
                    </a>

                    <button
                      type="button"
                      onClick={() => handleCopyLog(entry)}
                      className="px-3 py-2 min-h-[38px] rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      {copiedId === entry.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {copiedId === entry.id
                          ? language === 'hi'
                            ? 'कॉपी हुआ'
                            : 'Copied'
                          : language === 'hi'
                            ? 'कॉपी करें'
                            : 'Copy'}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Preview Before Enabling Automatic Sending Modal */}
      {showSamplePreviewModal && (
        <div
          className="fixed inset-0 z-[60] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Preview Customer Notification Messages"
        >
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Sparkles className="w-5 h-5 text-blue-600" />
                <div>
                  <h3 className="font-display font-bold text-base text-slate-900">
                    {language === 'hi'
                      ? 'सूचना टेम्पलेट प्रीव्यू (हिंदी और अंग्रेजी)'
                      : 'Notification Template Preview (Hindi & English)'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {language === 'hi'
                      ? `ऑटोमैटिक भेजना चालू करने से पहले संदेश की जांच करें (${sampleData.sampleCust.name})।`
                      : `Verify how customer alerts look before enabling automatic sending. Rendered with live store records (${sampleData.sampleCust.name}).`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSamplePreviewModal(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <div className="text-xs font-semibold text-slate-700 mb-1.5">
                    {language === 'hi' ? 'हिंदी — खरीद / उधार सूचना' : 'Hindi — Purchase / Credit Alert'}
                  </div>
                  <pre className="p-3.5 rounded-xl bg-slate-900 text-slate-100 text-xs whitespace-pre-wrap font-sans leading-relaxed">
                    {sampleData.saleHi}
                  </pre>
                </div>
                <div>
                  <div className="text-xs font-semibold text-slate-700 mb-1.5">
                    {language === 'hi' ? 'English — खरीद / उधार सूचना' : 'English — Purchase / Credit Alert'}
                  </div>
                  <pre className="p-3.5 rounded-xl bg-slate-900 text-slate-100 text-xs whitespace-pre-wrap font-sans leading-relaxed">
                    {sampleData.saleEn}
                  </pre>
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-700 mb-1.5">
                  {language === 'hi' ? 'हिंदी — पेमेंट रसीद उदाहरण' : 'Hindi — Payment Receipt Example'}
                </div>
                <pre className="p-3.5 rounded-xl bg-emerald-950 text-emerald-50 text-xs whitespace-pre-wrap font-sans leading-relaxed">
                  {sampleData.payHi}
                </pre>
              </div>
            </div>

            <div className="px-5 py-4 border-t border-slate-200 flex flex-wrap items-center justify-end gap-2 bg-slate-50">
              <button
                type="button"
                onClick={() => setShowSamplePreviewModal(false)}
                className="px-4 py-2.5 min-h-[42px] rounded-lg bg-white border border-slate-200 text-slate-700 text-xs font-semibold"
              >
                {language === 'hi' ? 'बंद करें' : 'Close'}
              </button>
              <button
                type="button"
                onClick={handleConfirmPreviewAndEnable}
                className="px-5 py-2.5 min-h-[42px] rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {language === 'hi'
                    ? 'प्रीव्यू कन्फर्म करें और ऑटो-सेंड चालू करें'
                    : 'Confirm Preview & Enable Auto-Send'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
