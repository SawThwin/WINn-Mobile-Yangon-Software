import type {
  Language,
  PaymentEntry,
  PaymentMethod,
  ProductImageKey,
  SaleInvoice,
  ShopBranch,
  ShopSettings,
} from '../types/shop';

const SHOP_TIME_ZONE = 'Asia/Yangon';

export function getBranchLabel(branch: ShopBranch | undefined, lang: Language): string {
  if (branch === 'branch2') {
    return lang === 'my' ? 'ဆိုင်ခွဲ (၂)' : 'Branch (2)';
  }
  return lang === 'my' ? 'ဆိုင်ခွဲ (၁)' : 'Branch (1)';
}

export function getBranchAddress(
  branch: ShopBranch | undefined,
  settings: ShopSettings,
): string {
  if (branch === 'branch2' && settings.branch2Address?.trim()) {
    return settings.branch2Address.trim();
  }
  return settings.address;
}

export const PRODUCT_IMAGES: Record<ProductImageKey, string> = {
  iphone: '/src/assets/images/phone_iphone_flagship_1798705610954.jpg',
  samsung: '/src/assets/images/phone_samsung_ultra_1798705610908.jpg',
  xiaomi: '/src/assets/images/phone_xiaomi_pro_1798705611442.jpg',
  oppo: '/src/assets/images/phone_oppo_sleek_1798705612734.jpg',
  accessory: '/src/assets/images/phone_accessories_kit_1798705612109.jpg',
};

export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  cash: 'Cash',
  kbzpay: 'KBZPay',
  mmqr: 'MMQR',
  wavepay: 'WavePay',
  ayapay: 'AYA Pay',
  cbpay: 'CB Pay',
};

export function getPaymentMethodLabel(method: PaymentMethod, lang: Language = 'en'): string {
  if (method === 'cash' && lang === 'my') return 'ငွေသား';
  return PAYMENT_LABELS[method];
}

export function getInvoicePayments(
  inv: Pick<SaleInvoice, 'paymentMethod' | 'total' | 'cashAmount' | 'payAmount' | 'payments'>,
): PaymentEntry[] {
  if (inv.payments && inv.payments.length > 0) {
    const valid = inv.payments.filter((p) => p.amount > 0);
    if (valid.length > 0) return valid;
  }
  const hasLegacySplit =
    inv.paymentMethod !== 'cash' &&
    (inv.cashAmount ?? 0) > 0 &&
    (inv.payAmount ?? 0) > 0;
  if (hasLegacySplit) {
    return [
      { method: 'cash', amount: inv.cashAmount ?? 0 },
      { method: inv.paymentMethod, amount: inv.payAmount ?? 0 },
    ];
  }
  return [{ method: inv.paymentMethod, amount: inv.total }];
}

export function calculatePaymentSettlement(
  entries: PaymentEntry[],
  total: number,
): {
  totalPaid: number;
  remaining: number;
  change: number;
  netPayments: PaymentEntry[];
} {
  const safeTotal = Math.max(0, Math.round(total));
  const sanitized = entries
    .map((e) => ({ method: e.method, amount: Math.max(0, Math.round(e.amount)) }))
    .filter((e) => e.amount > 0);
  const totalPaid = sanitized.reduce((sum, e) => sum + e.amount, 0);
  const remaining = Math.max(0, safeTotal - totalPaid);
  const change = Math.max(0, totalPaid - safeTotal);

  // Allocate exact net payments summing to safeTotal (deducting change from cash first)
  const netPayments = sanitized.map((e) => ({ ...e }));
  let excess = change;
  if (excess > 0) {
    for (let i = netPayments.length - 1; i >= 0 && excess > 0; i -= 1) {
      if (netPayments[i].method === 'cash') {
        const deduct = Math.min(netPayments[i].amount, excess);
        netPayments[i].amount -= deduct;
        excess -= deduct;
      }
    }
    for (let i = netPayments.length - 1; i >= 0 && excess > 0; i -= 1) {
      const deduct = Math.min(netPayments[i].amount, excess);
      netPayments[i].amount -= deduct;
      excess -= deduct;
    }
  }

  return {
    totalPaid,
    remaining,
    change,
    netPayments: netPayments.filter((e) => e.amount > 0),
  };
}

export function formatPaymentSummary(
  inv: Pick<SaleInvoice, 'paymentMethod' | 'cashAmount' | 'payAmount' | 'payments'> & {
    total?: number;
  },
  lang: Language = 'my',
): string {
  const list = getInvoicePayments({
    paymentMethod: inv.paymentMethod,
    total: inv.total ?? 0,
    cashAmount: inv.cashAmount,
    payAmount: inv.payAmount,
    payments: inv.payments,
  });
  const uniqueMethods = Array.from(new Set(list.map((p) => p.method)));
  if (uniqueMethods.length > 1) {
    return uniqueMethods.map((m) => getPaymentMethodLabel(m, lang)).join(' + ');
  }
  return getPaymentMethodLabel(uniqueMethods[0] ?? inv.paymentMethod, lang);
}

export function formatMMK(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `${safe.toLocaleString('en-US')} Ks`;
}

export function formatNumber(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return safe.toLocaleString('en-US');
}

export function formatSpecs(storage: string, ram?: string): string {
  const cleanRam = ram?.trim();
  const cleanStorage = storage.trim();
  if (cleanRam && cleanStorage) return `${cleanRam} / ${cleanStorage}`;
  return cleanRam || cleanStorage;
}

export function formatMMKCompact(amount: number): string {
  const abs = Math.abs(amount);
  if (abs >= 1_000_000) {
    const val = amount / 1_000_000;
    return `${Number.isInteger(val) ? val : val.toFixed(1)}M`;
  }
  if (abs >= 1_000) {
    return `${Math.round(amount / 1_000)}K`;
  }
  return String(Math.round(amount));
}

export function formatMonthLabel(year: number, monthIndex: number): string {
  const d = new Date(year, monthIndex, 1);
  return d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
}

function getDatePartsInYangon(date: Date): {
  day: string;
  month: string;
  year: string;
  hour24: string;
  minute: string;
  second: string;
} {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: SHOP_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  return {
    day: get('day'),
    month: get('month'),
    year: get('year'),
    hour24: get('hour') === '24' ? '00' : get('hour'),
    minute: get('minute'),
    second: get('second'),
  };
}

export function formatTimeYangon(iso: string, includeSeconds = true): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-US', {
    timeZone: SHOP_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    ...(includeSeconds ? { second: '2-digit' } : {}),
    hour12: true,
  }).format(date);
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const { day, month, year } = getDatePartsInYangon(date);
  const time = formatTimeYangon(iso, false);
  return `${day}/${month}/${year} ${time}`;
}

export function formatDateShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const { day, month } = getDatePartsInYangon(date);
  return `${day}/${month}`;
}

export function formatDateOnly(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const { day, month, year } = getDatePartsInYangon(date);
  return `${day}/${month}/${year}`;
}

export function toYangonDateKey(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const { day, month, year } = getDatePartsInYangon(date);
  return `${year}-${month}-${day}`;
}

export function toYangonDateTimeInput(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const { year, month, day, hour24, minute } = getDatePartsInYangon(date);
  return `${year}-${month}-${day}T${hour24}:${minute}`;
}

export function fromYangonDateTimeInput(value: string, fallbackIso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value.trim());
  if (!m) return fallbackIso;
  const candidate = new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:00+06:30`);
  if (Number.isNaN(candidate.getTime())) return fallbackIso;
  return candidate.toISOString();
}

export function isSameDay(isoA: string, dateB: Date): boolean {
  const a = new Date(isoA);
  if (Number.isNaN(a.getTime())) return false;
  const pa = getDatePartsInYangon(a);
  const pb = getDatePartsInYangon(dateB);
  return pa.year === pb.year && pa.month === pb.month && pa.day === pb.day;
}

export function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${rand}`;
}

export function extractSequenceNumber(no: string, prefix: string, year?: number): number {
  const yearPart = year !== undefined ? String(year) : '\\d{4}';
  const re = new RegExp(`^${prefix}-${yearPart}-(\\d+)$`);
  const match = re.exec(no.trim());
  if (!match) return 0;
  const n = Number.parseInt(match[1], 10);
  return Number.isFinite(n) ? n : 0;
}

export function getMaxSequence(prefix: string, existingNos: string[], year = new Date().getFullYear()): number {
  let max = 0;
  for (const no of existingNos) {
    const n = extractSequenceNumber(no, prefix, year);
    if (n > max) max = n;
  }
  return max;
}

export function nextUniqueSequence(
  prefix: string,
  existingNos: string[],
  lastSeq = 0,
): { code: string; seq: number } {
  const year = new Date().getFullYear();
  const existingSet = new Set(existingNos.map((n) => n.trim().toUpperCase()));
  const maxExisting = getMaxSequence(prefix, existingNos, year);
  let seq = Math.max(maxExisting, lastSeq) + 1;
  let code = `${prefix}-${year}-${String(seq).padStart(4, '0')}`;
  while (existingSet.has(code.toUpperCase())) {
    seq += 1;
    code = `${prefix}-${year}-${String(seq).padStart(4, '0')}`;
  }
  return { code, seq };
}

export function nextSequenceNo(prefix: string, existingNos: string[], lastSeq = 0): string {
  return nextUniqueSequence(prefix, existingNos, lastSeq).code;
}

export function downloadFile(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}
