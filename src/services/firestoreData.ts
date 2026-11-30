import {
  GoogleAuthProvider,
  User,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  AppDatabase,
  BusinessOwnerData,
  Customer,
  EcommerceData,
  Language,
  NotificationLogEntry,
  OtherData,
  Product,
  ProfileId,
  ServiceData,
  ShopExpense,
  ShopNotificationSettings,
  ShopTransaction,
  ShopkeeperData,
  SolarData,
  StudentData,
  UserAccountProfile,
  VoiceReplyLanguage,
  VoiceReplyMode,
  WarehouseData,
} from '../types';
import { createEmptyDatabase } from '../utils/storage';
import { DEFAULT_SHOP_NOTIFICATION_SETTINGS } from '../utils/notifications';

const PHONE_EMAIL_DOMAIN = 'phone.bolesaathi.local';

export function isSyntheticPhoneEmail(email?: string | null): boolean {
  return Boolean(email && email.toLowerCase().endsWith(`@${PHONE_EMAIL_DOMAIN}`));
}

export function sanitizeIndianMobile(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91') && /^[6-9]\d{9}$/.test(digits.slice(2))) {
    return digits.slice(2);
  }
  return digits;
}

export function isValidIndianMobile(digits: string): boolean {
  return /^[6-9]\d{9}$/.test(digits);
}

export function phoneToAuthEmail(phone10: string): string {
  return `${phone10}@${PHONE_EMAIL_DOMAIN}`;
}

export function formatAuthError(err: unknown, language: Language): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const msg = err instanceof Error ? err.message : String(err);

  if (code === 'auth/operation-not-allowed' || code === 'auth/configuration-not-found') {
    return language === 'hi'
      ? 'Firebase Console में Email/Password साइन-इन अभी चालू नहीं है। कृपया Firebase Console -> Authentication -> Sign-in method -> Email/Password को Enable करें, या Google Sign-In का उपयोग करें।'
      : 'Email/Password sign-in is not yet enabled in your Firebase Console. Please enable Authentication -> Sign-in method -> Email/Password in Firebase Console, or use Google Sign-In.';
  }
  if (code === 'auth/email-already-in-use') {
    return language === 'hi'
      ? 'यह ईमेल या मोबाइल नंबर पहले से पंजीकृत है। कृपया लॉगिन करें।'
      : 'This email or mobile number is already registered. Please log in instead.';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return language === 'hi'
      ? 'ईमेल/मोबाइल नंबर या पासवर्ड गलत है।'
      : 'Incorrect email/mobile number or password.';
  }
  if (code === 'auth/weak-password') {
    return language === 'hi'
      ? 'पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।'
      : 'Password should be at least 6 characters long.';
  }
  if (code === 'auth/invalid-email') {
    return language === 'hi'
      ? 'कृपया सही ईमेल पता या 10 अंकों का मोबाइल नंबर दर्ज करें।'
      : 'Please enter a valid email address or 10-digit mobile number.';
  }
  if (code === 'auth/too-many-requests') {
    return language === 'hi'
      ? 'बहुत अधिक प्रयास किए गए। कृपया कुछ मिनट बाद फिर प्रयास करें।'
      : 'Too many attempts. Please try again in a few minutes.';
  }
  if (code === 'auth/popup-closed-by-user') {
    return language === 'hi'
      ? 'Google साइन-इन पॉपअप बंद कर दिया गया।'
      : 'Google sign-in popup was closed.';
  }
  return msg || (language === 'hi' ? 'लॉगिन/रजिस्ट्रेशन में त्रुटि हुई।' : 'Authentication failed.');
}

function timestampToIso(val: unknown, fallback = new Date().toISOString()): string {
  if (!val) return fallback;
  if (typeof val === 'string') return val;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return fallback;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

function sanitizeDeepForFirestore(val: unknown): unknown {
  if (val === undefined) return undefined;
  if (val === null || typeof val !== 'object') return val;
  if (Array.isArray(val)) {
    return val.map((item) => sanitizeDeepForFirestore(item)).filter((item) => item !== undefined);
  }
  const obj = val as Record<string, unknown>;
  const cleaned: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    const next = sanitizeDeepForFirestore(v);
    if (next !== undefined) cleaned[k] = next;
  }
  return cleaned;
}

function toCustomerPayload(uid: string, c: Customer, includeCreatedAt: boolean) {
  const payload: Record<string, unknown> = {
    id: c.id.slice(0, 64),
    userId: uid,
    name: c.name.trim().slice(0, 120),
    phone: sanitizeIndianMobile(c.phone || '').slice(0, 15),
    updatedAt: serverTimestamp(),
  };
  if (includeCreatedAt) {
    payload.createdAt = serverTimestamp();
  }
  if (c.address && c.address.trim()) {
    payload.address = c.address.trim().slice(0, 300);
  }
  if (c.lastRemindedAt) {
    payload.lastRemindedAt = c.lastRemindedAt.slice(0, 64);
  }
  if (typeof c.openingBalance === 'number' && !Number.isNaN(c.openingBalance) && c.openingBalance >= 0) {
    payload.openingBalance = Math.min(100000000, c.openingBalance);
  }
  if (typeof c.balanceAdjustment === 'number' && !Number.isNaN(c.balanceAdjustment)) {
    payload.balanceAdjustment = Math.max(-100000000, Math.min(100000000, c.balanceAdjustment));
  }
  if (c.notificationPrefs) {
    payload.notificationPrefs = stripUndefined({
      enabled: Boolean(c.notificationPrefs.enabled),
      consentGiven: Boolean(c.notificationPrefs.consentGiven),
      consentUpdatedAt: c.notificationPrefs.consentUpdatedAt?.slice(0, 64),
      channel: c.notificationPrefs.channel,
      language: c.notificationPrefs.language,
    });
  }
  return payload;
}

function toTransactionPayload(uid: string, tx: ShopTransaction, includeCreatedAt: boolean) {
  const payload: Record<string, unknown> = {
    id: tx.id.slice(0, 64),
    userId: uid,
    customerName: (tx.customerName || 'Walk-in').trim().slice(0, 120),
    type: tx.type,
    amount: Math.max(0, Math.min(100000000, Number(tx.amount) || 0)),
    note: (tx.note || '').slice(0, 500),
    source: tx.source,
    updatedAt: serverTimestamp(),
  };
  if (includeCreatedAt) {
    payload.createdAt = serverTimestamp();
  }
  if (tx.customerId && tx.customerId.trim()) {
    payload.customerId = tx.customerId.trim().slice(0, 64);
  }
  if (tx.items && tx.items.trim()) {
    payload.items = tx.items.trim().slice(0, 500);
  }
  if (Array.isArray(tx.lineItems) && tx.lineItems.length > 0) {
    payload.lineItems = tx.lineItems.slice(0, 25).map((li) => sanitizeDeepForFirestore(li));
  }
  if (tx.paymentScope) {
    payload.paymentScope = tx.paymentScope;
  }
  if (tx.settledBillId) {
    payload.settledBillId = tx.settledBillId.slice(0, 64);
  }
  return payload;
}

function toProductPayload(uid: string, p: Product, includeCreatedAt: boolean) {
  const payload: Record<string, unknown> = {
    id: p.id.slice(0, 64),
    userId: uid,
    name: p.name.trim().slice(0, 140),
    category: (p.category || 'General').trim().slice(0, 80),
    unit: (p.unit || 'pcs').trim().slice(0, 30),
    purchasePrice: Math.max(0, Math.min(100000000, Number(p.purchasePrice) || 0)),
    sellingPrice: Math.max(0, Math.min(100000000, Number(p.sellingPrice) || 0)),
    stock: Math.max(0, Math.min(100000000, Number(p.stock) || 0)),
    lowStockThreshold: Math.max(0, Math.min(100000000, Number(p.lowStockThreshold) || 0)),
    updatedAt: serverTimestamp(),
  };
  if (includeCreatedAt) {
    payload.createdAt = serverTimestamp();
  }
  return payload;
}

function toExpensePayload(uid: string, exp: ShopExpense, includeCreatedAt: boolean) {
  const payload: Record<string, unknown> = {
    id: exp.id.slice(0, 64),
    userId: uid,
    title: exp.title.trim().slice(0, 160),
    category: exp.category,
    amount: Math.max(0, Math.min(100000000, Number(exp.amount) || 0)),
    date: (exp.date || new Date().toISOString().split('T')[0]).slice(0, 32),
    updatedAt: serverTimestamp(),
  };
  if (includeCreatedAt) {
    payload.createdAt = serverTimestamp();
  }
  if (exp.note && exp.note.trim()) {
    payload.note = exp.note.trim().slice(0, 500);
  }
  return payload;
}

function toNotificationPayload(uid: string, log: NotificationLogEntry, includeCreatedAt: boolean) {
  const payload: Record<string, unknown> = {
    id: log.id.slice(0, 80),
    userId: uid,
    dedupKey: log.dedupKey.slice(0, 120),
    transactionId: log.transactionId.slice(0, 64),
    transactionType: log.transactionType,
    customerId: log.customerId.slice(0, 64),
    customerName: log.customerName.slice(0, 120),
    customerPhone: (log.customerPhone || '').slice(0, 20),
    channel: log.channel,
    language: log.language,
    message: log.message.slice(0, 2500),
    status: log.status,
    statusDetail: (log.statusDetail || '').slice(0, 500),
    previousBalance: Math.max(0, Math.min(100000000, Number(log.previousBalance) || 0)),
    updatedBalance: Math.max(0, Math.min(100000000, Number(log.updatedBalance) || 0)),
    transactionTotal: Math.max(0, Math.min(100000000, Number(log.transactionTotal) || 0)),
    updatedAt: serverTimestamp(),
  };
  if (includeCreatedAt) {
    payload.createdAt = serverTimestamp();
  }
  if (log.provider) payload.provider = log.provider.slice(0, 120);
  if (log.providerMessageId) payload.providerMessageId = log.providerMessageId.slice(0, 160);
  return payload;
}

export async function signUpWithDetails(params: {
  fullName: string;
  phone: string;
  email?: string;
  password: string;
  language: Language;
}): Promise<User> {
  const cleanName = params.fullName.trim().slice(0, 120);
  const cleanPhone = sanitizeIndianMobile(params.phone);
  const cleanEmail = (params.email || '').trim().toLowerCase().slice(0, 160);
  const authEmail = cleanEmail || phoneToAuthEmail(cleanPhone);
  const authMethod: 'password' | 'phone_password' = cleanEmail ? 'password' : 'phone_password';

  const cred = await createUserWithEmailAndPassword(auth, authEmail, params.password);
  try {
    await updateProfile(cred.user, { displayName: cleanName });
  } catch {
    // non-fatal
  }

  const uid = cred.user.uid;
  const batch = writeBatch(db);
  batch.set(doc(db, 'users', uid), {
    uid,
    activeProfile: null,
    language: params.language,
    voiceOutputEnabled: true,
    voiceReplyLanguage: 'auto',
    voiceReplyMode: 'text_and_voice',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'users', uid, 'private', 'profile'), {
    userId: uid,
    fullName: cleanName,
    phone: cleanPhone,
    email: cleanEmail,
    authMethod,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
  }
  return cred.user;
}

export async function loginWithIdentifier(params: {
  identifier: string;
  password: string;
}): Promise<User> {
  const raw = params.identifier.trim();
  const digits = sanitizeIndianMobile(raw);
  const authEmail =
    !raw.includes('@') && isValidIndianMobile(digits) ? phoneToAuthEmail(digits) : raw.toLowerCase();
  const cred = await signInWithEmailAndPassword(auth, authEmail, params.password);
  return cred.user;
}

export async function loginWithGoogle(defaultLanguage: Language): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  await ensureUserAccountInitialized(cred.user, defaultLanguage, 'google');
  return cred.user;
}

export async function sendPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim().toLowerCase());
}

export async function logoutUser(): Promise<void> {
  await signOut(auth);
}

export async function ensureUserAccountInitialized(
  user: User,
  fallbackLanguage: Language,
  authMethod: 'password' | 'phone_password' | 'google' = 'google'
): Promise<void> {
  const uid = user.uid;
  const accountRef = doc(db, 'users', uid);
  const profileRef = doc(db, 'users', uid, 'private', 'profile');

  try {
    const [accountSnap, profileSnap] = await Promise.all([
      getDoc(accountRef),
      getDoc(profileRef),
    ]);

    if (!accountSnap.exists() || !profileSnap.exists()) {
      const batch = writeBatch(db);
      if (!accountSnap.exists()) {
        batch.set(accountRef, {
          uid,
          activeProfile: null,
          language: fallbackLanguage,
          voiceOutputEnabled: true,
          voiceReplyLanguage: 'auto',
          voiceReplyMode: 'text_and_voice',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      if (!profileSnap.exists()) {
        const display = (user.displayName || '').trim();
        const emailVal = isSyntheticPhoneEmail(user.email) ? '' : (user.email || '');
        const fallbackName =
          display.length >= 2
            ? display.slice(0, 120)
            : emailVal
              ? emailVal.split('@')[0].slice(0, 120)
              : 'BoleSaathi User';
        batch.set(profileRef, {
          userId: uid,
          fullName: fallbackName.length >= 2 ? fallbackName : `${fallbackName} User`,
          phone: '',
          email: emailVal.slice(0, 160),
          authMethod,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
  }
}

export async function updateUserAccountPrefs(
  uid: string,
  patch: Partial<
    Pick<
      UserAccountProfile,
      'activeProfile' | 'language' | 'voiceOutputEnabled' | 'voiceReplyLanguage' | 'voiceReplyMode'
    >
  >
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateUserPrivateProfile(
  uid: string,
  patch: { fullName: string; phone: string; email?: string }
): Promise<void> {
  const path = `users/${uid}/private/profile`;
  try {
    const updateData: Record<string, unknown> = {
      fullName: patch.fullName.trim().slice(0, 120),
      phone: sanitizeIndianMobile(patch.phone).slice(0, 15),
      updatedAt: serverTimestamp(),
    };
    if (patch.email !== undefined) {
      updateData.email = patch.email.trim().toLowerCase().slice(0, 160);
    }
    await updateDoc(doc(db, 'users', uid, 'private', 'profile'), updateData);
    if (auth.currentUser && auth.currentUser.uid === uid) {
      try {
        await updateProfile(auth.currentUser, { displayName: patch.fullName.trim().slice(0, 120) });
      } catch {
        // non-fatal
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function saveShopNotificationSettingsDoc(
  uid: string,
  settings: ShopNotificationSettings
): Promise<void> {
  const ref = doc(db, 'users', uid, 'settings', 'shopNotifications');
  const path = `users/${uid}/settings/shopNotifications`;
  try {
    const existingSnap = await getDoc(ref);
    const payload = stripUndefined({
      userId: uid,
      shopName: (settings.shopName || 'My BoleSaathi Shop').trim().slice(0, 120),
      autoSendEnabled: Boolean(settings.autoSendEnabled),
      previewConfirmed: Boolean(settings.previewConfirmed),
      previewConfirmedAt: settings.previewConfirmedAt?.slice(0, 64),
      defaultChannel: settings.defaultChannel,
      defaultLanguage: settings.defaultLanguage,
      updatedAt: serverTimestamp(),
    });
    if (existingSnap.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveCustomerDoc(uid: string, customer: Customer, isNew: boolean): Promise<void> {
  const path = `users/${uid}/customers/${customer.id}`;
  const ref = doc(db, 'users', uid, 'customers', customer.id);
  try {
    if (isNew) {
      await setDoc(ref, toCustomerPayload(uid, customer, true));
    } else {
      const existingSnap = await getDoc(ref);
      if (!existingSnap.exists()) {
        await setDoc(ref, toCustomerPayload(uid, customer, true));
      } else {
        const updateFields: Record<string, unknown> = {
          name: customer.name.trim().slice(0, 120),
          phone: sanitizeIndianMobile(customer.phone || '').slice(0, 15),
          updatedAt: serverTimestamp(),
        };
        if (customer.address !== undefined) {
          updateFields.address = customer.address.trim().slice(0, 300);
        }
        if (customer.notificationPrefs) {
          updateFields.notificationPrefs = stripUndefined({
            enabled: Boolean(customer.notificationPrefs.enabled),
            consentGiven: Boolean(customer.notificationPrefs.consentGiven),
            consentUpdatedAt: customer.notificationPrefs.consentUpdatedAt?.slice(0, 64),
            channel: customer.notificationPrefs.channel,
            language: customer.notificationPrefs.language,
          });
        }
        await updateDoc(ref, updateFields);
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveConfirmedTransactionBatch(
  uid: string,
  tx: ShopTransaction,
  updatedProducts: Product[],
  createdLogs: NotificationLogEntry[]
): Promise<void> {
  const path = `users/${uid}/transactions/${tx.id}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', uid, 'transactions', tx.id), toTransactionPayload(uid, tx, true));
    for (const p of updatedProducts) {
      batch.update(doc(db, 'users', uid, 'products', p.id), {
        stock: Math.max(0, Math.min(100000000, Number(p.stock) || 0)),
        updatedAt: serverTimestamp(),
      });
    }
    for (const log of createdLogs) {
      batch.set(
        doc(db, 'users', uid, 'notifications', log.id),
        toNotificationPayload(uid, log, true)
      );
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveNotificationLogDoc(
  uid: string,
  log: NotificationLogEntry,
  isNew: boolean
): Promise<void> {
  const ref = doc(db, 'users', uid, 'notifications', log.id);
  const path = `users/${uid}/notifications/${log.id}`;
  try {
    if (isNew) {
      await setDoc(ref, toNotificationPayload(uid, log, true));
    } else {
      const patch: Record<string, unknown> = {
        status: log.status,
        statusDetail: (log.statusDetail || '').slice(0, 500),
        language: log.language,
        message: log.message.slice(0, 2500),
        customerPhone: (log.customerPhone || '').slice(0, 20),
        updatedAt: serverTimestamp(),
      };
      if (log.provider) patch.provider = log.provider.slice(0, 120);
      if (log.providerMessageId) patch.providerMessageId = log.providerMessageId.slice(0, 160);
      await updateDoc(ref, patch);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveExpenseDoc(uid: string, expense: ShopExpense): Promise<void> {
  const ref = doc(db, 'users', uid, 'expenses', expense.id);
  const path = `users/${uid}/expenses/${expense.id}`;
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, toExpensePayload(uid, expense, false));
    } else {
      await setDoc(ref, toExpensePayload(uid, expense, true));
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

/**
 * Syncs ShopkeeperData edits triggered from ShopkeeperDashboard.onUpdateData
 * cleanly to the user's isolated Firestore subcollections.
 */
export async function syncShopkeeperChangesToFirestore(
  uid: string,
  prev: ShopkeeperData,
  next: ShopkeeperData
): Promise<void> {
  const path = `users/${uid}/shopkeeper`;
  try {
    const batch = writeBatch(db);
    let ops = 0;

    // Customers diff
    const prevCustMap = new Map(prev.customers.map((c) => [c.id, c]));
    const nextCustMap = new Map(next.customers.map((c) => [c.id, c]));
    for (const c of next.customers) {
      const old = prevCustMap.get(c.id);
      if (!old) {
        batch.set(doc(db, 'users', uid, 'customers', c.id), toCustomerPayload(uid, c, true));
        ops++;
      } else if (JSON.stringify(old) !== JSON.stringify(c)) {
        if (old.lastRemindedAt !== c.lastRemindedAt && old.name === c.name && old.phone === c.phone && old.address === c.address && JSON.stringify(old.notificationPrefs) === JSON.stringify(c.notificationPrefs)) {
          batch.update(doc(db, 'users', uid, 'customers', c.id), {
            lastRemindedAt: (c.lastRemindedAt || '').slice(0, 64),
            updatedAt: serverTimestamp(),
          });
        } else {
          const updateFields: Record<string, unknown> = {
            name: c.name.trim().slice(0, 120),
            phone: sanitizeIndianMobile(c.phone || '').slice(0, 15),
            updatedAt: serverTimestamp(),
          };
          if (c.address !== undefined) updateFields.address = c.address.trim().slice(0, 300);
          if (c.notificationPrefs) {
            updateFields.notificationPrefs = stripUndefined({
              enabled: Boolean(c.notificationPrefs.enabled),
              consentGiven: Boolean(c.notificationPrefs.consentGiven),
              consentUpdatedAt: c.notificationPrefs.consentUpdatedAt?.slice(0, 64),
              channel: c.notificationPrefs.channel,
              language: c.notificationPrefs.language,
            });
          }
          batch.update(doc(db, 'users', uid, 'customers', c.id), updateFields);
        }
        ops++;
      }
    }
    for (const old of prev.customers) {
      if (!nextCustMap.has(old.id)) {
        batch.delete(doc(db, 'users', uid, 'customers', old.id));
        ops++;
      }
    }

    // Transactions name/note updates
    const prevTxMap = new Map(prev.transactions.map((t) => [t.id, t]));
    for (const t of next.transactions) {
      const old = prevTxMap.get(t.id);
      if (!old) {
        batch.set(doc(db, 'users', uid, 'transactions', t.id), toTransactionPayload(uid, t, true));
        ops++;
      } else if (old.customerName !== t.customerName || old.note !== t.note) {
        batch.update(doc(db, 'users', uid, 'transactions', t.id), {
          customerName: t.customerName.trim().slice(0, 120),
          note: (t.note || '').slice(0, 500),
          updatedAt: serverTimestamp(),
        });
        ops++;
      }
    }

    // Products diff
    const prevProdMap = new Map(prev.products.map((p) => [p.id, p]));
    const nextProdMap = new Map(next.products.map((p) => [p.id, p]));
    for (const p of next.products) {
      const old = prevProdMap.get(p.id);
      if (!old) {
        batch.set(doc(db, 'users', uid, 'products', p.id), toProductPayload(uid, p, true));
        ops++;
      } else if (JSON.stringify(old) !== JSON.stringify(p)) {
        batch.update(doc(db, 'users', uid, 'products', p.id), toProductPayload(uid, p, false));
        ops++;
      }
    }
    for (const old of prev.products) {
      if (!nextProdMap.has(old.id)) {
        batch.delete(doc(db, 'users', uid, 'products', old.id));
        ops++;
      }
    }

    // Expenses diff
    const prevExpMap = new Map(prev.expenses.map((e) => [e.id, e]));
    for (const e of next.expenses) {
      const old = prevExpMap.get(e.id);
      if (!old) {
        batch.set(doc(db, 'users', uid, 'expenses', e.id), toExpensePayload(uid, e, true));
        ops++;
      } else if (JSON.stringify(old) !== JSON.stringify(e)) {
        batch.update(doc(db, 'users', uid, 'expenses', e.id), toExpensePayload(uid, e, false));
        ops++;
      }
    }

    // NotificationSettings diff
    if (
      next.notificationSettings &&
      JSON.stringify(prev.notificationSettings) !== JSON.stringify(next.notificationSettings)
    ) {
      const s = next.notificationSettings;
      const settingsPayload = stripUndefined({
        userId: uid,
        shopName: (s.shopName || 'My BoleSaathi Shop').trim().slice(0, 120),
        autoSendEnabled: Boolean(s.autoSendEnabled),
        previewConfirmed: Boolean(s.previewConfirmed),
        previewConfirmedAt: s.previewConfirmedAt?.slice(0, 64),
        defaultChannel: s.defaultChannel,
        defaultLanguage: s.defaultLanguage,
        updatedAt: serverTimestamp(),
      });
      if (prev.notificationSettings) {
        batch.set(
          doc(db, 'users', uid, 'settings', 'shopNotifications'),
          { ...settingsPayload, createdAt: serverTimestamp() },
          { merge: true }
        );
      }
      // Safe explicit read/write handled below if doc may not exist
    }

    if (ops > 0) {
      await batch.commit();
    }

    if (
      next.notificationSettings &&
      JSON.stringify(prev.notificationSettings) !== JSON.stringify(next.notificationSettings)
    ) {
      await saveShopNotificationSettingsDoc(uid, next.notificationSettings);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveRoleWorkspaceDoc(
  uid: string,
  profileId: Exclude<ProfileId, 'shopkeeper'>,
  data:
    | StudentData
    | EcommerceData
    | BusinessOwnerData
    | WarehouseData
    | SolarData
    | ServiceData
    | OtherData
): Promise<void> {
  const ref = doc(db, 'users', uid, 'workspaces', profileId);
  const path = `users/${uid}/workspaces/${profileId}`;
  try {
    const existingSnap = await getDoc(ref);
    const cleaned = sanitizeDeepForFirestore(data) as Record<string, unknown>;
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        ...cleaned,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        userId: uid,
        profileId,
        ...cleaned,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function importLegacyLocalDataForUser(
  uid: string,
  legacy: AppDatabase
): Promise<void> {
  const path = `users/${uid}/import`;
  try {
    const batch = writeBatch(db);
    for (const c of legacy.shopkeeper.customers || []) {
      batch.set(doc(db, 'users', uid, 'customers', c.id), toCustomerPayload(uid, c, true));
    }
    for (const p of legacy.shopkeeper.products || []) {
      batch.set(doc(db, 'users', uid, 'products', p.id), toProductPayload(uid, p, true));
    }
    for (const t of legacy.shopkeeper.transactions || []) {
      batch.set(doc(db, 'users', uid, 'transactions', t.id), toTransactionPayload(uid, t, true));
    }
    for (const e of legacy.shopkeeper.expenses || []) {
      batch.set(doc(db, 'users', uid, 'expenses', e.id), toExpensePayload(uid, e, true));
    }
    await batch.commit();

    if (legacy.shopkeeper.notificationSettings) {
      await saveShopNotificationSettingsDoc(uid, legacy.shopkeeper.notificationSettings);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export interface UserFirestoreCallbacks {
  onAccountLoaded: (profile: UserAccountProfile) => void;
  onDatabasePatch: (updater: (prev: AppDatabase) => AppDatabase) => void;
  onError: (err: Error) => void;
}

export function subscribeUserWorkspaceData(
  uid: string,
  user: User,
  callbacks: UserFirestoreCallbacks
): () => void {
  let accountData: {
    activeProfile: ProfileId | null;
    language: Language;
    voiceOutputEnabled: boolean;
    voiceReplyLanguage: VoiceReplyLanguage;
    voiceReplyMode: VoiceReplyMode;
    createdAt?: string;
    updatedAt?: string;
  } = {
    activeProfile: null,
    language: 'en',
    voiceOutputEnabled: true,
    voiceReplyLanguage: 'auto',
    voiceReplyMode: 'text_and_voice',
  };

  let privateData: {
    fullName: string;
    phone: string;
    email: string;
    authMethod: 'password' | 'phone_password' | 'google';
  } = {
    fullName: user.displayName || 'BoleSaathi User',
    phone: '',
    email: isSyntheticPhoneEmail(user.email) ? '' : (user.email || ''),
    authMethod: 'password',
  };

  const emitProfile = () => {
    callbacks.onAccountLoaded({
      uid,
      fullName: privateData.fullName,
      phone: privateData.phone,
      email: privateData.email,
      authMethod: privateData.authMethod,
      activeProfile: accountData.activeProfile,
      language: accountData.language,
      voiceOutputEnabled: accountData.voiceOutputEnabled,
      voiceReplyLanguage: accountData.voiceReplyLanguage,
      voiceReplyMode: accountData.voiceReplyMode,
      createdAt: accountData.createdAt,
      updatedAt: accountData.updatedAt,
    });
  };

  const unsubs: Array<() => void> = [];

  const VALID_REPLY_LANGS = new Set<VoiceReplyLanguage>([
    'auto', 'hi', 'hinglish', 'en', 'gu', 'pa', 'mr', 'bn', 'ta', 'te', 'raj',
  ]);
  const VALID_REPLY_MODES = new Set<VoiceReplyMode>([
    'text_and_voice', 'text_only', 'voice_only',
  ]);

  unsubs.push(
    onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (!snap.exists()) return;
        const d = snap.data({ serverTimestamps: 'estimate' });
        const rawReplyLang = String(d.voiceReplyLanguage || 'auto') as VoiceReplyLanguage;
        const rawReplyMode = String(
          d.voiceReplyMode || (d.voiceOutputEnabled === false ? 'text_only' : 'text_and_voice')
        ) as VoiceReplyMode;
        accountData = {
          activeProfile: (d.activeProfile as ProfileId | null) || null,
          language: d.language === 'hi' ? 'hi' : 'en',
          voiceOutputEnabled: d.voiceOutputEnabled !== false,
          voiceReplyLanguage: VALID_REPLY_LANGS.has(rawReplyLang) ? rawReplyLang : 'auto',
          voiceReplyMode: VALID_REPLY_MODES.has(rawReplyMode) ? rawReplyMode : 'text_and_voice',
          createdAt: timestampToIso(d.createdAt),
          updatedAt: timestampToIso(d.updatedAt),
        };
        emitProfile();
        callbacks.onDatabasePatch((prev) => ({
          ...prev,
          activeProfile: accountData.activeProfile,
          language: accountData.language,
          voiceOutputEnabled: accountData.voiceOutputEnabled,
          voiceReplyLanguage: accountData.voiceReplyLanguage,
          voiceReplyMode: accountData.voiceReplyMode,
        }));
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.GET, `users/${uid}`);
        } catch (wrapped) {
          callbacks.onError(wrapped as Error);
        }
      }
    )
  );

  unsubs.push(
    onSnapshot(
      doc(db, 'users', uid, 'private', 'profile'),
      (snap) => {
        if (!snap.exists()) return;
        const d = snap.data({ serverTimestamps: 'estimate' });
        privateData = {
          fullName: String(d.fullName || user.displayName || 'BoleSaathi User'),
          phone: String(d.phone || ''),
          email: String(d.email || ''),
          authMethod: (d.authMethod as 'password' | 'phone_password' | 'google') || 'password',
        };
        emitProfile();
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.GET, `users/${uid}/private/profile`);
        } catch (wrapped) {
          callbacks.onError(wrapped as Error);
        }
      }
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'customers'), where('userId', '==', uid)),
      (snap) => {
        const list: Customer[] = snap.docs
          .map((d) => {
            const raw = d.data({ serverTimestamps: 'estimate' });
            return {
              id: String(raw.id || d.id),
              name: String(raw.name || ''),
              phone: String(raw.phone || ''),
              address: raw.address ? String(raw.address) : undefined,
              lastRemindedAt: raw.lastRemindedAt ? String(raw.lastRemindedAt) : undefined,
              openingBalance: typeof raw.openingBalance === 'number' ? raw.openingBalance : undefined,
              balanceAdjustment: typeof raw.balanceAdjustment === 'number' ? raw.balanceAdjustment : undefined,
              notificationPrefs: raw.notificationPrefs as Customer['notificationPrefs'],
              createdAt: timestampToIso(raw.createdAt),
            };
          })
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

        callbacks.onDatabasePatch((prev) => ({
          ...prev,
          shopkeeper: { ...prev.shopkeeper, customers: list },
        }));
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, `users/${uid}/customers`);
        } catch (wrapped) {
          callbacks.onError(wrapped as Error);
        }
      }
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'transactions'), where('userId', '==', uid)),
      (snap) => {
        const list: ShopTransaction[] = snap.docs
          .map((d) => {
            const raw = d.data({ serverTimestamps: 'estimate' });
            return {
              id: String(raw.id || d.id),
              customerId: raw.customerId ? String(raw.customerId) : undefined,
              customerName: String(raw.customerName || 'Walk-in'),
              type: raw.type as ShopTransaction['type'],
              amount: Number(raw.amount) || 0,
              note: String(raw.note || ''),
              items: raw.items ? String(raw.items) : undefined,
              lineItems: Array.isArray(raw.lineItems) ? raw.lineItems : undefined,
              paymentScope: raw.paymentScope as ShopTransaction['paymentScope'],
              settledBillId: raw.settledBillId ? String(raw.settledBillId) : undefined,
              source: (raw.source as ShopTransaction['source']) || 'manual',
              createdAt: timestampToIso(raw.createdAt),
            };
          })
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

        callbacks.onDatabasePatch((prev) => ({
          ...prev,
          shopkeeper: { ...prev.shopkeeper, transactions: list },
        }));
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, `users/${uid}/transactions`);
        } catch (wrapped) {
          callbacks.onError(wrapped as Error);
        }
      }
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'products'), where('userId', '==', uid)),
      (snap) => {
        const list: Product[] = snap.docs
          .map((d) => {
            const raw = d.data({ serverTimestamps: 'estimate' });
            return {
              id: String(raw.id || d.id),
              name: String(raw.name || ''),
              category: String(raw.category || 'General'),
              unit: String(raw.unit || 'pcs'),
              purchasePrice: Number(raw.purchasePrice) || 0,
              sellingPrice: Number(raw.sellingPrice) || 0,
              stock: Number(raw.stock) || 0,
              lowStockThreshold: Number(raw.lowStockThreshold) || 0,
              updatedAt: timestampToIso(raw.updatedAt),
            };
          })
          .sort((a, b) => a.name.localeCompare(b.name));

        callbacks.onDatabasePatch((prev) => ({
          ...prev,
          shopkeeper: { ...prev.shopkeeper, products: list },
        }));
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, `users/${uid}/products`);
        } catch (wrapped) {
          callbacks.onError(wrapped as Error);
        }
      }
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'expenses'), where('userId', '==', uid)),
      (snap) => {
        const list: ShopExpense[] = snap.docs
          .map((d) => {
            const raw = d.data({ serverTimestamps: 'estimate' });
            return {
              id: String(raw.id || d.id),
              title: String(raw.title || ''),
              category: raw.category as ShopExpense['category'],
              amount: Number(raw.amount) || 0,
              date: String(raw.date || ''),
              note: raw.note ? String(raw.note) : undefined,
            };
          })
          .sort((a, b) => b.date.localeCompare(a.date));

        callbacks.onDatabasePatch((prev) => ({
          ...prev,
          shopkeeper: { ...prev.shopkeeper, expenses: list },
        }));
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, `users/${uid}/expenses`);
        } catch (wrapped) {
          callbacks.onError(wrapped as Error);
        }
      }
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'notifications'), where('userId', '==', uid)),
      (snap) => {
        const list: NotificationLogEntry[] = snap.docs
          .map((d) => {
            const raw = d.data({ serverTimestamps: 'estimate' });
            return {
              id: String(raw.id || d.id),
              dedupKey: String(raw.dedupKey || ''),
              transactionId: String(raw.transactionId || ''),
              transactionType: raw.transactionType as NotificationLogEntry['transactionType'],
              customerId: String(raw.customerId || ''),
              customerName: String(raw.customerName || ''),
              customerPhone: String(raw.customerPhone || ''),
              channel: raw.channel as NotificationLogEntry['channel'],
              language: raw.language as NotificationLogEntry['language'],
              message: String(raw.message || ''),
              status: raw.status as NotificationLogEntry['status'],
              statusDetail: String(raw.statusDetail || ''),
              provider: raw.provider ? String(raw.provider) : undefined,
              providerMessageId: raw.providerMessageId ? String(raw.providerMessageId) : undefined,
              previousBalance: Number(raw.previousBalance) || 0,
              updatedBalance: Number(raw.updatedBalance) || 0,
              transactionTotal: Number(raw.transactionTotal) || 0,
              createdAt: timestampToIso(raw.createdAt),
              updatedAt: timestampToIso(raw.updatedAt),
            };
          })
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

        callbacks.onDatabasePatch((prev) => ({
          ...prev,
          shopkeeper: { ...prev.shopkeeper, notifications: list },
        }));
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, `users/${uid}/notifications`);
        } catch (wrapped) {
          callbacks.onError(wrapped as Error);
        }
      }
    )
  );

  unsubs.push(
    onSnapshot(
      doc(db, 'users', uid, 'settings', 'shopNotifications'),
      (snap) => {
        if (!snap.exists()) return;
        const d = snap.data({ serverTimestamps: 'estimate' });
        const nextSettings: ShopNotificationSettings = {
          shopName: String(d.shopName || DEFAULT_SHOP_NOTIFICATION_SETTINGS.shopName),
          autoSendEnabled: Boolean(d.autoSendEnabled),
          previewConfirmed: Boolean(d.previewConfirmed),
          previewConfirmedAt: d.previewConfirmedAt ? String(d.previewConfirmedAt) : undefined,
          defaultChannel: (d.defaultChannel as ShopNotificationSettings['defaultChannel']) || 'whatsapp',
          defaultLanguage: (d.defaultLanguage as ShopNotificationSettings['defaultLanguage']) || 'en',
        };
        callbacks.onDatabasePatch((prev) => ({
          ...prev,
          shopkeeper: { ...prev.shopkeeper, notificationSettings: nextSettings },
        }));
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.GET, `users/${uid}/settings/shopNotifications`);
        } catch (wrapped) {
          callbacks.onError(wrapped as Error);
        }
      }
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'workspaces'), where('userId', '==', uid)),
      (snap) => {
        const defaults = createEmptyDatabase();
        const updates: Partial<AppDatabase> = {};
        for (const d of snap.docs) {
          const raw = d.data({ serverTimestamps: 'estimate' });
          const pId = String(raw.profileId || d.id) as Exclude<ProfileId, 'shopkeeper'>;
          if (pId === 'student') {
            updates.student = {
              tasks: Array.isArray(raw.tasks) ? raw.tasks : defaults.student.tasks,
              timetable: Array.isArray(raw.timetable) ? raw.timetable : defaults.student.timetable,
              tests: Array.isArray(raw.tests) ? raw.tests : defaults.student.tests,
              subjects: Array.isArray(raw.subjects) ? raw.subjects : defaults.student.subjects,
            };
          } else if (pId === 'ecommerce') {
            updates.ecommerce = {
              products: Array.isArray(raw.products) ? raw.products : defaults.ecommerce.products,
              orders: Array.isArray(raw.orders) ? raw.orders : defaults.ecommerce.orders,
            };
          } else if (pId === 'business') {
            updates.business = {
              clients: Array.isArray(raw.clients) ? raw.clients : defaults.business.clients,
              employees: Array.isArray(raw.employees) ? raw.employees : defaults.business.employees,
              tasks: Array.isArray(raw.tasks) ? raw.tasks : defaults.business.tasks,
              finances: Array.isArray(raw.finances) ? raw.finances : defaults.business.finances,
            };
          } else if (pId === 'warehouse') {
            updates.warehouse = {
              items: Array.isArray(raw.items) ? raw.items : defaults.warehouse.items,
              movements: Array.isArray(raw.movements) ? raw.movements : defaults.warehouse.movements,
            };
          } else if (pId === 'solar') {
            updates.solar = {
              projects: Array.isArray(raw.projects) ? raw.projects : defaults.solar.projects,
              technicians: Array.isArray(raw.technicians) ? raw.technicians : defaults.solar.technicians,
            };
          } else if (pId === 'service') {
            updates.service = {
              clients: Array.isArray(raw.clients) ? raw.clients : defaults.service.clients,
              jobs: Array.isArray(raw.jobs) ? raw.jobs : defaults.service.jobs,
            };
          } else if (pId === 'other') {
            updates.other = {
              workspaceName: String(raw.workspaceName || defaults.other.workspaceName),
              tasks: Array.isArray(raw.tasks) ? raw.tasks : defaults.other.tasks,
              ledger: Array.isArray(raw.ledger) ? raw.ledger : defaults.other.ledger,
              notes: Array.isArray(raw.notes) ? raw.notes : defaults.other.notes,
            };
          }
        }
        if (Object.keys(updates).length > 0) {
          callbacks.onDatabasePatch((prev) => ({ ...prev, ...updates }));
        }
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, `users/${uid}/workspaces`);
        } catch (wrapped) {
          callbacks.onError(wrapped as Error);
        }
      }
    )
  );

  return () => {
    for (const unsub of unsubs) {
      unsub();
    }
  };
}

export async function deleteCustomerDoc(uid: string, customerId: string): Promise<void> {
  const path = `users/${uid}/customers/${customerId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'customers', customerId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
