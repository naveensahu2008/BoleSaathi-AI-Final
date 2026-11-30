export type ProfileId =
  | 'shopkeeper'
  | 'student'
  | 'ecommerce'
  | 'business'
  | 'warehouse'
  | 'solar'
  | 'service'
  | 'other';

export type Language = 'en' | 'hi';

export type VoiceReplyLanguage =
  | 'auto'
  | 'hi'
  | 'hinglish'
  | 'en'
  | 'gu'
  | 'pa'
  | 'mr'
  | 'bn'
  | 'ta'
  | 'te'
  | 'raj';

export type ResolvedVoiceReplyLanguage = Exclude<VoiceReplyLanguage, 'auto'>;

export type VoiceReplyMode = 'text_and_voice' | 'text_only' | 'voice_only';

export interface ProfileMeta {
  id: ProfileId;
  titleEn: string;
  titleHi: string;
  subtitleEn: string;
  subtitleHi: string;
  badgeText?: string;
  accentColor: 'blue' | 'emerald' | 'indigo' | 'amber';
}

/* ==================== SHOPKEEPER DOMAIN ==================== */
export type NotificationChannel = 'whatsapp' | 'sms' | 'both';
export type NotificationLanguage = 'hi' | 'en' | 'both';

export interface CustomerNotificationPreferences {
  enabled: boolean;
  consentGiven: boolean;
  consentUpdatedAt?: string;
  channel: NotificationChannel;
  language: NotificationLanguage;
}

export type NotificationDeliveryStatus =
  | 'sent_via_api'
  | 'ready_for_manual_share'
  | 'shared_via_wa_link'
  | 'shared_via_sms_link'
  | 'copied'
  | 'skipped_no_consent'
  | 'skipped_disabled'
  | 'skipped_no_phone'
  | 'failed';

export interface NotificationLogEntry {
  id: string;
  dedupKey: string;
  transactionId: string;
  transactionType: ShopTransactionType;
  customerId: string;
  customerName: string;
  customerPhone: string;
  channel: 'whatsapp' | 'sms';
  language: NotificationLanguage;
  message: string;
  status: NotificationDeliveryStatus;
  statusDetail: string;
  provider?: string;
  providerMessageId?: string;
  previousBalance: number;
  updatedBalance: number;
  transactionTotal: number;
  createdAt: string;
  updatedAt: string;
}

export interface ShopNotificationSettings {
  shopName: string;
  autoSendEnabled: boolean;
  previewConfirmed: boolean;
  previewConfirmedAt?: string;
  defaultChannel: NotificationChannel;
  defaultLanguage: NotificationLanguage;
}

export interface UserAccountProfile {
  uid: string;
  fullName: string;
  phone: string;
  email: string;
  authMethod: 'password' | 'phone_password' | 'google';
  activeProfile: ProfileId | null;
  language: Language;
  voiceOutputEnabled: boolean;
  voiceReplyLanguage?: VoiceReplyLanguage;
  voiceReplyMode?: VoiceReplyMode;
  createdAt?: string;
  updatedAt?: string;
}

export interface Customer {
  id: string; // e.g., BS-CUST-001
  name: string;
  phone: string;
  address?: string;
  createdAt: string;
  lastRemindedAt?: string;
  openingBalance?: number;
  balanceAdjustment?: number;
  notificationPrefs?: CustomerNotificationPreferences;
}

export type ShopTransactionType = 'udhaar' | 'payment' | 'cash_sale';

export interface TransactionLineItem {
  id: string;
  productId?: string;
  productName: string;
  quantity: number;
  unit: string;
  unitPrice?: number;
  lineTotal?: number;
  matchedInventoryName?: string;
  deductQty?: number;
}

export interface ShopTransaction {
  id: string;
  customerId?: string;
  customerName: string;
  type: ShopTransactionType;
  amount: number;
  note: string;
  items?: string;
  lineItems?: TransactionLineItem[];
  paymentScope?: 'general' | 'specific_bill';
  settledBillId?: string;
  source: 'manual' | 'voice';
  createdAt: string;
}

export interface Product {
  id: string;
  name: string;
  category: string;
  unit: string;
  purchasePrice: number;
  sellingPrice: number;
  stock: number;
  lowStockThreshold: number;
  updatedAt: string;
}

export interface ShopExpense {
  id: string;
  title: string;
  category: 'Stock Purchase' | 'Rent' | 'Electricity' | 'Staff' | 'Transport' | 'Other';
  amount: number;
  date: string;
  note?: string;
}

export interface ShopkeeperData {
  customers: Customer[];
  transactions: ShopTransaction[];
  products: Product[];
  expenses: ShopExpense[];
  notifications?: NotificationLogEntry[];
  notificationSettings?: ShopNotificationSettings;
}

/* ==================== STUDENT DOMAIN ==================== */
export interface StudentTask {
  id: string;
  title: string;
  subject: string;
  dueTime: string;
  priority: 'high' | 'medium' | 'low';
  completed: boolean;
}

export interface TimetableSlot {
  id: string;
  day: 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat';
  time: string;
  subject: string;
  topic: string;
}

export interface StudentTest {
  id: string;
  title: string;
  subject: string;
  date: string;
  syllabus: string;
  maxMarks: number;
  scoredMarks?: number;
}

export interface SubjectProgress {
  id: string;
  name: string;
  progress: number; // 0-100
  hoursStudied: number;
  targetHours: number;
}

export interface StudentData {
  tasks: StudentTask[];
  timetable: TimetableSlot[];
  tests: StudentTest[];
  subjects: SubjectProgress[];
}

/* ==================== E-COMMERCE DOMAIN ==================== */
export interface EcomProduct {
  id: string;
  sku: string;
  name: string;
  marketplace: 'Amazon' | 'Flipkart' | 'Meesho' | 'Direct';
  price: number;
  cost: number;
  stock: number;
  lowStockAlert: number;
}

export type OrderStatus = 'Pending' | 'Packed' | 'Shipped' | 'Delivered' | 'Returned' | 'Damaged';

export interface EcomOrder {
  id: string;
  orderNumber: string;
  customerName: string;
  city: string;
  productName: string;
  qty: number;
  totalAmount: number;
  status: OrderStatus;
  courier?: string;
  trackingId?: string;
  returnReason?: string;
  date: string;
}

export interface EcommerceData {
  products: EcomProduct[];
  orders: EcomOrder[];
}

/* ==================== BUSINESS OWNER DOMAIN ==================== */
export interface BusinessClient {
  id: string;
  name: string;
  company: string;
  phone: string;
  stage: 'Lead' | 'Proposal' | 'Active' | 'Retainer';
  dealValue: number;
  pendingPayment: number;
}

export interface Employee {
  id: string;
  name: string;
  role: string;
  phone: string;
  monthlySalary: number;
  status: 'Active' | 'On Leave';
}

export interface EmployeeTask {
  id: string;
  employeeName: string;
  title: string;
  dueDate: string;
  status: 'Pending' | 'In Progress' | 'Completed';
}

export interface BusinessFinanceEntry {
  id: string;
  type: 'income' | 'expense';
  title: string;
  party: string;
  amount: number;
  date: string;
  status: 'Paid' | 'Pending';
}

export interface BusinessOwnerData {
  clients: BusinessClient[];
  employees: Employee[];
  tasks: EmployeeTask[];
  finances: BusinessFinanceEntry[];
}

/* ==================== WAREHOUSE DOMAIN ==================== */
export interface WarehouseItem {
  id: string;
  sku: string;
  name: string;
  zone: string;
  rack: string;
  quantity: number;
  damagedQty: number;
  unit: string;
}

export interface StockMovement {
  id: string;
  itemId: string;
  itemName: string;
  type: 'Inward' | 'Outward' | 'Transfer' | 'Damaged' | 'Returned';
  quantity: number;
  fromLocation: string;
  toLocation: string;
  reference: string;
  date: string;
}

export interface WarehouseData {
  items: WarehouseItem[];
  movements: StockMovement[];
}

/* ==================== SOLAR PROFESSIONAL DOMAIN ==================== */
export interface SolarProject {
  id: string;
  customerName: string;
  phone: string;
  city: string;
  capacityKw: number;
  surveyStatus: 'Scheduled' | 'Survey Done' | 'Approved';
  installStage: 'Pending' | 'Mounting' | 'Wiring' | 'Grid Synced';
  panelSpec: string;
  inverterSpec: string;
  technician: string;
  warrantyUntil: string;
  nextMaintenanceDate: string;
  monthlyGenKwh: number;
}

export interface SolarTechnician {
  id: string;
  name: string;
  phone: string;
  specialty: string;
  activeSites: number;
}

export interface SolarData {
  projects: SolarProject[];
  technicians: SolarTechnician[];
}

/* ==================== SERVICE PROFESSIONAL DOMAIN ==================== */
export interface ServiceClient {
  id: string;
  name: string;
  phone: string;
  address: string;
  applianceOrService: string;
}

export interface ServiceJob {
  id: string;
  clientName: string;
  phone: string;
  serviceType: string;
  appointmentDate: string;
  appointmentTime: string;
  status: 'Scheduled' | 'In Progress' | 'Completed';
  fee: number;
  paymentStatus: 'Unpaid' | 'Paid';
  followUpDate?: string;
  notes?: string;
}

export interface ServiceData {
  clients: ServiceClient[];
  jobs: ServiceJob[];
}

/* ==================== OTHER / CUSTOM WORK DOMAIN ==================== */
export interface GeneralTask {
  id: string;
  title: string;
  category: string;
  dueDate: string;
  done: boolean;
}

export interface GeneralLedgerEntry {
  id: string;
  title: string;
  type: 'income' | 'expense';
  amount: number;
  date: string;
}

export interface GeneralNote {
  id: string;
  title: string;
  content: string;
  updatedAt: string;
}

export interface OtherData {
  workspaceName: string;
  tasks: GeneralTask[];
  ledger: GeneralLedgerEntry[];
  notes: GeneralNote[];
}

/* ==================== ROOT APP STATE ==================== */
export interface AppDatabase {
  activeProfile: ProfileId | null;
  language: Language;
  voiceOutputEnabled: boolean;
  voiceReplyLanguage?: VoiceReplyLanguage;
  voiceReplyMode?: VoiceReplyMode;
  shopkeeper: ShopkeeperData;
  student: StudentData;
  ecommerce: EcommerceData;
  business: BusinessOwnerData;
  warehouse: WarehouseData;
  solar: SolarData;
  service: ServiceData;
  other: OtherData;
}

/* ==================== VOICE AI INTENT ==================== */
export type VoiceIntentType =
  | 'add_udhaar'
  | 'record_payment'
  | 'cash_sale'
  | 'check_balance'
  | 'filter_outstanding'
  | 'last_purchase'
  | 'customer_history'
  | 'today_udhaar'
  | 'highest_udhaar'
  | 'today_sales'
  | 'add_customer'
  | 'check_stock'
  | 'add_expense'
  | 'change_language'
  | 'unknown';

export type OutstandingComparisonOp = '>' | '>=' | '<' | '<=' | '=' | 'all_due';

export interface OutstandingFilterCriteria {
  operator: OutstandingComparisonOp;
  amount: number;
  labelEn: string;
  labelHi: string;
  includeZero?: boolean;
}

export interface CustomerOutstandingRow {
  customerId: string;
  customerName: string;
  phone: string;
  totalPurchases: number;
  totalCreditPurchases: number;
  totalPayments: number;
  openingBalance: number;
  balanceAdjustment: number;
  outstandingBalance: number;
}

export interface ParsedVoiceCommand {
  rawText: string;
  intent: VoiceIntentType;
  targetLanguage?: Language;
  targetVoiceReplyLanguage?: VoiceReplyLanguage;
  customerQuery?: string;
  matchedCustomerId?: string;
  matchedCustomerName?: string;
  matchedCustomers?: Customer[];
  amount?: number;
  phone?: string;
  address?: string;
  note?: string;
  lineItems?: TransactionLineItem[];
  productQuery?: string;
  outstandingFilter?: OutstandingFilterCriteria;
  followUpQuestion?: string;
  confidence: 'high' | 'medium' | 'low';
}
