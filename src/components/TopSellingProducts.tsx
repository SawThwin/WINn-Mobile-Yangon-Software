import { useMemo, useState } from 'react';
import { Award, ChevronRight, Flame, Package, TrendingUp } from 'lucide-react';
import {
  formatMMK,
  formatMMKCompact,
  formatSpecs,
  getBranchLabel,
  toYangonDateKey,
} from '../lib/format';
import { CATEGORY_LABELS, t } from '../lib/i18n';
import type {
  Language,
  Product,
  ProductCategory,
  ProductImageKey,
  SaleInvoice,
  ShopBranch,
} from '../types/shop';
import type { InventoryStockFilter } from './InventoryView';
import { ProductImage } from './ProductImage';

type PeriodFilter = 'all' | '7d' | '30d' | 'month';
type BranchFilter = 'all' | ShopBranch;
type CategoryFilter = 'all' | 'phones' | 'accessory';
type SortMetric = 'qty' | 'revenue' | 'profit';

interface TopSellerRow {
  key: string;
  productId: string;
  sku: string;
  name: string;
  brand: string;
  category: ProductCategory;
  imageKey: ProductImageKey;
  storage: string;
  ram: string;
  color: string;
  qtySold: number;
  revenue: number;
  profit: number;
  invoiceCount: number;
  currentStock: number | null;
  lowStockThreshold: number | null;
}

interface TopSellingProductsProps {
  products: Product[];
  sales: SaleInvoice[];
  lang: Language;
  onOpenInventory: (options?: {
    stockFilter?: InventoryStockFilter;
    search?: string;
    openAdd?: boolean;
    editProductId?: string;
  }) => void;
}

function shiftYangonDateKey(baseKey: string, offsetDays: number): string {
  const [y, m, d] = baseKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + offsetDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function inferImageKey(brand: string, category: ProductCategory): ProductImageKey {
  if (category === 'accessory') return 'accessory';
  const b = brand.toLowerCase();
  if (b.includes('apple') || b.includes('iphone') || b.includes('ipad')) return 'iphone';
  if (b.includes('samsung') || b.includes('galaxy')) return 'samsung';
  if (b.includes('xiaomi') || b.includes('redmi') || b.includes('poco')) return 'xiaomi';
  if (b.includes('oppo') || b.includes('realme') || b.includes('vivo')) return 'oppo';
  return 'iphone';
}

export function TopSellingProducts({
  products,
  sales,
  lang,
  onOpenInventory,
}: TopSellingProductsProps) {
  const [period, setPeriod] = useState<PeriodFilter>('all');
  const [branchFilter, setBranchFilter] = useState<BranchFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [sortMetric, setSortMetric] = useState<SortMetric>('qty');
  const [showAll, setShowAll] = useState(false);

  const { rows, totalUnitsSold, totalNetRevenue, totalEstimatedProfit } = useMemo(() => {
    const todayKey = toYangonDateKey(new Date().toISOString());
    const currentMonthPrefix = todayKey.slice(0, 7);
    const min7dKey = shiftYangonDateKey(todayKey, -6);
    const min30dKey = shiftYangonDateKey(todayKey, -29);

    const productById = new Map<string, Product>();
    const productBySku = new Map<string, Product>();
    const stockBySku = new Map<string, { stock: number; threshold: number }>();

    for (const p of products) {
      productById.set(p.id, p);
      const normSku = p.sku.trim().toLowerCase();
      if (normSku) {
        if (!productBySku.has(normSku)) {
          productBySku.set(normSku, p);
        }
        const prev = stockBySku.get(normSku);
        if (prev) {
          prev.stock += p.stock;
          prev.threshold = Math.max(prev.threshold, p.lowStockThreshold);
        } else {
          stockBySku.set(normSku, { stock: p.stock, threshold: p.lowStockThreshold });
        }
      }
    }

    const bucketMap = new Map<
      string,
      TopSellerRow & { invoiceIds: Set<string> }
    >();

    for (const inv of sales) {
      if (inv.status !== 'completed') continue;
      if (branchFilter !== 'all' && (inv.branch ?? 'branch1') !== branchFilter) continue;

      const invKey = toYangonDateKey(inv.createdAt);
      if (period === '7d' && invKey < min7dKey) continue;
      if (period === '30d' && invKey < min30dKey) continue;
      if (period === 'month' && !invKey.startsWith(currentMonthPrefix)) continue;

      // Proportionally allocate invoice-level discount so revenue & profit reflect net sales
      const netFactor = inv.subtotal > 0 ? inv.total / inv.subtotal : 1;

      for (const item of inv.items) {
        const qty = Math.max(0, Math.round(Number(item.qty) || 0));
        if (qty === 0) continue;

        const normSku = (item.sku || '').trim().toLowerCase();
        const matchedProduct =
          productById.get(item.productId) ??
          (normSku ? productBySku.get(normSku) : undefined);

        const resolvedCategory: ProductCategory =
          item.category ??
          matchedProduct?.category ??
          (item.imei?.trim() || item.imei2?.trim() || item.ram?.trim() ? 'phone' : 'accessory');

        if (categoryFilter === 'phones' && resolvedCategory === 'accessory') continue;
        if (categoryFilter === 'accessory' && resolvedCategory !== 'accessory') continue;

        const groupKey = normSku ? `sku:${normSku}` : `id:${item.productId || item.name}`;
        const itemRevenue = item.unitPrice * qty * netFactor;
        const itemCost = item.costPrice * qty;
        const itemProfit = itemRevenue - itemCost;

        const existing = bucketMap.get(groupKey);
        if (existing) {
          existing.qtySold += qty;
          existing.revenue += itemRevenue;
          existing.profit += itemProfit;
          existing.invoiceIds.add(inv.id);
        } else {
          const skuAgg = normSku ? stockBySku.get(normSku) : undefined;
          bucketMap.set(groupKey, {
            key: groupKey,
            productId: matchedProduct?.id ?? item.productId,
            sku: matchedProduct?.sku || item.sku || '—',
            name: matchedProduct?.name || item.name,
            brand: matchedProduct?.brand || item.brand || '',
            category: resolvedCategory,
            imageKey:
              matchedProduct?.imageKey ??
              inferImageKey(item.brand || item.name, resolvedCategory),
            storage: matchedProduct?.storage || item.storage || '',
            ram: matchedProduct?.ram || item.ram || '',
            color: matchedProduct?.color || item.color || '',
            qtySold: qty,
            revenue: itemRevenue,
            profit: itemProfit,
            invoiceCount: 0,
            currentStock: skuAgg ? skuAgg.stock : (matchedProduct ? matchedProduct.stock : null),
            lowStockThreshold: skuAgg
              ? skuAgg.threshold
              : (matchedProduct ? matchedProduct.lowStockThreshold : null),
            invoiceIds: new Set([inv.id]),
          });
        }
      }
    }

    const list: TopSellerRow[] = Array.from(bucketMap.values()).map(
      ({ invoiceIds, ...rest }) => ({
        ...rest,
        revenue: Math.round(rest.revenue),
        profit: Math.round(rest.profit),
        invoiceCount: invoiceIds.size,
      }),
    );

    list.sort((a, b) => {
      if (sortMetric === 'revenue') {
        return b.revenue - a.revenue || b.qtySold - a.qtySold;
      }
      if (sortMetric === 'profit') {
        return b.profit - a.profit || b.qtySold - a.qtySold;
      }
      return b.qtySold - a.qtySold || b.revenue - a.revenue;
    });

    const totalUnits = list.reduce((sum, r) => sum + r.qtySold, 0);
    const totalRev = list.reduce((sum, r) => sum + r.revenue, 0);
    const totalProf = list.reduce((sum, r) => sum + r.profit, 0);

    return {
      rows: list,
      totalUnitsSold: totalUnits,
      totalNetRevenue: totalRev,
      totalEstimatedProfit: totalProf,
    };
  }, [products, sales, period, branchFilter, categoryFilter, sortMetric]);

  const visibleRows = showAll ? rows.slice(0, 10) : rows.slice(0, 5);

  const metricMax = useMemo(() => {
    if (rows.length === 0) return 1;
    const vals = rows.map((r) =>
      sortMetric === 'qty' ? r.qtySold : sortMetric === 'revenue' ? r.revenue : Math.max(0, r.profit),
    );
    return Math.max(1, ...vals);
  }, [rows, sortMetric]);

  const periodOptions: Array<{ key: PeriodFilter; my: string; en: string }> = [
    { key: 'all', my: 'အားလုံး', en: 'All' },
    { key: 'month', my: 'ဒီလ', en: 'This Month' },
    { key: '30d', my: '၃၀ ရက်', en: '30D' },
    { key: '7d', my: '၇ ရက်', en: '7D' },
  ];

  const sortOptions: Array<{ key: SortMetric; my: string; en: string }> = [
    { key: 'qty', my: 'အရေအတွက်', en: 'Qty Sold' },
    { key: 'revenue', my: 'ရောင်းအားငွေ', en: 'Revenue' },
    { key: 'profit', my: 'အမြတ်', en: 'Profit' },
  ];

  return (
    <div className="glass-card overflow-hidden rounded-2xl">
      {/* Header & Controls */}
      <div className="flex flex-col gap-3.5 border-b border-white/70 px-5 py-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-[0_10px_22px_-10px_rgba(234,88,12,0.5)]">
              <Flame className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-bold tracking-tight text-zinc-900">
                {t(lang, 'အရောင်းရဆုံး ပစ္စည်းများ', 'Best-Selling Products')}
              </h2>
              <p className="mt-0.5 text-xs text-zinc-500">
                {t(
                  lang,
                  'SKU တူ ပစ္စည်းများကို ဆိုင်ခွဲအားလုံးပေါင်းစည်း၍ တွက်ချက်ဖော်ပြထားသည်',
                  'Grouped by SKU across completed invoices, excluding voided bills.',
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value as BranchFilter)}
              aria-label={t(lang, 'ဆိုင်ခွဲ ရွေးချယ်ရန်', 'Filter by branch')}
              className="h-8.5 rounded-xl border border-white/80 bg-white/65 px-2.5 text-xs font-medium text-zinc-700 backdrop-blur-md shadow-[0_4px_14px_-8px_rgba(15,23,42,0.12)] focus:border-orange-400 focus:bg-white/90 focus:outline-none"
            >
              <option value="all">{t(lang, 'ဆိုင်ခွဲအားလုံး', 'All Branches')}</option>
              <option value="branch1">{getBranchLabel('branch1', lang)}</option>
              <option value="branch2">{getBranchLabel('branch2', lang)}</option>
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as CategoryFilter)}
              aria-label={t(lang, 'အမျိုးအစား ရွေးချယ်ရန်', 'Filter by category')}
              className="h-8.5 rounded-xl border border-white/80 bg-white/65 px-2.5 text-xs font-medium text-zinc-700 backdrop-blur-md shadow-[0_4px_14px_-8px_rgba(15,23,42,0.12)] focus:border-orange-400 focus:bg-white/90 focus:outline-none"
            >
              <option value="all">{t(lang, 'အမျိုးအစားအားလုံး', 'All Categories')}</option>
              <option value="phones">{t(lang, 'ဖုန်း / Tablet', 'Phones & Tablets')}</option>
              <option value="accessory">{CATEGORY_LABELS[lang].accessory}</option>
            </select>
          </div>
        </div>

        {/* Period & Sort Bar */}
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-white/80 bg-zinc-100/80 p-1">
            {periodOptions.map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setPeriod(opt.key)}
                className={`min-h-[28px] rounded-lg px-2.5 text-xs font-medium transition-all whitespace-nowrap ${
                  period === opt.key
                    ? 'bg-[#1E2026] text-white shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {t(lang, opt.my, opt.en)}
              </button>
            ))}
          </div>

          <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-white/80 bg-zinc-100/80 p-1">
            {sortOptions.map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setSortMetric(opt.key)}
                className={`min-h-[28px] rounded-lg px-2.5 text-xs font-medium transition-all whitespace-nowrap ${
                  sortMetric === opt.key
                    ? 'bg-orange-500 text-white shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {t(lang, opt.my, opt.en)}
              </button>
            ))}
          </div>
        </div>

        {/* Mini Summary Strip */}
        {rows.length > 0 && (
          <div className="grid grid-cols-3 gap-2.5 pt-1">
            <div className="rounded-xl border border-white/75 bg-white/55 px-3 py-2">
              <p className="text-[10.5px] font-medium text-zinc-500">
                {t(lang, 'ရောင်းထွက် အရေအတွက်', 'Units Sold')}
              </p>
              <p className="mt-0.5 font-mono text-sm font-bold text-zinc-900 tabular-nums">
                {totalUnitsSold.toLocaleString('en-US')}{' '}
                <span className="text-[10.5px] font-medium text-zinc-500">
                  ({rows.length} {t(lang, 'မျိုး', 'SKUs')})
                </span>
              </p>
            </div>
            <div className="rounded-xl border border-white/75 bg-white/55 px-3 py-2">
              <p className="text-[10.5px] font-medium text-zinc-500">
                {t(lang, 'အသားတင် ရောင်းအား', 'Net Sales')}
              </p>
              <p className="mt-0.5 font-mono text-sm font-bold text-zinc-900 tabular-nums truncate">
                {formatMMKCompact(totalNetRevenue)}{' '}
                <span className="text-[10.5px] font-medium text-zinc-500">Ks</span>
              </p>
            </div>
            <div className="rounded-xl border border-white/75 bg-white/55 px-3 py-2">
              <p className="text-[10.5px] font-medium text-zinc-500">
                {t(lang, 'ခန့်မှန်း အမြတ်', 'Est. Profit')}
              </p>
              <p className="mt-0.5 font-mono text-sm font-bold text-emerald-700 tabular-nums truncate">
                {formatMMKCompact(totalEstimatedProfit)}{' '}
                <span className="text-[10.5px] font-medium text-emerald-600/80">Ks</span>
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Ranking List */}
      {rows.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-100 text-zinc-400">
            <Package className="h-6 w-6" aria-hidden="true" />
          </div>
          <p className="mt-3 text-sm font-semibold text-zinc-800">
            {t(lang, 'ရောင်းအားမှတ်တမ်း မရှိသေးပါ', 'No sales data for this selection')}
          </p>
          <p className="mt-1 max-w-sm text-xs text-zinc-500">
            {t(
              lang,
              'POS မှ အရောင်းဘောင်ချာ ထုတ်လိုက်သည်နှင့် အရောင်းရဆုံး ပစ္စည်းများကို ဤနေရာတွင် အလိုအလျောက် စီပြပေးပါမည်။',
              'Once invoices are completed in POS, your top-selling items will automatically rank here.',
            )}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-zinc-100/90">
          {visibleRows.map((row, idx) => {
            const rank = idx + 1;
            const currentVal =
              sortMetric === 'qty'
                ? row.qtySold
                : sortMetric === 'revenue'
                  ? row.revenue
                  : Math.max(0, row.profit);
            const barPct = Math.max(6, Math.round((currentVal / metricMax) * 100));
            const shareQtyPct =
              totalUnitsSold > 0 ? Math.round((row.qtySold / totalUnitsSold) * 100) : 0;
            const isTop3 = rank <= 3;
            const isLowStock =
              row.currentStock !== null &&
              row.lowStockThreshold !== null &&
              row.currentStock <= row.lowStockThreshold;
            const isOutOfStock = row.currentStock !== null && row.currentStock === 0;

            return (
              <div
                key={row.key}
                className="group flex flex-col gap-3 px-5 py-3.5 transition-colors hover:bg-orange-50/35 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  {/* Rank Badge */}
                  <div
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold tabular-nums ${
                      rank === 1
                        ? 'bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-[0_6px_14px_-6px_rgba(234,88,12,0.55)]'
                        : rank === 2
                          ? 'bg-[#1E2026] text-white'
                          : rank === 3
                            ? 'bg-amber-100 text-amber-800 border border-amber-200/80'
                            : 'bg-zinc-100 text-zinc-600'
                    }`}
                  >
                    {rank === 1 ? (
                      <Award className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      rank
                    )}
                  </div>

                  {/* Product Image */}
                  <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-zinc-200/70 bg-zinc-100/80">
                    <ProductImage
                      imageKey={row.imageKey}
                      category={row.category}
                      alt={row.name}
                    />
                  </div>

                  {/* Title, Specs, Progress Bar */}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenInventory({
                            stockFilter: 'all',
                            search: row.sku !== '—' ? row.sku : row.name,
                          })
                        }
                        className="max-w-[240px] truncate text-left text-xs font-bold text-zinc-900 transition-colors hover:text-orange-600 sm:text-[13px]"
                      >
                        {row.name}
                      </button>
                      <span className="font-mono text-[10.5px] text-zinc-400">
                        {row.sku}
                      </span>
                    </div>

                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-zinc-500">
                      <span className="truncate">
                        {[row.brand, formatSpecs(row.storage, row.ram), row.color]
                          .filter(Boolean)
                          .join(' · ') || CATEGORY_LABELS[lang][row.category]}
                      </span>
                      {row.currentStock !== null && (
                        <span
                          className={`font-medium tabular-nums ${
                            isOutOfStock
                              ? 'text-red-600'
                              : isLowStock
                                ? 'text-orange-600'
                                : 'text-zinc-500'
                          }`}
                        >
                          ·{' '}
                          {isOutOfStock
                            ? t(lang, 'လက်ကျန်ကုန်ပြီ', 'Out of stock')
                            : t(
                                lang,
                                `လက်ကျန် ${row.currentStock}`,
                                `Stock ${row.currentStock}`,
                              )}
                        </span>
                      )}
                    </div>

                    {/* Relative Performance Bar */}
                    <div className="mt-1.5 flex items-center gap-2">
                      <div className="h-1.5 flex-1 max-w-[260px] overflow-hidden rounded-full bg-zinc-200/75">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            isTop3
                              ? 'bg-gradient-to-r from-orange-500 to-amber-400'
                              : 'bg-[#262930]'
                          }`}
                          style={{ width: `${barPct}%` }}
                        />
                      </div>
                      <span className="font-mono text-[10px] text-zinc-400 tabular-nums whitespace-nowrap">
                        {shareQtyPct}% {t(lang, 'ဝေစု', 'share')}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Right Metrics */}
                <div className="flex items-center justify-between gap-4 pl-10 sm:justify-end sm:pl-0 shrink-0">
                  <div className="text-left sm:text-right">
                    <p className="font-mono text-sm font-bold text-zinc-900 tabular-nums whitespace-nowrap">
                      {row.qtySold.toLocaleString('en-US')}{' '}
                      <span className="text-[11px] font-medium text-zinc-500">
                        {t(lang, 'ခု', 'sold')}
                      </span>
                    </p>
                    <p className="mt-0.5 font-mono text-[10.5px] text-zinc-500 tabular-nums whitespace-nowrap">
                      {row.invoiceCount} {t(lang, 'ဘောင်ချာ', 'inv')}
                    </p>
                  </div>

                  <div className="min-w-[110px] text-right">
                    <p className="font-mono text-xs font-bold text-zinc-900 tabular-nums whitespace-nowrap">
                      {formatMMK(row.revenue)}
                    </p>
                    <p className="mt-0.5 inline-flex items-center justify-end gap-0.5 font-mono text-[10.5px] font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                      <TrendingUp className="h-3 w-3" aria-hidden="true" />
                      {formatMMKCompact(row.profit)} Ks
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onOpenInventory({
                        stockFilter: 'all',
                        search: row.sku !== '—' ? row.sku : row.name,
                      })
                    }
                    title={t(lang, 'ကုန်ပစ္စည်းစာရင်းတွင် ကြည့်မည်', 'View in Inventory')}
                    aria-label={t(lang, 'ကုန်ပစ္စည်းစာရင်းတွင် ကြည့်မည်', 'View in Inventory')}
                    className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-transparent text-zinc-400 transition-colors hover:border-orange-200 hover:bg-orange-50 hover:text-orange-600 sm:flex"
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Footer Toggle (Top 5 <-> Top 10) */}
      {rows.length > 5 && (
        <div className="border-t border-zinc-200/60 bg-white/40 px-5 py-2.5 text-center">
          <button
            type="button"
            onClick={() => setShowAll((prev) => !prev)}
            className="inline-flex min-h-[32px] items-center gap-1 text-xs font-semibold text-orange-600 transition-colors hover:text-orange-700"
          >
            {showAll
              ? t(lang, 'ထိပ်ဆုံး ၅ မျိုးသာ ပြမည်', 'Show Top 5 only')
              : t(
                  lang,
                  `ထိပ်ဆုံး ${Math.min(10, rows.length)} မျိုးအထိ အပြည့်ကြည့်မည်`,
                  `View Top ${Math.min(10, rows.length)} Best Sellers`,
                )}
            <ChevronRight
              className={`h-3.5 w-3.5 transition-transform ${showAll ? '-rotate-90' : 'rotate-90'}`}
              aria-hidden="true"
            />
          </button>
        </div>
      )}
    </div>
  );
}
