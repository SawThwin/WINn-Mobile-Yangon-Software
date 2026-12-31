import { useMemo, useState } from 'react';
import { ArrowRight } from 'lucide-react';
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
import { REPAIR_STATUS_LABELS, t } from '../lib/i18n';
import type {
  Language,
  PaymentMethod,
  Product,
  RepairTicket,
  SaleInvoice,
  ViewKey,
} from '../types/shop';

interface DashboardViewProps {
  products: Product[];
  sales: SaleInvoice[];
  repairs: RepairTicket[];
  lang: Language;
  onNavigate: (view: ViewKey) => void;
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
    <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs shadow-lg">
      <p className="font-semibold text-slate-900">{label}</p>
      <div className="mt-2 space-y-1">
        <div className="flex items-center justify-between gap-5">
          <span className="text-slate-500">{t(lang, 'အရောင်းရငွေ', 'Sales')}</span>
          <span className="font-mono font-semibold text-[#0B5FFF] tabular-nums">
            {formatMMK(point.revenue)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-5">
          <span className="text-slate-500">{t(lang, 'ခန့်မှန်းအမြတ်', 'Est. Profit')}</span>
          <span className="font-mono font-semibold text-emerald-700 tabular-nums">
            {formatMMK(point.profit)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-5 border-t border-slate-100 pt-1">
          <span className="text-slate-500">{t(lang, 'ဘောင်ချာ', 'Invoices')}</span>
          <span className="font-mono font-medium text-slate-800 tabular-nums">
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
  onViewInvoice,
}: DashboardViewProps) {
  const [chartMode, setChartMode] = useState<ChartMode>('monthly');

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
    const lowStockProducts = products.filter(
      (p) => p.stock <= p.lowStockThreshold,
    );
    const activeRepairs = repairs.filter((r) => r.status !== 'delivered');
    const readyRepairs = repairs.filter((r) => r.status === 'ready');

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
      const revenue = bucket.reduce((sum, s) => sum + s.total, 0);
      const profit = bucket.reduce((sum, s) => sum + (s.total - s.costTotal), 0);
      return {
        label: formatMonthLabel(d.getFullYear(), d.getMonth()),
        revenue,
        profit,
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

    // Payment method totals (accounts accurately for 2/3+ multi-method sales)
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
    });

    return {
      todayRevenue,
      todayProfit,
      todayCount: todaySales.length,
      monthRevenue,
      monthCount: currentMonthSales.length,
      totalRevenue,
      lowStockProducts,
      activeRepairs,
      readyRepairs,
      monthlyData,
      dailyData,
      paymentTotals,
    };
  }, [products, sales, repairs]);

  const recentSales = sales.slice(0, 5);
  const sixMonthTotal = useMemo(
    () => metrics.monthlyData.reduce((sum, m) => sum + m.revenue, 0),
    [metrics.monthlyData],
  );
  const sixMonthProfit = useMemo(
    () => metrics.monthlyData.reduce((sum, m) => sum + m.profit, 0),
    [metrics.monthlyData],
  );

  return (
    <div className="space-y-6">
      {/* KPI strip with clean single-elevation hairline dividers */}
      <section className="grid grid-cols-1 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white sm:grid-cols-2 sm:divide-x lg:grid-cols-4 lg:divide-y-0">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">
            {t(lang, 'ယနေ့ရောင်းအား', "Today's Revenue")}
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {formatMMK(metrics.todayRevenue)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {metrics.todayCount} {t(lang, 'ဘောင်ချာ', 'invoices')}
            <span className="mx-1.5" aria-hidden="true">·</span>
            {t(lang, 'အမြတ်', 'Profit')} {formatMMK(metrics.todayProfit)}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">
            {t(lang, 'ယခုလ ရောင်းအား', 'This Month Revenue')}
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {formatMMK(metrics.monthRevenue)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {metrics.monthCount} {t(lang, 'ဘောင်ချာ', 'orders')}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">
            {t(lang, 'လက်ကျန်နည်း ပစ္စည်း', 'Low Stock Items')}
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {metrics.lowStockProducts.length}
          </p>
          <button
            type="button"
            onClick={() => onNavigate('inventory')}
            className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-[#0B5FFF] hover:underline"
          >
            {t(lang, 'စာရင်းကြည့်မည်', 'Review inventory')}
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">
            {t(lang, 'ပြုပြင်ဆဲ စက်များ', 'Active Repairs')}
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {metrics.activeRepairs.length}
          </p>
          <button
            type="button"
            onClick={() => onNavigate('repairs')}
            className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-[#0B5FFF] hover:underline tabular-nums"
          >
            {metrics.readyRepairs.length} {t(lang, 'လုံး လာယူနိုင်', 'ready for pickup')}
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* Recharts Sales Analytics + Payment breakdown */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                {chartMode === 'monthly'
                  ? t(lang, 'လစဉ်ရောင်းအား အလားအလာ (၆ လ)', 'Monthly Revenue Trends (6M)')
                  : t(lang, '၇ ရက်အရောင်း အခြေအနေ', '7-Day Sales Trend')}
              </h2>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                {t(lang, '၆ လ အရောင်း', '6M Sales')}:{' '}
                <span className="font-mono font-semibold text-slate-800">
                  {formatMMK(sixMonthTotal)}
                </span>
                <span className="mx-1.5" aria-hidden="true">·</span>
                {t(lang, 'ခန့်မှန်းအမြတ်', 'Est. Profit')}:{' '}
                <span className="font-mono font-semibold text-emerald-700">
                  {formatMMK(sixMonthProfit)}
                </span>
              </p>
            </div>

            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setChartMode('monthly')}
                className={`min-h-[30px] rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  chartMode === 'monthly'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t(lang, 'လစဉ် (၆ လ)', 'Monthly')}
              </button>
              <button
                type="button"
                onClick={() => setChartMode('daily')}
                className={`min-h-[30px] rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  chartMode === 'daily'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t(lang, '၇ ရက်', '7 Days')}
              </button>
            </div>
          </div>

          {/* Series legend (unboxed) */}
          <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2 w-3 rounded-xs bg-[#0B5FFF]" aria-hidden="true" />
              {t(lang, 'အရောင်းရငွေ (MMK)', 'Sales (MMK)')}
            </span>
            {chartMode === 'monthly' && (
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-0.5 w-3 bg-emerald-600" aria-hidden="true" />
                {t(lang, 'ခန့်မှန်းအမြတ်', 'Est. Profit')}
              </span>
            )}
          </div>

          <div className="mt-4 h-[260px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              {chartMode === 'monthly' ? (
                <AreaChart
                  data={metrics.monthlyData}
                  margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="winnRevenueFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0B5FFF" stopOpacity={0.18} />
                      <stop offset="95%" stopColor="#0B5FFF" stopOpacity={0.01} />
                    </linearGradient>
                    <linearGradient id="winnProfitFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#059669" stopOpacity={0.12} />
                      <stop offset="95%" stopColor="#059669" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#64748B', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                    dy={8}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v: number) => formatMMKCompact(v)}
                    tick={{ fill: '#64748B', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                    width={48}
                  />
                  <Tooltip
                    content={<RevenueTooltip lang={lang} />}
                    cursor={{ stroke: '#CBD5E1', strokeDasharray: '4 4' }}
                  />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke="#0B5FFF"
                    strokeWidth={2.25}
                    fillOpacity={1}
                    fill="url(#winnRevenueFill)"
                    activeDot={{ r: 5, fill: '#0B5FFF', stroke: '#FFFFFF', strokeWidth: 2 }}
                  />
                  <Area
                    type="monotone"
                    dataKey="profit"
                    stroke="#059669"
                    strokeWidth={1.75}
                    fillOpacity={1}
                    fill="url(#winnProfitFill)"
                    activeDot={{ r: 4, fill: '#059669', stroke: '#FFFFFF', strokeWidth: 2 }}
                  />
                </AreaChart>
              ) : (
                <BarChart
                  data={metrics.dailyData}
                  margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#64748B', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                    dy={8}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v: number) => formatMMKCompact(v)}
                    tick={{ fill: '#64748B', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                    width={48}
                  />
                  <Tooltip
                    content={<RevenueTooltip lang={lang} />}
                    cursor={{ fill: '#F1F5F9' }}
                  />
                  <Bar
                    dataKey="revenue"
                    fill="#0B5FFF"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={42}
                  />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">
            {t(lang, 'ငွေပေးချေမှု အမျိုးအစား', 'Payment Breakdown')}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {t(lang, 'ပြီးစီးသော ဘောင်ချာများအားလုံး', 'All completed invoices')}
          </p>

          <div className="mt-5 space-y-4">
            {metrics.paymentTotals.map((entry) => (
              <div key={entry.method} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-800">
                    {getPaymentMethodLabel(entry.method, lang)}
                  </span>
                  <span className="font-mono text-slate-600 tabular-nums">
                    {formatMMK(entry.total)} · {entry.share}%
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-[#0B5FFF] transition-all duration-200"
                    style={{ width: `${entry.share}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Recent Sales + Low Stock & Active Repairs */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-2">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <h2 className="text-sm font-semibold text-slate-900">
              {t(lang, 'နောက်ဆုံးအရောင်းများ', 'Recent Sales')}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('sales')}
              className="text-xs font-medium text-[#0B5FFF] hover:underline whitespace-nowrap shrink-0"
            >
              {t(lang, 'အားလုံးကြည့်ရန်', 'View all')}
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-slate-500">
                  <th className="px-5 py-2.5 font-medium">
                    {t(lang, 'ဘောင်ချာ', 'Invoice')}
                  </th>
                  <th className="px-3 py-2.5 font-medium">
                    {t(lang, 'ဖောက်သည်', 'Customer')}
                  </th>
                  <th className="px-3 py-2.5 font-medium">
                    {t(lang, 'ပေးချေမှု', 'Payment')}
                  </th>
                  <th className="px-5 py-2.5 text-right font-medium">
                    {t(lang, 'စုစုပေါင်း', 'Total')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentSales.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-5 py-10 text-center text-slate-500"
                    >
                      {t(lang, 'အရောင်းမှတ်တမ်း မရှိသေးပါ', 'No sales yet')}
                    </td>
                  </tr>
                ) : (
                  recentSales.map((inv) => (
                    <tr
                      key={inv.id}
                      onClick={() => onViewInvoice(inv)}
                      className="cursor-pointer transition-colors hover:bg-slate-50"
                    >
                      <td className="px-5 py-3">
                        <div className="font-mono font-medium text-slate-900 tabular-nums">
                          {inv.invoiceNo}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                          {formatDateTime(inv.createdAt)}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-slate-700">
                        <div className="max-w-[200px] truncate font-medium text-slate-900">
                          {inv.customerName}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                          {inv.items.reduce(
                            (sum, item) =>
                              sum + (Number.isFinite(Number(item.qty)) && Number(item.qty) > 0 ? Math.round(Number(item.qty)) : 0),
                            0,
                          )}{' '}
                          {t(lang, 'ခု', 'units')}
                          {inv.status === 'voided' && (
                            <span className="ml-1.5 font-medium text-red-700">
                              · {t(lang, 'ပယ်ဖျက်ပြီး', 'Voided')}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-slate-600">
                        {formatPaymentSummary(inv, lang)}
                      </td>
                      <td className="px-5 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatMMK(inv.total)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h2 className="text-sm font-semibold text-slate-900">
                {t(lang, 'လက်ကျန်နည်း သတိပေးချက်', 'Low Stock Watch')}
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('inventory')}
                className="text-xs font-medium text-[#0B5FFF] hover:underline whitespace-nowrap shrink-0"
              >
                {t(lang, 'ဖြည့်တင်းမည်', 'Manage')}
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {metrics.lowStockProducts.length === 0 ? (
                <p className="px-5 py-6 text-center text-xs text-slate-500">
                  {t(lang, 'ပစ္စည်းအားလုံး လက်ကျန်လုံလောက်ပါသည်', 'All items sufficiently stocked')}
                </p>
              ) : (
                metrics.lowStockProducts.slice(0, 4).map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-3 px-5 py-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-900">
                        {p.name}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {p.brand} · {formatSpecs(p.storage, p.ram)}
                      </p>
                    </div>
                    <span
                      className={`font-mono font-semibold tabular-nums whitespace-nowrap shrink-0 ${
                        p.stock === 0 ? 'text-red-700' : 'text-amber-700'
                      }`}
                    >
                      {p.stock === 0
                        ? t(lang, 'ကုန်သွားပြီ', 'Out')
                        : `${p.stock} ${t(lang, 'ခုကျန်', 'left')}`}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h2 className="text-sm font-semibold text-slate-900">
                {t(lang, 'ပြုပြင်ရေး အခြေအနေ', 'Active Repairs')}
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('repairs')}
                className="text-xs font-medium text-[#0B5FFF] hover:underline whitespace-nowrap shrink-0"
              >
                {t(lang, 'အားလုံး', 'All')}
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {metrics.activeRepairs.length === 0 ? (
                <p className="px-5 py-6 text-center text-xs text-slate-500">
                  {t(lang, 'ပြုပြင်ဆဲစက် မရှိပါ', 'No active repairs')}
                </p>
              ) : (
                metrics.activeRepairs.slice(0, 3).map((rep) => (
                  <div
                    key={rep.id}
                    className="flex items-center justify-between gap-3 px-5 py-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-900">
                        {rep.deviceModel}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-slate-500">
                        {rep.ticketNo} · {rep.customerName}
                      </p>
                    </div>
                    <span
                      className={`text-[11px] font-medium whitespace-nowrap shrink-0 ${
                        rep.status === 'ready'
                          ? 'text-emerald-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {REPAIR_STATUS_LABELS[lang][rep.status]}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
