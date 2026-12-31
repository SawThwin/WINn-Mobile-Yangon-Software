export type Language = 'my' | 'en';

export type ViewKey =
  | 'dashboard'
  | 'pos'
  | 'inventory'
  | 'sales'
  | 'repairs'
  | 'customers'
  | 'settings';

export type ProductCategory = 'phone' | 'tablet' | 'accessory';

export type ShopBranch = 'branch1' | 'branch2';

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
  costPrice: number;
  sellPrice: number;
  stock: number;
  lowStockThreshold: number;
  defaultWarrantyMonths: WarrantyMonths;
  imageKey: ProductImageKey;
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
  note: string;
  status: InvoiceStatus;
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

export interface ShopDatabase {
  version: number;
  products: Product[];
  sales: SaleInvoice[];
  repairs: RepairTicket[];
  customers: Customer[];
  settings: ShopSettings;
  lastInvoiceSeq?: number;
  lastRepairSeq?: number;
}
