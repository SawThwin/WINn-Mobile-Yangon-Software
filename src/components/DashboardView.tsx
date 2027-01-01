import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  ChevronLeft,
  ChevronRight,
  DollarSign,
  FileBarChart2,
  Package,
  PackagePlus,
  Pencil,
  Plus,
  ShoppingCart,
  TrendingUp,
  Wrench,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  formatDateShort,
  formatDateTime,
  formatMMK,
  formatMMKCompact,
  formatMonthLabel,
  formatPaymentSummary,
  formatSpecs,
  getInvoicePayments,
  getPaymentMethodLabel,
  isSameDay,
} from '../lib/format';
import { CATEGORY_LABELS, REPAIR_STATUS_LABELS, t } from '../lib/i18n';
import type {
  Language,
  PaymentMethod,
  Product,
  ProductCategory,
  RepairTicket,
  SaleInvoice,
  ViewKey,
} from '../types/shop';
import type { InventoryStockFilter } from './InventoryView';
import { ProductImage } from './ProductImage';

interface DashboardViewProps {
  products: Product[];
  sales: SaleInvoice[];
  repairs: RepairTicket[];
  lang: Language;
  onNavigate: (view: ViewKey) => void;
  onOpenInventory: (options?: {
    stockFilter?: InventoryStockFilter;
    search?: string;
    openAdd?: boolean;
    editProductId?: string;
  }) => void;
  onQuickRestock: (product: Product, qtyToAdd: number) => void;
  onViewInvoice: (invoice: SaleInvoice) => void;
}

type ChartMode = 'monthly' | 'daily';

interface RevenuePoint {
  label: string;
  revenue: number;
  profit: number;
  count: number;
}

const PAYMENT_ORDER: PaymentMethod[] = [
  'kbzpay',
  'mmqr',
  'cash',
  'wavepay',
  'ayapay',
  'cbpay',
];

const OVERVIEW_PAGE_SIZE = 6;

function RevenueTooltip({
  active,
  payload,
  label,
  lang,
}: {
  active?: boolean;
  payload?: Array<{ payload: RevenuePoint }>;
  label?: string;
  lang: Language;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;
  return (
    <div className="glass-card rounded-xl p-3 text-xs">
      <p className="font-semibold text-zinc-900">{label}</p>
      <div className="mt-2 space-y-1">
        <div className="flex items-center justify-between gap-5">
          <span className="text-zinc-500">{t(lang, 'အရောင်းရငွေ', 'Sales')}</span>
          <span className="font-mono font-semibold text-orange-600 tabular-nums">
            {formatMMK(point.revenue)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-5">
          <span className="text-zinc-500">{t(lang, 'ခန့်မှန်းအမြတ်', 'Est. Profit')}</span>
          <span className="font-mono font-semibold text-emerald-700 tabular-nums">
            {formatMMK(point.profit)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-5 border-t border-zinc-200/70 pt-1">
          <span className="text-zinc-500">{t(lang, 'ဘောင်ချာ', 'Invoices')}</span>
          <span className="font-mono font-medium text-zinc-800 tabular-nums">
            {point.count}
          </span>
        </div>
      </div>
    </div>
  );
}

export function DashboardView({
  products,
  sales,
  repairs,
  lang,
  onNavigate,
  onOpenInventory,
  onQuickRestock,
  onViewInvoice,
}: DashboardViewProps) {
  const [chartMode, setChartMode] = useState<ChartMode>('monthly');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ProductCategory>('all');
  const [page, setPage] = useState(1);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  const metrics = useMemo(() => {
    const today = new Date();
    const activeSales = sales.filter((s) => s.status === 'completed');
    const todaySales = activeSales.filter((s) => isSameDay(s.createdAt, today));
    const currentMonthSales = activeSales.filter((s) => {
      const d = new Date(s.createdAt);
      return (
        d.getFullYear() === today.getFullYear() &&
        d.getMonth() === today.getMonth()
      );
    });

    const todayRevenue = todaySales.reduce((sum, s) => sum + s.total, 0);
    const todayProfit = todaySales.reduce(
      (sum, s) => sum + (s.total - s.costTotal),
      0,
    );
    const monthRevenue = currentMonthSales.reduce((sum, s) => sum + s.total, 0);
    const totalRevenue = activeSales.reduce((sum, s) => sum + s.total, 0);

    const totalStockValue = products.reduce(
      (sum, p) => sum + p.costPrice * p.stock,
      0,
    );
    const totalUnits = products.reduce((sum, p) => sum + p.stock, 0);
    const phoneCount = products.filter((p) => p.category !== 'accessory').length;
    const accessoryCount = products.filter((p) => p.category === 'accessory').length;

    const lowStockProducts = products
      .filter((p) => p.stock <= p.lowStockThreshold)
      .sort((a, b) => a.stock - b.stock);
    const outOfStockProducts = lowStockProducts.filter((p) => p.stock === 0);

    const activeRepairs = repairs.filter((r) => r.status !== 'delivered');
    const readyRepairs = repairs.filter((r) => r.status === 'ready');

    // Units by category for bar breakdown
    const categoryStats: Array<{
      key: ProductCategory;
      label: string;
      units: number;
      skuCount: number;
      share: number;
    }> = (['phone', 'tablet', 'accessory'] as ProductCategory[])
      .map((cat) => {
        const items = products.filter((p) => p.category === cat);
        const units = items.reduce((sum, p) => sum + p.stock, 0);
        return {
          key: cat,
          label: CATEGORY_LABELS[lang][cat],
          units,
          skuCount: items.length,
          share: totalUnits > 0 ? Math.round((units / totalUnits) * 100) : 0,
        };
      })
      .filter((c) => c.skuCount > 0 || c.units > 0)
      .sort((a, b) => b.units - a.units);

    // Monthly 6-month trend
    const monthlyData: RevenuePoint[] = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(today.getFullYear(), today.getMonth() - (5 - i), 1);
      const bucket = activeSales.filter((s) => {
        const sd = new Date(s.createdAt);
        return (
          sd.getFullYear() === d.getFullYear() &&
          sd.getMonth() === d.getMonth()
        );
      });
      return {
        label: formatMonthLabel(d.getFullYear(), d.getMonth()),
        revenue: bucket.reduce((sum, s) => sum + s.total, 0),
        profit: bucket.reduce((sum, s) => sum + (s.total - s.costTotal), 0),
        count: bucket.length,
      };
    });

    // Daily 7-day trend
    const dailyData: RevenuePoint[] = Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (6 - i));
      const daySales = activeSales.filter((s) => isSameDay(s.createdAt, d));
      return {
        label: formatDateShort(d.toISOString()),
        revenue: daySales.reduce((sum, s) => sum + s.total, 0),
        profit: daySales.reduce((sum, s) => sum + (s.total - s.costTotal), 0),
        count: daySales.length,
      };
    });

    // Payment method totals
    const paymentTotals = PAYMENT_ORDER.map((method) => {
      const total = activeSales.reduce((sum, s) => {
        const entries = getInvoicePayments(s);
        return (
          sum +
          entries
            .filter((p) => p.method === method)
            .reduce((pSum, p) => pSum + p.amount, 0)
        );
      }, 0);
      return {
        method,
        total,
        share: totalRevenue > 0 ? Math.round((total / totalRevenue) * 100) : 0,
      };
    }).filter((entry) => entry.total > 0);

    return {
      todayRevenue,
      todayProfit,
      todayCount: todaySales.length,
      monthRevenue,
      monthCount: currentMonthSales.length,
      totalStockValue,
      totalUnits,
      phoneCount,
      accessoryCount,
      lowStockProducts,
      outOfStockProducts,
      activeRepairs,
      readyRepairs,
      categoryStats,
      monthlyData,
      dailyData,
      paymentTotals,
    };
  }, [products, sales, repairs, lang]);

  const filteredOverview = useMemo(() => {
    const base =
      categoryFilter === 'all'
        ? products
        : products.filter((p) => p.category === categoryFilter);
    // Surface critical / low-stock items near the top so staff see urgency immediately
    return [...base].sort((a, b) => {
      const aLow = a.stock <= a.lowStockThreshold ? 0 : 1;
      const bLow = b.stock <= b.lowStockThreshold ? 0 : 1;
      if (aLow !== bLow) return aLow - bLow;
      return a.stock - b.stock;
    });
  }, [products, categoryFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredOverview.length / OVERVIEW_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedOverview = filteredOverview.slice(
    (safePage - 1) * OVERVIEW_PAGE_SIZE,
    safePage * OVERVIEW_PAGE_SIZE,
  );

  const recentSales = sales.slice(0, 5);
  const sixMonthTotal = useMemo(
    () => metrics.monthlyData.reduce((sum, m) => sum + m.revenue, 0),
    [metrics.monthlyData],
  );
  const sixMonthProfit = useMemo(
    () => metrics.monthlyData.reduce((sum, m) => sum + m.profit, 0),
    [metrics.monthlyData],
  );

  const maxCategoryUnits = Math.max(
    1,
    ...metrics.categoryStats.map((c) => c.units),
  );

  return (
    <div className="space-y-5">
      {/* Prominent Low Stock Alert Notification Banner */}
      {metrics.lowStockProducts.length > 0 && !bannerDismissed && (
        <section
          role="alert"
          className="glass-alert-orange relative overflow-hidden rounded-2xl p-4 sm:p-5"
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-red-500 text-white shadow-[0_10px_24px_-10px_rgba(234,88,12,0.48)]">
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <h2 className="text-sm font-bold text-zinc-900 sm:text-[15px]">
                    {t(
                      lang,
                      `လက်ကျန်နည်း သတိပေးချက် — ပစ္စည်း ${metrics.lowStockProducts.length} မျိုး ထပ်ဖြည့်ရန်လိုအပ်သည်`,
                      `Low Stock Alert — ${metrics.lowStockProducts.length} ${metrics.lowStockProducts.length === 1 ? 'item needs' : 'items need'} reordering`,
                    )}
                  </h2>
                  {metrics.outOfStockProducts.length > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-red-600/10 px-2 py-0.5 text-[11px] font-semibold text-red-700 tabular-nums">
                      <span className="h-1.5 w-1.5 rounded-full bg-red-600" aria-hidden="true" />
                      {metrics.outOfStockProducts.length} {t(lang, 'မျိုး ကုန်သွားပြီ', 'out of stock')}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-zinc-700">
                  {metrics.lowStockProducts
                    .slice(0, 4)
                    .map(
                      (item) =>
                        `${item.name} (${
                          item.stock === 0
                            ? t(lang, 'ကုန်ပြီ', 'Out')
                            : `${item.stock} ${t(lang, 'ခုကျန်', 'left')}`
                        })`,
                    )
                    .join(' · ')}
                  {metrics.lowStockProducts.length > 4
                    ? ` · +${metrics.lowStockProducts.length - 4} ${t(lang, 'မျိုးထပ်', 'more')}`
                    : ''}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 pl-14 lg:pl-0 shrink-0">
              <button
                type="button"
                onClick={() => onOpenInventory({ stockFilter: 'low' })}
                className="btn-orange inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-4 text-xs font-semibold whitespace-nowrap shrink-0"
              >
                <span>{t(lang, 'ထပ်ဖြည့်စာရင်း ကြည့်မည်', 'Review & Reorder')}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setBannerDismissed(true)}
                aria-label={t(lang, 'ခေတ္တပိတ်မည်', 'Dismiss alert')}
                title={t(lang, 'ခေတ္တပိတ်မည်', 'Dismiss alert')}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/80 bg-white/60 text-zinc-500 backdrop-blur-md transition-colors hover:bg-white/90 hover:text-zinc-900"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>
      )}

      {/* 5-Card KPI Strip (Frosted Glass + Alternating Charcoal/Orange Icons) */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {/* Total Products */}
        <div className="glass-card glass-card-interactive flex flex-col justify-between rounded-2xl p-4 sm:p-5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#1E2026] text-white shadow-[0_10px_22px_-10px_rgba(15,23,42,0.42)]">
              <Package className="h-5 w-5" aria-hidden="true" />
            </div>
            <span className="text-[11px] font-medium text-zinc-500 whitespace-nowrap">
              {t(lang, 'အမျိုးအစားအားလုံး', 'All SKUs')}
            </span>
          </div>
          <div className="mt-4">
            <p className="text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
              {t(lang, 'စုစုပေါင်း ပစ္စည်း', 'Total Products')}
            </p>
            <p className="mt-1 font-mono text-2xl font-bold tracking-tight text-zinc-900 tabular-nums">
              {products.length.toLocaleString('en-US')}
            </p>
            <p className="mt-1 text-[11px] text-zinc-500 tabular-nums">
              {t(lang, 'ဖုန်း', 'Phones')} {metrics.phoneCount} · Acc {metrics.accessoryCount}
            </p>
          </div>
        </div>

        {/* Total Stock Value */}
        <div className="glass-card glass-card-interactive flex flex-col justify-between rounded-2xl p-4 sm:p-5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-orange-600 text-white shadow-[0_10px_24px_-10px_rgba(234,88,12,0.55)]">
              <DollarSign className="h-5 w-5" aria-hidden="true" />
            </div>
            <span className="text-[11px] font-medium text-zinc-500 tabular-nums whitespace-nowrap">
              {metrics.totalUnits.toLocaleString('en-US')} {t(lang, 'ခု', 'units')}
            </span>
          </div>
          <div className="mt-4">
            <p className="text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
              {t(lang, 'လက်ကျန်တန်ဖိုး', 'Stock Cost Value')}
            </p>
            <p className="mt-1 font-mono text-[22px] font-bold tracking-tight text-zinc-900 tabular-nums">
              {formatMMKCompact(metrics.totalStockValue)}
              <span className="ml-1 text-xs font-medium text-zinc-500">Ks</span>
            </p>
            <p className="mt-1 font-mono text-[11px] text-zinc-500 tabular-nums truncate">
              {formatMMK(metrics.totalStockValue)}
            </p>
          </div>
        </div>

        {/* Today's Revenue */}
        <div className="glass-card glass-card-interactive flex flex-col justify-between rounded-2xl p-4 sm:p-5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#1E2026] text-white shadow-[0_10px_22px_-10px_rgba(15,23,42,0.42)]">
              <Boxes className="h-5 w-5" aria-hidden="true" />
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 tabular-nums whitespace-nowrap">
              <TrendingUp className="h-3 w-3" aria-hidden="true" />
              {metrics.todayCount} {t(lang, 'စောင်', 'inv')}
            </span>
          </div>
          <div className="mt-4">
            <p className="text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
              {t(lang, 'ယနေ့ရောင်းအား', "Today's Sales")}
            </p>
            <p className="mt-1 font-mono text-[22px] font-bold tracking-tight text-zinc-900 tabular-nums">
              {formatMMKCompact(metrics.todayRevenue)}
              <span className="ml-1 text-xs font-medium text-zinc-500">Ks</span>
            </p>
            <p className="mt-1 text-[11px] text-emerald-700 font-medium tabular-nums truncate">
              {t(lang, 'အမြတ်', 'Profit')} {formatMMK(metrics.todayProfit)}
            </p>
          </div>
        </div>

        {/* Low Stock Items (highlighted orange card when > 0) */}
        <div
          className={`glass-card-interactive flex flex-col justify-between rounded-2xl p-4 sm:p-5 ${
            metrics.lowStockProducts.length > 0
              ? 'glass-alert-orange'
              : 'glass-card'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-orange-600 text-white shadow-[0_10px_24px_-10px_rgba(234,88,12,0.55)]">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            {metrics.outOfStockProducts.length > 0 && (
              <span className="text-[11px] font-semibold text-red-700 tabular-nums whitespace-nowrap">
                {metrics.outOfStockProducts.length} {t(lang, 'ကုန်ပြီ', 'out')}
              </span>
            )}
          </div>
          <div className="mt-4">
            <p className="text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
              {t(lang, 'လက်ကျန်နည်း ပစ္စည်း', 'Low Stock Items')}
            </p>
            <p
              className={`mt-1 font-mono text-2xl font-bold tracking-tight tabular-nums ${
                metrics.lowStockProducts.length > 0 ? 'text-orange-600' : 'text-zinc-900'
              }`}
            >
              {metrics.lowStockProducts.length}
            </p>
            <button
              type="button"
              onClick={() => onOpenInventory({ stockFilter: 'low' })}
              className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-orange-700 hover:underline whitespace-nowrap"
            >
              {metrics.lowStockProducts.length > 0
                ? t(lang, 'ထပ်ဖြည့်ရန် လိုအပ်သည်', 'Needs attention')
                : t(lang, 'အားလုံး လုံလောက်သည်', 'All healthy')}
              <ChevronRight className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Active Repairs */}
        <div className="glass-card glass-card-interactive flex flex-col justify-between rounded-2xl p-4 sm:p-5 sm:col-span-2 lg:col-span-1">
          <div className="flex items-start justify-between gap-2">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#1E2026] text-white shadow-[0_10px_22px_-10px_rgba(15,23,42,0.42)]">
              <Wrench className="h-5 w-5" aria-hidden="true" />
            </div>
            <span className="text-[11px] font-medium text-emerald-700 tabular-nums whitespace-nowrap">
              {metrics.readyRepairs.length} {t(lang, 'လာယူနိုင်', 'ready')}
            </span>
          </div>
          <div className="mt-4">
            <p className="text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
              {t(lang, 'ပြုပြင်ဆဲ စက်များ', 'Active Repairs')}
            </p>
            <p className="mt-1 font-mono text-2xl font-bold tracking-tight text-zinc-900 tabular-nums">
              {metrics.activeRepairs.length}
            </p>
            <button
              type="button"
              onClick={() => onNavigate('repairs')}
              className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-orange-600 hover:underline whitespace-nowrap"
            >
              {t(lang, 'အားလုံးကြည့်ရန်', 'View All')}
              <ChevronRight className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      {/* Main Asymmetric Workspace Grid (StockPro inspired) */}
      <section className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Left Wide Column */}
        <div className="space-y-5 xl:col-span-8">
          {/* Inventory Overview Glass Table */}
          <div className="glass-card overflow-hidden rounded-2xl">
            <div className="flex flex-col gap-3 border-b border-white/70 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-bold tracking-tight text-zinc-900">
                  {t(lang, 'ကုန်ပစ္စည်း လက်ကျန်အခြေအနေ', 'Inventory Overview')}
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500">
                  {t(
                    lang,
                    'လက်ကျန်နည်းပစ္စည်းများကို အပေါ်ဆုံးတွင် ဦးစားပေးဖော်ပြထားသည်',
                    'Current stock levels with low-stock items prioritized first.',
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <select
                  value={categoryFilter}
                  onChange={(e) => {
                    setCategoryFilter(e.target.value as 'all' | ProductCategory);
                    setPage(1);
                  }}
                  aria-label={t(lang, 'အမျိုးအစား စစ်ရန်', 'Filter by category')}
                  className="h-9 rounded-xl border border-white/80 bg-white/62 px-3 text-xs font-medium text-zinc-700 backdrop-blur-md shadow-[0_4px_14px_-8px_rgba(15,23,42,0.12)] focus:border-orange-400 focus:bg-white/90 focus:outline-none"
                >
                  <option value="all">{t(lang, 'အမျိုးအစားအားလုံး', 'All Categories')}</option>
                  <option value="phone">{CATEGORY_LABELS[lang].phone}</option>
                  <option value="tablet">{CATEGORY_LABELS[lang].tablet}</option>
                  <option value="accessory">{CATEGORY_LABELS[lang].accessory}</option>
                </select>

                <button
                  type="button"
                  onClick={() => onOpenInventory({ openAdd: true })}
                  className="btn-orange inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold whitespace-nowrap shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  {t(lang, 'ပစ္စည်းထည့်မည်', 'Add Product')}
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-zinc-200/45 bg-white/40 text-[10.5px] font-semibold tracking-wider text-zinc-500 uppercase backdrop-blur-xs">
                    <th className="px-5 py-3">{t(lang, 'ပစ္စည်း', 'Product')}</th>
                    <th className="px-3 py-3">SKU</th>
                    <th className="px-3 py-3">{t(lang, 'အမျိုးအစား', 'Category')}</th>
                    <th className="px-3 py-3">{t(lang, 'လက်ကျန်အဆင့်', 'Stock Level')}</th>
                    <th className="px-3 py-3">{t(lang, 'အခြေအနေ', 'Status')}</th>
                    <th className="px-3 py-3 text-right">{t(lang, 'ရောင်းဈေး', 'Price')}</th>
                    <th className="px-5 py-3 text-right">{t(lang, 'လုပ်ဆောင်', 'Action')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100/90">
                  {paginatedOverview.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-5 py-10 text-center text-zinc-500">
                        {t(lang, 'ကုန်ပစ္စည်း မတွေ့ပါ။', 'No products in this category.')}
                      </td>
                    </tr>
                  ) : (
                    paginatedOverview.map((p) => {
                      const isOut = p.stock === 0;
                      const isLow = !isOut && p.stock <= p.lowStockThreshold;
                      const target = Math.max(p.lowStockThreshold * 3, p.stock, 5);
                      const pct = Math.min(100, Math.round((p.stock / target) * 100));
                      const barClass = isOut
                        ? 'bg-red-500'
                        : isLow
                          ? 'bg-orange-500'
                          : 'bg-gradient-to-r from-orange-500 to-amber-500';
                      const statusText = isOut
                        ? t(lang, 'ကုန်ပြီ', 'Critical')
                        : isLow
                          ? t(lang, 'နည်းနေ', 'Low Stock')
                          : t(lang, 'လုံလောက်', 'In Stock');
                      const statusColor = isOut
                        ? 'text-red-700'
                        : isLow
                          ? 'text-orange-700'
                          : 'text-emerald-700';
                      const dotColor = isOut
                        ? 'bg-red-500'
                        : isLow
                          ? 'bg-orange-500'
                          : 'bg-emerald-500';

                      return (
                        <tr
                          key={p.id}
                          className="transition-colors hover:bg-orange-50/35"
                        >
                          <td className="px-5 py-3">
                            <div className="flex items-center gap-3">
                              <div className="h-10 w-10 shrink-0 overflow-hidden rounded-xl border border-zinc-200/70 bg-zinc-100/80">
                                <ProductImage
                                  imageKey={p.imageKey}
                                  category={p.category}
                                  alt={p.name}
                                />
                              </div>
                              <div className="min-w-0">
                                <p className="max-w-[190px] truncate font-semibold text-zinc-900">
                                  {p.name}
                                </p>
                                <p className="mt-0.5 max-w-[190px] truncate text-[11px] text-zinc-500">
                                  {[p.brand, formatSpecs(p.storage, p.ram), p.color]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-3 font-mono text-[11px] text-zinc-600 tabular-nums whitespace-nowrap">
                            {p.sku}
                          </td>
                          <td className="px-3 py-3 text-zinc-600 whitespace-nowrap">
                            {CATEGORY_LABELS[lang][p.category]}
                          </td>
                          <td className="px-3 py-3 min-w-[135px]">
                            <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono tabular-nums">
                              <span className="font-semibold text-zinc-700">{pct}%</span>
                              <span className="text-zinc-500">
                                {p.stock} / {target}
                              </span>
                            </div>
                            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200/80">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${barClass}`}
                                style={{ width: `${Math.max(isOut ? 0 : 4, pct)}%` }}
                              />
                            </div>
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${statusColor}`}
                            >
                              <span className={`h-1.5 w-1.5 rounded-full ${dotColor}`} aria-hidden="true" />
                              {statusText}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-right font-mono font-semibold text-zinc-900 tabular-nums whitespace-nowrap">
                            {formatMMK(p.sellPrice)}
                          </td>
                          <td className="px-5 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onOpenInventory({ editProductId: p.id })}
                                title={t(lang, 'ပြင်ဆင် / လက်ကျန်ဖြည့်', 'Edit / Restock')}
                                aria-label={t(lang, 'ပြင်ဆင်မည်', 'Edit product')}
                                className="flex h-8 w-8 items-center justify-center rounded-lg border border-transparent text-zinc-500 transition-colors hover:border-orange-200 hover:bg-orange-50 hover:text-orange-600"
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200/60 bg-white/40 px-5 py-3 text-xs text-zinc-500">
              <span className="tabular-nums">
                {filteredOverview.length === 0
                  ? t(lang, '0 ခု', '0 entries')
                  : t(
                      lang,
                      `${(safePage - 1) * OVERVIEW_PAGE_SIZE + 1}–${Math.min(
                        safePage * OVERVIEW_PAGE_SIZE,
                        filteredOverview.length,
                      )} / စုစုပေါင်း ${filteredOverview.length} မျိုး`,
                      `Showing ${(safePage - 1) * OVERVIEW_PAGE_SIZE + 1}–${Math.min(
                        safePage * OVERVIEW_PAGE_SIZE,
                        filteredOverview.length,
                      )} of ${filteredOverview.length} entries`,
                    )}
              </span>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  aria-label="Previous page"
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200/80 bg-white/80 text-zinc-600 transition-colors hover:bg-white disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <span className="min-w-[44px] text-center font-mono text-xs font-semibold text-zinc-800 tabular-nums">
                  {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  aria-label="Next page"
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200/80 bg-white/80 text-zinc-600 transition-colors hover:bg-white disabled:opacity-40"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          {/* Revenue Trends Chart Card */}
          <div className="glass-card rounded-2xl p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold tracking-tight text-zinc-900">
                  {chartMode === 'monthly'
                    ? t(lang, 'လစဉ်ရောင်းအား အလားအလာ (၆ လ)', 'Monthly Revenue Trends (6M)')
                    : t(lang, '၇ ရက်အရောင်း အခြေအနေ', '7-Day Sales Trend')}
                </h2>
                <p className="mt-1 text-xs text-zinc-500 tabular-nums">
                  {t(lang, '၆ လ အရောင်း', '6M Sales')}:{' '}
                  <span className="font-mono font-semibold text-zinc-900">
                    {formatMMK(sixMonthTotal)}
                  </span>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  {t(lang, 'ခန့်မှန်းအမြတ်', 'Est. Profit')}:{' '}
                  <span className="font-mono font-semibold text-emerald-700">
                    {formatMMK(sixMonthProfit)}
                  </span>
                </p>
              </div>

              <div className="flex items-center gap-1 rounded-xl border border-white/75 bg-white/45 p-1 backdrop-blur-md">
                <button
                  type="button"
                  onClick={() => setChartMode('monthly')}
                  className={`min-h-[30px] rounded-lg px-3 py-1 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                    chartMode === 'monthly'
                      ? 'bg-white/92 text-zinc-900 shadow-[0_4px_12px_-6px_rgba(15,23,42,0.16)]'
                      : 'text-zinc-500 hover:text-zinc-900'
                  }`}
                >
                  {t(lang, 'လစဉ် (၆ လ)', 'Monthly')}
                </button>
                <button
                  type="button"
                  onClick={() => setChartMode('daily')}
                  className={`min-h-[30px] rounded-lg px-3 py-1 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                    chartMode === 'daily'
                      ? 'bg-white/92 text-zinc-900 shadow-[0_4px_12px_-6px_rgba(15,23,42,0.16)]'
                      : 'text-zinc-500 hover:text-zinc-900'
                  }`}
                >
                  {t(lang, '၇ ရက်', '7 Days')}
                </button>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] text-zinc-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2 w-3 rounded-xs bg-orange-500" aria-hidden="true" />
                {t(lang, 'အရောင်းရငွေ (MMK)', 'Sales (MMK)')}
              </span>
              {chartMode === 'monthly' && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-0.5 w-3 bg-emerald-600" aria-hidden="true" />
                  {t(lang, 'ခန့်မှန်းအမြတ်', 'Est. Profit')}
                </span>
              )}
            </div>

            <div className="mt-4 h-[250px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                {chartMode === 'monthly' ? (
                  <AreaChart
                    data={metrics.monthlyData}
                    margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="winnRevenueOrangeFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#F97316" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="#F97316" stopOpacity={0.01} />
                      </linearGradient>
                      <linearGradient id="winnProfitEmeraldFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#059669" stopOpacity={0.14} />
                        <stop offset="95%" stopColor="#059669" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E4E4E7" />
                    <XAxis
                      dataKey="label"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: '#71717A', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                      dy={8}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v: number) => formatMMKCompact(v)}
                      tick={{ fill: '#71717A', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                      width={48}
                    />
                    <Tooltip
                      content={<RevenueTooltip lang={lang} />}
                      cursor={{ stroke: '#FDBA74', strokeDasharray: '4 4' }}
                    />
                    <Area
                      type="monotone"
                      dataKey="revenue"
                      stroke="#F97316"
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#winnRevenueOrangeFill)"
                      activeDot={{ r: 5, fill: '#EA580C', stroke: '#FFFFFF', strokeWidth: 2 }}
                    />
                    <Area
                      type="monotone"
                      dataKey="profit"
                      stroke="#059669"
                      strokeWidth={1.75}
                      fillOpacity={1}
                      fill="url(#winnProfitEmeraldFill)"
                      activeDot={{ r: 4, fill: '#059669', stroke: '#FFFFFF', strokeWidth: 2 }}
                    />
                  </AreaChart>
                ) : (
                  <BarChart
                    data={metrics.dailyData}
                    margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="winnDailyBar" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#FF7A1A" />
                        <stop offset="100%" stopColor="#EA580C" />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E4E4E7" />
                    <XAxis
                      dataKey="label"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: '#71717A', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                      dy={8}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v: number) => formatMMKCompact(v)}
                      tick={{ fill: '#71717A', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                      width={48}
                    />
                    <Tooltip
                      content={<RevenueTooltip lang={lang} />}
                      cursor={{ fill: 'rgba(249,115,22,0.08)' }}
                    />
                    <Bar
                      dataKey="revenue"
                      fill="url(#winnDailyBar)"
                      radius={[8, 8, 0, 0]}
                      maxBarSize={42}
                    />
                  </BarChart>
                )}
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Right Side Column (Category Bars + Low Stock Alerts + Dark Quick Actions + Payments) */}
        <div className="space-y-5 xl:col-span-4">
          {/* Stock Level by Category */}
          <div className="glass-card rounded-2xl p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-zinc-900">
                  {t(lang, 'အမျိုးအစားအလိုက် လက်ကျန်', 'Stock Level by Category')}
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500">
                  {t(lang, 'လက်ရှိပစ္စည်းအရေအတွက် (Units)', 'Units across inventory')}
                </p>
              </div>
              <span className="font-mono text-xs font-semibold text-zinc-700 tabular-nums">
                {metrics.totalUnits}
              </span>
            </div>

            <div className="mt-4 space-y-3.5">
              {metrics.categoryStats.map((cat, idx) => {
                const widthPct = Math.max(4, Math.round((cat.units / maxCategoryUnits) * 100));
                const isPrimary = idx === 0;
                return (
                  <div key={cat.key} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-zinc-800">
                        {cat.label}
                        <span className="ml-1.5 text-[10.5px] text-zinc-400">
                          ({cat.skuCount})
                        </span>
                      </span>
                      <span className="font-mono font-semibold text-zinc-900 tabular-nums">
                        {cat.units.toLocaleString('en-US')}
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-zinc-200/75">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          isPrimary
                            ? 'bg-gradient-to-r from-orange-500 to-amber-400'
                            : 'bg-[#262930]'
                        }`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => onOpenInventory({ stockFilter: 'all' })}
              className="mt-4 inline-flex w-full min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-white/80 bg-white/58 px-3 text-xs font-semibold text-orange-600 backdrop-blur-md shadow-[0_6px_18px_-10px_rgba(15,23,42,0.12)] transition-all hover:border-orange-300/70 hover:bg-orange-50/75"
            >
              <FileBarChart2 className="h-3.5 w-3.5" aria-hidden="true" />
              {t(lang, 'လက်ကျန်စာရင်း အပြည့်ကြည့်မည်', 'View Full Inventory')}
            </button>
          </div>

          {/* Low Stock Alerts Card (with working Reorder buttons) */}
          <div className="glass-card overflow-hidden rounded-2xl">
            <div className="flex items-center justify-between gap-2 border-b border-white/65 bg-gradient-to-r from-orange-100/45 to-transparent px-5 py-3.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-orange-500/15 text-orange-600">
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-bold text-zinc-900">
                    {t(lang, 'လက်ကျန်နည်း သတိပေးချက်', 'Low Stock Alerts')}
                  </h2>
                  <p className="text-[11px] text-zinc-500">
                    {t(lang, 'သတ်မှတ်အဆင့်အောက် ရောက်နေသောပစ္စည်း', 'Items below reorder level')}
                  </p>
                </div>
              </div>
              <span className="inline-flex min-w-[24px] items-center justify-center rounded-full bg-orange-500 px-2 py-0.5 font-mono text-[11px] font-bold text-white tabular-nums shrink-0">
                {metrics.lowStockProducts.length}
              </span>
            </div>

            <div className="divide-y divide-zinc-100/90">
              {metrics.lowStockProducts.length === 0 ? (
                <p className="px-5 py-8 text-center text-xs text-zinc-500">
                  {t(lang, 'ပစ္စည်းအားလုံး လက်ကျန်လုံလောက်ပါသည်', 'All items are sufficiently stocked')}
                </p>
              ) : (
                metrics.lowStockProducts.slice(0, 4).map((p) => {
                  const suggestedQty = Math.max(5, p.lowStockThreshold * 2 - p.stock);
                  return (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-3 px-4 py-3 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div className="h-9 w-9 shrink-0 overflow-hidden rounded-lg border border-zinc-200/70 bg-zinc-100">
                          <ProductImage
                            imageKey={p.imageKey}
                            category={p.category}
                            alt={p.name}
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-zinc-900">
                            {p.name}
                          </p>
                          <p className="mt-0.5 font-mono text-[10.5px] text-zinc-500 tabular-nums truncate">
                            {p.sku} ·{' '}
                            <span className={p.stock === 0 ? 'font-semibold text-red-700' : 'font-semibold text-orange-700'}>
                              {p.stock === 0
                                ? t(lang, 'ကုန်ပြီ', 'Out')
                                : `${p.stock} ${t(lang, 'ခုကျန်', 'left')}`}
                            </span>
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onQuickRestock(p, suggestedQty)}
                          title={t(
                            lang,
                            `+${suggestedQty} ခု အမြန်ဖြည့်မည်`,
                            `Quick add +${suggestedQty} units`,
                          )}
                          className="rounded-lg border border-orange-300/80 bg-orange-50 px-2.5 py-1 text-[11px] font-semibold text-orange-700 transition-colors hover:bg-orange-500 hover:text-white whitespace-nowrap"
                        >
                          {t(lang, `+${suggestedQty} ဖြည့်`, `Reorder`)}
                        </button>
                        <span className="font-mono text-[10px] text-zinc-400 tabular-nums whitespace-nowrap">
                          {t(lang, 'သတိပေး', 'Alert')} ≤ {p.lowStockThreshold}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {metrics.lowStockProducts.length > 0 && (
              <div className="border-t border-zinc-200/60 bg-white/40 p-3">
                <button
                  type="button"
                  onClick={() => onOpenInventory({ stockFilter: 'low' })}
                  className="inline-flex min-h-[34px] w-full items-center justify-center gap-1 rounded-xl border border-orange-200/80 bg-orange-50/60 text-xs font-semibold text-orange-700 transition-colors hover:bg-orange-100/70"
                >
                  {t(lang, 'သတိပေးချက် အားလုံးကြည့်မည်', 'View All Alerts')}
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>

          {/* Dark Charcoal Glass Quick Actions Card */}
          <div className="dark-glass-panel relative overflow-hidden rounded-2xl p-5 text-white">
            <div
              className="pointer-events-none absolute -top-12 -right-12 h-36 w-36 rounded-full bg-orange-500/20 blur-3xl"
              aria-hidden="true"
            />
            <div className="relative flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-white">
                {t(lang, 'အမြန်လုပ်ဆောင်ရန်', 'Quick Actions')}
              </h2>
              <span className="text-[11px] font-medium text-orange-400">
                {t(lang, 'WiNn Mobile', 'Shortcuts')}
              </span>
            </div>

            <div className="relative mt-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('pos')}
                className="flex min-h-[46px] items-center gap-2 rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2 text-left text-xs font-medium text-zinc-100 transition-all hover:border-orange-400/60 hover:bg-orange-500/20"
              >
                <ShoppingCart className="h-4 w-4 shrink-0 text-orange-400" aria-hidden="true" />
                <span className="truncate">{t(lang, 'အရောင်းသစ်', 'New Sale')}</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenInventory({ openAdd: true })}
                className="flex min-h-[46px] items-center gap-2 rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2 text-left text-xs font-medium text-zinc-100 transition-all hover:border-orange-400/60 hover:bg-orange-500/20"
              >
                <PackagePlus className="h-4 w-4 shrink-0 text-orange-400" aria-hidden="true" />
                <span className="truncate">{t(lang, 'ပစ္စည်းထည့်', 'Stock In')}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('sales')}
                className="flex min-h-[46px] items-center gap-2 rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2 text-left text-xs font-medium text-zinc-100 transition-all hover:border-orange-400/60 hover:bg-orange-500/20"
              >
                <FileBarChart2 className="h-4 w-4 shrink-0 text-orange-400" aria-hidden="true" />
                <span className="truncate">{t(lang, 'အရောင်းစာရင်း', 'Sales Report')}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('repairs')}
                className="flex min-h-[46px] items-center gap-2 rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2 text-left text-xs font-medium text-zinc-100 transition-all hover:border-orange-400/60 hover:bg-orange-500/20"
              >
                <Wrench className="h-4 w-4 shrink-0 text-orange-400" aria-hidden="true" />
                <span className="truncate">{t(lang, 'ပြုပြင်ရေး', 'Repairs')}</span>
              </button>
            </div>
          </div>

          {/* Payment Method Breakdown */}
          <div className="glass-card rounded-2xl p-5">
            <h2 className="text-sm font-bold text-zinc-900">
              {t(lang, 'ငွေပေးချေမှု အမျိုးအစား', 'Payment Breakdown')}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              {t(lang, 'ပြီးစီးသော ဘောင်ချာများအားလုံး', 'All completed invoices')}
            </p>
            <div className="mt-4 space-y-3">
              {metrics.paymentTotals.length === 0 ? (
                <p className="py-4 text-center text-xs text-zinc-500">
                  {t(lang, 'အရောင်းမှတ်တမ်း မရှိသေးပါ', 'No completed sales yet')}
                </p>
              ) : (
                metrics.paymentTotals.map((entry, idx) => (
                  <div key={entry.method} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-zinc-800">
                        {getPaymentMethodLabel(entry.method, lang)}
                      </span>
                      <span className="font-mono text-[11px] text-zinc-600 tabular-nums">
                        {formatMMK(entry.total)} · {entry.share}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200/75">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          idx === 0 ? 'bg-orange-500' : 'bg-[#262930]'
                        }`}
                        style={{ width: `${Math.max(2, entry.share)}%` }}
                      />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Bottom Row: Recent Sales + Active Repairs */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="glass-card overflow-hidden rounded-2xl lg:col-span-2">
          <div className="flex items-center justify-between border-b border-white/65 px-5 py-3.5">
            <h2 className="text-sm font-bold text-zinc-900">
              {t(lang, 'နောက်ဆုံးအရောင်းများ', 'Recent Sales')}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('sales')}
              className="text-xs font-semibold text-orange-600 hover:underline whitespace-nowrap shrink-0"
            >
              {t(lang, 'အားလုံးကြည့်ရန်', 'View all')}
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200/45 bg-white/40 text-[10.5px] font-semibold tracking-wider text-zinc-500 uppercase">
                  <th className="px-5 py-2.5">{t(lang, 'ဘောင်ချာ', 'Invoice')}</th>
                  <th className="px-3 py-2.5">{t(lang, 'ဖောက်သည်', 'Customer')}</th>
                  <th className="px-3 py-2.5">{t(lang, 'ပေးချေမှု', 'Payment')}</th>
                  <th className="px-5 py-2.5 text-right">{t(lang, 'စုစုပေါင်း', 'Total')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100/90">
                {recentSales.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-5 py-10 text-center text-zinc-500">
                      {t(lang, 'အရောင်းမှတ်တမ်း မရှိသေးပါ', 'No sales yet')}
                    </td>
                  </tr>
                ) : (
                  recentSales.map((inv) => (
                    <tr
                      key={inv.id}
                      onClick={() => onViewInvoice(inv)}
                      className="cursor-pointer transition-colors hover:bg-orange-50/35"
                    >
                      <td className="px-5 py-3">
                        <div className="font-mono font-semibold text-zinc-900 tabular-nums">
                          {inv.invoiceNo}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-zinc-500 tabular-nums">
                          {formatDateTime(inv.createdAt)}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-zinc-700">
                        <div className="max-w-[200px] truncate font-medium text-zinc-900">
                          {inv.customerName}
                        </div>
                        <div className="mt-0.5 text-[11px] text-zinc-500 tabular-nums">
                          {inv.items.reduce(
                            (sum, item) =>
                              sum +
                              (Number.isFinite(Number(item.qty)) && Number(item.qty) > 0
                                ? Math.round(Number(item.qty))
                                : 0),
                            0,
                          )}{' '}
                          {t(lang, 'ခု', 'units')}
                          {inv.status === 'voided' && (
                            <span className="ml-1.5 font-semibold text-red-700">
                              · {t(lang, 'ပယ်ဖျက်ပြီး', 'Voided')}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-zinc-600">
                        {formatPaymentSummary(inv, lang)}
                      </td>
                      <td className="px-5 py-3 text-right font-mono font-semibold text-zinc-900 tabular-nums whitespace-nowrap">
                        {formatMMK(inv.total)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="glass-card overflow-hidden rounded-2xl">
          <div className="flex items-center justify-between border-b border-white/65 px-5 py-3.5">
            <h2 className="text-sm font-bold text-zinc-900">
              {t(lang, 'ပြုပြင်ရေး အခြေအနေ', 'Active Repairs')}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('repairs')}
              className="text-xs font-semibold text-orange-600 hover:underline whitespace-nowrap shrink-0"
            >
              {t(lang, 'အားလုံး', 'All')}
            </button>
          </div>
          <div className="divide-y divide-zinc-100/90">
            {metrics.activeRepairs.length === 0 ? (
              <p className="px-5 py-8 text-center text-xs text-zinc-500">
                {t(lang, 'ပြုပြင်ဆဲစက် မရှိပါ', 'No active repairs')}
              </p>
            ) : (
              metrics.activeRepairs.slice(0, 4).map((rep) => (
                <div
                  key={rep.id}
                  className="flex items-center justify-between gap-3 px-5 py-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-zinc-900">
                      {rep.deviceModel}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-zinc-500">
                      {rep.ticketNo} · {rep.customerName}
                    </p>
                  </div>
                  <span
                    className={`text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                      rep.status === 'ready'
                        ? 'text-emerald-700'
                        : 'text-orange-700'
                    }`}
                  >
                    {REPAIR_STATUS_LABELS[lang][rep.status]}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
