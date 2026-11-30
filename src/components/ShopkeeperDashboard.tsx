import React, { useMemo, useRef, useState } from 'react';
import {
  Mic,
  UserPlus,
  Search,
  IndianRupee,
  Package,
  AlertTriangle,
  Bell,
  Edit3,
  Plus,
  Minus,
  Check,
  Copy,
  Volume2,
  Receipt,
  ArrowUpRight,
  ArrowDownLeft,
  ChevronRight,
  X,
  MessageSquare,
  Languages,
  Sparkles,
} from 'lucide-react';
import {
  Customer,
  CustomerNotificationPreferences,
  Language,
  NotificationChannel,
  NotificationLanguage,
  NotificationLogEntry,
  Product,
  ShopExpense,
  ShopNotificationSettings,
  ShopTransaction,
  ShopTransactionType,
  ShopkeeperData,
  TransactionLineItem,
} from '../types';
import {
  formatINR,
  generateNextCustomerId,
  getCustomerBalanceStats,
} from '../utils/storage';
import { GroupedBarChart, DonutBreakdownChart } from './Charts';
import {
  extractCustomerFollowupDetails,
  isSpeechRecognitionSupported,
  speakResponse,
} from '../utils/voiceNlp';
import { speakMultilingualReply, stopTts } from '../utils/tts';
import {
  buildCustomerSummaryReply,
  buildUnclearCustomerNameReply,
  resolveEffectiveReplyLanguage,
} from '../utils/multilingualReply';
import {
  DEFAULT_SHOP_NOTIFICATION_SETTINGS,
  GatewayStatus,
  getCustomerNotificationPrefs,
} from '../utils/notifications';
import { ShopNotificationsTab } from './ShopNotifications';
import { SmartOutstandingFilterPanel } from './OutstandingBalanceReport';

interface VoiceLaunchOptions {
  initialCommand?: string;
  autoStartMic?: boolean;
}

interface ShopkeeperDashboardProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
  language: Language;
  data: ShopkeeperData;
  onUpdateData: (next: ShopkeeperData) => void;
  onSaveConfirmedTransaction: (tx: Omit<ShopTransaction, 'id' | 'createdAt'>) => void;
  onOpenVoiceAssistant: (options?: VoiceLaunchOptions) => void;
  onOpenLiveTranslator?: () => void;
  gatewayStatus: GatewayStatus;
  onUpdateCustomerNotificationPrefs: (
    customerId: string,
    prefs: CustomerNotificationPreferences
  ) => void;
  onUpdateNotificationLog: (logId: string, patch: Partial<NotificationLogEntry>) => void;
  onSendExistingLogViaApi: (log: NotificationLogEntry) => Promise<void>;
  onOpenNotificationModalForTx: (tx: ShopTransaction) => void;
}

export const ShopkeeperDashboard: React.FC<ShopkeeperDashboardProps> = ({
  activeTab,
  onTabChange,
  language,
  data,
  onUpdateData,
  onSaveConfirmedTransaction,
  onOpenVoiceAssistant,
  onOpenLiveTranslator,
  gatewayStatus,
  onUpdateCustomerNotificationPrefs,
  onUpdateNotificationLog,
  onSendExistingLogViaApi,
  onOpenNotificationModalForTx,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(
    data.customers[0]?.id || null
  );
  const [txFilter, setTxFilter] = useState<'all' | ShopTransactionType>('all');
  const [stockFilter, setStockFilter] = useState<'all' | 'low'>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const shopNotifSettings: ShopNotificationSettings =
    data.notificationSettings || DEFAULT_SHOP_NOTIFICATION_SETTINGS;
  const shopNotifications: NotificationLogEntry[] = data.notifications || [];

  // Customer Add/Edit Modal State
  const [custModalOpen, setCustModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custAddress, setCustAddress] = useState('');
  const [custNotifEnabled, setCustNotifEnabled] = useState(true);
  const [custNotifConsent, setCustNotifConsent] = useState(false);
  const [custNotifChannel, setCustNotifChannel] = useState<NotificationChannel>('whatsapp');
  const [custNotifLang, setCustNotifLang] = useState<NotificationLanguage>('both');
  const [custError, setCustError] = useState<string | null>(null);
  const [custVoiceListening, setCustVoiceListening] = useState(false);
  const [custVoiceStatus, setCustVoiceStatus] = useState<string | null>(null);
  const custVoiceRecRef = useRef<{ abort?: () => void; stop?: () => void } | null>(null);

  // Transaction Modal State
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txCustomerId, setTxCustomerId] = useState('');
  const [txType, setTxType] = useState<ShopTransactionType>('udhaar');
  const [txAmount, setTxAmount] = useState('');
  const [txNote, setTxNote] = useState('');
  const [txLineItems, setTxLineItems] = useState<TransactionLineItem[]>([]);
  const [txError, setTxError] = useState<string | null>(null);

  // Product Modal State
  const [prodModalOpen, setProdModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [prodName, setProdName] = useState('');
  const [prodCategory, setProdCategory] = useState('Grains & Flour');
  const [prodUnit, setProdUnit] = useState('kg');
  const [prodBuyPrice, setProdBuyPrice] = useState('');
  const [prodSellPrice, setProdSellPrice] = useState('');
  const [prodStock, setProdStock] = useState('');
  const [prodThreshold, setProdThreshold] = useState('5');
  const [prodError, setProdError] = useState<string | null>(null);

  // Expense Form State
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] = useState<ShopExpense['category']>('Stock Purchase');
  const [expAmount, setExpAmount] = useState('');
  const [expNote, setExpNote] = useState('');
  const [expError, setExpError] = useState<string | null>(null);

  // Aggregate Shop Financials
  const summary = useMemo(() => {
    let totalUdhaarGiven = 0;
    let totalCashSales = 0;
    let totalPaymentsCollected = 0;

    for (const tx of data.transactions) {
      if (tx.type === 'udhaar') totalUdhaarGiven += tx.amount;
      else if (tx.type === 'cash_sale') totalCashSales += tx.amount;
      else if (tx.type === 'payment') totalPaymentsCollected += tx.amount;
    }

    const totalSales = totalUdhaarGiven + totalCashSales;
    const totalExpenses = data.expenses.reduce((s, e) => s + e.amount, 0);
    const totalPendingUdhaar = data.customers.reduce(
      (sum, c) => sum + getCustomerBalanceStats(c.id, data.transactions, c).balanceDue,
      0
    );
    const netProfit = totalSales - totalExpenses;
    const lowStockItems = data.products.filter((p) => p.stock <= p.lowStockThreshold);

    return {
      totalSales,
      totalUdhaarGiven,
      totalCashSales,
      totalPaymentsCollected,
      totalExpenses,
      totalPendingUdhaar,
      netProfit,
      lowStockItems,
    };
  }, [data]);

  // 7-day chart series computed from actual transactions & expenses
  const weeklyChartData = useMemo(() => {
    const days: { dateStr: string; label: string; sales: number; collections: number; expenses: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      const label = d.toLocaleDateString('en-IN', { weekday: 'short' });
      days.push({ dateStr, label, sales: 0, collections: 0, expenses: 0 });
    }

    for (const tx of data.transactions) {
      const dStr = tx.createdAt.split('T')[0];
      const slot = days.find((d) => d.dateStr === dStr);
      if (slot) {
        if (tx.type === 'udhaar' || tx.type === 'cash_sale') slot.sales += tx.amount;
        if (tx.type === 'payment' || tx.type === 'cash_sale') slot.collections += tx.amount;
      }
    }
    for (const exp of data.expenses) {
      const slot = days.find((d) => d.dateStr === exp.date);
      if (slot) slot.expenses += exp.amount;
    }

    return days.map((d) => ({
      label: d.label,
      primary: d.sales,
      secondary: d.collections,
      tertiary: d.expenses,
    }));
  }, [data.transactions, data.expenses]);

  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return data.customers;
    return data.customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.includes(q) ||
        c.id.toLowerCase().includes(q)
    );
  }, [data.customers, searchQuery]);

  const selectedCustomer =
    data.customers.find((c) => c.id === selectedCustomerId) || filteredCustomers[0] || null;

  const selectedCustomerTxs = useMemo(() => {
    if (!selectedCustomer) return [];
    return data.transactions
      .filter((t) => t.customerId === selectedCustomer.id)
      .filter((t) => (txFilter === 'all' ? true : t.type === txFilter))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [data.transactions, selectedCustomer, txFilter]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return data.products
      .filter((p) => (stockFilter === 'low' ? p.stock <= p.lowStockThreshold : true))
      .filter((p) =>
        !q ? true : p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q)
      );
  }, [data.products, searchQuery, stockFilter]);

  const customersWithBalance = useMemo(() => {
    return data.customers
      .map((c) => ({
        customer: c,
        stats: getCustomerBalanceStats(c.id, data.transactions, c),
      }))
      .filter((item) => item.stats.balanceDue > 0)
      .sort((a, b) => b.stats.balanceDue - a.stats.balanceDue);
  }, [data.customers, data.transactions]);

  const stopCustomerVoiceAutofill = () => {
    if (custVoiceRecRef.current) {
      try {
        if (custVoiceRecRef.current.abort) custVoiceRecRef.current.abort();
        else custVoiceRecRef.current.stop?.();
      } catch {
        // ignore
      }
      custVoiceRecRef.current = null;
    }
    setCustVoiceListening(false);
  };

  const startCustomerVoiceAutofill = () => {
    if (custVoiceListening) {
      stopCustomerVoiceAutofill();
      return;
    }
    if (!isSpeechRecognitionSupported()) {
      setCustError(
        language === 'hi'
          ? 'इस ब्राउज़र में लाइव माइक उपलब्ध नहीं है। कृपया नाम टाइप करें।'
          : 'Live speech recognition is not supported in this browser. Please type the details.'
      );
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
        abort?: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
        abort?: () => void;
      };
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) return;

    stopTts();
    setCustError(null);
    setCustVoiceStatus(null);

    try {
      const rec = new SpeechRec();
      rec.lang = language === 'hi' ? 'hi-IN' : 'en-IN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript?.trim() || '';
        setCustVoiceListening(false);
        custVoiceRecRef.current = null;
        if (!transcript) return;

        const details = extractCustomerFollowupDetails(transcript);
        const replyLang = resolveEffectiveReplyLanguage('auto', transcript, language);
        if (details.phone) setCustPhone(details.phone);
        if (details.address) setCustAddress(details.address);

        if (details.name && details.name.trim().length >= 2) {
          setCustName(details.name);
          const nextId = generateNextCustomerId(data.customers);
          const summaryMsg = buildCustomerSummaryReply({
            custName: details.name,
            phoneNum: details.phone || '',
            nextCustId: nextId,
            pendingItems: [],
            lang: replyLang,
            address: details.address,
          });
          setCustVoiceStatus(
            language === 'hi'
              ? `सुना गया: "${transcript}" — फ़ॉर्म अपने-आप भर गया है। सेव करने से पहले जांचें।`
              : `Heard: "${transcript}" — Form autofilled. Review & tap Save Customer.`
          );
          speakMultilingualReply(summaryMsg, replyLang);
        } else {
          const unclear = buildUnclearCustomerNameReply(replyLang);
          setCustError(unclear);
          speakMultilingualReply(unclear, replyLang);
        }
      };
      rec.onerror = () => {
        setCustVoiceListening(false);
        custVoiceRecRef.current = null;
        setCustError(
          language === 'hi'
            ? 'आवाज़ स्पष्ट नहीं मिली। कृपया दोबारा बोलें या नाम टाइप करें।'
            : 'Could not hear clearly. Please speak again or type the name.'
        );
      };
      rec.onend = () => {
        setCustVoiceListening(false);
        custVoiceRecRef.current = null;
      };
      custVoiceRecRef.current = rec;
      setCustVoiceListening(true);
      rec.start();
    } catch {
      setCustVoiceListening(false);
      custVoiceRecRef.current = null;
    }
  };

  // Handlers
  const openAddCustomer = () => {
    stopCustomerVoiceAutofill();
    setEditingCustomer(null);
    setCustName('');
    setCustPhone('');
    setCustAddress('');
    setCustNotifEnabled(true);
    setCustNotifConsent(false);
    setCustNotifChannel(shopNotifSettings.defaultChannel);
    setCustNotifLang(language);
    setCustError(null);
    setCustVoiceStatus(null);
    setCustModalOpen(true);
  };

  const openEditCustomer = (c: Customer) => {
    stopCustomerVoiceAutofill();
    const prefs = getCustomerNotificationPrefs(c, shopNotifSettings);
    setEditingCustomer(c);
    setCustName(c.name);
    setCustPhone(c.phone);
    setCustAddress(c.address || '');
    setCustNotifEnabled(prefs.enabled);
    setCustNotifConsent(prefs.consentGiven);
    setCustNotifChannel(prefs.channel);
    setCustNotifLang(prefs.language);
    setCustError(null);
    setCustVoiceStatus(null);
    setCustModalOpen(true);
  };

  const handleSaveCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = custName.trim();
    const cleanPhone = custPhone.replace(/\D/g, '');
    if (cleanName.length < 2) {
      setCustError(
        language === 'hi'
          ? 'ग्राहक का नाम कम से कम 2 अक्षर का होना चाहिए।'
          : 'Customer name must be at least 2 characters.'
      );
      return;
    }
    if (cleanPhone.length > 0 && !/^[6-9]\d{9}$/.test(cleanPhone)) {
      setCustError(
        language === 'hi'
          ? 'मोबाइल नंबर देने पर वह 6-9 से शुरू होने वाला 10 अंकों का होना चाहिए।'
          : 'If provided, mobile number must be 10 digits starting with 6-9.'
      );
      return;
    }

    const nextPrefs: CustomerNotificationPreferences = {
      enabled: custNotifEnabled,
      consentGiven: custNotifConsent,
      consentUpdatedAt: new Date().toISOString(),
      channel: custNotifChannel,
      language: custNotifLang,
    };

    if (editingCustomer) {
      const updated = data.customers.map((c) =>
        c.id === editingCustomer.id
          ? {
              ...c,
              name: cleanName,
              phone: cleanPhone,
              address: custAddress.trim(),
              notificationPrefs: nextPrefs,
            }
          : c
      );
      const updatedTxs = data.transactions.map((t) =>
        t.customerId === editingCustomer.id ? { ...t, customerName: cleanName } : t
      );
      onUpdateData({ ...data, customers: updated, transactions: updatedTxs });
      setCustModalOpen(false);
    } else {
      const newCust: Customer = {
        id: generateNextCustomerId(data.customers),
        name: cleanName,
        phone: cleanPhone,
        address: custAddress.trim() || undefined,
        createdAt: new Date().toISOString(),
        notificationPrefs: nextPrefs,
      };
      onUpdateData({ ...data, customers: [newCust, ...data.customers] });
      setSelectedCustomerId(newCust.id);
      setCustModalOpen(false);
    }
  };

  const openTransactionModal = (customerId: string, type: ShopTransactionType) => {
    setTxCustomerId(customerId || data.customers[0]?.id || '');
    setTxType(type);
    setTxAmount('');
    setTxNote('');
    setTxLineItems([]);
    setTxError(null);
    setTxModalOpen(true);
  };

  const handleTapProductInManualTx = (p: Product) => {
    setTxLineItems((prev) => {
      const existing = prev.find((li) => li.productId === p.id);
      if (existing) {
        const nextQty = existing.quantity + 1;
        return prev.map((li) =>
          li.productId === p.id
            ? {
                ...li,
                quantity: nextQty,
                unitPrice: p.sellingPrice,
                lineTotal: Math.round(p.sellingPrice * nextQty),
                deductQty: (li.deductQty ?? li.quantity) + 1,
              }
            : li
        );
      }
      return [
        ...prev,
        {
          id: `LI-${Date.now()}-${prev.length}`,
          productId: p.id,
          productName: p.name,
          quantity: 1,
          unit: p.unit,
          unitPrice: p.sellingPrice,
          lineTotal: p.sellingPrice,
          matchedInventoryName: p.name,
          deductQty: 1,
        },
      ];
    });
    setTxAmount((prev) => String((Number(prev) || 0) + p.sellingPrice));
    setTxNote((prev) => (prev.trim() ? `${prev.trim()}, 1 ${p.unit} ${p.name}` : `1 ${p.unit} ${p.name}`));
  };

  const handleSaveManualTransaction = (e: React.FormEvent) => {
    e.preventDefault();
    const cust = data.customers.find((c) => c.id === txCustomerId);
    if (!cust) {
      setTxError(language === 'hi' ? 'कृपया ग्राहक चुनें।' : 'Please select a customer.');
      return;
    }
    const amt = Number(txAmount);
    if (!amt || amt <= 0 || isNaN(amt)) {
      setTxError(
        language === 'hi'
          ? '₹0 से अधिक की सही रकम दर्ज करें।'
          : 'Enter a valid amount greater than ₹0.'
      );
      return;
    }

    const activeLineItems = txType !== 'payment' && txLineItems.length > 0 ? txLineItems : undefined;
    onSaveConfirmedTransaction({
      customerId: cust.id,
      customerName: cust.name,
      type: txType,
      amount: Math.round(amt),
      note:
        txNote.trim() ||
        (txType === 'udhaar'
          ? language === 'hi'
            ? 'उधार बिक्री'
            : 'Credit Sale (Udhaar)'
          : txType === 'payment'
            ? language === 'hi'
              ? 'पेमेंट प्राप्त'
              : 'Payment Received'
            : language === 'hi'
              ? 'नकद बिक्री'
              : 'Cash Sale'),
      lineItems: activeLineItems,
      source: 'manual',
    });
    setTxModalOpen(false);
  };

  const openAddProduct = () => {
    setEditingProduct(null);
    setProdName('');
    setProdCategory('Grains & Flour');
    setProdUnit('kg');
    setProdBuyPrice('');
    setProdSellPrice('');
    setProdStock('');
    setProdThreshold('5');
    setProdError(null);
    setProdModalOpen(true);
  };

  const openEditProduct = (p: Product) => {
    setEditingProduct(p);
    setProdName(p.name);
    setProdCategory(p.category);
    setProdUnit(p.unit);
    setProdBuyPrice(String(p.purchasePrice));
    setProdSellPrice(String(p.sellingPrice));
    setProdStock(String(p.stock));
    setProdThreshold(String(p.lowStockThreshold));
    setProdError(null);
    setProdModalOpen(true);
  };

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = prodName.trim();
    const buy = Number(prodBuyPrice);
    const sell = Number(prodSellPrice);
    const stk = Number(prodStock);
    const thresh = Number(prodThreshold);

    if (cleanName.length < 2) {
      setProdError(language === 'hi' ? 'सही प्रोडक्ट का नाम दर्ज करें।' : 'Enter a valid product name.');
      return;
    }
    if (isNaN(buy) || buy < 0 || isNaN(sell) || sell <= 0) {
      setProdError(
        language === 'hi'
          ? 'बिक्री मूल्य ₹0 से अधिक होना चाहिए।'
          : 'Selling price must be greater than ₹0.'
      );
      return;
    }
    if (isNaN(stk) || stk < 0) {
      setProdError(
        language === 'hi' ? 'स्टॉक मात्रा शून्य से कम नहीं हो सकती।' : 'Stock quantity cannot be negative.'
      );
      return;
    }

    if (editingProduct) {
      const updated = data.products.map((p) =>
        p.id === editingProduct.id
          ? {
              ...p,
              name: cleanName,
              category: prodCategory,
              unit: prodUnit.trim() || 'pcs',
              purchasePrice: buy,
              sellingPrice: sell,
              stock: stk,
              lowStockThreshold: isNaN(thresh) ? 5 : thresh,
              updatedAt: new Date().toISOString(),
            }
          : p
      );
      onUpdateData({ ...data, products: updated });
    } else {
      const newProd: Product = {
        id: `PRD-${Date.now()}`,
        name: cleanName,
        category: prodCategory,
        unit: prodUnit.trim() || 'pcs',
        purchasePrice: buy,
        sellingPrice: sell,
        stock: stk,
        lowStockThreshold: isNaN(thresh) ? 5 : thresh,
        updatedAt: new Date().toISOString(),
      };
      onUpdateData({ ...data, products: [newProd, ...data.products] });
    }
    setProdModalOpen(false);
  };

  const adjustProductStock = (productId: string, delta: number) => {
    const updated = data.products.map((p) =>
      p.id === productId
        ? { ...p, stock: Math.max(0, p.stock + delta), updatedAt: new Date().toISOString() }
        : p
    );
    onUpdateData({ ...data, products: updated });
  };

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(expAmount);
    if (!expTitle.trim()) {
      setExpError(language === 'hi' ? 'कृपया खर्च का नाम लिखें।' : 'Please enter an expense title.');
      return;
    }
    if (!amt || amt <= 0) {
      setExpError(
        language === 'hi' ? '₹0 से अधिक सही रकम दर्ज करें।' : 'Enter a valid amount greater than ₹0.'
      );
      return;
    }
    const newExp: ShopExpense = {
      id: `EXP-${Date.now()}`,
      title: expTitle.trim(),
      category: expCategory,
      amount: Math.round(amt),
      date: new Date().toISOString().split('T')[0],
      note: expNote.trim() || undefined,
    };
    onUpdateData({ ...data, expenses: [newExp, ...data.expenses] });
    setExpTitle('');
    setExpAmount('');
    setExpNote('');
    setExpError(null);
  };

  const buildReminderMessage = (c: Customer, due: number) =>
    language === 'hi'
      ? `नमस्ते ${c.name} जी, BoleSaathi Khata (${c.id}) के अनुसार आपका ₹${due} उधार बाकी है। कृपया सुविधा अनुसार भुगतान करें। धन्यवाद!`
      : `Namaste ${c.name}, gentle reminder from our shop (${c.id}): your pending Udhaar balance is ${formatINR(due)}. Please clear at your convenience. Thank you!`;

  const handleCopyReminder = async (c: Customer, due: number) => {
    const msg = buildReminderMessage(c, due);
    try {
      await navigator.clipboard.writeText(msg);
    } catch {
      // Fallback ignored if clipboard blocked
    }
    const updatedCustomers = data.customers.map((cust) =>
      cust.id === c.id ? { ...cust, lastRemindedAt: new Date().toISOString() } : cust
    );
    onUpdateData({ ...data, customers: updatedCustomers });
    setCopiedId(c.id);
    setTimeout(() => setCopiedId(null), 2500);
  };

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            {language === 'hi' ? 'दुकानदार व्यापार खाता' : 'Shopkeeper Khata & Store'}
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            {language === 'hi'
              ? 'बोलकर या बटन से उधार, पेमेंट, स्टॉक और मुनाफा मैनेज करें'
              : 'Manage customers, Udhaar credit ledger, stock alerts & profit by voice or tap'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenVoiceAssistant({ autoStartMic: true })}
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold transition-colors whitespace-nowrap"
          >
            <Mic className="w-4 h-4" />
            <span>बोलकर बताएं</span>
          </button>
          {onOpenLiveTranslator && (
            <button
              type="button"
              onClick={onOpenLiveTranslator}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[44px] rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-800 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap"
            >
              <Languages className="w-4 h-4 text-blue-600" />
              <span>{language === 'hi' ? 'लाइव अनुवादक' : 'Live Translator'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={openAddCustomer}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[42px] rounded-lg bg-white border border-slate-200 hover:border-slate-300 text-slate-800 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4 text-blue-600" />
            <span>{language === 'hi' ? 'नया ग्राहक' : 'Add Customer'}</span>
          </button>
          <button
            type="button"
            onClick={() => openTransactionModal(selectedCustomer?.id || '', 'udhaar')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[42px] rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{language === 'hi' ? 'उधार / पेमेंट लिखें' : 'New Entry'}</span>
          </button>
        </div>
      </div>

      {/* Desktop Sub-Nav Segmented Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl overflow-x-auto">
        {[
          { id: 'overview', en: 'Overview & Reports', hi: 'सारांश और रिपोर्ट' },
          { id: 'customers', en: `Customers (${data.customers.length})`, hi: `ग्राहक (${data.customers.length})` },
          { id: 'inventory', en: `Inventory (${summary.lowStockItems.length} Low)`, hi: `स्टॉक (${summary.lowStockItems.length} कम)` },
          { id: 'expenses', en: 'Expenses & Profit', hi: 'खर्च और मुनाफा' },
          { id: 'reminders', en: `Reminders (${customersWithBalance.length})`, hi: `रिमाइंडर (${customersWithBalance.length})` },
          { id: 'notifications', en: `Alerts (${shopNotifications.length})`, hi: `सूचनाएं (${shopNotifications.length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => onTabChange(tab.id)}
            className={`px-3.5 py-2 min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === tab.id
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {language === 'hi' ? tab.hi : tab.en}
          </button>
        ))}
      </div>

      {/* ==================== TAB 1: OVERVIEW ==================== */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Voice-First Shopkeeper Command Center */}
          <div className="bg-blue-600 text-white rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
              <div className="max-w-2xl">
                <div className="text-xs font-semibold text-blue-100">
                  {language === 'hi'
                    ? 'वॉइस-फर्स्ट AI दुकान मैनेजर · बिना टाइप किए काम करें'
                    : 'Voice-First Shopkeeper Assistant · Hindi & Hinglish (Zero Typing)'}
                </div>
                <h2 className="font-display text-xl sm:text-2xl font-bold mt-1">
                  {language === 'hi'
                    ? 'बोलें: "रमेश को 2 किलो चीनी और 1 किलो दाल, 250 रुपये का उधार दिया"'
                    : 'Say: "Ramesh ko 2 kilo chini aur 1 kilo daal, 250 rupaye ka udhaar diya."'}
                </h2>
                <p className="text-sm text-blue-100 mt-1.5">
                  {language === 'hi'
                    ? 'बोलकर नया ग्राहक जोड़ें, सामान व उधार/जमा दर्ज करें, स्टॉक घटाएं और हिसाब पूछें।'
                    : 'Create customers, log multi-item Udhaar & payments, update inventory stock, and ask Khata questions — all by voice.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenVoiceAssistant({ autoStartMic: true })}
                className="inline-flex items-center justify-center gap-3 px-7 py-4 min-h-[58px] rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-base sm:text-lg shadow-md transition-colors whitespace-nowrap shrink-0"
              >
                <Mic className="w-6 h-6" />
                <span>बोलकर बताएं</span>
              </button>
            </div>

            {/* 1-Tap Voice Actions (No Typing Required) */}
            <div className="pt-3 border-t border-blue-500/60 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenVoiceAssistant({ autoStartMic: true })}
                className="px-3 py-2 min-h-[40px] rounded-lg bg-blue-700/80 hover:bg-blue-800 text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                {language === 'hi' ? 'बोलकर नया ग्राहक जोड़ें' : '+ New Customer (Voice)'}
              </button>
              <button
                type="button"
                onClick={() => onOpenVoiceAssistant({ autoStartMic: true })}
                className="px-3 py-2 min-h-[40px] rounded-lg bg-blue-700/80 hover:bg-blue-800 text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                {language === 'hi' ? 'सामान + उधार बोलें' : 'Items + Udhaar (Voice)'}
              </button>
              <button
                type="button"
                onClick={() => onOpenVoiceAssistant({ autoStartMic: true })}
                className="px-3 py-2 min-h-[40px] rounded-lg bg-blue-700/80 hover:bg-blue-800 text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                {language === 'hi' ? 'पेमेंट जमा बोलें' : 'Record Payment (Voice)'}
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenVoiceAssistant({ initialCommand: 'Aaj kitna udhaar diya?' })
                }
                className="px-3 py-2 min-h-[40px] rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                {language === 'hi' ? 'आज कितना उधार दिया?' : "Today's Udhaar?"}
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenVoiceAssistant({
                    initialCommand: 'Kis customer ka sabse zyada udhaar hai?',
                  })
                }
                className="px-3 py-2 min-h-[40px] rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                {language === 'hi' ? 'सबसे ज्यादा उधार?' : 'Highest Udhaar?'}
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenVoiceAssistant({ initialCommand: 'Low stock dikhao' })
                }
                className="px-3 py-2 min-h-[40px] rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                {language === 'hi' ? 'स्टॉक स्थिति सुनें' : 'Check Stock'}
              </button>
              {onOpenLiveTranslator && (
                <button
                  type="button"
                  onClick={onOpenLiveTranslator}
                  className="px-3 py-2 min-h-[40px] rounded-lg bg-white text-blue-800 hover:bg-blue-50 text-xs font-bold transition-colors whitespace-nowrap inline-flex items-center gap-1.5"
                >
                  <Languages className="w-3.5 h-3.5" />
                  <span>{language === 'hi' ? 'दो-तरफ़ा लाइव अनुवादक' : 'Two-Way Live Translator'}</span>
                </button>
              )}
            </div>
          </div>

          {/* 4 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs font-medium text-slate-500">
                {language === 'hi' ? 'कुल उधार बाकी' : 'Pending Udhaar Due'}
              </div>
              <div className="mt-2 text-2xl font-bold text-amber-700 font-mono-num">
                {formatINR(summary.totalPendingUdhaar)}
              </div>
              <div className="mt-2 text-xs text-slate-500">
                {language === 'hi'
                  ? `${customersWithBalance.length} ग्राहकों पर बकाया`
                  : `${customersWithBalance.length} customers with due balance`}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs font-medium text-slate-500">
                {language === 'hi' ? 'कुल बिक्री (नकद + उधार)' : 'Total Sales Volume'}
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-900 font-mono-num">
                {formatINR(summary.totalSales)}
              </div>
              <div className="mt-2 text-xs text-slate-500">
                {language === 'hi'
                  ? `नकद: ${formatINR(summary.totalCashSales)} · उधार: ${formatINR(summary.totalUdhaarGiven)}`
                  : `Cash: ${formatINR(summary.totalCashSales)} · Credit: ${formatINR(summary.totalUdhaarGiven)}`}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs font-medium text-slate-500">
                {language === 'hi' ? 'उधार वसूली (जमा)' : 'Udhaar Collected'}
              </div>
              <div className="mt-2 text-2xl font-bold text-emerald-700 font-mono-num">
                {formatINR(summary.totalPaymentsCollected)}
              </div>
              <div className="mt-2 text-xs text-slate-500">
                {language === 'hi' ? 'उधार के विरुद्ध प्राप्त राशि' : 'Cashflow received against credit'}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs font-medium text-slate-500">
                {language === 'hi' ? 'शुद्ध लाभ (बिक्री - खर्च)' : 'Net Shop Profit'}
              </div>
              <div
                className={`mt-2 text-2xl font-bold font-mono-num ${
                  summary.netProfit >= 0 ? 'text-blue-700' : 'text-red-600'
                }`}
              >
                {formatINR(summary.netProfit)}
              </div>
              <div className="mt-2 text-xs text-slate-500">
                {language === 'hi'
                  ? `कुल खर्च: ${formatINR(summary.totalExpenses)}`
                  : `Expenses: ${formatINR(summary.totalExpenses)}`}
              </div>
            </div>
          </div>

          {/* Low Stock Alert Banner */}
          {summary.lowStockItems.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-bold text-amber-950">
                    {language === 'hi'
                      ? `कम स्टॉक चेतावनी: ${summary.lowStockItems.length} सामान फिर से भरने की जरूरत है`
                      : `Low-Stock Alert: ${summary.lowStockItems.length} products need restocking`}
                  </div>
                  <div className="text-xs text-amber-800 mt-0.5">
                    {summary.lowStockItems
                      .map((p) =>
                        language === 'hi'
                          ? `${p.name} (${p.stock} ${p.unit} बचा)`
                          : `${p.name} (${p.stock} ${p.unit} left)`
                      )
                      .join(' · ')}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setStockFilter('low');
                  onTabChange('inventory');
                }}
                className="px-3.5 py-2 text-xs font-semibold bg-white border border-amber-300 text-amber-900 rounded-lg hover:bg-amber-100 whitespace-nowrap shrink-0"
              >
                {language === 'hi' ? 'स्टॉक भरें' : 'Restock Inventory'}
              </button>
            </div>
          )}

          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="font-display font-bold text-base text-slate-900">
                    {language === 'hi'
                      ? '7-दिन की बिक्री, वसूली और खर्च'
                      : '7-Day Sales, Collections & Expenses'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {language === 'hi'
                      ? 'बोलकर और मैन्युअल एंट्री का लाइव हिसाब'
                      : 'Live activity recorded from manual & voice entries'}
                  </p>
                </div>
              </div>
              <GroupedBarChart
                data={weeklyChartData}
                primaryLabel={language === 'hi' ? 'बिक्री' : 'Sales'}
                secondaryLabel={language === 'hi' ? 'वसूली' : 'Collections'}
                tertiaryLabel={language === 'hi' ? 'खर्च' : 'Expenses'}
                height={210}
              />
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
              <div>
                <h3 className="font-display font-bold text-base text-slate-900 mb-1">
                  {language === 'hi' ? 'बिक्री और उधार का बंटवारा' : 'Revenue & Credit Split'}
                </h3>
                <p className="text-xs text-slate-500 mb-5">
                  {language === 'hi'
                    ? 'नकद बिक्री बनाम उधार बनाम दुकान खर्च'
                    : 'Cash Sales vs Credit Given vs Expenses'}
                </p>
              </div>
              <DonutBreakdownChart
                centerLabel={language === 'hi' ? 'कुल बिक्री' : 'Total Sales'}
                centerValue={formatINR(summary.totalSales)}
                segments={[
                  {
                    label: language === 'hi' ? 'उधार बिक्री' : 'Credit (Udhaar)',
                    value: summary.totalUdhaarGiven,
                    color: '#2563eb',
                  },
                  {
                    label: language === 'hi' ? 'नकद बिक्री' : 'Cash Sales',
                    value: summary.totalCashSales,
                    color: '#10b981',
                  },
                  {
                    label: language === 'hi' ? 'दुकान खर्च' : 'Shop Expenses',
                    value: summary.totalExpenses,
                    color: '#f59e0b',
                  },
                ]}
              />
            </div>
          </div>

          {/* Recent Transactions Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-900">
                {language === 'hi' ? 'हाल के दुकान लेन-देन' : 'Recent Shop Transactions'}
              </h3>
              <button
                type="button"
                onClick={() => onTabChange('customers')}
                className="text-xs font-semibold text-blue-700 hover:text-blue-800"
              >
                {language === 'hi' ? 'सभी ग्राहक देखें →' : 'View All Customers →'}
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {data.transactions.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  {language === 'hi'
                    ? 'अभी कोई लेन-देन दर्ज नहीं है। नया ग्राहक जोड़ें या बोलकर उधार/बिक्री दर्ज करें।'
                    : 'No transactions recorded yet. Add a customer or use Voice Assistant to record your first entry.'}
                </div>
              ) : (
                data.transactions.slice(0, 6).map((tx) => (
                  <div
                    key={tx.id}
                    className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                          tx.type === 'udhaar'
                            ? 'bg-amber-50 text-amber-700'
                            : tx.type === 'payment'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-blue-50 text-blue-700'
                        }`}
                      >
                        {tx.type === 'payment' ? (
                          <ArrowDownLeft className="w-4 h-4" />
                        ) : (
                          <ArrowUpRight className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 truncate">
                          {tx.customerName}
                        </div>
                        <div className="text-xs text-slate-500 truncate">
                          {tx.type === 'udhaar'
                            ? language === 'hi'
                              ? 'उधार'
                              : 'Udhaar'
                            : tx.type === 'payment'
                              ? language === 'hi'
                                ? 'पेमेंट जमा'
                                : 'Payment'
                              : language === 'hi'
                                ? 'नकद बिक्री'
                                : 'Cash Sale'}{' '}
                          · {tx.note}
                          {tx.lineItems && tx.lineItems.length > 0
                            ? language === 'hi'
                              ? ` (${tx.lineItems.length} आइटम)`
                              : ` (${tx.lineItems.length} item${tx.lineItems.length > 1 ? 's' : ''})`
                            : ''}
                          {tx.paymentScope === 'specific_bill'
                            ? language === 'hi'
                              ? ' · खास बिल के विरुद्ध'
                              : ' · Against specific bill'
                            : ''}{' '}
                          ·{' '}
                          {tx.source === 'voice'
                            ? language === 'hi'
                              ? 'वॉइस एंट्री'
                              : 'Voice Entry'
                            : language === 'hi'
                              ? 'मैन्युअल'
                              : 'Manual'}
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div
                        className={`text-sm font-bold font-mono-num ${
                          tx.type === 'udhaar'
                            ? 'text-amber-700'
                            : tx.type === 'payment'
                              ? 'text-emerald-700'
                              : 'text-slate-900'
                        }`}
                      >
                        {tx.type === 'payment' ? '+' : ''}
                        {formatINR(tx.amount)}
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono-num">
                        {new Date(tx.createdAt).toLocaleDateString(language === 'hi' ? 'hi-IN' : 'en-IN', {
                          day: '2-digit',
                          month: 'short',
                        })}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: CUSTOMERS & KHATA LEDGER ==================== */}
      {activeTab === 'customers' && (
        <div className="space-y-5">
          <SmartOutstandingFilterPanel
            customers={data.customers}
            transactions={data.transactions}
            language={language}
            onSelectCustomer={(cid) => setSelectedCustomerId(cid)}
            onLaunchVoiceQuery={(cmd) =>
              onOpenVoiceAssistant({ initialCommand: cmd, autoStartMic: !cmd })
            }
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Customer List Column */}
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display font-bold text-base text-slate-900">
                  {language === 'hi'
                    ? `ग्राहक (${filteredCustomers.length})`
                    : `Customers (${filteredCustomers.length})`}
                </h2>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenVoiceAssistant({ autoStartMic: true })}
                    className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <Mic className="w-3.5 h-3.5" />
                    <span>{language === 'hi' ? 'बोलकर जोड़ें' : 'Voice Add'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={openAddCustomer}
                    className="text-xs font-semibold text-blue-700 hover:text-blue-800 inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{language === 'hi' ? 'नया जोड़ें' : 'Add New'}</span>
                  </button>
                </div>
              </div>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    language === 'hi'
                      ? 'नाम, मोबाइल या BS-CUST ID खोजें...'
                      : 'Search name, phone or BS-CUST ID...'
                  }
                  className="w-full min-h-[42px] pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
              {filteredCustomers.length === 0 ? (
                <div className="p-6 text-center text-sm text-slate-500">
                  {data.customers.length === 0
                    ? language === 'hi'
                      ? 'अभी कोई ग्राहक नहीं जोड़ा गया है। पहला ग्राहक जोड़ने के लिए + नया जोड़ें दबाएं।'
                      : 'No customers added yet. Tap + Add New or Voice Add to create your first customer.'
                    : language === 'hi'
                      ? `"${searchQuery}" से कोई ग्राहक नहीं मिला।`
                      : `No customers match "${searchQuery}".`}
                </div>
              ) : (
                filteredCustomers.map((c) => {
                  const stats = getCustomerBalanceStats(c.id, data.transactions, c);
                  const active = selectedCustomer?.id === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedCustomerId(c.id)}
                      className={`w-full px-4 py-3.5 text-left flex items-center justify-between gap-3 transition-colors ${
                        active ? 'bg-blue-50/80' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm text-slate-900 truncate">
                            {c.name}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 font-mono-num mt-0.5">
                          {c.id} · {c.phone || (language === 'hi' ? 'मोबाइल नहीं' : 'No mobile')}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <div className="text-right">
                          <div
                            className={`text-sm font-bold font-mono-num ${
                              stats.balanceDue > 0 ? 'text-amber-700' : 'text-emerald-700'
                            }`}
                          >
                            {formatINR(stats.balanceDue)}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {stats.balanceDue > 0
                              ? language === 'hi'
                                ? 'बकाया'
                                : 'Due'
                              : language === 'hi'
                                ? 'चुकता'
                                : 'Settled'}
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-400" />
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Customer Detail & Transaction History Column */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
            {selectedCustomer ? (
              (() => {
                const stats = getCustomerBalanceStats(
                  selectedCustomer.id,
                  data.transactions,
                  selectedCustomer
                );
                return (
                  <div>
                    <div className="p-5 border-b border-slate-200">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                          <div className="text-xs font-mono-num text-blue-700 font-semibold">
                            {selectedCustomer.id}
                            {selectedCustomer.phone
                              ? ` · +91 ${selectedCustomer.phone}`
                              : language === 'hi'
                                ? ' · मोबाइल नहीं'
                                : ' · No mobile'}
                          </div>
                          <h2 className="font-display text-xl font-bold text-slate-900 mt-0.5">
                            {selectedCustomer.name}
                          </h2>
                          {selectedCustomer.address && (
                            <p className="text-xs text-slate-500 mt-0.5">{selectedCustomer.address}</p>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              onOpenVoiceAssistant({
                                initialCommand: `${selectedCustomer.name} ka hisab batao`,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-2 min-h-[38px] text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg whitespace-nowrap"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                            <span>{language === 'hi' ? 'हिसाब सुनें' : 'Ask Account'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onOpenVoiceAssistant({
                                initialCommand: `${selectedCustomer.name} ne pichli baar kya kharida tha?`,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-2 min-h-[38px] text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg whitespace-nowrap"
                          >
                            <Mic className="w-3.5 h-3.5" />
                            <span>{language === 'hi' ? 'पिछली खरीद' : 'Last Purchase'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditCustomer(selectedCustomer)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>{language === 'hi' ? 'बदलें' : 'Edit'}</span>
                          </button>
                          {(() => {
                            const cPrefs = getCustomerNotificationPrefs(
                              selectedCustomer,
                              shopNotifSettings
                            );
                            return (
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateCustomerNotificationPrefs(selectedCustomer.id, {
                                    ...cPrefs,
                                    enabled: !cPrefs.enabled,
                                  })
                                }
                                className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-semibold rounded-lg whitespace-nowrap ${
                                  cPrefs.enabled
                                    ? 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                }`}
                              >
                                <MessageSquare className="w-3.5 h-3.5" />
                                <span>
                                  {cPrefs.enabled
                                    ? cPrefs.consentGiven
                                      ? language === 'hi'
                                        ? `सूचना चालू (${cPrefs.channel})`
                                        : `Alerts On (${cPrefs.channel})`
                                      : language === 'hi'
                                        ? 'सूचना चालू (सहमति बाकी)'
                                        : 'Alerts On (Needs Consent)'
                                    : language === 'hi'
                                      ? 'सूचना बंद'
                                      : 'Alerts Off'}
                                </span>
                              </button>
                            );
                          })()}
                        </div>
                      </div>

                      {/* Balance Strip */}
                      <div className="grid grid-cols-3 gap-3 mt-5 pt-4 border-t border-slate-100">
                        <div>
                          <div className="text-xs text-slate-500">
                            {language === 'hi' ? 'कुल उधार' : 'Total Udhaar'}
                          </div>
                          <div className="text-base font-bold text-slate-900 font-mono-num mt-0.5">
                            {formatINR(stats.totalUdhaar)}
                          </div>
                        </div>
                        <div>
                          <div className="text-xs text-slate-500">
                            {language === 'hi' ? 'कुल जमा' : 'Total Paid'}
                          </div>
                          <div className="text-base font-bold text-emerald-700 font-mono-num mt-0.5">
                            {formatINR(stats.totalPaid)}
                          </div>
                        </div>
                        <div>
                          <div className="text-xs text-slate-500">
                            {language === 'hi' ? 'कुल बकाया' : 'Remaining Due'}
                          </div>
                          <div
                            className={`text-base font-bold font-mono-num mt-0.5 ${
                              stats.balanceDue > 0 ? 'text-amber-700' : 'text-emerald-700'
                            }`}
                          >
                            {formatINR(stats.balanceDue)}
                          </div>
                        </div>
                      </div>

                      {/* Quick Action Buttons */}
                      <div className="mt-4 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openTransactionModal(selectedCustomer.id, 'udhaar')}
                          className="flex-1 min-w-[130px] min-h-[42px] px-3 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5"
                        >
                          <Plus className="w-4 h-4" />
                          <span>{language === 'hi' ? 'उधार लिखें' : 'Add Udhaar'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openTransactionModal(selectedCustomer.id, 'payment')}
                          className="flex-1 min-w-[130px] min-h-[42px] px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5"
                        >
                          <IndianRupee className="w-4 h-4" />
                          <span>{language === 'hi' ? 'पेमेंट जमा' : 'Receive Payment'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openTransactionModal(selectedCustomer.id, 'cash_sale')}
                          className="flex-1 min-w-[130px] min-h-[42px] px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5"
                        >
                          <Receipt className="w-4 h-4" />
                          <span>{language === 'hi' ? 'नकद बिक्री' : 'Cash Sale'}</span>
                        </button>
                      </div>
                    </div>

                    {/* Transaction History Filters */}
                    <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-slate-700">
                        {language === 'hi'
                          ? `लेन-देन इतिहास (${selectedCustomerTxs.length})`
                          : `Transaction History (${selectedCustomerTxs.length})`}
                      </span>
                      <div className="flex items-center gap-1">
                        {(['all', 'udhaar', 'payment', 'cash_sale'] as const).map((f) => (
                          <button
                            key={f}
                            type="button"
                            onClick={() => setTxFilter(f)}
                            className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                              txFilter === f
                                ? 'bg-slate-900 text-white'
                                : 'text-slate-600 hover:bg-slate-200'
                            }`}
                          >
                            {f === 'all'
                              ? language === 'hi'
                                ? 'सभी'
                                : 'All'
                              : f === 'udhaar'
                                ? language === 'hi'
                                  ? 'उधार'
                                  : 'Udhaar'
                                : f === 'payment'
                                  ? language === 'hi'
                                    ? 'जमा'
                                    : 'Paid'
                                  : language === 'hi'
                                    ? 'नकद'
                                    : 'Cash'}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Ledger Rows */}
                    <div className="divide-y divide-slate-100 max-h-[360px] overflow-y-auto">
                      {selectedCustomerTxs.length === 0 ? (
                        <div className="p-8 text-center text-sm text-slate-500">
                          {language === 'hi'
                            ? 'इस फ़िल्टर के लिए कोई लेन-देन नहीं मिला।'
                            : 'No transactions recorded for this filter.'}
                        </div>
                      ) : (
                        selectedCustomerTxs.map((tx) => (
                          <div
                            key={tx.id}
                            className="px-5 py-3.5 flex items-center justify-between gap-4"
                          >
                            <div className="min-w-0">
                              <div className="text-sm font-medium text-slate-900">{tx.note}</div>
                              {tx.lineItems && tx.lineItems.length > 0 && (
                                <div className="text-xs text-slate-600 mt-1 space-y-0.5">
                                  {tx.lineItems.map((li) => (
                                    <div key={li.id}>
                                      • {li.quantity} {li.unit} {li.productName}
                                      {li.matchedInventoryName
                                        ? language === 'hi'
                                          ? ` — स्टॉक लिंक: ${li.matchedInventoryName}`
                                          : ` — Stock linked: ${li.matchedInventoryName}`
                                        : ''}
                                    </div>
                                  ))}
                                </div>
                              )}
                              <div className="text-xs text-slate-500 mt-0.5">
                                {tx.type === 'udhaar'
                                  ? language === 'hi'
                                    ? 'उधार बिक्री'
                                    : 'Credit (Udhaar)'
                                  : tx.type === 'payment'
                                    ? tx.paymentScope === 'specific_bill'
                                      ? language === 'hi'
                                        ? 'पेमेंट (खास बिल)'
                                        : 'Payment (Specific Bill)'
                                      : language === 'hi'
                                        ? 'पेमेंट प्राप्त'
                                        : 'Payment Received'
                                    : language === 'hi'
                                      ? 'नकद बिक्री'
                                      : 'Cash Sale'}{' '}
                                ·{' '}
                                {tx.source === 'voice'
                                  ? language === 'hi'
                                    ? 'वॉइस से दर्ज'
                                    : 'Recorded via Voice'
                                  : language === 'hi'
                                    ? 'मैन्युअल'
                                    : 'Manual'}{' '}
                                ·{' '}
                                {new Date(tx.createdAt).toLocaleString(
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
                            <div className="flex items-center gap-2.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => onOpenNotificationModalForTx(tx)}
                                title={
                                  language === 'hi'
                                    ? 'ग्राहक को रसीद / सूचना भेजें'
                                    : 'Send or Share Customer Receipt / Notification'
                                }
                                className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                              >
                                <Bell className="w-3 h-3" />
                                <span>{language === 'hi' ? 'सूचना' : 'Alert'}</span>
                              </button>
                              <div
                                className={`text-sm font-bold font-mono-num ${
                                  tx.type === 'udhaar'
                                    ? 'text-amber-700'
                                    : tx.type === 'payment'
                                      ? 'text-emerald-700'
                                      : 'text-blue-700'
                                }`}
                              >
                                {tx.type === 'payment' ? '-' : '+'}
                                {formatINR(tx.amount)}
                              </div>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                );
              })()
            ) : (
              <div className="p-8 text-center text-sm text-slate-500">
                {language === 'hi'
                  ? 'खाता देखने के लिए कोई ग्राहक चुनें या नया ग्राहक जोड़ें।'
                  : 'Select a customer or add a new customer to view their Khata ledger.'}
              </div>
            )}
          </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 3: INVENTORY & LOW STOCK ==================== */}
      {activeTab === 'inventory' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative flex-1 sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    language === 'hi'
                      ? 'सामान या श्रेणी खोजें...'
                      : 'Search products or category...'
                  }
                  className="w-full min-h-[40px] pl-9 pr-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setStockFilter('all')}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold ${
                    stockFilter === 'all' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {language === 'hi'
                    ? `सभी (${data.products.length})`
                    : `All (${data.products.length})`}
                </button>
                <button
                  type="button"
                  onClick={() => setStockFilter('low')}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold ${
                    stockFilter === 'low' ? 'bg-white text-amber-800 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {language === 'hi'
                    ? `कम स्टॉक (${summary.lowStockItems.length})`
                    : `Low Stock (${summary.lowStockItems.length})`}
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={openAddProduct}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[42px] rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold whitespace-nowrap"
            >
              <Package className="w-4 h-4" />
              <span>{language === 'hi' ? 'नया सामान जोड़ें' : 'Add Product'}</span>
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[680px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">{language === 'hi' ? 'सामान का नाम' : 'Product Name'}</th>
                  <th className="py-3 px-4">{language === 'hi' ? 'श्रेणी' : 'Category'}</th>
                  <th className="py-3 px-4 text-right">{language === 'hi' ? 'खरीद मूल्य' : 'Buy Price'}</th>
                  <th className="py-3 px-4 text-right">{language === 'hi' ? 'बिक्री मूल्य' : 'Sell Price'}</th>
                  <th className="py-3 px-4 text-center">{language === 'hi' ? 'मौजूदा स्टॉक' : 'Current Stock'}</th>
                  <th className="py-3 px-4 text-right">{language === 'hi' ? 'बदलाव' : 'Quick Adjust'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredProducts.map((p) => {
                  const isLow = p.stock <= p.lowStockThreshold;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900">{p.name}</div>
                        {isLow && (
                          <div className="text-xs text-amber-700 font-medium mt-0.5">
                            {language === 'hi'
                              ? `कम स्टॉक चेतावनी (न्यूनतम ${p.lowStockThreshold} ${p.unit})`
                              : `Low stock alert (min ${p.lowStockThreshold} ${p.unit})`}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600">{p.category}</td>
                      <td className="py-3.5 px-4 text-right font-mono-num text-slate-600">
                        {formatINR(p.purchasePrice)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-num font-semibold text-slate-900">
                        {formatINR(p.sellingPrice)}
                      </td>
                      <td className="py-3.5 px-4 text-center font-mono-num">
                        <span
                          className={`font-bold ${isLow ? 'text-red-600' : 'text-emerald-700'}`}
                        >
                          {p.stock} {p.unit}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => adjustProductStock(p.id, -1)}
                            className="w-8 h-8 rounded-lg border border-slate-200 flex items-center justify-center hover:bg-slate-100"
                            aria-label={`Decrease stock for ${p.name}`}
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => adjustProductStock(p.id, 1)}
                            className="w-8 h-8 rounded-lg border border-slate-200 flex items-center justify-center hover:bg-slate-100"
                            aria-label={`Increase stock for ${p.name}`}
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditProduct(p)}
                            className="px-2.5 h-8 rounded-lg text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100"
                          >
                            {language === 'hi' ? 'बदलें' : 'Edit'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==================== TAB 4: EXPENSES & PROFIT ==================== */}
      {activeTab === 'expenses' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form
            onSubmit={handleAddExpense}
            className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4"
          >
            <h2 className="font-display font-bold text-base text-slate-900">
              {language === 'hi' ? 'दुकान खर्च दर्ज करें' : 'Record Shop Expense'}
            </h2>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {language === 'hi' ? 'खर्च का नाम *' : 'Title *'}
              </label>
              <input
                type="text"
                value={expTitle}
                onChange={(e) => setExpTitle(e.target.value)}
                placeholder={
                  language === 'hi' ? 'जैसे: थोक माल / बिजली बिल' : 'e.g. Wholesale Stock / Electricity'
                }
                className="w-full min-h-[42px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  {language === 'hi' ? 'श्रेणी' : 'Category'}
                </label>
                <select
                  value={expCategory}
                  onChange={(e) => setExpCategory(e.target.value as ShopExpense['category'])}
                  className="w-full min-h-[42px] px-2.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
                >
                  <option value="Stock Purchase">{language === 'hi' ? 'माल खरीद' : 'Stock Purchase'}</option>
                  <option value="Rent">{language === 'hi' ? 'किराया' : 'Rent'}</option>
                  <option value="Electricity">{language === 'hi' ? 'बिजली' : 'Electricity'}</option>
                  <option value="Staff">{language === 'hi' ? 'स्टाफ' : 'Staff'}</option>
                  <option value="Transport">{language === 'hi' ? 'भाड़ा / ट्रांसपोर्ट' : 'Transport'}</option>
                  <option value="Other">{language === 'hi' ? 'अन्य' : 'Other'}</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  {language === 'hi' ? 'राशि (₹) *' : 'Amount (₹) *'}
                </label>
                <input
                  type="number"
                  min={1}
                  value={expAmount}
                  onChange={(e) => setExpAmount(e.target.value)}
                  placeholder="500"
                  className="w-full min-h-[42px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg font-mono-num"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {language === 'hi' ? 'नोट (वैकल्पिक)' : 'Note'}
              </label>
              <input
                type="text"
                value={expNote}
                onChange={(e) => setExpNote(e.target.value)}
                placeholder={language === 'hi' ? 'वैकल्पिक विवरण...' : 'Optional note...'}
                className="w-full min-h-[42px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
              />
            </div>
            {expError && <p className="text-xs font-medium text-red-600">{expError}</p>}
            <button
              type="submit"
              className="w-full min-h-[44px] py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
            >
              {language === 'hi' ? 'खर्च सेव करें' : 'Save Expense'}
            </button>
          </form>

          <div className="lg:col-span-8 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-xs text-slate-500">
                  {language === 'hi' ? 'कुल बिक्री' : 'Total Sales'}
                </div>
                <div className="text-xl font-bold text-slate-900 font-mono-num mt-1">
                  {formatINR(summary.totalSales)}
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-xs text-slate-500">
                  {language === 'hi' ? 'कुल खर्च' : 'Total Expenses'}
                </div>
                <div className="text-xl font-bold text-amber-700 font-mono-num mt-1">
                  {formatINR(summary.totalExpenses)}
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-xs text-slate-500">
                  {language === 'hi' ? 'शुद्ध लाभ' : 'Net Profit'}
                </div>
                <div className="text-xl font-bold text-emerald-700 font-mono-num mt-1">
                  {formatINR(summary.netProfit)}
                </div>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 font-display font-bold text-sm text-slate-900">
                {language === 'hi'
                  ? `खर्च खाता (${data.expenses.length})`
                  : `Expense Ledger (${data.expenses.length})`}
              </div>
              <div className="divide-y divide-slate-100">
                {data.expenses.map((exp) => (
                  <div key={exp.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{exp.title}</div>
                      <div className="text-xs text-slate-500">
                        {exp.category} · {exp.date}
                        {exp.note ? ` · ${exp.note}` : ''}
                      </div>
                    </div>
                    <div className="text-sm font-bold text-amber-700 font-mono-num">
                      -{formatINR(exp.amount)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 5: PAYMENT REMINDERS ==================== */}
      {activeTab === 'reminders' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-base text-slate-900">
                {language === 'hi' ? 'उधार पेमेंट रिमाइंडर' : 'Udhaar Payment Reminders'}
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                {language === 'hi'
                  ? 'ग्राहकों को भेजने के लिए रिमाइंडर कॉपी करें या सीधे पेमेंट दर्ज करें।'
                  : 'Copy polite Hindi/English payment reminders or record payments directly.'}
              </p>
            </div>
            <div className="text-sm font-bold font-mono-num text-amber-700">
              {language === 'hi'
                ? `कुल वसूली बाकी: ${formatINR(summary.totalPendingUdhaar)}`
                : `Total Receivable: ${formatINR(summary.totalPendingUdhaar)}`}
            </div>
          </div>

          {customersWithBalance.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-600">
              {language === 'hi'
                ? 'सभी ग्राहकों का खाता चुकता है! कोई उधार बाकी नहीं।'
                : 'All customer accounts are settled! Zero pending Udhaar.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {customersWithBalance.map(({ customer, stats }) => {
                const msg = buildReminderMessage(customer, stats.balanceDue);
                const isCopied = copiedId === customer.id;
                return (
                  <div
                    key={customer.id}
                    className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-mono-num text-slate-500">
                            {customer.id}
                            {customer.phone
                              ? ` · +91 ${customer.phone}`
                              : language === 'hi'
                                ? ' · मोबाइल नहीं'
                                : ' · No mobile'}
                          </div>
                          <h3 className="font-display font-bold text-base text-slate-900 mt-0.5">
                            {customer.name}
                          </h3>
                        </div>
                        <div className="text-right">
                          <div className="text-lg font-bold text-amber-700 font-mono-num">
                            {formatINR(stats.balanceDue)}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {customer.lastRemindedAt
                              ? language === 'hi'
                                ? `भेजा: ${new Date(customer.lastRemindedAt).toLocaleDateString('hi-IN')}`
                                : `Reminded ${new Date(customer.lastRemindedAt).toLocaleDateString('en-IN')}`
                              : language === 'hi'
                                ? 'अभी याद नहीं दिलाया'
                                : 'Not reminded yet'}
                          </div>
                        </div>
                      </div>

                      <p className="mt-3 p-3 rounded-lg bg-slate-50 border border-slate-100 text-xs text-slate-700 leading-relaxed">
                        {msg}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopyReminder(customer, stats.balanceDue)}
                        className="flex-1 min-h-[40px] px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                      >
                        {isCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>
                          {isCopied
                            ? language === 'hi'
                              ? 'कॉपी व लॉग हो गया'
                              : 'Copied & Logged'
                            : language === 'hi'
                              ? 'रिमाइंडर कॉपी करें'
                              : 'Copy Reminder'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => speakResponse(msg, language)}
                        className="min-h-[40px] px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>{language === 'hi' ? 'सुनें' : 'Speak'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openTransactionModal(customer.id, 'payment')}
                        className="min-h-[40px] px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Bell className="w-3.5 h-3.5" />
                        <span>{language === 'hi' ? 'जमा दर्ज करें' : 'Mark Paid'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 6: REAL-TIME CUSTOMER NOTIFICATIONS ==================== */}
      {activeTab === 'notifications' && (
        <ShopNotificationsTab
          language={language}
          customers={data.customers}
          transactions={data.transactions}
          products={data.products}
          notifications={shopNotifications}
          settings={shopNotifSettings}
          gatewayStatus={gatewayStatus}
          onUpdateSettings={(nextSettings) =>
            onUpdateData({ ...data, notificationSettings: nextSettings })
          }
          onSaveCustomerPrefs={onUpdateCustomerNotificationPrefs}
          onUpdateLogEntry={onUpdateNotificationLog}
          onSendExistingLogViaApi={onSendExistingLogViaApi}
        />
      )}

      {/* ==================== MODAL: ADD / EDIT CUSTOMER ==================== */}
      {custModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveCustomer}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg text-slate-900">
                {editingCustomer
                  ? language === 'hi'
                    ? `${editingCustomer.id} संपादित करें`
                    : `Edit ${editingCustomer.id}`
                  : language === 'hi'
                    ? 'नया ग्राहक जोड़ें'
                    : 'Add New Customer'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  stopCustomerVoiceAutofill();
                  stopTts();
                  setCustModalOpen(false);
                }}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {!editingCustomer && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs text-blue-700 font-mono-num bg-blue-50 px-3 py-2 rounded-lg">
                  <span>
                    {language === 'hi'
                      ? `ऑटो-जनित आईडी: ${generateNextCustomerId(data.customers)}`
                      : `Auto-generated ID: ${generateNextCustomerId(data.customers)}`}
                  </span>
                  {isSpeechRecognitionSupported() && (
                    <button
                      type="button"
                      onClick={startCustomerVoiceAutofill}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md font-sans font-semibold transition-colors ${
                        custVoiceListening
                          ? 'bg-red-600 text-white'
                          : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      }`}
                    >
                      <Mic className="w-3.5 h-3.5" />
                      <span>
                        {custVoiceListening
                          ? language === 'hi'
                            ? 'सुन रहे हैं...'
                            : 'Listening...'
                          : language === 'hi'
                            ? 'बोलकर भरें'
                            : 'Fill by Voice'}
                      </span>
                    </button>
                  )}
                </div>
                {custVoiceStatus && (
                  <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-2">
                    <Sparkles className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                    <span>{custVoiceStatus}</span>
                  </div>
                )}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {language === 'hi' ? 'पूरा नाम *' : 'Full Name *'}
              </label>
              <input
                type="text"
                value={custName}
                onChange={(e) => setCustName(e.target.value)}
                placeholder={language === 'hi' ? 'जैसे: सुरेश वर्मा' : 'e.g. Suresh Verma'}
                className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {language === 'hi'
                  ? 'मोबाइल नंबर (10 अंक, वैकल्पिक)'
                  : 'Mobile Number (10 digits, optional)'}
              </label>
              <input
                type="tel"
                maxLength={10}
                value={custPhone}
                onChange={(e) => setCustPhone(e.target.value)}
                placeholder="9876543210"
                className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {language === 'hi' ? 'पता / मोहल्ला (वैकल्पिक)' : 'Address / Mohalla (Optional)'}
              </label>
              <input
                type="text"
                value={custAddress}
                onChange={(e) => setCustAddress(e.target.value)}
                placeholder={language === 'hi' ? 'गली नं. 2, मुख्य बाजार' : 'Gali No. 2, Main Market'}
                className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            {/* Notification Consent & Preferences */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-800">
                  {language === 'hi' ? 'सूचना प्राथमिकताएं' : 'Notification Preferences'}
                </span>
                <label className="inline-flex items-center gap-1.5 cursor-pointer font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={custNotifEnabled}
                    onChange={(e) => setCustNotifEnabled(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300"
                  />
                  <span>{language === 'hi' ? 'चालू' : 'Enabled'}</span>
                </label>
              </div>
              <label className="flex items-start gap-2 text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={custNotifConsent}
                  onChange={(e) => setCustNotifConsent(e.target.checked)}
                  className="w-4 h-4 mt-0.5 rounded border-slate-300"
                />
                <span>
                  {language === 'hi'
                    ? 'ग्राहक ने WhatsApp/SMS से बिल व पेमेंट रसीद पाने की सहमति दी है'
                    : 'Customer consented to receive bill & payment notifications via WhatsApp/SMS'}
                </span>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={custNotifChannel}
                  onChange={(e) => setCustNotifChannel(e.target.value as NotificationChannel)}
                  className="min-h-[36px] px-2 bg-white border border-slate-300 rounded-lg font-medium"
                >
                  <option value="whatsapp">WhatsApp</option>
                  <option value="sms">SMS</option>
                  <option value="both">{language === 'hi' ? 'दोनों' : 'Both'}</option>
                </select>
                <select
                  value={custNotifLang}
                  onChange={(e) => setCustNotifLang(e.target.value as NotificationLanguage)}
                  className="min-h-[36px] px-2 bg-white border border-slate-300 rounded-lg font-medium"
                >
                  <option value="hi">हिंदी (Hindi)</option>
                  <option value="en">English</option>
                  <option value="both">{language === 'hi' ? 'हिंदी + English' : 'Hindi + English'}</option>
                </select>
              </div>
            </div>

            {custError && <p className="text-xs font-medium text-red-600">{custError}</p>}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  stopCustomerVoiceAutofill();
                  stopTts();
                  setCustModalOpen(false);
                }}
                className="px-4 py-2.5 text-sm font-semibold text-slate-700 bg-slate-100 rounded-lg"
              >
                {language === 'hi' ? 'रद्द करें' : 'Cancel'}
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
              >
                {language === 'hi' ? 'ग्राहक सेव करें' : 'Save Customer'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ==================== MODAL: NEW TRANSACTION ==================== */}
      {txModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveManualTransaction}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg text-slate-900">
                {language === 'hi' ? 'नया लेन-देन दर्ज करें' : 'Record Transaction'}
              </h3>
              <button
                type="button"
                onClick={() => setTxModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {language === 'hi' ? 'ग्राहक *' : 'Customer *'}
              </label>
              <select
                value={txCustomerId}
                onChange={(e) => setTxCustomerId(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg"
              >
                {data.customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.id})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-lg">
              {(['udhaar', 'payment', 'cash_sale'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTxType(t)}
                  className={`py-2 px-2 rounded-md text-xs font-semibold transition-colors ${
                    txType === t ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {t === 'udhaar'
                    ? language === 'hi'
                      ? 'उधार'
                      : 'Udhaar'
                    : t === 'payment'
                      ? language === 'hi'
                        ? 'पेमेंट'
                        : 'Payment'
                      : language === 'hi'
                        ? 'नकद बिक्री'
                        : 'Cash Sale'}
                </button>
              ))}
            </div>

            {txType !== 'payment' && data.products.length > 0 && (
              <div>
                <div className="text-xs font-medium text-slate-700 mb-1.5">
                  {language === 'hi'
                    ? 'स्टॉक आइटम चुनें (बिना टाइपिंग · स्टॉक अपने-आप घटेगा)'
                    : 'Tap Inventory Items (Zero Typing · Auto-Deducts Stock)'}
                </div>
                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                  {data.products.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleTapProductInManualTx(p)}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 hover:text-blue-700 text-slate-700 text-xs font-medium text-left"
                    >
                      + {p.name} ({formatINR(p.sellingPrice)})
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {language === 'hi' ? 'राशि (₹) *' : 'Amount (₹) *'}
              </label>
              <input
                type="number"
                min={1}
                value={txAmount}
                onChange={(e) => setTxAmount(e.target.value)}
                placeholder="500"
                className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num font-bold"
              />
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {[50, 100, 200, 500].map((inc) => (
                  <button
                    key={inc}
                    type="button"
                    onClick={() => setTxAmount((prev) => String((Number(prev) || 0) + inc))}
                    className="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-mono-num font-semibold"
                  >
                    +₹{inc}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {language === 'hi' ? 'सामान / विवरण' : 'Items / Description'}
              </label>
              <input
                type="text"
                value={txNote}
                onChange={(e) => setTxNote(e.target.value)}
                placeholder={language === 'hi' ? 'जैसे: आटा 5kg, तेल 1L' : 'e.g. Atta 5kg, Mustard Oil 1L'}
                className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            {txError && <p className="text-xs font-medium text-red-600">{txError}</p>}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTxModalOpen(false)}
                className="px-4 py-2.5 text-sm font-semibold text-slate-700 bg-slate-100 rounded-lg"
              >
                {language === 'hi' ? 'रद्द करें' : 'Cancel'}
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
              >
                {language === 'hi' ? 'एंट्री सेव करें' : 'Save Entry'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ==================== MODAL: ADD / EDIT PRODUCT ==================== */}
      {prodModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveProduct}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg text-slate-900">
                {editingProduct
                  ? language === 'hi'
                    ? 'सामान संपादित करें'
                    : 'Edit Product'
                  : language === 'hi'
                    ? 'स्टॉक में नया सामान जोड़ें'
                    : 'Add Product to Inventory'}
              </h3>
              <button
                type="button"
                onClick={() => setProdModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {language === 'hi' ? 'सामान का नाम *' : 'Product Name *'}
              </label>
              <input
                type="text"
                value={prodName}
                onChange={(e) => setProdName(e.target.value)}
                placeholder={language === 'hi' ? 'जैसे: फॉर्च्यून तेल 1L' : 'e.g. Fortune Oil 1L'}
                className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {language === 'hi' ? 'श्रेणी' : 'Category'}
                </label>
                <input
                  type="text"
                  value={prodCategory}
                  onChange={(e) => setProdCategory(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {language === 'hi' ? 'इकाई (Unit)' : 'Unit'}
                </label>
                <input
                  type="text"
                  value={prodUnit}
                  onChange={(e) => setProdUnit(e.target.value)}
                  placeholder="kg / pack / pcs"
                  className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {language === 'hi' ? 'खरीद मूल्य (₹)' : 'Purchase Price (₹)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={prodBuyPrice}
                  onChange={(e) => setProdBuyPrice(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {language === 'hi' ? 'बिक्री मूल्य (₹) *' : 'Selling Price (₹) *'}
                </label>
                <input
                  type="number"
                  min={1}
                  value={prodSellPrice}
                  onChange={(e) => setProdSellPrice(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {language === 'hi' ? 'मौजूदा स्टॉक *' : 'Current Stock *'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={prodStock}
                  onChange={(e) => setProdStock(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {language === 'hi' ? 'कम स्टॉक अलर्ट सीमा' : 'Low-Stock Alert At'}
                </label>
                <input
                  type="number"
                  min={1}
                  value={prodThreshold}
                  onChange={(e) => setProdThreshold(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
                />
              </div>
            </div>

            {prodError && <p className="text-xs font-medium text-red-600">{prodError}</p>}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setProdModalOpen(false)}
                className="px-4 py-2.5 text-sm font-semibold text-slate-700 bg-slate-100 rounded-lg"
              >
                {language === 'hi' ? 'रद्द करें' : 'Cancel'}
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
              >
                {language === 'hi' ? 'सामान सेव करें' : 'Save Product'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
