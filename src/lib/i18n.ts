import type { Language, ProductCategory, RepairStatus, ViewKey, WarrantyMonths } from '../types/shop';

export const NAV_LABELS: Record<Language, Record<ViewKey, string>> = {
  my: {
    dashboard: 'ခြုံငုံသုံးသပ်ချက်',
    pos: 'အရောင်းကောင်တာ (POS)',
    inventory: 'ကုန်ပစ္စည်းစာရင်း',
    sales: 'အရောင်းမှတ်တမ်း',
    repairs: 'ပြုပြင်ရေးဝန်ဆောင်မှု',
    customers: 'ဖောက်သည်စာရင်း',
    settings: 'ဆိုင်အပြင်အဆင်',
  },
  en: {
    dashboard: 'Dashboard',
    pos: 'POS Checkout',
    inventory: 'Inventory',
    sales: 'Sales History',
    repairs: 'Repairs',
    customers: 'Customers',
    settings: 'Settings',
  },
};

export const CATEGORY_LABELS: Record<Language, Record<ProductCategory, string>> = {
  my: {
    phone: 'ဖုန်း',
    tablet: 'တက်ဘလက်',
    accessory: 'Accessories',
  },
  en: {
    phone: 'Phone',
    tablet: 'Tablet',
    accessory: 'Accessory',
  },
};

export const REPAIR_STATUS_LABELS: Record<Language, Record<RepairStatus, string>> = {
  my: {
    received: 'လက်ခံထားဆဲ',
    diagnosing: 'စစ်ဆေးနေဆဲ',
    repairing: 'ပြုပြင်နေဆဲ',
    ready: 'ပြီးစီး (လာယူနိုင်)',
    delivered: 'ပေးအပ်ပြီး',
  },
  en: {
    received: 'Received',
    diagnosing: 'Diagnosing',
    repairing: 'Repairing',
    ready: 'Ready',
    delivered: 'Delivered',
  },
};

export const REPAIR_STATUS_ORDER: RepairStatus[] = [
  'received',
  'diagnosing',
  'repairing',
  'ready',
  'delivered',
];

export function formatWarranty(months: WarrantyMonths, lang: Language): string {
  if (months === 0) return lang === 'my' ? 'အာမခံမရှိ' : 'No Warranty';
  return lang === 'my' ? `${months} လ အာမခံ` : `${months} Mo Warranty`;
}

export function t(lang: Language, my: string, en: string): string {
  return lang === 'my' ? my : en;
}
