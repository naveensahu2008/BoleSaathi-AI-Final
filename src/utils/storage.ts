import { AppDatabase, Customer, Language } from '../types';

const STORAGE_KEY = 'bolesaathi_ai_db_v1';

export const createEmptyDatabase = (language: Language = 'en'): AppDatabase => ({
  activeProfile: null,
  language,
  voiceOutputEnabled: true,
  voiceReplyLanguage: 'auto',
  voiceReplyMode: 'text_and_voice',
  shopkeeper: {
    customers: [],
    transactions: [],
    products: [],
    expenses: [],
    notifications: [],
    notificationSettings: {
      shopName: language === 'hi' ? 'मेरी बोलसाथी दुकान' : 'My BoleSaathi Shop',
      autoSendEnabled: false,
      previewConfirmed: false,
      defaultChannel: 'whatsapp',
      defaultLanguage: language,
    },
  },
  student: {
    tasks: [],
    timetable: [],
    tests: [],
    subjects: [],
  },
  ecommerce: {
    products: [],
    orders: [],
  },
  business: {
    clients: [],
    employees: [],
    tasks: [],
    finances: [],
  },
  warehouse: {
    items: [],
    movements: [],
  },
  solar: {
    projects: [],
    technicians: [],
  },
  service: {
    clients: [],
    jobs: [],
  },
  other: {
    workspaceName: language === 'hi' ? 'मेरा कार्य हब' : 'My Work Hub',
    tasks: [],
    ledger: [],
    notes: [],
  },
});

const daysAgoIso = (days: number, hour = 11): string => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hour, 30, 0, 0);
  return d.toISOString();
};

const daysAheadDate = (days: number): string => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
};

export const createInitialDatabase = (): AppDatabase => ({
  activeProfile: null,
  language: 'en',
  voiceOutputEnabled: true,
  shopkeeper: {
    customers: [
      {
        id: 'BS-CUST-001',
        name: 'Ramesh Sharma',
        phone: '9876543210',
        address: 'Gali No. 4, Shastri Nagar',
        createdAt: daysAgoIso(25),
        lastRemindedAt: daysAgoIso(3),
        notificationPrefs: {
          enabled: true,
          consentGiven: true,
          consentUpdatedAt: daysAgoIso(25),
          channel: 'whatsapp',
          language: 'both',
        },
      },
      {
        id: 'BS-CUST-002',
        name: 'Sunita Devi',
        phone: '9823456711',
        address: 'Sector 2, Near Temple',
        createdAt: daysAgoIso(20),
        notificationPrefs: {
          enabled: true,
          consentGiven: true,
          consentUpdatedAt: daysAgoIso(20),
          channel: 'sms',
          language: 'hi',
        },
      },
      {
        id: 'BS-CUST-003',
        name: 'Vikram Patel',
        phone: '9711223344',
        address: 'Main Bazaar Road',
        createdAt: daysAgoIso(18),
      },
      {
        id: 'BS-CUST-004',
        name: 'Anita Verma',
        phone: '9910203040',
        address: 'Kishanpura Colony',
        createdAt: daysAgoIso(12),
        lastRemindedAt: daysAgoIso(5),
      },
      {
        id: 'BS-CUST-005',
        name: 'Manoj Gupta',
        phone: '9650443322',
        address: 'Station Road',
        createdAt: daysAgoIso(8),
      },
    ],
    transactions: [
      {
        id: 'TXN-1001',
        customerId: 'BS-CUST-001',
        customerName: 'Ramesh Sharma',
        type: 'udhaar',
        amount: 1450,
        note: 'Aashirvaad Atta 10kg, Fortune Oil 2L, Toor Dal',
        source: 'manual',
        createdAt: daysAgoIso(6, 10),
      },
      {
        id: 'TXN-1002',
        customerId: 'BS-CUST-001',
        customerName: 'Ramesh Sharma',
        type: 'payment',
        amount: 600,
        note: 'UPI Cashback Payment',
        source: 'manual',
        createdAt: daysAgoIso(4, 17),
      },
      {
        id: 'TXN-1003',
        customerId: 'BS-CUST-002',
        customerName: 'Sunita Devi',
        type: 'udhaar',
        amount: 820,
        note: 'Tata Tea Gold, Sugar 5kg, Surf Excel',
        source: 'voice',
        createdAt: daysAgoIso(5, 12),
      },
      {
        id: 'TXN-1004',
        customerId: 'BS-CUST-002',
        customerName: 'Sunita Devi',
        type: 'payment',
        amount: 500,
        note: 'Cash received at counter',
        source: 'manual',
        createdAt: daysAgoIso(2, 18),
      },
      {
        id: 'TXN-1005',
        customerId: 'BS-CUST-003',
        customerName: 'Vikram Patel',
        type: 'cash_sale',
        amount: 1280,
        note: 'Basmati Rice 5kg, Ghee 1L, Spices',
        source: 'manual',
        createdAt: daysAgoIso(3, 14),
      },
      {
        id: 'TXN-1006',
        customerId: 'BS-CUST-004',
        customerName: 'Anita Verma',
        type: 'udhaar',
        amount: 1950,
        note: 'Monthly Ration Pack',
        source: 'manual',
        createdAt: daysAgoIso(5, 11),
      },
      {
        id: 'TXN-1007',
        customerId: 'BS-CUST-005',
        customerName: 'Manoj Gupta',
        type: 'cash_sale',
        amount: 640,
        note: 'Cold drinks & snacks',
        source: 'voice',
        createdAt: daysAgoIso(1, 16),
      },
      {
        id: 'TXN-1008',
        customerId: 'BS-CUST-003',
        customerName: 'Vikram Patel',
        type: 'udhaar',
        amount: 450,
        note: 'Cooking Oil 2L',
        source: 'manual',
        createdAt: daysAgoIso(0, 9),
      },
    ],
    products: [
      {
        id: 'PRD-01',
        name: 'Aashirvaad Atta (10kg)',
        category: 'Grains & Flour',
        unit: 'bag',
        purchasePrice: 380,
        sellingPrice: 440,
        stock: 18,
        lowStockThreshold: 6,
        updatedAt: daysAgoIso(1),
      },
      {
        id: 'PRD-02',
        name: 'Fortune Mustard Oil (1L)',
        category: 'Cooking Oil',
        unit: 'bottle',
        purchasePrice: 138,
        sellingPrice: 165,
        stock: 4,
        lowStockThreshold: 8,
        updatedAt: daysAgoIso(0),
      },
      {
        id: 'PRD-03',
        name: 'Tata Tea Gold (500g)',
        category: 'Beverages',
        unit: 'pack',
        purchasePrice: 215,
        sellingPrice: 260,
        stock: 3,
        lowStockThreshold: 5,
        updatedAt: daysAgoIso(1),
      },
      {
        id: 'PRD-04',
        name: 'Toor Dal Unpolished (1kg)',
        category: 'Pulses',
        unit: 'kg',
        purchasePrice: 130,
        sellingPrice: 160,
        stock: 24,
        lowStockThreshold: 8,
        updatedAt: daysAgoIso(2),
      },
      {
        id: 'PRD-05',
        name: 'Amul Taaza Milk (1L)',
        category: 'Dairy',
        unit: 'pack',
        purchasePrice: 52,
        sellingPrice: 58,
        stock: 5,
        lowStockThreshold: 10,
        updatedAt: daysAgoIso(0),
      },
      {
        id: 'PRD-06',
        name: 'Surf Excel Easy Wash (1kg)',
        category: 'Home Care',
        unit: 'pack',
        purchasePrice: 112,
        sellingPrice: 135,
        stock: 14,
        lowStockThreshold: 5,
        updatedAt: daysAgoIso(3),
      },
      {
        id: 'PRD-07',
        name: 'Refined Sugar / Chini (1kg)',
        category: 'Groceries',
        unit: 'kg',
        purchasePrice: 40,
        sellingPrice: 48,
        stock: 32,
        lowStockThreshold: 10,
        updatedAt: daysAgoIso(1),
      },
    ],
    expenses: [
      {
        id: 'EXP-01',
        title: 'Wholesale Mandi Stock Refill',
        category: 'Stock Purchase',
        amount: 1450,
        date: daysAgoIso(5).split('T')[0],
        note: 'Paid to Agarwal Distributors',
      },
      {
        id: 'EXP-02',
        title: 'Shop Electricity Bill',
        category: 'Electricity',
        amount: 780,
        date: daysAgoIso(2).split('T')[0],
        note: 'Monthly meter reading',
      },
      {
        id: 'EXP-03',
        title: 'E-Rickshaw Delivery Tempo',
        category: 'Transport',
        amount: 250,
        date: daysAgoIso(1).split('T')[0],
      },
    ],
    notifications: [],
    notificationSettings: {
      shopName: 'BoleSaathi Kirana Store',
      autoSendEnabled: false,
      previewConfirmed: false,
      defaultChannel: 'whatsapp',
      defaultLanguage: 'en',
    },
  },
  student: {
    tasks: [
      { id: 'ST-1', title: 'Solve NCERT Physics Ch. 4 Numericals', subject: 'Physics', dueTime: '05:00 PM', priority: 'high', completed: false },
      { id: 'ST-2', title: 'Revise Organic Chemistry Reactions', subject: 'Chemistry', dueTime: '07:30 PM', priority: 'medium', completed: true },
      { id: 'ST-3', title: 'Practice 25 Integration Problems', subject: 'Mathematics', dueTime: '09:00 PM', priority: 'high', completed: false },
      { id: 'ST-4', title: 'Write English Essay Draft', subject: 'English', dueTime: '04:00 PM', priority: 'low', completed: true },
    ],
    timetable: [
      { id: 'TT-1', day: 'Mon', time: '07:00 - 08:30 AM', subject: 'Mathematics', topic: 'Calculus & Limits' },
      { id: 'TT-2', day: 'Mon', time: '05:00 - 06:30 PM', subject: 'Physics', topic: 'Electromagnetism' },
      { id: 'TT-3', day: 'Tue', time: '07:00 - 08:30 AM', subject: 'Chemistry', topic: 'Aldehydes & Ketones' },
      { id: 'TT-4', day: 'Wed', time: '05:00 - 06:30 PM', subject: 'Biology / CS', topic: 'SQL & Data Structures' },
      { id: 'TT-5', day: 'Fri', time: '06:00 - 07:30 PM', subject: 'Mock Revision', topic: 'Previous Year Papers' },
    ],
    tests: [
      { id: 'TST-1', title: 'Unit Test 3: Calculus', subject: 'Mathematics', date: daysAheadDate(3), syllabus: 'Ch. 5-7 Differentiation & Integrals', maxMarks: 50 },
      { id: 'TST-2', title: 'Weekly Physics Quiz', subject: 'Physics', date: daysAheadDate(6), syllabus: 'Moving Charges & Magnetism', maxMarks: 40 },
      { id: 'TST-3', title: 'Chemistry Mock Paper', subject: 'Chemistry', date: daysAgoIso(4).split('T')[0], syllabus: 'Electrochemistry', maxMarks: 50, scoredMarks: 43 },
      { id: 'TST-4', title: 'Mathematics Weekly Test 2', subject: 'Mathematics', date: daysAgoIso(10).split('T')[0], syllabus: 'Matrices & Determinants', maxMarks: 50, scoredMarks: 46 },
    ],
    subjects: [
      { id: 'SUB-1', name: 'Mathematics', progress: 78, hoursStudied: 24, targetHours: 30 },
      { id: 'SUB-2', name: 'Physics', progress: 64, hoursStudied: 18, targetHours: 28 },
      { id: 'SUB-3', name: 'Chemistry', progress: 72, hoursStudied: 19, targetHours: 25 },
      { id: 'SUB-4', name: 'English', progress: 88, hoursStudied: 11, targetHours: 12 },
    ],
  },
  ecommerce: {
    products: [
      { id: 'EC-P1', sku: 'BS-KRT-101', name: 'Jaipuri Cotton Kurti (Blue)', marketplace: 'Meesho', price: 649, cost: 340, stock: 22, lowStockAlert: 8 },
      { id: 'EC-P2', sku: 'BS-SPK-204', name: 'Brass Diya Pooja Set (4 Pcs)', marketplace: 'Amazon', price: 499, cost: 240, stock: 5, lowStockAlert: 10 },
      { id: 'EC-P3', sku: 'BS-BAG-309', name: 'Waterproof Laptop Sleeve 15"', marketplace: 'Flipkart', price: 799, cost: 420, stock: 16, lowStockAlert: 6 },
      { id: 'EC-P4', sku: 'BS-BOT-412', name: 'Copper Water Bottle 1L', marketplace: 'Direct', price: 899, cost: 460, stock: 4, lowStockAlert: 8 },
    ],
    orders: [
      { id: 'ORD-1', orderNumber: 'AMZ-90412', customerName: 'Priya Nair', city: 'Pune', productName: 'Brass Diya Pooja Set (4 Pcs)', qty: 2, totalAmount: 998, status: 'Shipped', courier: 'Delhivery', trackingId: 'DLV7788120', date: daysAgoIso(1).split('T')[0] },
      { id: 'ORD-2', orderNumber: 'MSH-33189', customerName: 'Kavita Joshi', city: 'Jaipur', productName: 'Jaipuri Cotton Kurti (Blue)', qty: 1, totalAmount: 649, status: 'Pending', date: daysAgoIso(0).split('T')[0] },
      { id: 'ORD-3', orderNumber: 'FLP-55102', customerName: 'Rohan Mehta', city: 'Surat', productName: 'Waterproof Laptop Sleeve 15"', qty: 1, totalAmount: 799, status: 'Delivered', courier: 'Ekart', trackingId: 'EKT4419021', date: daysAgoIso(3).split('T')[0] },
      { id: 'ORD-4', orderNumber: 'AMZ-88910', customerName: 'Neha Singh', city: 'Lucknow', productName: 'Copper Water Bottle 1L', qty: 1, totalAmount: 899, status: 'Returned', courier: 'BlueDart', trackingId: 'BD9910023', returnReason: 'Dent on cap during transit', date: daysAgoIso(4).split('T')[0] },
    ],
  },
  business: {
    clients: [
      { id: 'BIZ-C1', name: 'Arvind Bansal', company: 'Bansal Hardware & Pipes', phone: '9811002233', stage: 'Active', dealValue: 85000, pendingPayment: 25000 },
      { id: 'BIZ-C2', name: 'Meera Kulkarni', company: 'Sahyadri Foods Pvt Ltd', phone: '9822334455', stage: 'Retainer', dealValue: 120000, pendingPayment: 0 },
      { id: 'BIZ-C3', name: 'Deepak Malhotra', company: 'Metro Buildcon', phone: '9933445566', stage: 'Proposal', dealValue: 65000, pendingPayment: 15000 },
    ],
    employees: [
      { id: 'EMP-1', name: 'Rajesh Kumar', role: 'Sales Executive', phone: '9876012345', monthlySalary: 22000, status: 'Active' },
      { id: 'EMP-2', name: 'Pooja Yadav', role: 'Accounts & GST', phone: '9876098765', monthlySalary: 26000, status: 'Active' },
      { id: 'EMP-3', name: 'Imran Khan', role: 'Field Operations', phone: '9818112233', monthlySalary: 19500, status: 'Active' },
    ],
    tasks: [
      { id: 'BT-1', employeeName: 'Rajesh Kumar', title: 'Follow up with Metro Buildcon for PO', dueDate: daysAheadDate(1), status: 'In Progress' },
      { id: 'BT-2', employeeName: 'Pooja Yadav', title: 'File monthly GSTR-1 reconciliation', dueDate: daysAheadDate(3), status: 'Pending' },
      { id: 'BT-3', employeeName: 'Imran Khan', title: 'Deliver sample batch to Bansal Hardware', dueDate: daysAgoIso(0).split('T')[0], status: 'Completed' },
    ],
    finances: [
      { id: 'BF-1', type: 'income', title: 'Sahyadri Foods Monthly Retainer', party: 'Sahyadri Foods', amount: 40000, date: daysAgoIso(3).split('T')[0], status: 'Paid' },
      { id: 'BF-2', type: 'income', title: 'Bansal Hardware Milestone 1', party: 'Bansal Hardware', amount: 60000, date: daysAgoIso(6).split('T')[0], status: 'Paid' },
      { id: 'BF-3', type: 'expense', title: 'Office & Godown Rent', party: 'Sharma Properties', amount: 18000, date: daysAgoIso(5).split('T')[0], status: 'Paid' },
      { id: 'BF-4', type: 'expense', title: 'Packaging & Raw Material', party: 'Shree Traders', amount: 14500, date: daysAgoIso(2).split('T')[0], status: 'Pending' },
    ],
  },
  warehouse: {
    items: [
      { id: 'WH-1', sku: 'SKU-CE-401', name: 'LED Floodlight 50W IP66', zone: 'Zone A', rack: 'Rack A-04', quantity: 140, damagedQty: 3, unit: 'pcs' },
      { id: 'WH-2', sku: 'SKU-CB-112', name: 'Armoured Copper Cable 4C (100m)', zone: 'Zone B', rack: 'Bay B-02', quantity: 38, damagedQty: 0, unit: 'coils' },
      { id: 'WH-3', sku: 'SKU-PK-008', name: '5-Ply Corrugated Boxes (Medium)', zone: 'Zone C', rack: 'Pallet C-11', quantity: 620, damagedQty: 14, unit: 'pcs' },
      { id: 'WH-4', sku: 'SKU-SW-219', name: 'MCB Distribution Box 8-Way', zone: 'Zone A', rack: 'Rack A-09', quantity: 55, damagedQty: 1, unit: 'units' },
    ],
    movements: [
      { id: 'MOV-1', itemId: 'WH-1', itemName: 'LED Floodlight 50W IP66', type: 'Inward', quantity: 60, fromLocation: 'Factory Bhiwadi', toLocation: 'Zone A · Rack A-04', reference: 'GRN-2026-88', date: daysAgoIso(2).split('T')[0] },
      { id: 'MOV-2', itemId: 'WH-2', itemName: 'Armoured Copper Cable 4C (100m)', type: 'Outward', quantity: 12, fromLocation: 'Zone B · Bay B-02', toLocation: 'Jaipur Site Dispatch', reference: 'DSP-4410', date: daysAgoIso(1).split('T')[0] },
      { id: 'MOV-3', itemId: 'WH-3', itemName: '5-Ply Corrugated Boxes (Medium)', type: 'Transfer', quantity: 100, fromLocation: 'Zone C · Pallet C-11', toLocation: 'Packing Floor B', reference: 'TRF-109', date: daysAgoIso(0).split('T')[0] },
    ],
  },
  solar: {
    projects: [
      {
        id: 'SOL-101',
        customerName: 'Harishchandra Joshi',
        phone: '9829011223',
        city: 'Udaipur',
        capacityKw: 5,
        surveyStatus: 'Approved',
        installStage: 'Grid Synced',
        panelSpec: 'Waaree 540Wp Mono PERC x 10',
        inverterSpec: 'Growatt 5kW On-Grid',
        technician: 'Mahesh Saini',
        warrantyUntil: '2036-05-15',
        nextMaintenanceDate: daysAheadDate(12),
        monthlyGenKwh: 645,
      },
      {
        id: 'SOL-102',
        customerName: 'Kiran Deshmukh',
        phone: '9765432109',
        city: 'Nashik',
        capacityKw: 3,
        surveyStatus: 'Survey Done',
        installStage: 'Wiring',
        panelSpec: 'Adani 545Wp Bifacial x 6',
        inverterSpec: 'Luminous NXi 3kW',
        technician: 'Pankaj Verma',
        warrantyUntil: '2035-11-20',
        nextMaintenanceDate: daysAheadDate(4),
        monthlyGenKwh: 380,
      },
      {
        id: 'SOL-103',
        customerName: 'Savitri Rice Mill',
        phone: '9425066778',
        city: 'Raipur',
        capacityKw: 15,
        surveyStatus: 'Scheduled',
        installStage: 'Pending',
        panelSpec: 'Tata Power Solar 550Wp x 28',
        inverterSpec: 'Sungrow 15kW 3-Phase',
        technician: 'Mahesh Saini',
        warrantyUntil: '2037-01-10',
        nextMaintenanceDate: daysAheadDate(25),
        monthlyGenKwh: 0,
      },
    ],
    technicians: [
      { id: 'TEC-1', name: 'Mahesh Saini', phone: '9829123456', specialty: 'On-Grid & Net Metering', activeSites: 2 },
      { id: 'TEC-2', name: 'Pankaj Verma', phone: '9765001122', specialty: 'Rooftop Structure & DC Wiring', activeSites: 1 },
    ],
  },
  service: {
    clients: [
      { id: 'SRV-C1', name: 'Neelam Kapoor', phone: '9810456789', address: 'B-14 Malviya Nagar', applianceOrService: 'Split AC 1.5 Ton + RO Purifier' },
      { id: 'SRV-C2', name: 'Ajay Tiwari', phone: '9958112244', address: 'Flat 302, Green Park Residency', applianceOrService: 'Inverter & Battery Setup' },
      { id: 'SRV-C3', name: 'Farhan Siddiqui', phone: '9899334455', address: 'Shop 9, Civil Lines', applianceOrService: 'CCTV 4-Camera DVR' },
    ],
    jobs: [
      { id: 'JOB-201', clientName: 'Neelam Kapoor', phone: '9810456789', serviceType: 'AC Gas Refill & Jet Service', appointmentDate: daysAheadDate(0), appointmentTime: '11:30 AM', status: 'In Progress', fee: 1650, paymentStatus: 'Unpaid', followUpDate: daysAheadDate(90), notes: 'Check outdoor unit capacitor' },
      { id: 'JOB-202', clientName: 'Ajay Tiwari', phone: '9958112244', serviceType: 'RO Filter Membrane Replacement', appointmentDate: daysAheadDate(1), appointmentTime: '04:00 PM', status: 'Scheduled', fee: 1200, paymentStatus: 'Unpaid', followUpDate: daysAheadDate(180) },
      { id: 'JOB-203', clientName: 'Farhan Siddiqui', phone: '9899334455', serviceType: 'CCTV Hard Drive & BNC Check', appointmentDate: daysAgoIso(2).split('T')[0], appointmentTime: '02:00 PM', status: 'Completed', fee: 950, paymentStatus: 'Paid', followUpDate: daysAheadDate(30), notes: 'Replaced 2 BNC connectors' },
    ],
  },
  other: {
    workspaceName: 'My Personal & Work Hub',
    tasks: [
      { id: 'OT-1', title: 'Send monthly invoice PDF to client', category: 'Work', dueDate: daysAheadDate(0), done: false },
      { id: 'OT-2', title: 'Renew broadband & utility bills', category: 'Admin', dueDate: daysAheadDate(2), done: false },
      { id: 'OT-3', title: 'Organize GST receipts folder', category: 'Finance', dueDate: daysAgoIso(1).split('T')[0], done: true },
    ],
    ledger: [
      { id: 'OL-1', title: 'Freelance Consulting Fee', type: 'income', amount: 15000, date: daysAgoIso(3).split('T')[0] },
      { id: 'OL-2', title: 'Software & Cloud Tools', type: 'expense', amount: 1850, date: daysAgoIso(2).split('T')[0] },
      { id: 'OL-3', title: 'Local Travel & Client Meet', type: 'expense', amount: 640, date: daysAgoIso(1).split('T')[0] },
    ],
    notes: [
      { id: 'ON-1', title: 'Vendor Contact List', content: 'Sharma Printers: 9811224455 (Visiting cards & bill books)', updatedAt: daysAgoIso(2) },
      { id: 'ON-2', title: 'Weekly Goals', content: 'Finish pending client deliverables by Friday evening.', updatedAt: daysAgoIso(0) },
    ],
  },
});

export const loadDatabase = (): AppDatabase => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = createInitialDatabase();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    const parsed = JSON.parse(raw) as Partial<AppDatabase>;
    const defaults = createInitialDatabase();
    return {
      ...defaults,
      ...parsed,
      shopkeeper: {
        ...defaults.shopkeeper,
        ...(parsed.shopkeeper || {}),
        notifications: Array.isArray(parsed.shopkeeper?.notifications)
          ? parsed.shopkeeper.notifications
          : defaults.shopkeeper.notifications,
        notificationSettings: {
          ...defaults.shopkeeper.notificationSettings!,
          ...(parsed.shopkeeper?.notificationSettings || {}),
        },
      },
      student: { ...defaults.student, ...(parsed.student || {}) },
      ecommerce: { ...defaults.ecommerce, ...(parsed.ecommerce || {}) },
      business: { ...defaults.business, ...(parsed.business || {}) },
      warehouse: { ...defaults.warehouse, ...(parsed.warehouse || {}) },
      solar: { ...defaults.solar, ...(parsed.solar || {}) },
      service: { ...defaults.service, ...(parsed.service || {}) },
      other: { ...defaults.other, ...(parsed.other || {}) },
    };
  } catch {
    return createInitialDatabase();
  }
};

export const hasLegacyLocalTestData = (): boolean => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Partial<AppDatabase>;
    const custCount = parsed.shopkeeper?.customers?.length || 0;
    const txCount = parsed.shopkeeper?.transactions?.length || 0;
    return custCount > 0 || txCount > 0;
  } catch {
    return false;
  }
};

export const loadLegacyLocalDatabase = (): AppDatabase | null => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AppDatabase;
  } catch {
    return null;
  }
};

export const clearLegacyLocalDatabase = (): void => {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
};

export const saveDatabase = (db: AppDatabase): void => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch (err) {
    console.error('Failed to persist BoleSaathi AI database:', err);
  }
};

export const resetDatabaseToDemo = (): AppDatabase => {
  const initial = createInitialDatabase();
  saveDatabase(initial);
  return initial;
};

export const generateNextCustomerId = (customers: Customer[]): string => {
  let maxNum = 0;
  for (const c of customers) {
    const m = c.id.match(/BS-CUST-(\d+)/i);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  const next = maxNum + 1;
  return `BS-CUST-${String(next).padStart(3, '0')}`;
};

export const formatINR = (amount: number): string => {
  const abs = Math.abs(Math.round(amount));
  const formatted = new Intl.NumberFormat('en-IN').format(abs);
  return amount < 0 ? `-₹${formatted}` : `₹${formatted}`;
};

export const getCustomerBalanceStats = (
  customerId: string,
  transactions: AppDatabase['shopkeeper']['transactions'],
  customer?: Customer
) => {
  let totalUdhaar = 0;
  let totalPaid = 0;
  let totalCashSales = 0;
  let lastActivityAt = '';

  for (const t of transactions) {
    if (t.customerId !== customerId) continue;
    if (!lastActivityAt || t.createdAt > lastActivityAt) {
      lastActivityAt = t.createdAt;
    }
    if (t.type === 'udhaar') totalUdhaar += t.amount;
    else if (t.type === 'payment') totalPaid += t.amount;
    else if (t.type === 'cash_sale') totalCashSales += t.amount;
  }

  const openingBalance = typeof customer?.openingBalance === 'number' && !Number.isNaN(customer.openingBalance)
    ? Math.max(0, customer.openingBalance)
    : 0;
  const balanceAdjustment = typeof customer?.balanceAdjustment === 'number' && !Number.isNaN(customer.balanceAdjustment)
    ? customer.balanceAdjustment
    : 0;
  const rawNetDue = openingBalance + totalUdhaar + balanceAdjustment - totalPaid;

  return {
    totalUdhaar,
    totalPaid,
    totalCashSales,
    openingBalance,
    balanceAdjustment,
    totalCreditPurchases: openingBalance + totalUdhaar,
    totalPurchases: openingBalance + totalUdhaar + totalCashSales,
    balanceDue: Math.max(0, rawNetDue),
    overpaid: Math.max(0, -rawNetDue),
    lastActivityAt,
  };
};
