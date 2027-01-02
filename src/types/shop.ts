export type Language = 'my' | 'en';

export type ViewKey =
  | 'dashboard'
  | 'pos'
  | 'inventory'
  | 'sales'
  | 'transfers'
  | 'suppliers'
  | 'repairs'
  | 'expenses'
  | 'prices'
  | 'customers'
  | 'settings';

export type ProductCategory = 'phone' | 'tablet' | 'accessory';

export type ShopBranch = 'branch1' | 'branch2';

export type ProductBranchScope = ShopBranch | 'both';

export type UserRole = 'owner' | 'staff';

export interface UserAccount {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  branch?: ShopBranch;
  passwordSalt: string;
  passwordHash: string;
  active: boolean;
  createdAt: string;
  lastLoginAt?: string;
}

export interface AuthSession {
  userId: string;
  username: string;
  displayName: string;
  role: UserRole;
  branch?: ShopBranch;
  loggedInAt: string;
}

export type PaymentMethod = 'cash' | 'kbzpay' | 'wavepay' | 'ayapay' | 'cbpay' | 'mmqr';

export interface PaymentEntry {
  method: PaymentMethod;
  amount: number;
}

export type WarrantyMonths = 0 | 3 | 6 | 12;

export type RepairStatus =
  | 'received'
  | 'diagnosing'
  | 'repairing'
  | 'ready'
  | 'delivered';

export type InvoiceStatus = 'completed' | 'voided';

export type ProductImageKey =
  | 'iphone'
  | 'samsung'
  | 'xiaomi'
  | 'oppo'
  | 'accessory';

export interface Product {
  id: string;
  sku: string;
  brand: string;
  name: string;
  category: ProductCategory;
  ram?: string;
  storage: string;
  color: string;
  imei?: string;
  imei2?: string;
  costPrice: number;
  sellPrice: number;
  stock: number;
  lowStockThreshold: number;
  defaultWarrantyMonths: WarrantyMonths;
  imageKey: ProductImageKey;
  branch?: ProductBranchScope;
  stockInDate?: string;
  lastSoldAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CartItem {
  productId: string;
  sku: string;
  brand: string;
  name: string;
  category?: ProductCategory;
  ram?: string;
  storage: string;
  color: string;
  unitPrice: number;
  costPrice: number;
  qty: number;
  imei: string;
  imei2?: string;
  warrantyMonths: WarrantyMonths;
}

export interface SaleInvoiceItem {
  productId: string;
  sku: string;
  brand: string;
  name: string;
  category?: ProductCategory;
  ram?: string;
  storage: string;
  color: string;
  unitPrice: number;
  costPrice: number;
  qty: number;
  imei: string;
  imei2?: string;
  warrantyMonths: WarrantyMonths;
}

export type SalePaymentStatus = 'paid' | 'partial' | 'unpaid';

export interface CreditPaymentRecord {
  id: string;
  amount: number;
  method: PaymentMethod;
  paidAt: string;
  note?: string;
  recordedByName?: string;
}

export interface SaleInvoice {
  id: string;
  invoiceNo: string;
  branch?: ShopBranch;
  createdAt: string;
  customerId: string | null;
  customerName: string;
  customerPhone: string;
  items: SaleInvoiceItem[];
  subtotal: number;
  discount: number;
  total: number;
  costTotal: number;
  paymentMethod: PaymentMethod;
  payments?: PaymentEntry[];
  cashAmount?: number;
  payAmount?: number;
  amountReceived: number;
  changeAmount: number;
  balanceDue?: number;
  dueDate?: string;
  paymentStatus?: SalePaymentStatus;
  paymentHistory?: CreditPaymentRecord[];
  note: string;
  status: InvoiceStatus;
  soldByUserId?: string;
  soldByUsername?: string;
  soldByName?: string;
}

export interface RepairTicket {
  id: string;
  ticketNo: string;
  branch?: ShopBranch;
  createdAt: string;
  updatedAt: string;
  customerId: string | null;
  customerName: string;
  customerPhone: string;
  deviceBrand: string;
  deviceModel: string;
  imei: string;
  issue: string;
  technician: string;
  estimatedCost: number;
  deposit: number;
  paymentMethod?: PaymentMethod;
  status: RepairStatus;
  promisedDate: string;
  notes: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  township: string;
  notes: string;
  createdAt: string;
}

export type ExpenseCategory =
  | 'rent'
  | 'utilities'
  | 'salary'
  | 'transport'
  | 'supplies'
  | 'maintenance'
  | 'marketing'
  | 'other';

export interface ShopExpense {
  id: string;
  date: string;
  branch: ShopBranch;
  category: ExpenseCategory;
  title: string;
  amount: number;
  paymentMethod: PaymentMethod;
  note?: string;
  recordedByUserId?: string;
  recordedByUsername?: string;
  recordedByName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ShopSettings {
  shopName: string;
  tagline: string;
  address: string;
  branch2Address?: string;
  defaultBranch?: ShopBranch;
  phone: string;
  receiptFooter: string;
  defaultLowStock: number;
}

export interface PriceChangeEntry {
  id: string;
  productId: string;
  sku: string;
  productName: string;
  branch?: ProductBranchScope;
  oldCostPrice: number;
  newCostPrice: number;
  oldSellPrice: number;
  newSellPrice: number;
  reason?: string;
  changedByUserId?: string;
  changedByName?: string;
  changedAt: string;
}

export interface StockTransfer {
  id: string;
  productId: string;
  targetProductId?: string;
  sku: string;
  productName: string;
  fromBranch: ShopBranch;
  toBranch: ShopBranch;
  qty: number;
  sharedStock?: boolean;
  note?: string;
  transferredByUserId: string;
  transferredByName?: string;
  createdAt: string;
}

export interface Supplier {
  id: string;
  name: string;
  phone: string;
  address: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface StockInRecord {
  id: string;
  supplierId?: string | null;
  supplierName: string;
  productId: string;
  sku: string;
  productName: string;
  branch: ProductBranchScope;
  qty: number;
  unitCost: number;
  totalCost: number;
  previousCostPrice: number;
  costUpdated: boolean;
  purchasedDate: string;
  note?: string;
  recordedByUserId: string;
  recordedByName?: string;
  createdAt: string;
}

export interface ShopDatabase {
  version: number;
  products: Product[];
  sales: SaleInvoice[];
  repairs: RepairTicket[];
  customers: Customer[];
  expenses?: ShopExpense[];
  priceHistory?: PriceChangeEntry[];
  stockTransfers?: StockTransfer[];
  suppliers?: Supplier[];
  stockIns?: StockInRecord[];
  settings: ShopSettings;
  users?: UserAccount[];
  lastInvoiceSeq?: number;
  lastRepairSeq?: number;
}
