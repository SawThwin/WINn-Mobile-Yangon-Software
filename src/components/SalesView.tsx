import { useMemo, useState } from 'react';
import {
  Banknote,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Pencil,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  PAYMENT_LABELS,
  downloadFile,
  escapeCsvCell,
  formatDateOnly,
  formatDateTime,
  formatMMK,
  formatPaymentSummary,
  formatTimeYangon,
  getBranchLabel,
  getInvoicePayments,
  getPaymentMethodLabel,
  toYangonDateKey,
} from '../lib/format';
import { t } from '../lib/i18n';
import type {
  Language,
  PaymentMethod,
  Product,
  SaleInvoice,
  SaleInvoiceItem,
  ShopBranch,
  ShopSettings,
} from '../types/shop';
import { ConfirmDialog } from './ConfirmDialog';
import { DailyReportModal, type DailyReportSummary } from './DailyReportModal';
import { SaleInvoiceEditModal } from './SaleInvoiceEditModal';

interface SalesViewProps {
  sales: SaleInvoice[];
  products: Product[];
  settings: ShopSettings;
  canVoid?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  lockedBranch?: ShopBranch;
  lang: Language;
  onViewReceipt: (invoice: SaleInvoice) => void;
  onVoidInvoice: (invoiceId: string) => void;
  onUpdateInvoice?: (invoice: SaleInvoice) => void;
  onDeleteInvoices?: (invoiceIds: string[], restoreStock: boolean) => void;
  onCollectCreditPayment?: (
    invoice: SaleInvoice,
    amount: number,
    method: PaymentMethod,
    note: string,
  ) => void;
}

function safeQty(value: number): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
}

function resolveItemCategory(
  item: SaleInvoiceItem,
  productMap: Map<string, Product>,
): 'phone' | 'accessory' {
  const cat = item.category ?? productMap.get(item.productId)?.category;
  if (cat === 'accessory') return 'accessory';
  if (cat === 'phone' || cat === 'tablet') return 'phone';
  if (item.imei.trim() || (item.imei2 ?? '').trim() || (item.ram ?? '').trim()) {
    return 'phone';
  }
  const lower = item.name.toLowerCase();
  if (
    lower.includes('adapter') ||
    lower.includes('charger') ||
    lower.includes('cable') ||
    lower.includes('case') ||
    lower.includes('cover') ||
    lower.includes('glass') ||
    lower.includes('protector') ||
    lower.includes('earphone') ||
    lower.includes('earbud') ||
    lower.includes('airpods') ||
    lower.includes('power bank')
  ) {
    return 'accessory';
  }
  return 'phone';
}

const PAYMENT_ORDER: PaymentMethod[] = [
  'kbzpay',
  'mmqr',
  'cash',
  'wavepay',
  'ayapay',
  'cbpay',
];

function formatDateKeyLabel(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function shiftDateKey(dateKey: string, deltaDays: number): string {
  const parts = dateKey.split('-').map((n) => Number.parseInt(n, 10));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return dateKey;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + deltaDays, 12, 0, 0));
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

interface DailyGroup {
  dateKey: string;
  invoices: SaleInvoice[];
  completedCount: number;
  voidedCount: number;
  unitsSold: number;
  phoneUnits: number;
  accessoryUnits: number;
  totalRevenue: number;
  totalProfit: number;
  paymentBreakdown: Array<{ method: PaymentMethod; amount: number }>;
}

export function SalesView({
  sales,
  products,
  settings,
  canVoid = true,
  canEdit = false,
  canDelete = false,
  lockedBranch,
  lang,
  onViewReceipt,
  onVoidInvoice,
  onUpdateInvoice,
  onDeleteInvoices,
  onCollectCreditPayment,
}: SalesViewProps) {
  const productMap = useMemo(() => {
    const map = new Map<string, Product>();
    for (const p of products) map.set(p.id, p);
    return map;
  }, [products]);
  const todayKey = toYangonDateKey(new Date().toISOString());
  const [reportDate, setReportDate] = useState(todayKey);
  const [reportBranch, setReportBranch] = useState<'all' | ShopBranch>(lockedBranch ?? 'all');
  const [dailyReportOpen, setDailyReportOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'byDay' | 'invoices'>('byDay');
  const [expandedDates, setExpandedDates] = useState<Set<string>>(() => {
    const initial = new Set<string>();
    const hasToday = sales.some((s) => toYangonDateKey(s.createdAt) === todayKey);
    if (hasToday) {
      initial.add(todayKey);
    } else if (sales.length > 0) {
      const latest = sales
        .map((s) => toYangonDateKey(s.createdAt))
        .filter(Boolean)
        .sort((a, b) => b.localeCompare(a))[0];
      if (latest) initial.add(latest);
    }
    return initial;
  });

  const [search, setSearch] = useState('');
  const [paymentFilter, setPaymentFilter] = useState<'all' | PaymentMethod>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'due' | 'voided'>('all');
  const [pendingVoid, setPendingVoid] = useState<SaleInvoice | null>(null);
  const [pendingDelete, setPendingDelete] = useState<SaleInvoice | null>(null);
  const [clearDayOpen, setClearDayOpen] = useState(false);
  const [restoreStockOnDelete, setRestoreStockOnDelete] = useState(true);
  const [editingInvoice, setEditingInvoice] = useState<SaleInvoice | null>(null);
  const [collectingInvoice, setCollectingInvoice] = useState<SaleInvoice | null>(null);
  const [collectAmount, setCollectAmount] = useState('');
  const [collectMethod, setCollectMethod] = useState<PaymentMethod>('kbzpay');
  const [collectNote, setCollectNote] = useState('');

  const toggleExpandedDate = (dateKey: string) => {
    setExpandedDates((prev) => {
      const next = new Set(prev);
      if (next.has(dateKey)) next.delete(dateKey);
      else next.add(dateKey);
      return next;
    });
  };

  const totalDueSummary = useMemo(() => {
    let count = 0;
    let amount = 0;
    for (const inv of sales) {
      if (reportBranch !== 'all' && (inv.branch ?? 'branch1') !== reportBranch) continue;
      if (inv.status === 'completed' && (Number(inv.balanceDue) || 0) > 0) {
        count += 1;
        amount += Math.max(0, Number(inv.balanceDue) || 0);
      }
    }
    return { count, amount };
  }, [sales, reportBranch]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sales.filter((inv) => {
      if (reportBranch !== 'all') {
        const b = inv.branch ?? 'branch1';
        if (b !== reportBranch) return false;
      }
      if (paymentFilter !== 'all') {
        const matchesPayment = getInvoicePayments(inv).some(
          (p) => p.method === paymentFilter,
        );
        if (!matchesPayment) return false;
      }
      if (statusFilter === 'due') {
        if (inv.status !== 'completed' || (Number(inv.balanceDue) || 0) <= 0) return false;
      } else if (statusFilter !== 'all' && inv.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      const dateKey = toYangonDateKey(inv.createdAt);
      const dateDisplay = formatDateKeyLabel(dateKey);
      return (
        inv.invoiceNo.toLowerCase().includes(q) ||
        inv.customerName.toLowerCase().includes(q) ||
        inv.customerPhone.toLowerCase().includes(q) ||
        dateKey.includes(q) ||
        dateDisplay.includes(q) ||
        inv.items.some(
          (i) =>
            i.name.toLowerCase().includes(q) ||
            i.imei.toLowerCase().includes(q) ||
            (i.imei2 ?? '').toLowerCase().includes(q),
        )
      );
    });
  }, [sales, reportBranch, search, paymentFilter, statusFilter]);

  const dailyGroups: DailyGroup[] = useMemo(() => {
    const map = new Map<string, SaleInvoice[]>();
    for (const inv of filtered) {
      const key = toYangonDateKey(inv.createdAt) || 'unknown';
      const bucket = map.get(key);
      if (bucket) bucket.push(inv);
      else map.set(key, [inv]);
    }
    const keys = Array.from(map.keys()).sort((a, b) => b.localeCompare(a));
    return keys.map((dateKey) => {
      const list = (map.get(dateKey) ?? []).sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
      const completed = list.filter((i) => i.status === 'completed');
      const voidedCount = list.length - completed.length;
      let phoneUnits = 0;
      let accessoryUnits = 0;
      const methodMap = new Map<PaymentMethod, number>();
      let totalRevenue = 0;
      let totalProfit = 0;
      for (const inv of completed) {
        totalRevenue += inv.total;
        totalProfit += inv.total - inv.costTotal;
        for (const item of inv.items) {
          const qty = safeQty(item.qty);
          if (resolveItemCategory(item, productMap) === 'accessory') {
            accessoryUnits += qty;
          } else {
            phoneUnits += qty;
          }
        }
        for (const p of getInvoicePayments(inv)) {
          methodMap.set(p.method, (methodMap.get(p.method) ?? 0) + p.amount);
        }
      }
      const paymentBreakdown = PAYMENT_ORDER.map((method) => ({
        method,
        amount: methodMap.get(method) ?? 0,
      })).filter((entry) => entry.amount > 0);
      return {
        dateKey,
        invoices: list,
        completedCount: completed.length,
        voidedCount,
        unitsSold: phoneUnits + accessoryUnits,
        phoneUnits,
        accessoryUnits,
        totalRevenue,
        totalProfit,
        paymentBreakdown,
      };
    });
  }, [filtered, productMap]);

  const completedTotal = useMemo(
    () =>
      filtered
        .filter((s) => s.status === 'completed')
        .reduce((sum, s) => sum + s.total, 0),
    [filtered],
  );
  const completedProfit = useMemo(
    () =>
      filtered
        .filter((s) => s.status === 'completed')
        .reduce((sum, s) => sum + (s.total - s.costTotal), 0),
    [filtered],
  );
  const completedUnits = useMemo(
    () =>
      filtered
        .filter((s) => s.status === 'completed')
        .reduce(
          (sum, s) => sum + s.items.reduce((iSum, item) => iSum + safeQty(item.qty), 0),
          0,
        ),
    [filtered],
  );

  const dailySummary: DailyReportSummary = useMemo(() => {
    const dayInvoices = sales
      .filter((inv) => {
        if (toYangonDateKey(inv.createdAt) !== reportDate) return false;
        if (reportBranch !== 'all') {
          const b = inv.branch ?? 'branch1';
          if (b !== reportBranch) return false;
        }
        return true;
      })
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

    const completed = dayInvoices.filter((inv) => inv.status === 'completed');
    const voidedCount = dayInvoices.length - completed.length;
    const grossSubtotal = completed.reduce((sum, s) => sum + s.subtotal, 0);
    const totalDiscount = completed.reduce((sum, s) => sum + s.discount, 0);
    const totalRevenue = completed.reduce((sum, s) => sum + s.total, 0);
    const totalProfit = completed.reduce((sum, s) => sum + (s.total - s.costTotal), 0);
    const totalChange = completed.reduce((sum, s) => sum + s.changeAmount, 0);
    let phoneUnits = 0;
    let accessoryUnits = 0;
    for (const s of completed) {
      for (const item of s.items) {
        const qty = safeQty(item.qty);
        if (resolveItemCategory(item, productMap) === 'accessory') {
          accessoryUnits += qty;
        } else {
          phoneUnits += qty;
        }
      }
    }
    const unitsSold = phoneUnits + accessoryUnits;

    const methodMap = new Map<PaymentMethod, number>();
    for (const inv of completed) {
      for (const p of getInvoicePayments(inv)) {
        methodMap.set(p.method, (methodMap.get(p.method) ?? 0) + p.amount);
      }
    }
    const cashTotal = methodMap.get('cash') ?? 0;
    const digitalTotal = Math.max(0, totalRevenue - cashTotal);
    const paymentBreakdown = PAYMENT_ORDER.map((method) => {
      const amount = methodMap.get(method) ?? 0;
      return {
        method,
        amount,
        share: totalRevenue > 0 ? Math.round((amount / totalRevenue) * 100) : 0,
      };
    }).filter((entry) => entry.amount > 0);

    return {
      dateKey: reportDate,
      branchFilter: reportBranch,
      invoices: dayInvoices,
      completedCount: completed.length,
      voidedCount,
      unitsSold,
      phoneUnits,
      accessoryUnits,
      grossSubtotal,
      totalDiscount,
      totalRevenue,
      totalProfit,
      totalChange,
      cashTotal,
      digitalTotal,
      paymentBreakdown,
    };
  }, [sales, reportDate, reportBranch, productMap]);

  const exportInvoicesCsv = (list: SaleInvoice[], filename: string) => {
    const headers = [
      'Invoice No',
      'Branch',
      'Cashier',
      'Date',
      'Time (MMT)',
      'Customer',
      'Phone',
      'Items',
      'Qty (Total)',
      'Phones Qty',
      'Accessories Qty',
      'IMEIs',
      'Payment',
      'Payment Breakdown',
      'Cash Paid (MMK)',
      'Digital Pay (MMK)',
      'Received (MMK)',
      'Change (MMK)',
      'Subtotal (MMK)',
      'Discount (MMK)',
      'Total (MMK)',
      'Est. Profit (MMK)',
      'Status',
    ];
    const rows = list.map((inv) => {
      const entries = getInvoicePayments(inv);
      const cashPaid = entries
        .filter((p) => p.method === 'cash')
        .reduce((sum, p) => sum + p.amount, 0);
      const digitalPaid = entries
        .filter((p) => p.method !== 'cash')
        .reduce((sum, p) => sum + p.amount, 0);
      const breakdown = entries
        .map((p) => `${getPaymentMethodLabel(p.method, 'en')}: ${p.amount}`)
        .join('; ');
      let invPhoneQty = 0;
      let invAccQty = 0;
      for (const item of inv.items) {
        const qty = safeQty(item.qty);
        if (resolveItemCategory(item, productMap) === 'accessory') {
          invAccQty += qty;
        } else {
          invPhoneQty += qty;
        }
      }
      return [
        inv.invoiceNo,
        getBranchLabel(inv.branch, 'en'),
        inv.soldByName
          ? `${inv.soldByName}${inv.soldByUsername ? ` (@${inv.soldByUsername})` : ''}`
          : '',
        formatDateOnly(inv.createdAt),
        formatTimeYangon(inv.createdAt, true),
        inv.customerName,
        inv.customerPhone,
        inv.items.map((i) => `${i.name} x${safeQty(i.qty)}`).join('; '),
        invPhoneQty + invAccQty,
        invPhoneQty,
        invAccQty,
        inv.items
          .flatMap((i) => [i.imei, i.imei2 ?? ''])
          .filter(Boolean)
          .join('; '),
        formatPaymentSummary(inv, lang),
        breakdown,
        cashPaid,
        digitalPaid,
        inv.amountReceived || inv.total,
        inv.changeAmount,
        inv.subtotal,
        inv.discount,
        inv.total,
        inv.total - inv.costTotal,
        inv.status,
      ];
    });
    const csv = [headers, ...rows]
      .map((r) => r.map(escapeCsvCell).join(','))
      .join('\n');
    downloadFile(`\uFEFF${csv}`, filename, 'text/csv;charset=utf-8;');
  };

  const handleExportCsv = () => {
    const dateStamp = new Date().toISOString().slice(0, 10);
    exportInvoicesCsv(filtered, `winn-mobile-sales-${dateStamp}.csv`);
  };

  const handleExportDailyCsv = () => {
    const branchSuffix = reportBranch === 'all' ? 'all' : reportBranch;
    exportInvoicesCsv(
      dailySummary.invoices,
      `winn-mobile-daily-report-${reportDate}-${branchSuffix}.csv`,
    );
  };

  const dailyMarginPct =
    dailySummary.totalRevenue > 0
      ? ((dailySummary.totalProfit / dailySummary.totalRevenue) * 100).toFixed(1)
      : '0.0';

  const renderInvoiceRow = (inv: SaleInvoice, timeOnly: boolean) => {
    const imeiItems = inv.items.filter(
      (i) => i.imei.trim() || (i.imei2 ?? '').trim(),
    );
    const payments = getInvoicePayments(inv);
    return (
      <tr key={inv.id} className="transition-colors hover:bg-slate-50/70">
        <td className="px-5 py-3 whitespace-nowrap">
          <div className="font-mono font-semibold text-slate-900 tabular-nums">
            {inv.invoiceNo}
          </div>
          <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
            {timeOnly
              ? formatTimeYangon(inv.createdAt, false)
              : formatDateTime(inv.createdAt)}
          </div>
          {inv.branch && (
            <div className="mt-0.5 text-[10px] text-slate-500">
              {getBranchLabel(inv.branch, lang)}
            </div>
          )}
          {inv.soldByName && (
            <div className="mt-0.5 text-[10px] font-medium text-orange-700">
              {inv.soldByName}
            </div>
          )}
        </td>
        <td className="px-3 py-3">
          <div className="max-w-[180px] truncate font-medium text-slate-900">
            {inv.customerName}
          </div>
          {inv.customerPhone && (
            <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
              {inv.customerPhone}
            </div>
          )}
        </td>
        <td className="px-3 py-3">
          <div className="space-y-0.5">
            {inv.items.map((item, idx) => (
              <div key={`${item.productId}-${idx}`} className="text-[11px] text-slate-700">
                <span className="font-medium text-slate-900">{item.name}</span>
                <span className="ml-1 font-mono text-slate-500">×{safeQty(item.qty)}</span>
              </div>
            ))}
          </div>
        </td>
        <td className="px-3 py-3 whitespace-nowrap">
          {imeiItems.length === 0 ? (
            <span className="text-slate-400">—</span>
          ) : (
            <div className="space-y-1 font-mono text-[11px] text-slate-700 tabular-nums">
              {imeiItems.map((item, idx) => (
                <div key={`${item.productId}-imei-${idx}`} className="space-y-0.5">
                  {imeiItems.length > 1 && (
                    <div className="font-sans text-[10px] font-medium text-slate-500">
                      {item.name}
                    </div>
                  )}
                  {item.imei.trim() && (
                    <div>
                      <span className="text-slate-400">
                        {item.imei2?.trim() ? '1: ' : ''}
                      </span>
                      <span>{item.imei.trim()}</span>
                    </div>
                  )}
                  {item.imei2?.trim() && (
                    <div>
                      <span className="text-slate-400">2: </span>
                      <span>{item.imei2.trim()}</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </td>
        <td className="px-3 py-3 text-slate-700">
          <div className="whitespace-nowrap">{formatPaymentSummary(inv, lang)}</div>
          {payments.length > 1 && (
            <div className="mt-0.5 font-mono text-[10px] leading-relaxed text-slate-500 tabular-nums">
              {payments
                .map(
                  (p) =>
                    `${getPaymentMethodLabel(p.method, lang)} ${p.amount.toLocaleString('en-US')}`,
                )
                .join(' · ')}
            </div>
          )}
        </td>
        <td className="px-3 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
          {formatMMK(inv.total)}
          {inv.discount > 0 && (
            <div className="text-[10px] font-normal text-slate-500">
              -{formatMMK(inv.discount)}
            </div>
          )}
        </td>
        <td className="px-3 py-3 whitespace-nowrap">
          {inv.status === 'voided' ? (
            <span className="font-medium text-red-700">
              {t(lang, 'ပယ်ဖျက်ပြီး', 'Voided')}
            </span>
          ) : (Number(inv.balanceDue) || 0) > 0 ? (
            <div>
              <span className="font-semibold text-amber-700">
                {inv.paymentStatus === 'unpaid'
                  ? t(lang, 'အကြွေး (Unpaid)', 'Unpaid')
                  : t(lang, 'စရန်ပေး (Partial)', 'Partial')}
              </span>
              <div className="mt-0.5 font-mono text-[10.5px] font-semibold text-amber-800 tabular-nums">
                {t(lang, 'ကျန်', 'Due')}: {formatMMK(Number(inv.balanceDue) || 0)}
              </div>
              {inv.dueDate && (
                <div className="font-mono text-[10px] text-zinc-500 tabular-nums">
                  {inv.dueDate}
                </div>
              )}
            </div>
          ) : (
            <span className="font-medium text-emerald-700">
              {t(lang, 'ပြီးစီး', 'Completed')}
            </span>
          )}
        </td>
        <td className="px-5 py-3 text-right whitespace-nowrap">
          <div className="inline-flex items-center gap-1">
            {onCollectCreditPayment && inv.status === 'completed' && (Number(inv.balanceDue) || 0) > 0 && (
              <button
                type="button"
                onClick={() => {
                  setCollectingInvoice(inv);
                  setCollectAmount(String(Math.round(Number(inv.balanceDue) || 0)));
                  setCollectMethod('kbzpay');
                  setCollectNote('');
                }}
                title={t(lang, 'အကြွေးငွေ ကောက်ခံမည်', 'Collect Payment')}
                aria-label={t(lang, 'အကြွေးငွေ ကောက်ခံမည်', 'Collect Payment')}
                className="flex h-8 w-8 items-center justify-center rounded-md text-amber-700 hover:bg-amber-50"
              >
                <Banknote className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={() => onViewReceipt(inv)}
              title={t(lang, 'ဘောင်ချာကြည့်ရန်', 'View / Print Receipt')}
              className="flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            {canEdit && onUpdateInvoice && (
              <button
                type="button"
                onClick={() => setEditingInvoice(inv)}
                title={t(lang, 'ဘောင်ချာပြင်ဆင်မည်', 'Edit Invoice')}
                aria-label={t(lang, 'ဘောင်ချာပြင်ဆင်မည်', 'Edit Invoice')}
                className="flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-orange-50 hover:text-orange-700"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
            {canVoid && inv.status === 'completed' && (
              <button
                type="button"
                onClick={() => setPendingVoid(inv)}
                title={t(lang, 'ပယ်ဖျက်ပြီး လက်ကျန်ပြန်သွင်းမည်', 'Void & Restock')}
                className="flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-red-50 hover:text-red-700"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
            {canDelete && onDeleteInvoices && (
              <button
                type="button"
                onClick={() => {
                  setRestoreStockOnDelete(inv.status === 'completed');
                  setPendingDelete(inv);
                }}
                title={t(lang, 'ဘောင်ချာ အပြီးဖျက်မည်', 'Delete Invoice')}
                aria-label={t(lang, 'ဘောင်ချာ အပြီးဖျက်မည်', 'Delete Invoice')}
                className="flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-red-50 hover:text-red-700"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </td>
      </tr>
    );
  };

  return (
    <>
    <div className={dailyReportOpen ? 'no-print space-y-5' : 'space-y-5'}>
      {/* Daily Sales Summary Card */}
      <section className="glass-card overflow-hidden rounded-2xl">
        <div className="flex flex-col gap-3 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-orange-600 text-white shadow-[0_8px_16px_-6px_rgba(234,88,12,0.55)]">
              <Calendar className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                {t(lang, 'နေ့စဉ် အရောင်းအကျဉ်းချုပ်', 'Daily Sales Summary')}
              </h2>
              <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                {formatDateKeyLabel(reportDate)} ·{' '}
                {reportBranch === 'all'
                  ? t(lang, 'ဆိုင်ခွဲအားလုံး', 'All Branches')
                  : getBranchLabel(reportBranch, lang)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center overflow-hidden rounded-lg border border-slate-200 bg-white">
              <button
                type="button"
                onClick={() => setReportDate((prev) => shiftDateKey(prev, -1))}
                aria-label={t(lang, 'ယခင်နေ့', 'Previous day')}
                title={t(lang, 'ယခင်နေ့', 'Previous day')}
                className="flex h-9 w-8 items-center justify-center text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-900"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <input
                type="date"
                value={reportDate}
                onChange={(e) => {
                  if (e.target.value) setReportDate(e.target.value);
                }}
                aria-label={t(lang, 'အစီရင်ခံစာ ရက်စွဲ', 'Report date')}
                className="min-h-[36px] border-x border-slate-200 bg-white px-2.5 font-mono text-xs text-slate-800 focus:border-[#F97316] focus:outline-none tabular-nums"
              />
              <button
                type="button"
                onClick={() => setReportDate((prev) => shiftDateKey(prev, 1))}
                aria-label={t(lang, 'နောက်တစ်နေ့', 'Next day')}
                title={t(lang, 'နောက်တစ်နေ့', 'Next day')}
                className="flex h-9 w-8 items-center justify-center text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-900"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            {reportDate !== todayKey && (
              <button
                type="button"
                onClick={() => setReportDate(todayKey)}
                className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                {t(lang, 'ယနေ့', 'Today')}
              </button>
            )}
            {lockedBranch ? (
              <span className="inline-flex min-h-[36px] items-center rounded-lg border border-orange-200 bg-orange-50/75 px-3 text-xs font-semibold text-orange-800 whitespace-nowrap shrink-0">
                {getBranchLabel(lockedBranch, lang)}
              </span>
            ) : (
              <select
                value={reportBranch}
                onChange={(e) => setReportBranch(e.target.value as 'all' | ShopBranch)}
                aria-label={t(lang, 'ဆိုင်ခွဲရွေးမည်', 'Report branch filter')}
                className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:border-[#F97316] focus:outline-none"
              >
                <option value="all">{t(lang, 'ဆိုင်ခွဲအားလုံး', 'All Branches')}</option>
                <option value="branch1">{getBranchLabel('branch1', lang)}</option>
                <option value="branch2">{getBranchLabel('branch2', lang)}</option>
              </select>
            )}
            {canDelete && onDeleteInvoices && dailySummary.invoices.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setRestoreStockOnDelete(dailySummary.completedCount > 0);
                  setClearDayOpen(true);
                }}
                title={t(lang, 'ရွေးထားသောနေ့မှ ဘောင်ချာအားလုံး ဖျက်မည်', 'Delete all invoices for this day')}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-red-200 bg-red-50/70 px-3 py-1.5 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100 whitespace-nowrap shrink-0"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                {t(lang, 'ဘောင်ချာများ ဖျက်မည်', 'Delete Day')}
              </button>
            )}
            <button
              type="button"
              onClick={() => setDailyReportOpen(true)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#F97316] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#EA580C] whitespace-nowrap shrink-0"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              {t(lang, 'နေ့စဉ်အစီရင်ခံစာ', 'Daily Report')}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 divide-y divide-slate-200 border-t border-slate-200 sm:grid-cols-2 sm:divide-x lg:grid-cols-4 lg:divide-y-0">
          <div className="px-5 py-4">
            <p className="text-[11px] font-medium text-slate-500">
              {t(lang, 'အရောင်းရငွေ (Net)', 'Net Sales')}
            </p>
            <p className="mt-1 font-mono text-xl font-semibold tracking-tight text-slate-900 tabular-nums">
              {formatMMK(dailySummary.totalRevenue)}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
              {dailySummary.completedCount} {t(lang, 'ဘောင်ချာ', 'invoices')} ·{' '}
              {dailySummary.unitsSold} {t(lang, 'ခု', 'units')}
              {dailySummary.voidedCount > 0 && (
                <span className="ml-1 text-red-700">
                  · {dailySummary.voidedCount} {t(lang, 'ပယ်ဖျက်', 'void')}
                </span>
              )}
            </p>
          </div>

          <div className="px-5 py-4">
            <p className="text-[11px] font-medium text-slate-500">
              {t(lang, 'ခန့်မှန်းအမြတ်', 'Est. Profit')}
            </p>
            <p className="mt-1 font-mono text-xl font-semibold tracking-tight text-emerald-700 tabular-nums">
              {formatMMK(dailySummary.totalProfit)}
            </p>
            <p className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
              {t(lang, 'အမြတ်ရာခိုင်နှုန်း', 'Margin')} {dailyMarginPct}%
            </p>
          </div>

          <div className="px-5 py-4">
            <p className="text-[11px] font-medium text-slate-500">
              {t(lang, 'လျှော့ဈေး စုစုပေါင်း', 'Discounts')}
            </p>
            <p className="mt-1 font-mono text-xl font-semibold tracking-tight text-slate-900 tabular-nums">
              {formatMMK(dailySummary.totalDiscount)}
            </p>
            <p className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
              {t(lang, 'မလျှော့မီ', 'Gross')} {formatMMK(dailySummary.grossSubtotal)}
            </p>
          </div>

          <div className="px-5 py-4">
            <p className="text-[11px] font-medium text-slate-500">
              {t(lang, 'ငွေသား / ဒစ်ဂျစ်တယ်', 'Cash / Digital')}
            </p>
            <p className="mt-1 font-mono text-xl font-semibold tracking-tight text-slate-900 tabular-nums">
              {formatMMK(dailySummary.cashTotal)}
            </p>
            <p className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
              {t(lang, 'Pay/MMQR', 'Digital')} {formatMMK(dailySummary.digitalTotal)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/60 px-5 py-2.5 text-[11px]">
          {dailySummary.paymentBreakdown.length === 0 ? (
            <span className="text-slate-500">
              {t(lang, 'ရွေးချယ်ထားသောနေ့တွင် အရောင်းမှတ်တမ်း မရှိပါ။', 'No completed sales recorded on the selected date.')}
            </span>
          ) : (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-600">
              {dailySummary.paymentBreakdown.map((entry) => (
                <span key={entry.method} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span className="font-medium text-slate-800">
                    {getPaymentMethodLabel(entry.method, lang)}
                  </span>
                  <span className="font-mono tabular-nums">
                    {formatMMK(entry.amount)} ({entry.share}%)
                  </span>
                </span>
              ))}
            </div>
          )}
          {dailySummary.unitsSold > 0 && (
            <span className="font-mono text-slate-600 tabular-nums whitespace-nowrap">
              {t(lang, 'ဖုန်း', 'Phones')} {dailySummary.phoneUnits}
              <span className="mx-1.5" aria-hidden="true">·</span>
              Accessories {dailySummary.accessoryUnits}
            </span>
          )}
        </div>
      </section>

      <div className="glass-card flex flex-col gap-3 rounded-2xl p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('byDay')}
              className={`min-h-[30px] rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                viewMode === 'byDay'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t(lang, 'တစ်ရက်ချင်း', 'By Day')}
              <span className="ml-1.5 font-mono text-[11px] text-slate-400 tabular-nums">
                {dailyGroups.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('invoices')}
              className={`min-h-[30px] rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                viewMode === 'invoices'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t(lang, 'ဘောင်ချာအားလုံး', 'All Invoices')}
              <span className="ml-1.5 font-mono text-[11px] text-slate-400 tabular-nums">
                {filtered.length}
              </span>
            </button>
          </div>

          <div className="relative min-w-[210px] flex-1 max-w-sm">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t(
                lang,
                'ရက်စွဲ၊ ဘောင်ချာ၊ ဖောက်သည် သို့ IMEI ရှာမည်...',
                'Search date, invoice, customer, or IMEI...',
              )}
              className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-slate-50/70 pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#F97316] focus:bg-white focus:outline-none"
            />
          </div>

          <select
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value as 'all' | PaymentMethod)}
            aria-label="Payment method filter"
            className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 focus:border-[#F97316] focus:outline-none"
          >
            <option value="all">{t(lang, 'ပေးချေမှုအားလုံး', 'All Payments')}</option>
            {Object.keys(PAYMENT_LABELS).map((k) => (
              <option key={k} value={k}>
                {getPaymentMethodLabel(k as PaymentMethod, lang)}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'completed' | 'due' | 'voided')}
            aria-label="Invoice status filter"
            className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 focus:border-[#F97316] focus:outline-none"
          >
            <option value="all">{t(lang, 'အခြေအနေအားလုံး', 'All Status')}</option>
            <option value="completed">{t(lang, 'ပြီးစီး', 'Completed')}</option>
            <option value="due">
              {t(lang, `အကြွေးကျန် (${totalDueSummary.count})`, `Credit / Due (${totalDueSummary.count})`)}
            </option>
            <option value="voided">{t(lang, 'ပယ်ဖျက်ပြီး', 'Voided')}</option>
          </select>
          {totalDueSummary.amount > 0 && statusFilter !== 'due' && (
            <button
              type="button"
              onClick={() => setStatusFilter('due')}
              className="min-h-[38px] rounded-lg border border-amber-300 bg-amber-50 px-3 text-xs font-semibold text-amber-800 hover:bg-amber-100 whitespace-nowrap"
            >
              {t(lang, 'ကျန်ငွေ', 'Due')}: {formatMMK(totalDueSummary.amount)}
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 lg:justify-end">
          <div className="text-xs text-slate-500 tabular-nums">
            <span>{t(lang, 'အရေအတွက်', 'Qty')} </span>
            <span className="font-mono font-semibold text-slate-900">
              {completedUnits}
            </span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span>{t(lang, 'စုစုပေါင်း', 'Total')} </span>
            <span className="font-mono font-semibold text-slate-900">{formatMMK(completedTotal)}</span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span>{t(lang, 'အမြတ်', 'Profit')} </span>
            <span className="font-mono font-semibold text-emerald-700">{formatMMK(completedProfit)}</span>
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-45 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            {t(lang, 'CSV ဒေါင်းလုဒ်', 'Export CSV')}
          </button>
        </div>
      </div>

      {viewMode === 'byDay' ? (
        <div className="space-y-3">
          {dailyGroups.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white px-5 py-12 text-center text-xs text-slate-500">
              {t(lang, 'ကိုက်ညီသော အရောင်းမှတ်တမ်း မတွေ့ပါ။', 'No sales match the current filter.')}
            </div>
          ) : (
            dailyGroups.map((group) => {
              const isExpanded = expandedDates.has(group.dateKey);
              const isSelected = reportDate === group.dateKey;
              return (
                <section
                  key={group.dateKey}
                  className={`glass-card overflow-hidden rounded-2xl transition-colors ${
                    isSelected ? 'ring-1 ring-orange-400/70' : ''
                  }`}
                >
                  <div className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                    <button
                      type="button"
                      onClick={() => {
                        toggleExpandedDate(group.dateKey);
                        if (group.dateKey !== 'unknown') setReportDate(group.dateKey);
                      }}
                      className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
                    >
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100">
                        {isExpanded ? (
                          <ChevronDown className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <ChevronRight className="h-4 w-4" aria-hidden="true" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                            {formatDateKeyLabel(group.dateKey)}
                          </span>
                          {group.dateKey === todayKey && (
                            <span className="rounded bg-[#FFF7ED] px-1.5 py-0.5 text-[10px] font-semibold text-[#F97316]">
                              {t(lang, 'ယနေ့', 'Today')}
                            </span>
                          )}
                          <span className="text-xs text-slate-500 tabular-nums">
                            {group.completedCount} {t(lang, 'ဘောင်ချာ', 'invoices')}
                            {group.voidedCount > 0 && (
                              <span className="ml-1 text-red-700">
                                · {group.voidedCount} {t(lang, 'ပယ်ဖျက်', 'void')}
                              </span>
                            )}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500 tabular-nums">
                          <span>
                            {t(lang, 'အရေအတွက်', 'Units')}:{' '}
                            <span className="font-mono font-medium text-slate-700">
                              {group.unitsSold}
                            </span>{' '}
                            ({t(lang, 'ဖုန်း', 'Phone')} {group.phoneUnits} · Acc {group.accessoryUnits})
                          </span>
                          {group.paymentBreakdown.length > 0 && (
                            <span className="font-mono">
                              {group.paymentBreakdown
                                .map(
                                  (p) =>
                                    `${getPaymentMethodLabel(p.method, lang)} ${p.amount.toLocaleString('en-US')}`,
                                )
                                .join(' · ')}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center justify-between gap-4 pl-8 sm:justify-end sm:pl-0 shrink-0">
                      <div className="text-right tabular-nums">
                        <div className="font-mono text-sm font-bold text-slate-900">
                          {formatMMK(group.totalRevenue)}
                        </div>
                        <div className="font-mono text-[11px] font-medium text-emerald-700">
                          {t(lang, 'အမြတ်', 'Profit')} {formatMMK(group.totalProfit)}
                        </div>
                      </div>
                      {group.dateKey !== 'unknown' && (
                        <button
                          type="button"
                          onClick={() => {
                            setReportDate(group.dateKey);
                            setDailyReportOpen(true);
                          }}
                          title={t(lang, 'ဤနေ့အစီရင်ခံစာ Print ထုတ်မည်', 'Print Daily Report')}
                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                        >
                          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                          {t(lang, 'အစီရင်ခံစာ', 'Report')}
                        </button>
                      )}
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="overflow-x-auto border-t border-slate-200">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-100 bg-slate-50/70 text-slate-500">
                            <th className="px-5 py-2.5 font-medium">{t(lang, 'ဘောင်ချာ', 'Invoice')}</th>
                            <th className="px-3 py-2.5 font-medium">{t(lang, 'ဖောက်သည်', 'Customer')}</th>
                            <th className="px-3 py-2.5 font-medium">{t(lang, 'ဝယ်ယူသည့်ပစ္စည်း', 'Items')}</th>
                            <th className="px-3 py-2.5 font-medium">IMEI</th>
                            <th className="px-3 py-2.5 font-medium">{t(lang, 'ပေးချေမှု', 'Payment')}</th>
                            <th className="px-3 py-2.5 text-right font-medium">{t(lang, 'စုစုပေါင်း', 'Total')}</th>
                            <th className="px-3 py-2.5 font-medium">{t(lang, 'အခြေအနေ', 'Status')}</th>
                            <th className="px-5 py-2.5 text-right font-medium">{t(lang, 'လုပ်ဆောင်ချက်', 'Actions')}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {group.invoices.map((inv) =>
                            renderInvoiceRow(inv, true),
                          )}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              );
            })
          )}
        </div>
      ) : (
        <div className="glass-card overflow-hidden rounded-2xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500">
                  <th className="px-5 py-3 font-medium">{t(lang, 'ဘောင်ချာ', 'Invoice')}</th>
                  <th className="px-3 py-3 font-medium">{t(lang, 'ဖောက်သည်', 'Customer')}</th>
                  <th className="px-3 py-3 font-medium">{t(lang, 'ဝယ်ယူသည့်ပစ္စည်း', 'Items')}</th>
                  <th className="px-3 py-3 font-medium">IMEI</th>
                  <th className="px-3 py-3 font-medium">{t(lang, 'ပေးချေမှု', 'Payment')}</th>
                  <th className="px-3 py-3 text-right font-medium">{t(lang, 'စုစုပေါင်း', 'Total')}</th>
                  <th className="px-3 py-3 font-medium">{t(lang, 'အခြေအနေ', 'Status')}</th>
                  <th className="px-5 py-3 text-right font-medium">{t(lang, 'လုပ်ဆောင်ချက်', 'Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-5 py-12 text-center text-slate-500">
                      {t(lang, 'ကိုက်ညီသော ဘောင်ချာ မတွေ့ပါ။', 'No invoices match the current filter.')}
                    </td>
                  </tr>
                ) : (
                  filtered.map((inv) => renderInvoiceRow(inv, false))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={pendingVoid !== null}
        title={t(lang, 'ဘောင်ချာပယ်ဖျက်မည်လား?', 'Void this invoice?')}
        message={
          pendingVoid
            ? t(
                lang,
                `${pendingVoid.invoiceNo} (${formatMMK(pendingVoid.total)}) ကို ပယ်ဖျက်ပြီး ရောင်းချထားသော ကုန်ပစ္စည်းအရေအတွက်ကို လက်ကျန်ထဲသို့ ပြန်ပေါင်းပေးပါမည်။`,
                `Invoice ${pendingVoid.invoiceNo} (${formatMMK(pendingVoid.total)}) will be marked as voided and items will be restored to inventory.`,
              )
            : ''
        }
        confirmLabel={t(lang, 'ပယ်ဖျက်မည်', 'Void & Restock')}
        cancelLabel={t(lang, 'မပယ်ဖျက်ပါ', 'Cancel')}
        onConfirm={() => {
          if (pendingVoid) {
            onVoidInvoice(pendingVoid.id);
            setPendingVoid(null);
          }
        }}
        onCancel={() => setPendingVoid(null)}
      />

      {canDelete && onDeleteInvoices && pendingDelete && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md space-y-4 rounded-2xl bg-white p-5 shadow-xl">
            <h3 className="text-base font-semibold text-zinc-900">
              {t(lang, 'ဘောင်ချာ အပြီးဖျက်မည်လား?', 'Delete this invoice permanently?')}
            </h3>
            <p className="text-xs leading-relaxed text-zinc-600">
              {t(
                lang,
                `${pendingDelete.invoiceNo} (${formatMMK(pendingDelete.total)}) ကို Database ထဲမှ အပြီးတိုင် ဖျက်ပါမည်။ ပြန်ယူ၍ မရနိုင်ပါ။`,
                `Invoice ${pendingDelete.invoiceNo} (${formatMMK(pendingDelete.total)}) will be permanently deleted from the database. This action cannot be undone.`,
              )}
            </p>
            {pendingDelete.status === 'completed' && (
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-xs font-medium text-zinc-800">
                <input
                  type="checkbox"
                  checked={restoreStockOnDelete}
                  onChange={(e) => setRestoreStockOnDelete(e.target.checked)}
                  className="h-4 w-4 accent-orange-500"
                />
                {t(
                  lang,
                  'ရောင်းချထားသော ကုန်ပစ္စည်း လက်ကျန်ပြန်ပေါင်းထည့်မည်',
                  'Restore sold item quantities back to inventory',
                )}
              </label>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className="min-h-[38px] rounded-xl border border-zinc-200 px-4 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
              >
                {t(lang, 'မဖျက်ပါ', 'Cancel')}
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteInvoices([pendingDelete.id], restoreStockOnDelete);
                  setPendingDelete(null);
                }}
                className="min-h-[38px] rounded-xl bg-red-600 px-4 text-xs font-semibold text-white hover:bg-red-700"
              >
                {t(lang, 'အပြီးဖျက်မည်', 'Delete')}
              </button>
            </div>
          </div>
        </div>
      )}

      {canDelete && onDeleteInvoices && clearDayOpen && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md space-y-4 rounded-2xl bg-white p-5 shadow-xl">
            <h3 className="text-base font-semibold text-zinc-900">
              {t(
                lang,
                `${formatDateKeyLabel(reportDate)} မှ ဘောင်ချာများ အားလုံးဖျက်မည်လား?`,
                `Delete all invoices on ${formatDateKeyLabel(reportDate)}?`,
              )}
            </h3>
            <p className="text-xs leading-relaxed text-zinc-600">
              {t(
                lang,
                `${
                  reportBranch === 'all'
                    ? 'ဆိုင်ခွဲအားလုံး'
                    : getBranchLabel(reportBranch, lang)
                } မှ ဘောင်ချာ ${dailySummary.invoices.length} စောင် (စုစုပေါင်း ${formatMMK(dailySummary.totalRevenue)}) ကို Firebase Database မှ အပြီးတိုင် ဖျက်ပါမည်။ ပြန်ယူ၍ မရနိုင်ပါ။`,
                `This permanently deletes ${dailySummary.invoices.length} invoice(s) totaling ${formatMMK(dailySummary.totalRevenue)} for ${
                  reportBranch === 'all' ? 'All Branches' : getBranchLabel(reportBranch, lang)
                } from Firebase. This cannot be undone.`,
              )}
            </p>
            {dailySummary.completedCount > 0 && (
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-xs font-medium text-zinc-800">
                <input
                  type="checkbox"
                  checked={restoreStockOnDelete}
                  onChange={(e) => setRestoreStockOnDelete(e.target.checked)}
                  className="h-4 w-4 accent-orange-500"
                />
                {t(
                  lang,
                  `ပြီးစီးဘောင်ချာ (${dailySummary.completedCount} စောင်) မှ ပစ္စည်းများကို လက်ကျန်ပြန်ပေါင်းမည်`,
                  `Restore stock for ${dailySummary.completedCount} completed invoice(s)`,
                )}
              </label>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setClearDayOpen(false)}
                className="min-h-[38px] rounded-xl border border-zinc-200 px-4 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
              >
                {t(lang, 'မဖျက်ပါ', 'Cancel')}
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteInvoices(
                    dailySummary.invoices.map((i) => i.id),
                    restoreStockOnDelete,
                  );
                  setClearDayOpen(false);
                }}
                className="min-h-[38px] rounded-xl bg-red-600 px-4 text-xs font-semibold text-white hover:bg-red-700"
              >
                {t(
                  lang,
                  `ဘောင်ချာ ${dailySummary.invoices.length} စောင်လုံး ဖျက်မည်`,
                  `Delete ${dailySummary.invoices.length} Invoices`,
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>

    <DailyReportModal
      open={dailyReportOpen}
      summary={dailySummary}
      settings={settings}
      lang={lang}
      onExportDailyCsv={handleExportDailyCsv}
      onClose={() => setDailyReportOpen(false)}
    />

    {canEdit && onUpdateInvoice && (
      <SaleInvoiceEditModal
        invoice={editingInvoice}
        products={products}
        lang={lang}
        onSave={(updated) => {
          onUpdateInvoice(updated);
          setEditingInvoice(null);
        }}
        onClose={() => setEditingInvoice(null)}
      />
    )}

    {collectingInvoice && onCollectCreditPayment && (
      <div
        className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
        role="dialog"
        aria-modal="true"
      >
        <div className="w-full max-w-md overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl">
          <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3.5">
            <div>
              <h3 className="text-sm font-bold text-zinc-900">
                {t(lang, 'အကြွေးငွေ ကောက်ခံမည်', 'Collect Credit Payment')}
              </h3>
              <p className="font-mono text-[11px] text-zinc-500">
                {collectingInvoice.invoiceNo} · {collectingInvoice.customerName}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCollectingInvoice(null)}
              aria-label={t(lang, 'ပိတ်မည်', 'Close')}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <div className="space-y-4 p-5 text-xs">
            <div className="grid grid-cols-3 gap-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-center">
              <div>
                <p className="text-[10.5px] text-zinc-500">{t(lang, 'စုစုပေါင်း', 'Total')}</p>
                <p className="mt-0.5 font-mono font-bold text-zinc-900 tabular-nums">
                  {formatMMK(collectingInvoice.total)}
                </p>
              </div>
              <div>
                <p className="text-[10.5px] text-zinc-500">{t(lang, 'ပေးပြီး', 'Paid')}</p>
                <p className="mt-0.5 font-mono font-bold text-emerald-700 tabular-nums">
                  {formatMMK(collectingInvoice.amountReceived)}
                </p>
              </div>
              <div>
                <p className="text-[10.5px] text-amber-800">{t(lang, 'ကျန်ငွေ', 'Due')}</p>
                <p className="mt-0.5 font-mono font-bold text-amber-800 tabular-nums">
                  {formatMMK(Number(collectingInvoice.balanceDue) || 0)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1">
                <span className="font-medium text-zinc-700">
                  {t(lang, 'ပေးချေငွေ (Ks)', 'Amount (Ks)')}
                </span>
                <input
                  type="number"
                  min={1}
                  max={Math.round(Number(collectingInvoice.balanceDue) || 0)}
                  value={collectAmount}
                  onChange={(e) => setCollectAmount(e.target.value)}
                  className="min-h-[38px] rounded-lg border border-zinc-200 px-3 font-mono text-xs text-zinc-900 focus:border-orange-500 focus:outline-none tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-medium text-zinc-700">
                  {t(lang, 'ငွေပေးချေမှု', 'Method')}
                </span>
                <select
                  value={collectMethod}
                  onChange={(e) => setCollectMethod(e.target.value as PaymentMethod)}
                  className="min-h-[38px] rounded-lg border border-zinc-200 bg-white px-2.5 text-xs text-zinc-900 focus:border-orange-500 focus:outline-none"
                >
                  {PAYMENT_ORDER.map((m) => (
                    <option key={m} value={m}>
                      {getPaymentMethodLabel(m, lang)}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="flex flex-col gap-1">
              <span className="font-medium text-zinc-700">
                {t(lang, 'မှတ်ချက် (ထည့်နိုင်)', 'Note (optional)')}
              </span>
              <input
                type="text"
                value={collectNote}
                onChange={(e) => setCollectNote(e.target.value)}
                placeholder={t(lang, 'ဥပမာ - ဒုတိယအရစ်', 'e.g. Second installment')}
                className="min-h-[36px] rounded-lg border border-zinc-200 px-3 text-xs text-zinc-900 focus:border-orange-500 focus:outline-none"
              />
            </label>

            {(collectingInvoice.paymentHistory?.length ?? 0) > 0 && (
              <div className="space-y-1.5 border-t border-zinc-100 pt-3">
                <p className="text-[11px] font-semibold text-zinc-600">
                  {t(lang, 'ယခင် ပေးချေမှုမှတ်တမ်း', 'Previous Repayments')}
                </p>
                <div className="max-h-28 space-y-1 overflow-y-auto">
                  {collectingInvoice.paymentHistory?.map((h) => (
                    <div key={h.id} className="flex items-center justify-between text-[11px] text-zinc-600">
                      <span>
                        {formatDateTime(h.paidAt)} · {getPaymentMethodLabel(h.method, lang)}
                        {h.note ? ` (${h.note})` : ''}
                      </span>
                      <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                        +{formatMMK(h.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCollectingInvoice(null)}
                className="min-h-[38px] rounded-xl border border-zinc-200 px-4 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
              >
                {t(lang, 'မလုပ်ပါ', 'Cancel')}
              </button>
              <button
                type="button"
                onClick={() => {
                  const amt = Math.round(Number(collectAmount) || 0);
                  if (amt <= 0) return;
                  onCollectCreditPayment(collectingInvoice, amt, collectMethod, collectNote);
                  setCollectingInvoice(null);
                }}
                className="btn-orange min-h-[38px] rounded-xl px-4 text-xs font-semibold"
              >
                {t(lang, 'ငွေလက်ခံမည်', 'Record Payment')}
              </button>
            </div>
          </div>
        </div>
      </div>
    )}
    </>
  );
}
