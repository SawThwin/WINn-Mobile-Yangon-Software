import { useMemo, useState } from 'react';
import {
  AreaChart as AreaChartIcon,
  BarChart3,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  formatMMK,
  formatMMKCompact,
  formatMonthLabel,
  getBranchLabel,
  toYangonDateKey,
} from '../lib/format';
import { t } from '../lib/i18n';
import type { Language, SaleInvoice, ShopBranch, ShopExpense } from '../types/shop';

type TrendRange = '7d' | '14d' | '30d' | '6m' | '12m';
type ChartType = 'area' | 'bar';

interface TrendPoint {
  key: string;
  label: string;
  fullLabel: string;
  revenue: number;
  profit: number;
  expenses: number;
  netProfit: number;
  count: number;
  units: number;
}

interface RevenueTrendChartProps {
  sales: SaleInvoice[];
  expenses?: ShopExpense[];
  lang: Language;
}

const RANGE_OPTIONS: Array<{ key: TrendRange; labelMy: string; labelEn: string }> = [
  { key: '7d', labelMy: '၇ ရက်', labelEn: '7D' },
  { key: '14d', labelMy: '၁၄ ရက်', labelEn: '14D' },
  { key: '30d', labelMy: '၃၀ ရက်', labelEn: '30D' },
  { key: '6m', labelMy: '၆ လ', labelEn: '6M' },
  { key: '12m', labelMy: '၁၂ လ', labelEn: '12M' },
];

function shiftYangonDateKey(baseKey: string, offsetDays: number): string {
  const [y, m, d] = baseKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + offsetDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function formatDayShortLabel(key: string): string {
  const parts = key.split('-');
  if (parts.length !== 3) return key;
  return `${parts[2]}/${parts[1]}`;
}

function formatDayFullLabel(key: string): string {
  const parts = key.split('-');
  if (parts.length !== 3) return key;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function shiftMonthKey(baseYear: number, baseMonthIndex: number, offsetMonths: number) {
  const dt = new Date(Date.UTC(baseYear, baseMonthIndex + offsetMonths, 1));
  const year = dt.getUTCFullYear();
  const monthIndex = dt.getUTCMonth();
  const key = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
  return { key, year, monthIndex };
}

function CustomTooltip({
  active,
  payload,
  lang,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: TrendPoint }>;
  lang: Language;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;
  const marginPct =
    point.revenue > 0 ? Math.round((point.profit / point.revenue) * 1000) / 10 : 0;

  return (
    <div className="min-w-[196px] rounded-xl border border-zinc-200/90 bg-white/95 p-3 text-xs shadow-[0_12px_28px_-12px_rgba(15,23,42,0.28)] backdrop-blur-md">
      <p className="font-semibold text-zinc-900">{point.fullLabel}</p>
      <div className="mt-2 space-y-1.5">
        <div className="flex items-center justify-between gap-5">
          <span className="inline-flex items-center gap-1.5 text-zinc-500">
            <span className="h-2 w-2 rounded-full bg-orange-500" aria-hidden="true" />
            {t(lang, 'အရောင်းရငွေ', 'Revenue')}
          </span>
          <span className="font-mono font-semibold text-orange-600 tabular-nums">
            {formatMMK(point.revenue)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-5">
          <span className="inline-flex items-center gap-1.5 text-zinc-500">
            <span className="h-2 w-2 rounded-full bg-emerald-600" aria-hidden="true" />
            {t(lang, 'အရောင်းအမြတ်', 'Gross Profit')}
          </span>
          <span className="font-mono font-semibold text-emerald-700 tabular-nums">
            {formatMMK(point.profit)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-5">
          <span className="inline-flex items-center gap-1.5 text-zinc-500">
            <span className="h-2 w-2 rounded-full bg-rose-500" aria-hidden="true" />
            {t(lang, 'ဆိုင်စရိတ်', 'Expenses')}
          </span>
          <span className="font-mono font-semibold text-rose-600 tabular-nums">
            {formatMMK(point.expenses)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-5 border-t border-zinc-100 pt-1.5">
          <span className="inline-flex items-center gap-1.5 font-medium text-zinc-700">
            <span className="h-2 w-2 rounded-full bg-indigo-600" aria-hidden="true" />
            {t(lang, 'အသားတင်အမြတ်', 'Net Profit')}
          </span>
          <span
            className={`font-mono font-bold tabular-nums ${
              point.netProfit >= 0 ? 'text-indigo-700' : 'text-red-600'
            }`}
          >
            {formatMMK(point.netProfit)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-5">
          <span className="text-zinc-500">{t(lang, 'အမြတ်ရာခိုင်နှုန်း', 'Gross Margin')}</span>
          <span className="font-mono font-medium text-zinc-800 tabular-nums">
            {marginPct}%
          </span>
        </div>
        <div className="flex items-center justify-between gap-5">
          <span className="text-zinc-500">{t(lang, 'ဘောင်ချာ / အရေအတွက်', 'Invoices / Units')}</span>
          <span className="font-mono font-medium text-zinc-800 tabular-nums">
            {point.count} / {point.units}
          </span>
        </div>
      </div>
    </div>
  );
}

export function RevenueTrendChart({ sales, expenses = [], lang }: RevenueTrendChartProps) {
  const [range, setRange] = useState<TrendRange>('6m');
  const [chartType, setChartType] = useState<ChartType>('area');
  const [branchFilter, setBranchFilter] = useState<'all' | ShopBranch>('all');
  const [showRevenue, setShowRevenue] = useState(true);
  const [showProfit, setShowProfit] = useState(true);
  const [showNetProfit, setShowNetProfit] = useState(false);
  const [showAvg, setShowAvg] = useState(true);

  const isDaily = range === '7d' || range === '14d' || range === '30d';

  const analytics = useMemo(() => {
    const completed = sales.filter((s) => {
      if (s.status !== 'completed') return false;
      if (branchFilter !== 'all' && (s.branch ?? 'branch1') !== branchFilter) {
        return false;
      }
      return true;
    });
    const scopedExpenses = expenses.filter((e) => {
      if (branchFilter !== 'all' && e.branch !== branchFilter) return false;
      return true;
    });

    const todayKey = toYangonDateKey(new Date().toISOString());
    const [todayYear, todayMonth] = todayKey.split('-').map(Number);
    const todayMonthIdx = (todayMonth || 1) - 1;

    const bucketMap = new Map<
      string,
      { revenue: number; profit: number; expenses: number; count: number; units: number }
    >();
    const addSaleToBucket = (key: string, s: SaleInvoice) => {
      const prev = bucketMap.get(key) ?? { revenue: 0, profit: 0, expenses: 0, count: 0, units: 0 };
      const qty = s.items.reduce((sum, item) => sum + Math.max(0, Math.round(item.qty || 0)), 0);
      prev.revenue += s.total;
      prev.profit += s.total - s.costTotal;
      prev.count += 1;
      prev.units += qty;
      bucketMap.set(key, prev);
    };

    for (const s of completed) {
      const dayKey = toYangonDateKey(s.createdAt);
      if (!dayKey) continue;
      const bucketKey = isDaily ? dayKey : dayKey.slice(0, 7);
      addSaleToBucket(bucketKey, s);
    }

    for (const e of scopedExpenses) {
      const dayKey = (e.date || toYangonDateKey(e.createdAt)).slice(0, 10);
      if (!dayKey) continue;
      const bucketKey = isDaily ? dayKey : dayKey.slice(0, 7);
      const prev = bucketMap.get(bucketKey) ?? {
        revenue: 0,
        profit: 0,
        expenses: 0,
        count: 0,
        units: 0,
      };
      prev.expenses += Math.max(0, Number(e.amount) || 0);
      bucketMap.set(bucketKey, prev);
    }

    const span =
      range === '7d' ? 7 : range === '14d' ? 14 : range === '30d' ? 30 : range === '6m' ? 6 : 12;

    const points: TrendPoint[] = [];
    let priorRevenue = 0;

    if (isDaily) {
      for (let i = span - 1; i >= 0; i -= 1) {
        const key = shiftYangonDateKey(todayKey, -i);
        const entry = bucketMap.get(key);
        const profit = entry?.profit ?? 0;
        const exp = entry?.expenses ?? 0;
        points.push({
          key,
          label: formatDayShortLabel(key),
          fullLabel: formatDayFullLabel(key),
          revenue: entry?.revenue ?? 0,
          profit,
          expenses: exp,
          netProfit: profit - exp,
          count: entry?.count ?? 0,
          units: entry?.units ?? 0,
        });
      }
      for (let i = span * 2 - 1; i >= span; i -= 1) {
        const key = shiftYangonDateKey(todayKey, -i);
        priorRevenue += bucketMap.get(key)?.revenue ?? 0;
      }
    } else {
      for (let i = span - 1; i >= 0; i -= 1) {
        const { key, year, monthIndex } = shiftMonthKey(todayYear, todayMonthIdx, -i);
        const entry = bucketMap.get(key);
        const lbl = formatMonthLabel(year, monthIndex);
        const profit = entry?.profit ?? 0;
        const exp = entry?.expenses ?? 0;
        points.push({
          key,
          label: lbl,
          fullLabel: lbl,
          revenue: entry?.revenue ?? 0,
          profit,
          expenses: exp,
          netProfit: profit - exp,
          count: entry?.count ?? 0,
          units: entry?.units ?? 0,
        });
      }
      for (let i = span * 2 - 1; i >= span; i -= 1) {
        const { key } = shiftMonthKey(todayYear, todayMonthIdx, -i);
        priorRevenue += bucketMap.get(key)?.revenue ?? 0;
      }
    }

    const totalRevenue = points.reduce((sum, p) => sum + p.revenue, 0);
    const totalProfit = points.reduce((sum, p) => sum + p.profit, 0);
    const totalExpenses = points.reduce((sum, p) => sum + p.expenses, 0);
    const totalNetProfit = totalProfit - totalExpenses;
    const totalInvoices = points.reduce((sum, p) => sum + p.count, 0);
    const avgRevenue = points.length > 0 ? Math.round(totalRevenue / points.length) : 0;
    const avgInvoice = totalInvoices > 0 ? Math.round(totalRevenue / totalInvoices) : 0;
    const marginPct =
      totalRevenue > 0 ? Math.round((totalProfit / totalRevenue) * 1000) / 10 : 0;
    const netMarginPct =
      totalRevenue > 0 ? Math.round((totalNetProfit / totalRevenue) * 1000) / 10 : 0;
    const deltaPct =
      priorRevenue > 0
        ? Math.round(((totalRevenue - priorRevenue) / priorRevenue) * 1000) / 10
        : null;

    let bestPoint: TrendPoint | null = null;
    for (const p of points) {
      if (p.revenue > 0 && (!bestPoint || p.revenue > bestPoint.revenue)) {
        bestPoint = p;
      }
    }

    const hasAnySales = totalRevenue > 0 || totalInvoices > 0 || totalExpenses > 0;

    return {
      points,
      totalRevenue,
      totalProfit,
      totalExpenses,
      totalNetProfit,
      totalInvoices,
      avgRevenue,
      avgInvoice,
      marginPct,
      netMarginPct,
      deltaPct,
      bestPoint,
      hasAnySales,
    };
  }, [sales, expenses, range, branchFilter, isDaily]);

  const toggleRevenue = () => {
    if (showRevenue && !showProfit && !showNetProfit) return;
    setShowRevenue((prev) => !prev);
  };

  const toggleProfit = () => {
    if (showProfit && !showRevenue && !showNetProfit) return;
    setShowProfit((prev) => !prev);
  };

  const toggleNetProfit = () => {
    if (showNetProfit && !showRevenue && !showProfit) return;
    setShowNetProfit((prev) => !prev);
  };

  const titleText = (() => {
    switch (range) {
      case '7d':
        return t(lang, 'နေ့စဉ် အရောင်းနှင့် အမြတ် (၇ ရက်)', 'Daily Revenue & Profit (7D)');
      case '14d':
        return t(lang, 'နေ့စဉ် အရောင်းနှင့် အမြတ် (၁၄ ရက်)', 'Daily Revenue & Profit (14D)');
      case '30d':
        return t(lang, 'နေ့စဉ် အရောင်းနှင့် အမြတ် (၃၀ ရက်)', 'Daily Revenue & Profit (30D)');
      case '6m':
        return t(lang, 'လစဉ် အရောင်းနှင့် အမြတ် (၆ လ)', 'Monthly Revenue & Profit (6M)');
      case '12m':
        return t(lang, 'လစဉ် အရောင်းနှင့် အမြတ် (၁၂ လ)', 'Monthly Revenue & Profit (12M)');
    }
  })();

  const xAxisInterval = range === '30d' ? 4 : range === '14d' ? 1 : range === '12m' ? 1 : 0;

  return (
    <div className="glass-card rounded-2xl p-5">
      {/* Header + Controls */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <h2 className="text-base font-bold tracking-tight text-zinc-900">{titleText}</h2>
          <p className="mt-0.5 text-xs text-zinc-500">
            {branchFilter === 'all'
              ? t(lang, 'ဆိုင်ခွဲအားလုံး · ပြီးစီးပြီးသော အရောင်းဘောင်ချာများ', 'All branches · Completed invoices only')
              : `${getBranchLabel(branchFilter, lang)} · ${t(lang, 'ပြီးစီးပြီးသော အရောင်းဘောင်ချာများ', 'Completed invoices only')}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value as 'all' | ShopBranch)}
            aria-label={t(lang, 'ဆိုင်ခွဲရွေးရန်', 'Filter chart by branch')}
            className="h-9 rounded-xl border border-white/80 bg-white/75 px-2.5 text-xs font-medium text-zinc-700 backdrop-blur-md focus:border-orange-400 focus:outline-none"
          >
            <option value="all">{t(lang, 'ဆိုင်ခွဲအားလုံး', 'All Branches')}</option>
            <option value="branch1">{getBranchLabel('branch1', lang)}</option>
            <option value="branch2">{getBranchLabel('branch2', lang)}</option>
          </select>

          <div
            role="group"
            aria-label={t(lang, 'ကာလရွေးရန်', 'Select timeframe')}
            className="inline-flex items-center gap-0.5 rounded-xl border border-white/75 bg-zinc-100/70 p-1"
          >
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setRange(opt.key)}
                className={`min-h-[28px] rounded-lg px-2.5 text-[11px] font-semibold transition-all whitespace-nowrap ${
                  range === opt.key
                    ? 'bg-white text-zinc-900 shadow-xs'
                    : 'text-zinc-500 hover:text-zinc-900'
                }`}
              >
                {lang === 'my' ? opt.labelMy : opt.labelEn}
              </button>
            ))}
          </div>

          <div
            role="group"
            aria-label={t(lang, 'ဂရပ်ပုံစံ', 'Chart type')}
            className="inline-flex items-center gap-0.5 rounded-xl border border-white/75 bg-zinc-100/70 p-1"
          >
            <button
              type="button"
              onClick={() => setChartType('area')}
              title={t(lang, 'Area ဂရပ်', 'Area chart')}
              aria-label={t(lang, 'Area ဂရပ်', 'Area chart')}
              className={`flex h-7 w-7 items-center justify-center rounded-lg transition-all ${
                chartType === 'area'
                  ? 'bg-white text-orange-600 shadow-xs'
                  : 'text-zinc-500 hover:text-zinc-900'
              }`}
            >
              <AreaChartIcon className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setChartType('bar')}
              title={t(lang, 'Bar ဂရပ်', 'Bar chart')}
              aria-label={t(lang, 'Bar ဂရပ်', 'Bar chart')}
              className={`flex h-7 w-7 items-center justify-center rounded-lg transition-all ${
                chartType === 'bar'
                  ? 'bg-white text-orange-600 shadow-xs'
                  : 'text-zinc-500 hover:text-zinc-900'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Period Summary KPIs */}
      <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-zinc-200/60 bg-white/55 p-3 sm:grid-cols-5">
        <div className="min-w-0">
          <p className="text-[10.5px] font-medium text-zinc-500">
            {t(lang, 'စုစုပေါင်း အရောင်း', 'Period Revenue')}
          </p>
          <p className="mt-0.5 truncate font-mono text-sm font-bold text-zinc-900 tabular-nums">
            {formatMMK(analytics.totalRevenue)}
          </p>
          {analytics.deltaPct !== null && (
            <p
              className={`mt-0.5 inline-flex items-center gap-0.5 font-mono text-[10.5px] font-semibold tabular-nums ${
                analytics.deltaPct >= 0 ? 'text-emerald-700' : 'text-red-600'
              }`}
            >
              {analytics.deltaPct >= 0 ? (
                <TrendingUp className="h-3 w-3" aria-hidden="true" />
              ) : (
                <TrendingDown className="h-3 w-3" aria-hidden="true" />
              )}
              {analytics.deltaPct >= 0 ? '+' : ''}
              {analytics.deltaPct}%
            </p>
          )}
        </div>

        <div className="min-w-0">
          <p className="text-[10.5px] font-medium text-zinc-500">
            {t(lang, 'အရောင်းအမြတ်', 'Gross Profit')}
          </p>
          <p className="mt-0.5 truncate font-mono text-sm font-bold text-emerald-700 tabular-nums">
            {formatMMK(analytics.totalProfit)}
          </p>
          <p className="mt-0.5 font-mono text-[10.5px] text-zinc-500 tabular-nums">
            {t(lang, 'အမြတ်နှုန်း', 'Margin')} {analytics.marginPct}%
          </p>
        </div>

        <div className="min-w-0">
          <p className="text-[10.5px] font-medium text-zinc-500">
            {t(lang, 'ဆိုင်စရိတ်', 'Expenses')}
          </p>
          <p className="mt-0.5 truncate font-mono text-sm font-bold text-rose-600 tabular-nums">
            {formatMMK(analytics.totalExpenses)}
          </p>
          <p className="mt-0.5 font-mono text-[10.5px] text-zinc-500 tabular-nums">
            {t(lang, 'ရွေးထားသောကာလ', 'Period spend')}
          </p>
        </div>

        <div className="min-w-0">
          <p className="text-[10.5px] font-medium text-zinc-500">
            {t(lang, 'အသားတင်အမြတ်', 'Net Profit')}
          </p>
          <p
            className={`mt-0.5 truncate font-mono text-sm font-bold tabular-nums ${
              analytics.totalNetProfit >= 0 ? 'text-indigo-700' : 'text-red-600'
            }`}
          >
            {formatMMK(analytics.totalNetProfit)}
          </p>
          <p className="mt-0.5 font-mono text-[10.5px] text-zinc-500 tabular-nums">
            {t(lang, 'အသားတင်', 'Net')} {analytics.netMarginPct}%
          </p>
        </div>

        <div className="min-w-0 col-span-2 sm:col-span-1">
          <p className="text-[10.5px] font-medium text-zinc-500">
            {isDaily
              ? t(lang, 'အရောင်းအကောင်းဆုံးနေ့', 'Best Day')
              : t(lang, 'အရောင်းအကောင်းဆုံးလ', 'Best Month')}
          </p>
          <p className="mt-0.5 truncate font-mono text-sm font-bold text-orange-600 tabular-nums">
            {analytics.bestPoint ? formatMMKCompact(analytics.bestPoint.revenue) + ' Ks' : '—'}
          </p>
          <p className="mt-0.5 truncate font-mono text-[10.5px] text-zinc-500 tabular-nums">
            {analytics.bestPoint ? analytics.bestPoint.fullLabel : t(lang, 'ဒေတာမရှိ', 'No sales yet')}
          </p>
        </div>
      </div>

      {/* Interactive Series Toggles */}
      <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
        <button
          type="button"
          onClick={toggleRevenue}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-medium transition-all ${
            showRevenue
              ? 'border-orange-200 bg-orange-50/80 text-orange-700'
              : 'border-zinc-200 bg-white/60 text-zinc-400'
          }`}
        >
          <span
            className={`inline-block h-2 w-2 rounded-full ${
              showRevenue ? 'bg-orange-500' : 'bg-zinc-300'
            }`}
            aria-hidden="true"
          />
          {t(lang, 'အရောင်းရငွေ (MMK)', 'Revenue')}
        </button>

        <button
          type="button"
          onClick={toggleProfit}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-medium transition-all ${
            showProfit
              ? 'border-emerald-200 bg-emerald-50/80 text-emerald-700'
              : 'border-zinc-200 bg-white/60 text-zinc-400'
          }`}
        >
          <span
            className={`inline-block h-2 w-2 rounded-full ${
              showProfit ? 'bg-emerald-600' : 'bg-zinc-300'
            }`}
            aria-hidden="true"
          />
          {t(lang, 'အရောင်းအမြတ်', 'Gross Profit')}
        </button>

        <button
          type="button"
          onClick={toggleNetProfit}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-medium transition-all ${
            showNetProfit
              ? 'border-indigo-200 bg-indigo-50/80 text-indigo-700'
              : 'border-zinc-200 bg-white/60 text-zinc-400'
          }`}
        >
          <span
            className={`inline-block h-2 w-2 rounded-full ${
              showNetProfit ? 'bg-indigo-600' : 'bg-zinc-300'
            }`}
            aria-hidden="true"
          />
          {t(lang, 'အသားတင်အမြတ်', 'Net Profit')}
        </button>

        {analytics.hasAnySales && showRevenue && (
          <button
            type="button"
            onClick={() => setShowAvg((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-medium transition-all ${
              showAvg
                ? 'border-zinc-300 bg-zinc-100 text-zinc-700'
                : 'border-zinc-200 bg-white/60 text-zinc-400'
            }`}
          >
            <span
              className={`inline-block h-0.5 w-3 ${
                showAvg ? 'bg-zinc-500' : 'bg-zinc-300'
              }`}
              aria-hidden="true"
            />
            {t(lang, 'ပျမ်းမျှလိုင်း', 'Avg Line')} ({formatMMKCompact(analytics.avgRevenue)})
          </button>
        )}
      </div>

      {/* Chart Canvas or Calm Empty State */}
      {!analytics.hasAnySales ? (
        <div className="mt-4 flex h-[260px] flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 bg-zinc-50/60 px-4 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-orange-50 text-orange-500">
            <TrendingUp className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="mt-3 text-sm font-semibold text-zinc-800">
            {t(lang, 'ရွေးချယ်ထားသောကာလတွင် အရောင်းမှတ်တမ်း မရှိသေးပါ', 'No sales recorded in this period')}
          </p>
          <p className="mt-1 max-w-sm text-xs text-zinc-500">
            {t(
              lang,
              'POS မှ အရောင်းဘောင်ချာများ သိမ်းဆည်းပြီးတာနဲ့ နေ့စဉ်နှင့် လစဉ် အရောင်းအမြတ် ဂရပ်များ အလိုအလျောက် ပေါ်လာပါမည်။',
              'Once invoices are completed in POS, daily and monthly revenue & profit trends will appear here automatically.',
            )}
          </p>
        </div>
      ) : (
        <div className="mt-4 h-[270px] w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={260}>
            {chartType === 'area' ? (
              <AreaChart
                data={analytics.points}
                margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="winnTrendRevenueFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#F97316" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#F97316" stopOpacity={0.01} />
                  </linearGradient>
                  <linearGradient id="winnTrendProfitFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#059669" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#059669" stopOpacity={0.01} />
                  </linearGradient>
                  <linearGradient id="winnTrendNetFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4F46E5" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#4F46E5" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E4E4E7" />
                <XAxis
                  dataKey="label"
                  interval={xAxisInterval}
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
                  width={50}
                />
                <Tooltip
                  content={(props) => <CustomTooltip active={props.active} payload={props.payload as ReadonlyArray<{ payload?: TrendPoint }>} lang={lang} />}
                  cursor={{ stroke: '#FDBA74', strokeDasharray: '4 4' }}
                />
                {showAvg && showRevenue && analytics.avgRevenue > 0 && (
                  <ReferenceLine
                    y={analytics.avgRevenue}
                    stroke="#71717A"
                    strokeDasharray="4 4"
                    strokeOpacity={0.65}
                  />
                )}
                {showRevenue && (
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke="#F97316"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#winnTrendRevenueFill)"
                    activeDot={{ r: 5, fill: '#EA580C', stroke: '#FFFFFF', strokeWidth: 2 }}
                  />
                )}
                {showProfit && (
                  <Area
                    type="monotone"
                    dataKey="profit"
                    stroke="#059669"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#winnTrendProfitFill)"
                    activeDot={{ r: 4.5, fill: '#059669', stroke: '#FFFFFF', strokeWidth: 2 }}
                  />
                )}
                {showNetProfit && (
                  <Area
                    type="monotone"
                    dataKey="netProfit"
                    stroke="#4F46E5"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#winnTrendNetFill)"
                    activeDot={{ r: 4.5, fill: '#4F46E5', stroke: '#FFFFFF', strokeWidth: 2 }}
                  />
                )}
              </AreaChart>
            ) : (
              <BarChart
                data={analytics.points}
                margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                barGap={4}
              >
                <defs>
                  <linearGradient id="winnTrendRevBar" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#FF7A1A" />
                    <stop offset="100%" stopColor="#EA580C" />
                  </linearGradient>
                  <linearGradient id="winnTrendProfBar" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10B981" />
                    <stop offset="100%" stopColor="#059669" />
                  </linearGradient>
                  <linearGradient id="winnTrendNetBar" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#6366F1" />
                    <stop offset="100%" stopColor="#4F46E5" />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E4E4E7" />
                <XAxis
                  dataKey="label"
                  interval={xAxisInterval}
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
                  width={50}
                />
                <Tooltip
                  content={(props) => <CustomTooltip active={props.active} payload={props.payload as ReadonlyArray<{ payload?: TrendPoint }>} lang={lang} />}
                  cursor={{ fill: 'rgba(249,115,22,0.08)' }}
                />
                {showAvg && showRevenue && analytics.avgRevenue > 0 && (
                  <ReferenceLine
                    y={analytics.avgRevenue}
                    stroke="#71717A"
                    strokeDasharray="4 4"
                    strokeOpacity={0.65}
                  />
                )}
                {showRevenue && (
                  <Bar
                    dataKey="revenue"
                    fill="url(#winnTrendRevBar)"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={28}
                  />
                )}
                {showProfit && (
                  <Bar
                    dataKey="profit"
                    fill="url(#winnTrendProfBar)"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={28}
                  />
                )}
                {showNetProfit && (
                  <Bar
                    dataKey="netProfit"
                    fill="url(#winnTrendNetBar)"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={28}
                  />
                )}
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
