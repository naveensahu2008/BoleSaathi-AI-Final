/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  LayoutDashboard,
  Users,
  Package,
  Receipt,
  Bell,
  Calendar,
  BookOpen,
  Truck,
  RotateCcw,
  Warehouse,
  ArrowRightLeft,
  Sun,
  Wrench,
  ShieldCheck,
  StickyNote,
  MessageSquare,
  Loader2,
  Mic,
} from 'lucide-react';
import {
  AppDatabase,
  Customer,
  CustomerNotificationPreferences,
  Language,
  NotificationLanguage,
  NotificationLogEntry,
  ProfileId,
  ShopExpense,
  ShopTransaction,
  UserAccountProfile,
  VoiceReplyLanguage,
  VoiceReplyMode,
} from './types';
import { auth } from './firebase';
import {
  ensureUserAccountInitialized,
  importLegacyLocalDataForUser,
  isSyntheticPhoneEmail,
  logoutUser,
  saveConfirmedTransactionBatch,
  saveCustomerDoc,
  saveExpenseDoc,
  saveNotificationLogDoc,
  saveRoleWorkspaceDoc,
  saveShopNotificationSettingsDoc,
  subscribeUserWorkspaceData,
  syncShopkeeperChangesToFirestore,
  updateUserAccountPrefs,
  updateUserPrivateProfile,
} from './services/firestoreData';
import {
  clearLegacyLocalDatabase,
  createEmptyDatabase,
  getCustomerBalanceStats,
  loadLegacyLocalDatabase,
} from './utils/storage';
import {
  DEFAULT_SHOP_NOTIFICATION_SETTINGS,
  GatewayStatus,
  buildTransactionNotificationMessage,
  fetchNotificationGatewayStatus,
  getCustomerNotificationPrefs,
  sanitizeIndianPhone10,
  sendNotificationViaApi,
} from './utils/notifications';
import { AuthScreen } from './components/AuthScreen';
import { WelcomeScreen } from './components/WelcomeScreen';
import { AppShell, NavTab } from './components/AppShell';
import { ShopkeeperDashboard } from './components/ShopkeeperDashboard';
import { StudentDashboard } from './components/StudentDashboard';
import { EcommerceDashboard } from './components/EcommerceDashboard';
import { BusinessOwnerDashboard } from './components/BusinessOwnerDashboard';
import { WarehouseDashboard } from './components/WarehouseDashboard';
import { SolarDashboard } from './components/SolarDashboard';
import { ServiceDashboard } from './components/ServiceDashboard';
import { OtherDashboard } from './components/OtherDashboard';
import { VoiceAssistantModal } from './components/VoiceAssistantModal';
import { LiveTranslatorModal } from './components/LiveTranslatorModal';
import { TransactionNotificationDispatchModal } from './components/ShopNotifications';
import { SettingsModal } from './components/SettingsModal';
import { ProfileModal } from './components/ProfileModal';
import { stopTts } from './utils/tts';

const getTabsForProfile = (profile: ProfileId): NavTab[] => {
  switch (profile) {
    case 'shopkeeper':
      return [
        { id: 'overview', labelEn: 'Overview', labelHi: 'सारांश', icon: <LayoutDashboard className="w-4 h-4" /> },
        { id: 'customers', labelEn: 'Customers', labelHi: 'ग्राहक', icon: <Users className="w-4 h-4" /> },
        { id: 'inventory', labelEn: 'Inventory', labelHi: 'स्टॉक', icon: <Package className="w-4 h-4" /> },
        { id: 'expenses', labelEn: 'Expenses', labelHi: 'खर्च', icon: <Receipt className="w-4 h-4" /> },
        { id: 'reminders', labelEn: 'Reminders', labelHi: 'रिमाइंडर', icon: <Bell className="w-4 h-4" /> },
        { id: 'notifications', labelEn: 'Alerts', labelHi: 'सूचनाएं', icon: <MessageSquare className="w-4 h-4" /> },
      ];
    case 'student':
      return [
        { id: 'overview', labelEn: 'Planner', labelHi: 'प्लानर', icon: <LayoutDashboard className="w-4 h-4" /> },
        { id: 'timetable', labelEn: 'Timetable', labelHi: 'टाइमटेबल', icon: <Calendar className="w-4 h-4" /> },
        { id: 'tests', labelEn: 'Tests', labelHi: 'टेस्ट', icon: <Bell className="w-4 h-4" /> },
        { id: 'subjects', labelEn: 'Subjects', labelHi: 'विषय', icon: <BookOpen className="w-4 h-4" /> },
      ];
    case 'ecommerce':
      return [
        { id: 'overview', labelEn: 'Sales', labelHi: 'बिक्री', icon: <LayoutDashboard className="w-4 h-4" /> },
        { id: 'orders', labelEn: 'Orders', labelHi: 'ऑर्डर', icon: <Truck className="w-4 h-4" /> },
        { id: 'inventory', labelEn: 'Inventory', labelHi: 'स्टॉक', icon: <Package className="w-4 h-4" /> },
        { id: 'returns', labelEn: 'Returns', labelHi: 'रिटर्न', icon: <RotateCcw className="w-4 h-4" /> },
      ];
    case 'business':
      return [
        { id: 'overview', labelEn: 'Overview', labelHi: 'सारांश', icon: <LayoutDashboard className="w-4 h-4" /> },
        { id: 'crm', labelEn: 'CRM Clients', labelHi: 'ग्राहक', icon: <Users className="w-4 h-4" /> },
        { id: 'employees', labelEn: 'Team & Tasks', labelHi: 'टीम', icon: <Receipt className="w-4 h-4" /> },
        { id: 'finances', labelEn: 'Finances', labelHi: 'आय-व्यय', icon: <Bell className="w-4 h-4" /> },
      ];
    case 'warehouse':
      return [
        { id: 'overview', labelEn: 'Locations', labelHi: 'लोकेशन', icon: <Warehouse className="w-4 h-4" /> },
        { id: 'movements', labelEn: 'Movements', labelHi: 'आवक-जावक', icon: <ArrowRightLeft className="w-4 h-4" /> },
        { id: 'damaged', labelEn: 'Damaged', labelHi: 'क्षतिग्रस्त', icon: <RotateCcw className="w-4 h-4" /> },
      ];
    case 'solar':
      return [
        { id: 'overview', labelEn: 'Generation', labelHi: 'उत्पादन', icon: <Sun className="w-4 h-4" /> },
        { id: 'projects', labelEn: 'Sites', labelHi: 'साइट्स', icon: <LayoutDashboard className="w-4 h-4" /> },
        { id: 'warranty', labelEn: 'Warranty', labelHi: 'वारंटी', icon: <ShieldCheck className="w-4 h-4" /> },
        { id: 'technicians', labelEn: 'Technicians', labelHi: 'टीम', icon: <Wrench className="w-4 h-4" /> },
      ];
    case 'service':
      return [
        { id: 'overview', labelEn: 'Jobs', labelHi: 'जॉब्स', icon: <Wrench className="w-4 h-4" /> },
        { id: 'clients', labelEn: 'Customers', labelHi: 'ग्राहक', icon: <Users className="w-4 h-4" /> },
        { id: 'payments', labelEn: 'Payments', labelHi: 'पेमेंट', icon: <Receipt className="w-4 h-4" /> },
      ];
    case 'other':
    default:
      return [
        { id: 'overview', labelEn: 'Tasks', labelHi: 'कार्य', icon: <LayoutDashboard className="w-4 h-4" /> },
        { id: 'ledger', labelEn: 'Diary', labelHi: 'डायरी', icon: <Receipt className="w-4 h-4" /> },
        { id: 'notes', labelEn: 'Notes', labelHi: 'नोट्स', icon: <StickyNote className="w-4 h-4" /> },
      ];
  }
};

export default function App() {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [guestLang, setGuestLang] = useState<Language>('hi');

  const [db, setDb] = useState<AppDatabase>(() => createEmptyDatabase('hi'));
  const dbRef = React.useRef<AppDatabase>(db);
  dbRef.current = db;

  const [userProfile, setUserProfile] = useState<UserAccountProfile | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<string>('overview');
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [liveTranslatorOpen, setLiveTranslatorOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [voiceLaunchOptions, setVoiceLaunchOptions] = useState<{
    initialCommand?: string;
    autoStartMic?: boolean;
  }>({});

  const [gatewayStatus, setGatewayStatus] = useState<GatewayStatus>({
    whatsappConfigured: false,
    smsConfigured: false,
    smsProvider: 'none',
  });
  const [activeNotifContext, setActiveNotifContext] = useState<{
    transaction: ShopTransaction;
    customerId: string;
    previousBalance: number;
    updatedBalance: number;
  } | null>(null);
  const [autoSendBanner, setAutoSendBanner] = useState<string | null>(null);

  const dispatchedKeysRef = React.useRef<Set<string>>(new Set());

  useEffect(() => {
    void fetchNotificationGatewayStatus().then(setGatewayStatus);
  }, []);

  // Listen to Firebase Auth state & strictly isolate workspace per authenticated UID
  useEffect(() => {
    let unsubFirestore: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      if (unsubFirestore) {
        unsubFirestore();
        unsubFirestore = null;
      }

      stopTts();
      dispatchedKeysRef.current.clear();
      setSyncError(null);
      setActiveNotifContext(null);
      setVoiceModalOpen(false);
      setLiveTranslatorOpen(false);
      setSettingsModalOpen(false);
      setProfileModalOpen(false);
      setActiveTab('overview');

      if (!user) {
        setAuthUser(null);
        setUserProfile(null);
        setDb(createEmptyDatabase(guestLang));
        setAuthReady(true);
        return;
      }

      setAuthUser(user);
      setDb(createEmptyDatabase(guestLang));
      setUserProfile({
        uid: user.uid,
        fullName: user.displayName || 'BoleSaathi User',
        phone: '',
        email: isSyntheticPhoneEmail(user.email) ? '' : user.email || '',
        authMethod: 'password',
        activeProfile: null,
        language: guestLang,
        voiceOutputEnabled: true,
      });

      try {
        await ensureUserAccountInitialized(user, guestLang, 'password');
      } catch (err) {
        setSyncError(err instanceof Error ? err.message : 'Could not initialize account profile.');
      }

      unsubFirestore = subscribeUserWorkspaceData(user.uid, user, {
        onAccountLoaded: (profile) => {
          setUserProfile(profile);
        },
        onDatabasePatch: (updater) => {
          setDb((prev) => updater(prev));
        },
        onError: (err) => {
          setSyncError(err.message);
        },
      });

      setAuthReady(true);
    });

    return () => {
      unsubAuth();
      if (unsubFirestore) unsubFirestore();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleOpenVoiceAssistant = (options?: {
    initialCommand?: string;
    autoStartMic?: boolean;
  }) => {
    setVoiceLaunchOptions(options || { autoStartMic: true });
    setVoiceModalOpen(true);
  };

  const handleSelectProfile = (profile: ProfileId) => {
    setActiveTab('overview');
    setDb((prev) => ({ ...prev, activeProfile: profile }));
    setUserProfile((prev) => (prev ? { ...prev, activeProfile: profile } : prev));
    if (authUser) {
      void updateUserAccountPrefs(authUser.uid, { activeProfile: profile }).catch((err) =>
        setSyncError(err instanceof Error ? err.message : 'Failed to save role selection.')
      );
    }
  };

  const handleSwitchProfile = () => {
    setDb((prev) => ({ ...prev, activeProfile: null }));
    setUserProfile((prev) => (prev ? { ...prev, activeProfile: null } : prev));
    if (authUser) {
      void updateUserAccountPrefs(authUser.uid, { activeProfile: null }).catch((err) =>
        setSyncError(err instanceof Error ? err.message : 'Failed to switch role.')
      );
    }
  };

  const handleLanguageChange = (language: Language) => {
    stopTts();
    const prevShopkeeper = dbRef.current.shopkeeper;
    const nextSettings = {
      ...(prevShopkeeper.notificationSettings || DEFAULT_SHOP_NOTIFICATION_SETTINGS),
      defaultLanguage: language,
    };
    const nextCustomers = prevShopkeeper.customers.map((c) =>
      c.notificationPrefs
        ? {
            ...c,
            notificationPrefs: {
              ...c.notificationPrefs,
              language,
            },
          }
        : c
    );
    const nextShopkeeper = {
      ...prevShopkeeper,
      notificationSettings: nextSettings,
      customers: nextCustomers,
    };

    setDb((prev) => ({
      ...prev,
      language,
      shopkeeper: nextShopkeeper,
    }));
    setUserProfile((prev) => (prev ? { ...prev, language } : prev));

    if (authUser) {
      void updateUserAccountPrefs(authUser.uid, { language }).catch((err) =>
        setSyncError(err instanceof Error ? err.message : 'Failed to save language preference.')
      );
      void syncShopkeeperChangesToFirestore(authUser.uid, prevShopkeeper, nextShopkeeper).catch(
        (err) =>
          setSyncError(err instanceof Error ? err.message : 'Failed to sync shop settings.')
      );
    }
  };

  const handleToggleVoiceOutput = () => {
    const nextEnabled = !dbRef.current.voiceOutputEnabled;
    if (!nextEnabled) stopTts();
    const currentMode = dbRef.current.voiceReplyMode || 'text_and_voice';
    const nextMode: VoiceReplyMode = nextEnabled
      ? currentMode === 'voice_only'
        ? 'voice_only'
        : 'text_and_voice'
      : 'text_only';
    setDb((prev) => ({ ...prev, voiceOutputEnabled: nextEnabled, voiceReplyMode: nextMode }));
    setUserProfile((prev) =>
      prev ? { ...prev, voiceOutputEnabled: nextEnabled, voiceReplyMode: nextMode } : prev
    );
    if (authUser) {
      void updateUserAccountPrefs(authUser.uid, {
        voiceOutputEnabled: nextEnabled,
        voiceReplyMode: nextMode,
      }).catch((err) =>
        setSyncError(err instanceof Error ? err.message : 'Failed to save voice output preference.')
      );
    }
  };

  const handleVoiceReplyLanguageChange = (voiceReplyLanguage: VoiceReplyLanguage) => {
    stopTts();
    setDb((prev) => ({ ...prev, voiceReplyLanguage }));
    setUserProfile((prev) => (prev ? { ...prev, voiceReplyLanguage } : prev));
    if (authUser) {
      void updateUserAccountPrefs(authUser.uid, { voiceReplyLanguage }).catch((err) =>
        setSyncError(
          err instanceof Error ? err.message : 'Failed to save voice reply language preference.'
        )
      );
    }
  };

  const handleVoiceReplyModeChange = (voiceReplyMode: VoiceReplyMode) => {
    const nextVoiceOutputEnabled = voiceReplyMode !== 'text_only';
    if (!nextVoiceOutputEnabled) stopTts();
    setDb((prev) => ({
      ...prev,
      voiceReplyMode,
      voiceOutputEnabled: nextVoiceOutputEnabled,
    }));
    setUserProfile((prev) =>
      prev
        ? {
            ...prev,
            voiceReplyMode,
            voiceOutputEnabled: nextVoiceOutputEnabled,
          }
        : prev
    );
    if (authUser) {
      void updateUserAccountPrefs(authUser.uid, {
        voiceReplyMode,
        voiceOutputEnabled: nextVoiceOutputEnabled,
      }).catch((err) =>
        setSyncError(
          err instanceof Error ? err.message : 'Failed to save voice reply mode preference.'
        )
      );
    }
  };

  const handleVoiceAddCustomer = (customer: Customer) => {
    setDb((prev) => ({
      ...prev,
      shopkeeper: {
        ...prev.shopkeeper,
        customers: [customer, ...prev.shopkeeper.customers],
      },
    }));
    if (authUser) {
      void saveCustomerDoc(authUser.uid, customer, true).catch((err) =>
        setSyncError(err instanceof Error ? err.message : 'Failed to save new customer.')
      );
    }
  };

  const handleUpdateCustomerNotificationPrefs = (
    customerId: string,
    prefs: CustomerNotificationPreferences
  ) => {
    const target = dbRef.current.shopkeeper.customers.find((c) => c.id === customerId);
    if (!target) return;
    const updatedCustomer: Customer = { ...target, notificationPrefs: prefs };

    setDb((prev) => ({
      ...prev,
      shopkeeper: {
        ...prev.shopkeeper,
        customers: prev.shopkeeper.customers.map((c) =>
          c.id === customerId ? updatedCustomer : c
        ),
      },
    }));

    if (authUser) {
      void saveCustomerDoc(authUser.uid, updatedCustomer, false).catch((err) =>
        setSyncError(err instanceof Error ? err.message : 'Failed to save notification prefs.')
      );
    }
  };

  const handleUpdateNotificationLog = (
    logId: string,
    patch: Partial<NotificationLogEntry>
  ) => {
    const existing = (dbRef.current.shopkeeper.notifications || []).find((n) => n.id === logId);
    const updatedEntry = existing ? { ...existing, ...patch } : null;

    setDb((prev) => ({
      ...prev,
      shopkeeper: {
        ...prev.shopkeeper,
        notifications: (prev.shopkeeper.notifications || []).map((n) =>
          n.id === logId ? { ...n, ...patch } : n
        ),
      },
    }));

    if (authUser && updatedEntry) {
      void saveNotificationLogDoc(authUser.uid, updatedEntry, false).catch((err) =>
        setSyncError(err instanceof Error ? err.message : 'Failed to update notification log.')
      );
    }
  };

  const dispatchViaGatewayAndUpdateLog = async (logEntry: NotificationLogEntry) => {
    const resp = await sendNotificationViaApi({
      transactionId: logEntry.transactionId,
      channel: logEntry.channel,
      to: logEntry.customerPhone,
      message: logEntry.message,
      customerName: logEntry.customerName,
      eventType:
        logEntry.transactionType === 'payment' ? 'payment_receipt' : 'purchase_credit',
    });

    if (resp.acceptedByGateway) {
      handleUpdateNotificationLog(logEntry.id, {
        status: 'sent_via_api',
        statusDetail: resp.honestStatusMessage,
        provider: resp.provider,
        providerMessageId: resp.providerMessageId,
        updatedAt: new Date().toISOString(),
      });
      setAutoSendBanner(
        dbRef.current.language === 'hi'
          ? `${logEntry.customerName} को ${logEntry.channel.toUpperCase()} सूचना ${resp.provider} द्वारा भेजी गई (Ref: ${resp.providerMessageId})।`
          : `${logEntry.channel.toUpperCase()} notice accepted by ${resp.provider} for ${logEntry.customerName} (Ref: ${resp.providerMessageId}).`
      );
      setTimeout(() => setAutoSendBanner(null), 5000);
    } else if (resp.status === 'not_configured') {
      handleUpdateNotificationLog(logEntry.id, {
        status: 'ready_for_manual_share',
        statusDetail: resp.honestStatusMessage,
        updatedAt: new Date().toISOString(),
      });
    } else {
      handleUpdateNotificationLog(logEntry.id, {
        status: 'failed',
        statusDetail: resp.honestStatusMessage,
        updatedAt: new Date().toISOString(),
      });
    }
  };

  const handleSaveConfirmedTransaction = (tx: Omit<ShopTransaction, 'id' | 'createdAt'>) => {
    const snapshot = dbRef.current;
    const newTx: ShopTransaction = {
      ...tx,
      id: `TXN-${Date.now()}`,
      createdAt: new Date().toISOString(),
    };

    const customer = tx.customerId
      ? snapshot.shopkeeper.customers.find((c) => c.id === tx.customerId)
      : undefined;

    const prevStats = customer
      ? getCustomerBalanceStats(customer.id, snapshot.shopkeeper.transactions, customer)
      : { balanceDue: 0 };
    const previousBalance = prevStats.balanceDue;
    const updatedBalance =
      newTx.type === 'udhaar'
        ? previousBalance + newTx.amount
        : newTx.type === 'payment'
          ? Math.max(0, previousBalance - newTx.amount)
          : previousBalance;

    let updatedProducts = snapshot.shopkeeper.products;
    const changedProducts: typeof updatedProducts = [];

    if ((tx.type === 'udhaar' || tx.type === 'cash_sale') && tx.lineItems && tx.lineItems.length > 0) {
      const deductByProductId: Record<string, number> = {};
      for (const item of tx.lineItems) {
        if (item.productId && (item.deductQty ?? item.quantity) > 0) {
          deductByProductId[item.productId] =
            (deductByProductId[item.productId] || 0) + (item.deductQty ?? item.quantity);
        }
      }
      updatedProducts = snapshot.shopkeeper.products.map((p) => {
        const deduct = deductByProductId[p.id];
        if (!deduct) return p;
        const nextP = {
          ...p,
          stock: Math.max(0, Number((p.stock - deduct).toFixed(2))),
          updatedAt: new Date().toISOString(),
        };
        changedProducts.push(nextP);
        return nextP;
      });
    }

    const settings =
      snapshot.shopkeeper.notificationSettings || DEFAULT_SHOP_NOTIFICATION_SETTINGS;
    const existingLogs = snapshot.shopkeeper.notifications || [];
    const createdLogs: NotificationLogEntry[] = [];
    const logsToAutoSend: NotificationLogEntry[] = [];
    let shouldOpenDispatchModal = false;

    if (customer) {
      const prefs = getCustomerNotificationPrefs(customer, settings);
      const targetChannels: Array<'whatsapp' | 'sms'> =
        prefs.channel === 'both' ? ['whatsapp', 'sms'] : [prefs.channel];
      const validPhone = sanitizeIndianPhone10(customer.phone);

      for (const channel of targetChannels) {
        const dedupKey = `${newTx.id}:${channel}`;
        const alreadyLogged =
          dispatchedKeysRef.current.has(dedupKey) ||
          existingLogs.some((l) => l.dedupKey === dedupKey);
        if (alreadyLogged) continue;
        dispatchedKeysRef.current.add(dedupKey);

        const draftLang: NotificationLanguage =
          prefs.language === 'both' ? snapshot.language : prefs.language;

        const message = buildTransactionNotificationMessage({
          transaction: newTx,
          customer,
          products: updatedProducts,
          previousBalance,
          updatedBalance,
          language: draftLang,
          shopName: settings.shopName,
        });

        const channelConfigured =
          channel === 'whatsapp'
            ? gatewayStatus.whatsappConfigured
            : gatewayStatus.smsConfigured;

        let initialStatus: NotificationLogEntry['status'] = 'ready_for_manual_share';
        let statusDetail =
          snapshot.language === 'hi'
            ? 'भेजने के लिए तैयार संदेश बनाया गया। WhatsApp शेयर, SMS ऐप या कॉपी उपयोग करें।'
            : 'Ready-to-send message generated. Use WhatsApp Share, SMS App, or Copy.';

        if (!prefs.enabled) {
          initialStatus = 'skipped_disabled';
          statusDetail =
            snapshot.language === 'hi'
              ? `${customer.name} के लिए सूचनाएं बंद हैं।`
              : `Notifications disabled for ${customer.name}. Enable in customer preferences to send.`;
        } else if (!prefs.consentGiven) {
          initialStatus = 'skipped_no_consent';
          statusDetail =
            snapshot.language === 'hi'
              ? `${channel.toUpperCase()} सूचना भेजने से पहले ग्राहक की सहमति आवश्यक है।`
              : `Customer consent required before sending ${channel.toUpperCase()} alerts.`;
          shouldOpenDispatchModal = true;
        } else if (!validPhone) {
          initialStatus = 'skipped_no_phone';
          statusDetail =
            snapshot.language === 'hi'
              ? 'इस ग्राहक का 10 अंकों का मोबाइल नंबर सेव नहीं है।'
              : 'No valid 10-digit Indian mobile number saved for this customer.';
          shouldOpenDispatchModal = true;
        } else if (settings.autoSendEnabled && settings.previewConfirmed && channelConfigured) {
          initialStatus = 'ready_for_manual_share';
          statusDetail =
            snapshot.language === 'hi'
              ? `आधिकारिक ${channel.toUpperCase()} गेटवे पर भेजा जा रहा है...`
              : `Submitting to official ${channel.toUpperCase()} gateway...`;
        } else {
          if (!settings.previewConfirmed || !settings.autoSendEnabled) {
            statusDetail =
              snapshot.language === 'hi'
                ? 'प्रीव्यू के बाद ऑटो-सेंड चालू होगा — 1-टैप शेयर / कॉपी के लिए तैयार।'
                : 'Auto-send is off until preview is enabled — ready for 1-tap Share / Copy.';
          } else {
            statusDetail =
              snapshot.language === 'hi'
                ? `आधिकारिक ${channel.toUpperCase()} API सेट नहीं है — 1-टैप शेयर / कॉपी के लिए तैयार।`
                : `Official ${channel.toUpperCase()} API credentials not configured — ready for 1-tap Share / Copy.`;
          }
          shouldOpenDispatchModal = true;
        }

        const logEntry: NotificationLogEntry = {
          id: `NTF-${Date.now()}-${channel}`,
          dedupKey,
          transactionId: newTx.id,
          transactionType: newTx.type,
          customerId: customer.id,
          customerName: customer.name,
          customerPhone: customer.phone,
          channel,
          language: draftLang,
          message,
          status: initialStatus,
          statusDetail,
          previousBalance,
          updatedBalance,
          transactionTotal: newTx.amount,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };

        createdLogs.push(logEntry);

        if (
          prefs.enabled &&
          prefs.consentGiven &&
          validPhone &&
          settings.autoSendEnabled &&
          settings.previewConfirmed &&
          channelConfigured
        ) {
          logsToAutoSend.push(logEntry);
        }
      }
    }

    setDb((prev) => ({
      ...prev,
      shopkeeper: {
        ...prev.shopkeeper,
        products: updatedProducts,
        transactions: [newTx, ...prev.shopkeeper.transactions],
        notifications: [...createdLogs, ...(prev.shopkeeper.notifications || [])],
      },
    }));

    if (authUser) {
      void saveConfirmedTransactionBatch(
        authUser.uid,
        newTx,
        changedProducts,
        createdLogs
      ).catch((err) =>
        setSyncError(err instanceof Error ? err.message : 'Failed to save transaction to cloud.')
      );
    }

    for (const logEntry of logsToAutoSend) {
      void dispatchViaGatewayAndUpdateLog(logEntry);
    }

    if (customer && shouldOpenDispatchModal) {
      setActiveNotifContext({
        transaction: newTx,
        customerId: customer.id,
        previousBalance,
        updatedBalance,
      });
    }
  };

  const handleOpenNotificationModalForTx = (tx: ShopTransaction) => {
    const cust = db.shopkeeper.customers.find((c) => c.id === tx.customerId);
    if (!cust) return;
    const sortedTxs = db.shopkeeper.transactions
      .filter((t) => t.customerId === cust.id && t.createdAt <= tx.createdAt)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    let runningDue = Math.max(
      0,
      (cust.openingBalance || 0) + (cust.balanceAdjustment || 0)
    );
    let prevBal = runningDue;
    let updBal = runningDue;
    for (const item of sortedTxs) {
      const before = runningDue;
      if (item.type === 'udhaar') runningDue += item.amount;
      else if (item.type === 'payment') runningDue = Math.max(0, runningDue - item.amount);
      if (item.id === tx.id) {
        prevBal = before;
        updBal = runningDue;
      }
    }

    setActiveNotifContext({
      transaction: tx,
      customerId: cust.id,
      previousBalance: prevBal,
      updatedBalance: updBal,
    });
  };

  const handleCreateOrRetryModalLogAndSend = async (
    channel: 'whatsapp' | 'sms',
    msgLang: NotificationLanguage,
    viaApi: boolean
  ) => {
    if (!activeNotifContext) return;
    const customer = db.shopkeeper.customers.find(
      (c) => c.id === activeNotifContext.customerId
    );
    if (!customer) return;

    const settings =
      db.shopkeeper.notificationSettings || DEFAULT_SHOP_NOTIFICATION_SETTINGS;
    const tx = activeNotifContext.transaction;
    const dedupKey = `${tx.id}:${channel}`;

    const message = buildTransactionNotificationMessage({
      transaction: tx,
      customer,
      products: db.shopkeeper.products,
      previousBalance: activeNotifContext.previousBalance,
      updatedBalance: activeNotifContext.updatedBalance,
      language: msgLang,
      shopName: settings.shopName,
    });

    const existing = (db.shopkeeper.notifications || []).find((n) => n.dedupKey === dedupKey);
    let targetLog: NotificationLogEntry;

    if (existing) {
      if (existing.status === 'sent_via_api') {
        return;
      }
      targetLog = {
        ...existing,
        language: msgLang,
        message,
        customerPhone: customer.phone,
        updatedAt: new Date().toISOString(),
      };
      handleUpdateNotificationLog(existing.id, {
        language: msgLang,
        message,
        customerPhone: customer.phone,
        updatedAt: targetLog.updatedAt,
      });
    } else {
      dispatchedKeysRef.current.add(dedupKey);
      targetLog = {
        id: `NTF-${Date.now()}-${channel}`,
        dedupKey,
        transactionId: tx.id,
        transactionType: tx.type,
        customerId: customer.id,
        customerName: customer.name,
        customerPhone: customer.phone,
        channel,
        language: msgLang,
        message,
        status: viaApi
          ? 'ready_for_manual_share'
          : channel === 'whatsapp'
            ? 'shared_via_wa_link'
            : 'shared_via_sms_link',
        statusDetail: viaApi
          ? `Submitting to official ${channel.toUpperCase()} gateway...`
          : `Opened ${channel === 'whatsapp' ? 'WhatsApp Share' : 'SMS App'} with ready message.`,
        previousBalance: activeNotifContext.previousBalance,
        updatedBalance: activeNotifContext.updatedBalance,
        transactionTotal: tx.amount,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setDb((prev) => ({
        ...prev,
        shopkeeper: {
          ...prev.shopkeeper,
          notifications: [targetLog, ...(prev.shopkeeper.notifications || [])],
        },
      }));
      if (authUser) {
        void saveNotificationLogDoc(authUser.uid, targetLog, true).catch((err) =>
          setSyncError(err instanceof Error ? err.message : 'Failed to save notification log.')
        );
      }
    }

    if (viaApi) {
      await dispatchViaGatewayAndUpdateLog(targetLog);
    }
  };

  const handleVoiceAddExpense = (expense: Omit<ShopExpense, 'id'>) => {
    const newExp: ShopExpense = {
      ...expense,
      id: `EXP-${Date.now()}`,
    };
    setDb((prev) => ({
      ...prev,
      shopkeeper: {
        ...prev.shopkeeper,
        expenses: [newExp, ...prev.shopkeeper.expenses],
      },
    }));
    if (authUser) {
      void saveExpenseDoc(authUser.uid, newExp).catch((err) =>
        setSyncError(err instanceof Error ? err.message : 'Failed to save expense.')
      );
    }
  };

  const handleLogout = async () => {
    stopTts();
    await logoutUser();
  };

  const handleUpdateUserProfile = async (patch: { fullName: string; phone: string }) => {
    if (!authUser) return;
    await updateUserPrivateProfile(authUser.uid, patch);
    setUserProfile((prev) =>
      prev ? { ...prev, fullName: patch.fullName, phone: patch.phone } : prev
    );
  };

  const handleImportLegacyData = async () => {
    if (!authUser) return;
    const legacy = loadLegacyLocalDatabase();
    if (!legacy) return;
    await importLegacyLocalDataForUser(authUser.uid, legacy);
    clearLegacyLocalDatabase();
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-center space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-blue-600 text-white flex items-center justify-center">
          <Mic className="w-6 h-6" />
        </div>
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
          <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
          <span>Loading BoleSaathi AI...</span>
        </div>
      </div>
    );
  }

  if (!authUser || !userProfile) {
    return <AuthScreen language={guestLang} onLanguageChange={setGuestLang} />;
  }

  const isAccountEmpty =
    db.shopkeeper.customers.length === 0 && db.shopkeeper.transactions.length === 0;

  if (!db.activeProfile) {
    return (
      <>
        <WelcomeScreen
          language={db.language}
          userProfile={userProfile}
          onLanguageChange={handleLanguageChange}
          onSelectProfile={handleSelectProfile}
          onOpenProfile={() => setProfileModalOpen(true)}
          onLogout={handleLogout}
        />
        <ProfileModal
          isOpen={profileModalOpen}
          onClose={() => setProfileModalOpen(false)}
          language={db.language}
          userProfile={userProfile}
          isAccountEmpty={isAccountEmpty}
          onUpdateProfile={handleUpdateUserProfile}
          onSwitchProfile={handleSwitchProfile}
          onLanguageChange={handleLanguageChange}
          onImportLegacyData={handleImportLegacyData}
          onLogout={handleLogout}
        />
      </>
    );
  }

  const tabs = getTabsForProfile(db.activeProfile);

  return (
    <>
      <AppShell
        profileId={db.activeProfile}
        userProfile={userProfile}
        language={db.language}
        voiceOutputEnabled={db.voiceOutputEnabled}
        tabs={tabs}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onLanguageChange={handleLanguageChange}
        onToggleVoiceOutput={handleToggleVoiceOutput}
        onSwitchProfile={handleSwitchProfile}
        onOpenVoiceAssistant={() => handleOpenVoiceAssistant({ autoStartMic: true })}
        onOpenLiveTranslator={() => setLiveTranslatorOpen(true)}
        onOpenSettings={() => setSettingsModalOpen(true)}
        onOpenProfile={() => setProfileModalOpen(true)}
        onLogout={handleLogout}
      >
        {syncError && (
          <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-900 text-xs flex items-center justify-between gap-2">
            <span>{syncError}</span>
            <button
              type="button"
              onClick={() => setSyncError(null)}
              className="font-semibold underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {db.activeProfile === 'shopkeeper' && (
          <ShopkeeperDashboard
            activeTab={activeTab}
            onTabChange={setActiveTab}
            language={db.language}
            data={db.shopkeeper}
            onUpdateData={(nextShopkeeper) => {
              const prevShopkeeper = dbRef.current.shopkeeper;
              setDb((prev) => ({ ...prev, shopkeeper: nextShopkeeper }));
              if (authUser) {
                void syncShopkeeperChangesToFirestore(
                  authUser.uid,
                  prevShopkeeper,
                  nextShopkeeper
                ).catch((err) =>
                  setSyncError(
                    err instanceof Error ? err.message : 'Failed to sync shopkeeper changes.'
                  )
                );
              }
            }}
            onSaveConfirmedTransaction={handleSaveConfirmedTransaction}
            onOpenVoiceAssistant={handleOpenVoiceAssistant}
            onOpenLiveTranslator={() => setLiveTranslatorOpen(true)}
            gatewayStatus={gatewayStatus}
            onUpdateCustomerNotificationPrefs={handleUpdateCustomerNotificationPrefs}
            onUpdateNotificationLog={handleUpdateNotificationLog}
            onSendExistingLogViaApi={dispatchViaGatewayAndUpdateLog}
            onOpenNotificationModalForTx={handleOpenNotificationModalForTx}
          />
        )}
        {db.activeProfile === 'student' && (
          <StudentDashboard
            activeTab={activeTab}
            onTabChange={setActiveTab}
            language={db.language}
            data={db.student}
            onUpdateData={(student) => {
              setDb((prev) => ({ ...prev, student }));
              if (authUser) void saveRoleWorkspaceDoc(authUser.uid, 'student', student);
            }}
          />
        )}
        {db.activeProfile === 'ecommerce' && (
          <EcommerceDashboard
            activeTab={activeTab}
            onTabChange={setActiveTab}
            language={db.language}
            data={db.ecommerce}
            onUpdateData={(ecommerce) => {
              setDb((prev) => ({ ...prev, ecommerce }));
              if (authUser) void saveRoleWorkspaceDoc(authUser.uid, 'ecommerce', ecommerce);
            }}
          />
        )}
        {db.activeProfile === 'business' && (
          <BusinessOwnerDashboard
            activeTab={activeTab}
            onTabChange={setActiveTab}
            language={db.language}
            data={db.business}
            onUpdateData={(business) => {
              setDb((prev) => ({ ...prev, business }));
              if (authUser) void saveRoleWorkspaceDoc(authUser.uid, 'business', business);
            }}
          />
        )}
        {db.activeProfile === 'warehouse' && (
          <WarehouseDashboard
            activeTab={activeTab}
            onTabChange={setActiveTab}
            language={db.language}
            data={db.warehouse}
            onUpdateData={(warehouse) => {
              setDb((prev) => ({ ...prev, warehouse }));
              if (authUser) void saveRoleWorkspaceDoc(authUser.uid, 'warehouse', warehouse);
            }}
          />
        )}
        {db.activeProfile === 'solar' && (
          <SolarDashboard
            activeTab={activeTab}
            onTabChange={setActiveTab}
            language={db.language}
            data={db.solar}
            onUpdateData={(solar) => {
              setDb((prev) => ({ ...prev, solar }));
              if (authUser) void saveRoleWorkspaceDoc(authUser.uid, 'solar', solar);
            }}
          />
        )}
        {db.activeProfile === 'service' && (
          <ServiceDashboard
            activeTab={activeTab}
            onTabChange={setActiveTab}
            language={db.language}
            data={db.service}
            onUpdateData={(service) => {
              setDb((prev) => ({ ...prev, service }));
              if (authUser) void saveRoleWorkspaceDoc(authUser.uid, 'service', service);
            }}
          />
        )}
        {db.activeProfile === 'other' && (
          <OtherDashboard
            activeTab={activeTab}
            onTabChange={setActiveTab}
            language={db.language}
            data={db.other}
            onUpdateData={(other) => {
              setDb((prev) => ({ ...prev, other }));
              if (authUser) void saveRoleWorkspaceDoc(authUser.uid, 'other', other);
            }}
          />
        )}
      </AppShell>

      <VoiceAssistantModal
        isOpen={voiceModalOpen}
        onClose={() => {
          setVoiceModalOpen(false);
          setVoiceLaunchOptions({});
        }}
        language={db.language}
        onChangeLanguage={handleLanguageChange}
        voiceOutputEnabled={db.voiceOutputEnabled}
        onToggleVoiceOutput={handleToggleVoiceOutput}
        voiceReplyLanguage={db.voiceReplyLanguage || 'auto'}
        onChangeVoiceReplyLanguage={handleVoiceReplyLanguageChange}
        voiceReplyMode={
          db.voiceReplyMode || (db.voiceOutputEnabled ? 'text_and_voice' : 'text_only')
        }
        onChangeVoiceReplyMode={handleVoiceReplyModeChange}
        customers={db.shopkeeper.customers}
        transactions={db.shopkeeper.transactions}
        products={db.shopkeeper.products}
        onAddCustomer={handleVoiceAddCustomer}
        onSaveTransaction={handleSaveConfirmedTransaction}
        onAddExpense={handleVoiceAddExpense}
        initialCommand={voiceLaunchOptions.initialCommand}
        autoStartMic={voiceLaunchOptions.autoStartMic}
      />

      <LiveTranslatorModal
        isOpen={liveTranslatorOpen}
        onClose={() => setLiveTranslatorOpen(false)}
        shopLanguage={db.language}
        products={db.shopkeeper.products}
        onPrepareTransactionForConfirmation={(commandText) => {
          setLiveTranslatorOpen(false);
          handleOpenVoiceAssistant({
            initialCommand: commandText,
            autoStartMic: false,
          });
        }}
      />

      <SettingsModal
        isOpen={settingsModalOpen}
        onClose={() => setSettingsModalOpen(false)}
        language={db.language}
        onLanguageChange={handleLanguageChange}
        voiceOutputEnabled={db.voiceOutputEnabled}
        onToggleVoiceOutput={handleToggleVoiceOutput}
        voiceReplyLanguage={db.voiceReplyLanguage || 'auto'}
        onChangeVoiceReplyLanguage={handleVoiceReplyLanguageChange}
        voiceReplyMode={
          db.voiceReplyMode || (db.voiceOutputEnabled ? 'text_and_voice' : 'text_only')
        }
        onChangeVoiceReplyMode={handleVoiceReplyModeChange}
        notificationSettings={db.shopkeeper.notificationSettings}
        onUpdateNotificationSettings={(nextSettings) => {
          setDb((prev) => ({
            ...prev,
            shopkeeper: {
              ...prev.shopkeeper,
              notificationSettings: nextSettings,
            },
          }));
          if (authUser) {
            void saveShopNotificationSettingsDoc(authUser.uid, nextSettings).catch((err) =>
              setSyncError(
                err instanceof Error ? err.message : 'Failed to save notification settings.'
              )
            );
          }
        }}
      />

      <ProfileModal
        isOpen={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        language={db.language}
        userProfile={userProfile}
        isAccountEmpty={isAccountEmpty}
        onUpdateProfile={handleUpdateUserProfile}
        onSwitchProfile={handleSwitchProfile}
        onLanguageChange={handleLanguageChange}
        onImportLegacyData={handleImportLegacyData}
        onLogout={handleLogout}
      />

      {activeNotifContext &&
        (() => {
          const customer = db.shopkeeper.customers.find(
            (c) => c.id === activeNotifContext.customerId
          );
          if (!customer) return null;
          return (
            <TransactionNotificationDispatchModal
              isOpen={true}
              onClose={() => setActiveNotifContext(null)}
              language={db.language}
              customer={customer}
              transaction={activeNotifContext.transaction}
              products={db.shopkeeper.products}
              previousBalance={activeNotifContext.previousBalance}
              updatedBalance={activeNotifContext.updatedBalance}
              logs={db.shopkeeper.notifications || []}
              shopSettings={
                db.shopkeeper.notificationSettings || DEFAULT_SHOP_NOTIFICATION_SETTINGS
              }
              gatewayStatus={gatewayStatus}
              onSaveCustomerPrefs={handleUpdateCustomerNotificationPrefs}
              onUpdateLogEntry={handleUpdateNotificationLog}
              onCreateOrRetryLogAndSend={handleCreateOrRetryModalLogAndSend}
            />
          );
        })()}

      {autoSendBanner && (
        <div className="fixed bottom-20 lg:bottom-5 right-4 z-[55] max-w-sm bg-slate-900 text-white px-4 py-3 rounded-xl shadow-lg border border-slate-700 text-xs flex items-center justify-between gap-3">
          <span>{autoSendBanner}</span>
          <button
            type="button"
            onClick={() => {
              setActiveTab('notifications');
              setAutoSendBanner(null);
            }}
            className="text-emerald-400 font-semibold whitespace-nowrap hover:underline"
          >
            View Log
          </button>
        </div>
      )}
    </>
  );
}
