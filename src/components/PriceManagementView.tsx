import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Download,
  History,
  Plus,
  RotateCcw,
  Save,
  Search,
  Tag,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  downloadFile,
  escapeCsvCell,
  formatDateTime,
  formatMMK,
  formatSpecs,
  getBranchLabel,
  toYangonDateKey,
} from '../lib/format';
import { CATEGORY_LABELS, formatWarranty, t } from '../lib/i18n';
import type {
  Language,
  PriceChangeEntry,
  Product,
  ProductBranchScope,
  ProductCategory,
  ProductImageKey,
  WarrantyMonths,
} from '../types/shop';
import {
  CATALOG_COLOR_OPTIONS,
  CATALOG_RAM_OPTIONS,
  CATALOG_STORAGE_OPTIONS,
  buildSkuSuggestion,
  getCatalogBrands,
  getCatalogModelsGrouped,
  mergeUniqueOptions,
  suggestImageKeyForBrand,
} from '../data/productCatalog';
import { ProductImage } from './ProductImage';

export interface ProductPriceUpdate {
  productId: string;
  costPrice: number;
  sellPrice: number;
}

interface PriceManagementViewProps {
  products: Product[];
  priceHistory: PriceChangeEntry[];
  defaultLowStock: number;
  lang: Language;
  onAddProduct: (product: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onApplyPriceUpdates: (
    updates: ProductPriceUpdate[],
    reason: string,
    syncBySku: boolean,
  ) => void;
}

type CategoryFilter = 'all' | 'phones' | 'accessory';
type BulkTarget = 'sell' | 'cost' | 'both';
type BulkMode = 'percent' | 'fixed';

interface DraftPrices {
  costPrice: string;
  sellPrice: string;
}

function roundToStep(value: number, step: number): number {
  const safe = Math.max(0, value);
  if (step <= 1) return Math.round(safe);
  return Math.round(safe / step) * step;
}

interface NewProductFormState {
  sku: string;
  brand: string;
  name: string;
  category: ProductCategory;
  ram: string;
  storage: string;
  color: string;
  imei: string;
  imei2: string;
  costPrice: string;
  sellPrice: string;
  stock: string;
  lowStockThreshold: string;
  defaultWarrantyMonths: WarrantyMonths;
  imageKey: ProductImageKey;
  branch: ProductBranchScope;
}

function createEmptyProductForm(defaultLowStock: number): NewProductFormState {
  return {
    sku: '',
    brand: 'Apple',
    name: '',
    category: 'phone',
    ram: '8GB',
    storage: '256GB',
    color: '',
    imei: '',
    imei2: '',
    costPrice: '',
    sellPrice: '',
    stock: '1',
    lowStockThreshold: String(defaultLowStock),
    defaultWarrantyMonths: 12,
    imageKey: 'iphone',
    branch: 'both',
  };
}

export function PriceManagementView({
  products,
  priceHistory,
  defaultLowStock,
  lang,
  onAddProduct,
  onApplyPriceUpdates,
}: PriceManagementViewProps) {
  const [tab, setTab] = useState<'update' | 'history'>('update');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newForm, setNewForm] = useState<NewProductFormState>(() =>
    createEmptyProductForm(defaultLowStock),
  );
  const [newFormError, setNewFormError] = useState('');

  const brandOptions = useMemo(() => getCatalogBrands(products), [products]);
  const modelGroups = useMemo(
    () => getCatalogModelsGrouped(products),
    [products],
  );
  const modelNameOptions = useMemo(
    () => modelGroups.flatMap((g) => g.items.map((m) => m.name)),
    [modelGroups],
  );
  const colorOptions = useMemo(
    () => mergeUniqueOptions(products.map((p) => p.color), CATALOG_COLOR_OPTIONS),
    [products],
  );
  const storageOptions = useMemo(
    () => mergeUniqueOptions(products.map((p) => p.storage), CATALOG_STORAGE_OPTIONS),
    [products],
  );

  const handleQuickPickPreset = (encoded: string) => {
    if (!encoded) return;
    const [pickedBrand, pickedName] = encoded.split('|||');
    const matched = modelGroups
      .flatMap((g) => g.items)
      .find((m) => m.brand === pickedBrand && m.name === pickedName);
    if (!matched) return;
    const nextStorage = matched.defaultStorage ?? newForm.storage;
    setNewForm((prev) => ({
      ...prev,
      brand: matched.brand,
      name: matched.name,
      category: matched.category,
      ram: matched.category === 'accessory' ? '' : (matched.defaultRam ?? prev.ram),
      storage: nextStorage,
      imageKey: matched.imageKey || suggestImageKeyForBrand(matched.brand, matched.category),
      sku: !prev.sku.trim() ? buildSkuSuggestion(matched.brand, matched.name, nextStorage) : prev.sku,
    }));
  };

  // Filters for Update Prices tab
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [brandFilter, setBrandFilter] = useState<string>('all');
  const [branchFilter, setBranchFilter] = useState<'all' | ProductBranchScope>('all');

  // Inline drafts keyed by productId
  const [drafts, setDrafts] = useState<Record<string, DraftPrices>>({});
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [reason, setReason] = useState('');
  const [syncBySku, setSyncBySku] = useState(true);

  // Bulk adjustment controls
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkTarget, setBulkTarget] = useState<BulkTarget>('sell');
  const [bulkMode, setBulkMode] = useState<BulkMode>('percent');
  const [bulkDirection, setBulkDirection] = useState<'increase' | 'decrease'>('increase');
  const [bulkValue, setBulkValue] = useState('');
  const [bulkRoundStep, setBulkRoundStep] = useState<number>(1000);

  // History filter
  const [historySearch, setHistorySearch] = useState('');

  const brands = useMemo(() => {
    const set = new Set<string>();
    for (const p of products) {
      if (p.brand.trim()) set.add(p.brand.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (branchFilter !== 'all' && (p.branch ?? 'both') !== branchFilter) return false;
      if (categoryFilter === 'phones' && p.category === 'accessory') return false;
      if (categoryFilter === 'accessory' && p.category !== 'accessory') return false;
      if (brandFilter !== 'all' && p.brand.trim() !== brandFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.color.toLowerCase().includes(q) ||
        (p.imei ?? '').toLowerCase().includes(q)
      );
    });
  }, [products, branchFilter, categoryFilter, brandFilter, search]);

  const getEffectivePrices = (p: Product): { cost: number; sell: number; dirty: boolean } => {
    const draft = drafts[p.id];
    if (!draft) return { cost: p.costPrice, sell: p.sellPrice, dirty: false };
    const parsedCost = Number.parseInt(draft.costPrice, 10);
    const parsedSell = Number.parseInt(draft.sellPrice, 10);
    const cost = Number.isFinite(parsedCost) ? Math.max(0, parsedCost) : p.costPrice;
    const sell = Number.isFinite(parsedSell) ? Math.max(0, parsedSell) : p.sellPrice;
    const dirty = cost !== p.costPrice || sell !== p.sellPrice;
    return { cost, sell, dirty };
  };

  const dirtyUpdates = useMemo(() => {
    const list: Array<{ product: Product; costPrice: number; sellPrice: number }> = [];
    for (const p of products) {
      const eff = getEffectivePrices(p);
      if (eff.dirty) {
        list.push({ product: p, costPrice: eff.cost, sellPrice: eff.sell });
      }
    }
    return list;
  }, [products, drafts]);

  const avgMarginPct = useMemo(() => {
    let totalSell = 0;
    let totalCost = 0;
    for (const p of filteredProducts) {
      const eff = getEffectivePrices(p);
      totalSell += eff.sell;
      totalCost += eff.cost;
    }
    if (totalSell <= 0) return '0.0';
    return (((totalSell - totalCost) / totalSell) * 100).toFixed(1);
  }, [filteredProducts, drafts]);

  const updateDraftField = (p: Product, field: 'costPrice' | 'sellPrice', value: string) => {
    setDrafts((prev) => {
      const current = prev[p.id] ?? {
        costPrice: String(p.costPrice),
        sellPrice: String(p.sellPrice),
      };
      const next = { ...current, [field]: value };
      const parsedCost = Number.parseInt(next.costPrice, 10);
      const parsedSell = Number.parseInt(next.sellPrice, 10);
      const matchesOriginal =
        Number.isFinite(parsedCost) &&
        Number.isFinite(parsedSell) &&
        parsedCost === p.costPrice &&
        parsedSell === p.sellPrice;
      if (matchesOriginal) {
        const clone = { ...prev };
        delete clone[p.id];
        return clone;
      }
      return { ...prev, [p.id]: next };
    });
  };

  const resetRowDraft = (productId: string) => {
    setDrafts((prev) => {
      if (!(productId in prev)) return prev;
      const clone = { ...prev };
      delete clone[productId];
      return clone;
    });
  };

  const saveSingleRow = (p: Product) => {
    const eff = getEffectivePrices(p);
    if (!eff.dirty) return;
    onApplyPriceUpdates(
      [{ productId: p.id, costPrice: eff.cost, sellPrice: eff.sell }],
      reason.trim(),
      syncBySku,
    );
    resetRowDraft(p.id);
  };

  const handleSaveAll = () => {
    if (dirtyUpdates.length === 0) return;
    onApplyPriceUpdates(
      dirtyUpdates.map((d) => ({
        productId: d.product.id,
        costPrice: d.costPrice,
        sellPrice: d.sellPrice,
      })),
      reason.trim(),
      syncBySku,
    );
    setDrafts({});
    setSelectedIds(new Set());
    setReason('');
  };

  const handleDiscardAll = () => {
    setDrafts({});
  };

  const toggleSelectAllFiltered = () => {
    const allSelected =
      filteredProducts.length > 0 && filteredProducts.every((p) => selectedIds.has(p.id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        for (const p of filteredProducts) next.delete(p.id);
      } else {
        for (const p of filteredProducts) next.add(p.id);
      }
      return next;
    });
  };

  const toggleSelectOne = (productId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(productId)) next.delete(productId);
      else next.add(productId);
      return next;
    });
  };

  const handlePreviewBulk = () => {
    const num = Number.parseFloat(bulkValue);
    if (!Number.isFinite(num) || num <= 0) return;
    const sign = bulkDirection === 'increase' ? 1 : -1;
    const targets =
      selectedIds.size > 0
        ? products.filter((p) => selectedIds.has(p.id))
        : filteredProducts;
    if (targets.length === 0) return;

    setDrafts((prev) => {
      const next = { ...prev };
      for (const p of targets) {
        const eff = (() => {
          const d = prev[p.id];
          if (!d) return { cost: p.costPrice, sell: p.sellPrice };
          const c = Number.parseInt(d.costPrice, 10);
          const s = Number.parseInt(d.sellPrice, 10);
          return {
            cost: Number.isFinite(c) ? Math.max(0, c) : p.costPrice,
            sell: Number.isFinite(s) ? Math.max(0, s) : p.sellPrice,
          };
        })();

        const applyDelta = (base: number) => {
          const raw =
            bulkMode === 'percent' ? base * (1 + (sign * num) / 100) : base + sign * num;
          return roundToStep(raw, bulkRoundStep);
        };

        const newCost =
          bulkTarget === 'cost' || bulkTarget === 'both' ? applyDelta(eff.cost) : eff.cost;
        const newSell =
          bulkTarget === 'sell' || bulkTarget === 'both' ? applyDelta(eff.sell) : eff.sell;

        if (newCost === p.costPrice && newSell === p.sellPrice) {
          delete next[p.id];
        } else {
          next[p.id] = { costPrice: String(newCost), sellPrice: String(newSell) };
        }
      }
      return next;
    });
  };

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return priceHistory.filter((entry) => {
      if (!q) return true;
      return (
        entry.productName.toLowerCase().includes(q) ||
        entry.sku.toLowerCase().includes(q) ||
        (entry.reason ?? '').toLowerCase().includes(q) ||
        (entry.changedByName ?? '').toLowerCase().includes(q)
      );
    });
  }, [priceHistory, historySearch]);

  const handleExportHistoryCsv = () => {
    const headers = [
      'Date & Time (MMT)',
      'SKU',
      'Product',
      'Branch',
      'Old Cost (MMK)',
      'New Cost (MMK)',
      'Old Sell (MMK)',
      'New Sell (MMK)',
      'Sell Diff (MMK)',
      'Reason',
      'Changed By',
    ];
    const rows = filteredHistory.map((h) => [
      formatDateTime(h.changedAt),
      h.sku,
      h.productName,
      !h.branch || h.branch === 'both' ? 'Both Shops' : getBranchLabel(h.branch, 'en'),
      h.oldCostPrice,
      h.newCostPrice,
      h.oldSellPrice,
      h.newSellPrice,
      h.newSellPrice - h.oldSellPrice,
      h.reason ?? '',
      h.changedByName ?? '',
    ]);
    const csv = `\uFEFF${[headers, ...rows].map((r) => r.map(escapeCsvCell).join(',')).join('\r\n')}`;
    const stamp = toYangonDateKey(new Date().toISOString());
    downloadFile(csv, `winn-mobile-price-history-${stamp}.csv`, 'text/csv;charset=utf-8;');
  };

  const openAddProduct = () => {
    setNewForm(createEmptyProductForm(defaultLowStock));
    setNewFormError('');
    setAddModalOpen(true);
  };

  const handleSaveNewProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const sku = newForm.sku.trim();
    const brand = newForm.brand.trim();
    const name = newForm.name.trim();
    const costPrice = Number.parseInt(newForm.costPrice, 10);
    const sellPrice = Number.parseInt(newForm.sellPrice, 10);
    const stock = Math.max(0, Number.parseInt(newForm.stock, 10) || 0);
    const lowStockThreshold = Math.max(0, Number.parseInt(newForm.lowStockThreshold, 10) || 0);

    if (!sku || !brand || !name) {
      setNewFormError(
        t(lang, 'SKU, Brand နှင့် အမည်ကို မဖြစ်မနေဖြည့်ပါ။', 'SKU, brand, and product name are required.'),
      );
      return;
    }
    if (!Number.isFinite(costPrice) || costPrice < 0 || !Number.isFinite(sellPrice) || sellPrice <= 0) {
      setNewFormError(
        t(lang, 'မှန်ကန်သော ဝယ်ဈေးနှင့် ရောင်းဈေး ထည့်ပါ။', 'Enter valid cost and selling prices.'),
      );
      return;
    }

    onAddProduct({
      sku,
      brand,
      name,
      category: newForm.category,
      ram: newForm.category === 'accessory' ? '' : newForm.ram.trim(),
      storage: newForm.storage.trim(),
      color: newForm.color.trim(),
      imei: newForm.category === 'accessory' ? '' : newForm.imei.trim(),
      imei2: newForm.category === 'accessory' ? '' : newForm.imei2.trim(),
      costPrice,
      sellPrice,
      stock,
      lowStockThreshold,
      defaultWarrantyMonths: newForm.defaultWarrantyMonths,
      imageKey: newForm.imageKey,
      branch: newForm.branch,
    });
    setAddModalOpen(false);
  };

  const newMarginPreview =
    (Number.parseInt(newForm.sellPrice || '0', 10) || 0) -
    (Number.parseInt(newForm.costPrice || '0', 10) || 0);

  const allFilteredSelected =
    filteredProducts.length > 0 && filteredProducts.every((p) => selectedIds.has(p.id));
  const bulkTargetCount = selectedIds.size > 0 ? selectedIds.size : filteredProducts.length;

  return (
    <div className="space-y-5">
      {/* Header tabs & KPI summary */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200/80">
        <div className="flex items-center gap-1" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'update'}
            onClick={() => setTab('update')}
            className={`relative inline-flex min-h-[42px] items-center gap-2 px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
              tab === 'update' ? 'text-orange-600' : 'text-zinc-500 hover:text-zinc-800'
            }`}
          >
            <Tag className="h-4 w-4" aria-hidden="true" />
            <span>{t(lang, 'ဈေးနှုန်းပြင်ဆင်မည်', 'Update Prices')}</span>
            <span className="font-mono text-xs text-zinc-400 tabular-nums">{products.length}</span>
            {tab === 'update' && (
              <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-t bg-orange-500" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'history'}
            onClick={() => setTab('history')}
            className={`relative inline-flex min-h-[42px] items-center gap-2 px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
              tab === 'history' ? 'text-orange-600' : 'text-zinc-500 hover:text-zinc-800'
            }`}
          >
            <History className="h-4 w-4" aria-hidden="true" />
            <span>{t(lang, 'ပြောင်းလဲမှုမှတ်တမ်း', 'Price History')}</span>
            <span className="font-mono text-xs text-zinc-400 tabular-nums">{priceHistory.length}</span>
            {tab === 'history' && (
              <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-t bg-orange-500" aria-hidden="true" />
            )}
          </button>
        </div>

        {tab === 'update' ? (
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openAddProduct}
              className="btn-orange inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              {t(lang, 'ပစ္စည်းအသစ်ထည့်မည်', 'Add Product')}
            </button>
            <button
              type="button"
              onClick={() => setBulkOpen((v) => !v)}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap ${
                bulkOpen
                  ? 'border-orange-300 bg-orange-50 text-orange-700'
                  : 'border-white/80 bg-white/62 text-zinc-700 hover:border-orange-300/75 hover:bg-orange-50/75 hover:text-orange-700'
              }`}
            >
              <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
              {t(lang, 'အစုလိုက် ဈေးချိန်မည်', 'Bulk Adjust')}
            </button>
            {dirtyUpdates.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={handleDiscardAll}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  {t(lang, 'မသိမ်းတော့ပါ', 'Discard')}
                </button>
                <button
                  type="button"
                  onClick={handleSaveAll}
                  className="btn-orange inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap"
                >
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  {t(
                    lang,
                    `သိမ်းမည် (${dirtyUpdates.length})`,
                    `Save All (${dirtyUpdates.length})`,
                  )}
                </button>
              </>
            )}
          </div>
        ) : (
          <div className="mb-2">
            <button
              type="button"
              onClick={handleExportHistoryCsv}
              disabled={filteredHistory.length === 0}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/80 bg-white/62 px-3.5 py-2 text-xs font-semibold text-zinc-700 hover:border-orange-300/75 hover:bg-orange-50/75 hover:text-orange-700 disabled:opacity-45 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {t(lang, 'CSV ထုတ်မည်', 'Export CSV')}
            </button>
          </div>
        )}
      </div>

      {tab === 'update' ? (
        <>
          {/* Bulk Adjustment Drawer */}
          {bulkOpen && (
            <div className="glass-card rounded-2xl border border-orange-200/70 bg-orange-50/45 p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
                <div>
                  <h3 className="font-semibold text-slate-900">
                    {t(lang, 'အစုလိုက် ဈေးနှုန်း ပြောင်းလဲခြင်း', 'Bulk Price Adjustment')}
                  </h3>
                  <p className="mt-0.5 text-[11px] text-slate-600">
                    {selectedIds.size > 0
                      ? t(
                          lang,
                          `ရွေးချယ်ထားသော ပစ္စည်း ${selectedIds.size} မျိုးကို ဦးစွာ အစမ်းပြောင်းလဲပေးပါမည်။`,
                          `Applies preview to ${selectedIds.size} selected product(s). Review before saving.`,
                        )
                      : t(
                          lang,
                          `လက်ရှိစစ်ထုတ်ထားသော ပစ္စည်း ${filteredProducts.length} မျိုးလုံးကို အစမ်းပြောင်းလဲပေးပါမည်။`,
                          `Applies preview to all ${filteredProducts.length} filtered product(s). Review before saving.`,
                        )}
                  </p>
                </div>
                <span className="rounded-lg bg-white/85 px-2.5 py-1 font-mono text-[11px] font-semibold text-orange-700 tabular-nums">
                  {bulkTargetCount} {t(lang, 'မျိုး', 'SKUs')}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
                <label className="flex flex-col gap-1">
                  <span className="text-[10.5px] font-medium text-slate-600">
                    {t(lang, 'ပြောင်းမည့်ဈေး', 'Apply To')}
                  </span>
                  <select
                    value={bulkTarget}
                    onChange={(e) => setBulkTarget(e.target.value as BulkTarget)}
                    className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2.5 focus:border-orange-500 focus:outline-none"
                  >
                    <option value="sell">{t(lang, 'ရောင်းဈေးသာ', 'Sell Price')}</option>
                    <option value="cost">{t(lang, 'ဝယ်ဈေးသာ', 'Cost Price')}</option>
                    <option value="both">{t(lang, 'ဝယ် + ရောင်း နှစ်ခုလုံး', 'Both Cost & Sell')}</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-[10.5px] font-medium text-slate-600">
                    {t(lang, 'တိုး / လျှော့', 'Direction')}
                  </span>
                  <select
                    value={bulkDirection}
                    onChange={(e) => setBulkDirection(e.target.value as 'increase' | 'decrease')}
                    className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2.5 focus:border-orange-500 focus:outline-none"
                  >
                    <option value="increase">{t(lang, 'တိုးမည် (+)', 'Increase (+)')}</option>
                    <option value="decrease">{t(lang, 'လျှော့မည် (-)', 'Decrease (-)')}</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-[10.5px] font-medium text-slate-600">
                    {t(lang, 'ပုံစံ', 'Method')}
                  </span>
                  <select
                    value={bulkMode}
                    onChange={(e) => setBulkMode(e.target.value as BulkMode)}
                    className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2.5 focus:border-orange-500 focus:outline-none"
                  >
                    <option value="percent">{t(lang, 'ရာခိုင်နှုန်း (%)', 'Percent (%)')}</option>
                    <option value="fixed">{t(lang, 'ပမာဏ (Ks)', 'Fixed Amount (Ks)')}</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-[10.5px] font-medium text-slate-600">
                    {bulkMode === 'percent' ? t(lang, 'ရာခိုင်နှုန်း', 'Percent') : t(lang, 'ပမာဏ (Ks)', 'Amount (Ks)')}
                  </span>
                  <input
                    type="number"
                    min={0}
                    step={bulkMode === 'percent' ? '0.5' : '1000'}
                    value={bulkValue}
                    onChange={(e) => setBulkValue(e.target.value)}
                    placeholder={bulkMode === 'percent' ? '5' : '20000'}
                    className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2.5 font-mono tabular-nums focus:border-orange-500 focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-[10.5px] font-medium text-slate-600">
                    {t(lang, 'အနီးစပ်ဆုံး ညှိမည်', 'Round To')}
                  </span>
                  <select
                    value={bulkRoundStep}
                    onChange={(e) => setBulkRoundStep(Number(e.target.value))}
                    className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2.5 font-mono focus:border-orange-500 focus:outline-none"
                  >
                    <option value={1}>{t(lang, 'မညှိပါ', 'Exact')}</option>
                    <option value={500}>500 Ks</option>
                    <option value={1000}>1,000 Ks</option>
                    <option value={5000}>5,000 Ks</option>
                    <option value={10000}>10,000 Ks</option>
                  </select>
                </label>

                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={handlePreviewBulk}
                    disabled={!bulkValue || Number.parseFloat(bulkValue) <= 0 || bulkTargetCount === 0}
                    className="btn-orange min-h-[36px] w-full rounded-lg px-3 text-xs font-semibold disabled:opacity-45 whitespace-nowrap"
                  >
                    {t(lang, 'အစမ်းထည့်မည်', 'Preview Changes')}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Filter & Reason Toolbar */}
          <div className="glass-card flex flex-col gap-3 rounded-2xl p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-1 flex-wrap items-center gap-2.5">
              <div className="relative min-w-[210px] flex-1 max-w-xs">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t(lang, 'ပစ္စည်း၊ Brand၊ SKU ရှာမည်...', 'Search model, brand, SKU...')}
                  className="min-h-[38px] w-full rounded-xl border border-white/80 bg-white/58 pr-3 pl-9 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-orange-400/80 focus:bg-white/90 focus:outline-none"
                />
              </div>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as CategoryFilter)}
                className="min-h-[38px] rounded-xl border border-white/80 bg-white/62 px-3 text-xs font-medium text-zinc-700 focus:border-orange-400/80 focus:outline-none"
              >
                <option value="all">{t(lang, 'အမျိုးအစားအားလုံး', 'All Categories')}</option>
                <option value="phones">{t(lang, 'ဖုန်း / Tablet', 'Phones / Tablets')}</option>
                <option value="accessory">Accessories</option>
              </select>

              <select
                value={brandFilter}
                onChange={(e) => setBrandFilter(e.target.value)}
                className="min-h-[38px] rounded-xl border border-white/80 bg-white/62 px-3 text-xs font-medium text-zinc-700 focus:border-orange-400/80 focus:outline-none"
              >
                <option value="all">{t(lang, 'Brand အားလုံး', 'All Brands')}</option>
                {brands.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>

              <select
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value as 'all' | ProductBranchScope)}
                className="min-h-[38px] rounded-xl border border-white/80 bg-white/62 px-3 text-xs font-medium text-zinc-700 focus:border-orange-400/80 focus:outline-none"
              >
                <option value="all">{t(lang, 'ဆိုင်ခွဲအားလုံး', 'All Branches')}</option>
                <option value="both">{t(lang, 'နှစ်ဆိုင်လုံး', 'Both Shops')}</option>
                <option value="branch1">{getBranchLabel('branch1', lang)}</option>
                <option value="branch2">{getBranchLabel('branch2', lang)}</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-500 tabular-nums">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-orange-200/80 bg-orange-50/55 px-2.5 py-1.5 text-[11px] font-medium text-orange-900 select-none">
                <input
                  type="checkbox"
                  checked={syncBySku}
                  onChange={(e) => setSyncBySku(e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-orange-500"
                />
                <span>
                  {t(
                    lang,
                    'SKU တူ ဆိုင်ခွဲအားလုံး update လုပ်မည်',
                    'Sync same SKU across all shops',
                  )}
                </span>
              </label>
              <span>
                {filteredProducts.length} {t(lang, 'မျိုး', 'SKUs')} ·{' '}
                {t(lang, 'ပျမ်းမျှအမြတ်', 'Avg Margin')}{' '}
                <strong className="font-mono text-emerald-700">{avgMarginPct}%</strong>
              </span>
              {dirtyUpdates.length > 0 && (
                <span className="font-semibold text-orange-600">
                  {dirtyUpdates.length} {t(lang, 'ခု ပြင်ထားဆဲ', 'unsaved')}
                </span>
              )}
            </div>
          </div>

          {/* Reason bar shown when edits exist */}
          {dirtyUpdates.length > 0 && (
            <div className="glass-card flex flex-col gap-2.5 rounded-2xl border border-orange-200 bg-orange-50/60 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-1 items-center gap-2.5">
                <span className="text-xs font-semibold text-orange-800 whitespace-nowrap">
                  {t(lang, 'ပြောင်းလဲရသည့် အကြောင်းရင်း', 'Change Note')}:
                </span>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={t(
                    lang,
                    'ဥပမာ ဒေါ်လာဈေးပြောင်း / ပရိုမိုးရှင်း / အဝင်ဈေးသစ်',
                    'e.g. Dollar rate update, promo discount, new stock cost...',
                  )}
                  className="min-h-[36px] w-full max-w-md rounded-lg border border-orange-200 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-orange-500 focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDiscardAll}
                  className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {t(lang, 'ဖျက်သိမ်း', 'Discard')}
                </button>
                <button
                  type="button"
                  onClick={handleSaveAll}
                  className="btn-orange inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-4 text-xs font-semibold whitespace-nowrap"
                >
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  {t(lang, `${dirtyUpdates.length} ခုလုံး သိမ်းမည်`, `Save ${dirtyUpdates.length} Change(s)`)}
                </button>
              </div>
            </div>
          )}

          {/* Price Editor Table */}
          <div className="glass-card overflow-hidden rounded-2xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-zinc-200/45 bg-white/40 text-[10.5px] font-semibold tracking-wider text-zinc-500 uppercase">
                    <th className="w-10 px-4 py-3 text-center">
                      <input
                        type="checkbox"
                        checked={allFilteredSelected}
                        onChange={toggleSelectAllFiltered}
                        aria-label={t(lang, 'အားလုံးရွေးမည်', 'Select all')}
                        className="h-4 w-4 rounded border-zinc-300 accent-orange-500"
                      />
                    </th>
                    <th className="px-3 py-3">{t(lang, 'ပစ္စည်း / SKU', 'Product / SKU')}</th>
                    <th className="px-3 py-3">{t(lang, 'ဆိုင်ခွဲ', 'Branch')}</th>
                    <th className="px-3 py-3 text-right">{t(lang, 'ဝယ်ဈေး (Ks)', 'Cost Price (Ks)')}</th>
                    <th className="px-3 py-3 text-right">{t(lang, 'ရောင်းဈေး (Ks)', 'Sell Price (Ks)')}</th>
                    <th className="px-3 py-3 text-right">{t(lang, 'အမြတ် (Margin)', 'Margin')}</th>
                    <th className="px-4 py-3 text-right">{t(lang, 'လုပ်ဆောင်ချက်', 'Action')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200/45">
                  {filteredProducts.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-5 py-12 text-center text-slate-500">
                        {t(lang, 'ကိုက်ညီသော ကုန်ပစ္စည်း မတွေ့ပါ။', 'No products match the current filter.')}
                      </td>
                    </tr>
                  ) : (
                    filteredProducts.map((p) => {
                      const draft = drafts[p.id];
                      const costStr = draft ? draft.costPrice : String(p.costPrice);
                      const sellStr = draft ? draft.sellPrice : String(p.sellPrice);
                      const eff = getEffectivePrices(p);
                      const margin = eff.sell - eff.cost;
                      const sellDiff = eff.sell - p.sellPrice;
                      const costDiff = eff.cost - p.costPrice;
                      return (
                        <tr
                          key={p.id}
                          className={`transition-colors ${
                            eff.dirty ? 'bg-orange-50/65' : 'hover:bg-white/55'
                          }`}
                        >
                          <td className="px-4 py-3 text-center">
                            <input
                              type="checkbox"
                              checked={selectedIds.has(p.id)}
                              onChange={() => toggleSelectOne(p.id)}
                              aria-label={`Select ${p.name}`}
                              className="h-4 w-4 rounded border-zinc-300 accent-orange-500"
                            />
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex items-center gap-3">
                              <div className="h-9 w-9 shrink-0 overflow-hidden rounded-lg border border-white/75 bg-white/70">
                                <ProductImage
                                  imageKey={p.imageKey}
                                  category={p.category}
                                  alt={p.name}
                                />
                              </div>
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-slate-900">{p.name}</p>
                                <p className="mt-0.5 truncate text-[10.5px] text-slate-500">
                                  {[
                                    p.sku,
                                    CATEGORY_LABELS[lang][p.category],
                                    formatSpecs(p.storage, p.ram),
                                    p.color,
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-3 text-[11px] text-slate-600 whitespace-nowrap">
                            {!p.branch || p.branch === 'both'
                              ? t(lang, 'နှစ်ဆိုင်လုံး', 'Both Shops')
                              : getBranchLabel(p.branch, lang)}
                          </td>
                          <td className="px-3 py-3 text-right">
                            <div className="flex flex-col items-end gap-0.5">
                              <input
                                type="number"
                                min={0}
                                value={costStr}
                                onChange={(e) => updateDraftField(p, 'costPrice', e.target.value)}
                                className={`min-h-[34px] w-32 rounded-lg border px-2.5 text-right font-mono text-xs tabular-nums focus:outline-none ${
                                  costDiff !== 0
                                    ? 'border-orange-400 bg-white text-slate-900 font-semibold'
                                    : 'border-slate-200 bg-white/80 text-slate-700 focus:border-orange-400'
                                }`}
                              />
                              {costDiff !== 0 && (
                                <span
                                  className={`font-mono text-[10px] font-medium tabular-nums ${
                                    costDiff > 0 ? 'text-red-600' : 'text-emerald-700'
                                  }`}
                                >
                                  {costDiff > 0 ? '+' : ''}
                                  {costDiff.toLocaleString('en-US')}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-3 text-right">
                            <div className="flex flex-col items-end gap-0.5">
                              <input
                                type="number"
                                min={0}
                                value={sellStr}
                                onChange={(e) => updateDraftField(p, 'sellPrice', e.target.value)}
                                className={`min-h-[34px] w-32 rounded-lg border px-2.5 text-right font-mono text-xs font-semibold tabular-nums focus:outline-none ${
                                  sellDiff !== 0
                                    ? 'border-orange-400 bg-white text-orange-700'
                                    : 'border-slate-200 bg-white/80 text-slate-900 focus:border-orange-400'
                                }`}
                              />
                              {sellDiff !== 0 && (
                                <span
                                  className={`inline-flex items-center gap-0.5 font-mono text-[10px] font-semibold tabular-nums ${
                                    sellDiff > 0 ? 'text-emerald-700' : 'text-red-600'
                                  }`}
                                >
                                  {sellDiff > 0 ? (
                                    <TrendingUp className="h-3 w-3" aria-hidden="true" />
                                  ) : (
                                    <TrendingDown className="h-3 w-3" aria-hidden="true" />
                                  )}
                                  {sellDiff > 0 ? '+' : ''}
                                  {sellDiff.toLocaleString('en-US')}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                            <span
                              className={`font-semibold ${
                                margin >= 0 ? 'text-emerald-700' : 'text-red-700'
                              }`}
                            >
                              {margin >= 0 ? '+' : ''}
                              {formatMMK(margin)}
                            </span>
                            {eff.sell > 0 && (
                              <div className="text-[10px] text-slate-400">
                                {((margin / eff.sell) * 100).toFixed(1)}%
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            {eff.dirty ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => saveSingleRow(p)}
                                  title={t(lang, 'သိမ်းမည်', 'Save this product')}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-orange-500 text-white hover:bg-orange-600"
                                >
                                  <Check className="h-4 w-4" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => resetRowDraft(p.id)}
                                  title={t(lang, 'ပြန်လျှော့မည်', 'Revert')}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-50"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-300">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        /* Price History Audit Tab */
        <div className="space-y-4">
          <div className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
            <div className="relative min-w-[220px] flex-1 max-w-sm">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder={t(
                  lang,
                  'ပစ္စည်းအမည်၊ SKU၊ အကြောင်းရင်း ရှာမည်...',
                  'Search product, SKU, reason...',
                )}
                className="min-h-[38px] w-full rounded-xl border border-white/80 bg-white/58 pr-3 pl-9 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-orange-400/80 focus:bg-white/90 focus:outline-none"
              />
            </div>
            <span className="text-xs text-zinc-500 tabular-nums">
              {filteredHistory.length} {t(lang, 'မှတ်တမ်း', 'entries')}
            </span>
          </div>

          <div className="glass-card overflow-hidden rounded-2xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-zinc-200/45 bg-white/40 text-[10.5px] font-semibold tracking-wider text-zinc-500 uppercase">
                    <th className="px-5 py-3">{t(lang, 'ရက်စွဲ / အချိန်', 'Date / Time')}</th>
                    <th className="px-3 py-3">{t(lang, 'ပစ္စည်း / SKU', 'Product / SKU')}</th>
                    <th className="px-3 py-3 text-right">{t(lang, 'ဝယ်ဈေး အပြောင်းအလဲ', 'Cost Change')}</th>
                    <th className="px-3 py-3 text-right">{t(lang, 'ရောင်းဈေး အပြောင်းအလဲ', 'Sell Change')}</th>
                    <th className="px-3 py-3">{t(lang, 'အကြောင်းရင်း', 'Note / Reason')}</th>
                    <th className="px-5 py-3">{t(lang, 'ပြောင်းလဲသူ', 'By')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200/45">
                  {filteredHistory.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-12 text-center text-slate-500">
                        {t(
                          lang,
                          'ဈေးနှုန်းပြောင်းလဲမှု မှတ်တမ်း မရှိသေးပါ။',
                          'No price changes recorded yet.',
                        )}
                      </td>
                    </tr>
                  ) : (
                    filteredHistory.map((h) => {
                      const sellDiff = h.newSellPrice - h.oldSellPrice;
                      const costChanged = h.newCostPrice !== h.oldCostPrice;
                      const sellChanged = h.newSellPrice !== h.oldSellPrice;
                      return (
                        <tr key={h.id} className="hover:bg-white/55">
                          <td className="px-5 py-3 font-mono text-[11px] text-slate-600 whitespace-nowrap tabular-nums">
                            {formatDateTime(h.changedAt)}
                          </td>
                          <td className="px-3 py-3">
                            <p className="font-semibold text-slate-900">{h.productName}</p>
                            <p className="font-mono text-[10.5px] text-slate-500">
                              {h.sku}
                              {' · '}
                              {!h.branch || h.branch === 'both'
                                ? t(lang, 'နှစ်ဆိုင်လုံး', 'Both Shops')
                                : getBranchLabel(h.branch, lang)}
                            </p>
                          </td>
                          <td className="px-3 py-3 text-right font-mono text-[11px] tabular-nums whitespace-nowrap">
                            {costChanged ? (
                              <span className="inline-flex items-center gap-1 text-slate-700">
                                <span className="text-slate-400 line-through">
                                  {h.oldCostPrice.toLocaleString('en-US')}
                                </span>
                                <ArrowRight className="h-3 w-3 text-slate-400" aria-hidden="true" />
                                <strong className="text-slate-900">
                                  {formatMMK(h.newCostPrice)}
                                </strong>
                              </span>
                            ) : (
                              <span className="text-slate-400">{formatMMK(h.newCostPrice)}</span>
                            )}
                          </td>
                          <td className="px-3 py-3 text-right font-mono text-[11px] tabular-nums whitespace-nowrap">
                            {sellChanged ? (
                              <div className="flex flex-col items-end">
                                <span className="inline-flex items-center gap-1">
                                  <span className="text-slate-400 line-through">
                                    {h.oldSellPrice.toLocaleString('en-US')}
                                  </span>
                                  <ArrowRight className="h-3 w-3 text-slate-400" aria-hidden="true" />
                                  <strong className="text-slate-900">
                                    {formatMMK(h.newSellPrice)}
                                  </strong>
                                </span>
                                <span
                                  className={`text-[10px] font-semibold ${
                                    sellDiff > 0 ? 'text-emerald-700' : 'text-red-600'
                                  }`}
                                >
                                  {sellDiff > 0 ? '+' : ''}
                                  {sellDiff.toLocaleString('en-US')} Ks
                                </span>
                              </div>
                            ) : (
                              <span className="text-slate-400">{formatMMK(h.newSellPrice)}</span>
                            )}
                          </td>
                          <td className="px-3 py-3 text-slate-600">
                            {h.reason?.trim() || <span className="text-slate-300">—</span>}
                          </td>
                          <td className="px-5 py-3 text-slate-600 whitespace-nowrap">
                            {h.changedByName || 'Owner'}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Add New Product Modal */}
      {addModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/30 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveNewProduct}
            className="glass-modal w-full max-w-lg overflow-hidden rounded-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/70 bg-white/40 px-5 py-3.5">
              <h3 className="text-sm font-semibold text-slate-900">
                {t(lang, 'ကုန်ပစ္စည်းအသစ် ထည့်မည်', 'Add New Product')}
              </h3>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                aria-label="Close"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="max-h-[75vh] space-y-3.5 overflow-y-auto p-5 text-xs">
              <label className="flex flex-col gap-1.5 rounded-xl border border-orange-200/80 bg-orange-50/60 p-3">
                <span className="font-semibold text-orange-800">
                  {t(lang, 'ကုန်ပစ္စည်းအမည် အမြန်ရွေးရန် (Quick Select)', 'Quick Select Product Name')}
                </span>
                <select
                  value=""
                  onChange={(e) => handleQuickPickPreset(e.target.value)}
                  className="min-h-[38px] w-full rounded-lg border border-orange-200 bg-white px-2.5 text-xs text-slate-900 focus:border-orange-500 focus:outline-none"
                >
                  <option value="">
                    {t(
                      lang,
                      '-- အမည်ရွေးလိုက်ရုံဖြင့် Brand/Model အလိုအလျောက်ဖြည့်မည် --',
                      '-- Pick a model to auto-fill Brand & Name --',
                    )}
                  </option>
                  {modelGroups.map((group) => (
                    <optgroup key={group.brand} label={group.brand}>
                      {group.items.map((item) => (
                        <option
                          key={`${item.brand}-${item.name}`}
                          value={`${item.brand}|||${item.name}`}
                        >
                          {item.name}
                          {item.defaultStorage ? ` (${item.defaultStorage})` : ''}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1.5">
                  <span className="font-medium text-slate-700">SKU *</span>
                  <input
                    type="text"
                    value={newForm.sku}
                    onChange={(e) => setNewForm({ ...newForm, sku: e.target.value })}
                    placeholder="AP-16PM-256"
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono focus:border-orange-500 focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-medium text-slate-700">Brand *</span>
                  <input
                    type="text"
                    list="pm-brand-options"
                    value={newForm.brand}
                    onChange={(e) => {
                      const nextBrand = e.target.value;
                      setNewForm((prev) => ({
                        ...prev,
                        brand: nextBrand,
                        imageKey: nextBrand.trim()
                          ? suggestImageKeyForBrand(nextBrand, prev.category)
                          : prev.imageKey,
                      }));
                    }}
                    placeholder="Apple, Samsung, Xiaomi..."
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 focus:border-orange-500 focus:outline-none"
                  />
                  <datalist id="pm-brand-options">
                    {brandOptions.map((b) => (
                      <option key={b} value={b} />
                    ))}
                  </datalist>
                </label>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="font-medium text-slate-700">
                  {t(lang, 'မော်ဒယ် / ပစ္စည်းအမည် *', 'Model / Product Name *')}
                </span>
                <input
                  type="text"
                  list="pm-model-options"
                  value={newForm.name}
                  onChange={(e) => setNewForm({ ...newForm, name: e.target.value })}
                  placeholder={t(lang, 'ရွေးပါ (သို့) ကိုယ်တိုင်ရိုက်ပါ...', 'Select or type model name...')}
                  className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 focus:border-orange-500 focus:outline-none"
                />
                <datalist id="pm-model-options">
                  {modelNameOptions.map((n) => (
                    <option key={n} value={n} />
                  ))}
                </datalist>
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1.5">
                  <span className="font-medium text-slate-700">
                    {t(lang, 'အမျိုးအစား', 'Category')}
                  </span>
                  <select
                    value={newForm.category}
                    onChange={(e) => {
                      const cat = e.target.value as ProductCategory;
                      setNewForm({
                        ...newForm,
                        category: cat,
                        imageKey: suggestImageKeyForBrand(newForm.brand, cat),
                      });
                    }}
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-2.5 focus:border-orange-500 focus:outline-none"
                  >
                    <option value="phone">{CATEGORY_LABELS[lang].phone}</option>
                    <option value="tablet">{CATEGORY_LABELS[lang].tablet}</option>
                    <option value="accessory">{CATEGORY_LABELS[lang].accessory}</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-medium text-slate-700">
                    {t(lang, 'အရောင်', 'Color')}
                  </span>
                  <input
                    type="text"
                    list="pm-color-options"
                    value={newForm.color}
                    onChange={(e) => setNewForm({ ...newForm, color: e.target.value })}
                    placeholder="Titanium Black"
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 focus:border-orange-500 focus:outline-none"
                  />
                  <datalist id="pm-color-options">
                    {colorOptions.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </label>
              </div>

              {newForm.category === 'accessory' ? (
                <label className="flex flex-col gap-1.5">
                  <span className="font-medium text-slate-700">
                    {t(lang, 'အသေးစိတ် / Spec', 'Spec / Details')}
                  </span>
                  <input
                    type="text"
                    list="pm-storage-options"
                    value={newForm.storage}
                    onChange={(e) => setNewForm({ ...newForm, storage: e.target.value })}
                    placeholder={t(lang, 'ဥပမာ 65W GaN / USB-C / ANC', 'e.g. 65W GaN / USB-C / ANC')}
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono focus:border-orange-500 focus:outline-none"
                  />
                  <datalist id="pm-storage-options">
                    {storageOptions.map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                </label>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="flex flex-col gap-1.5">
                    <span className="font-medium text-slate-700">RAM</span>
                    <input
                      type="text"
                      list="pm-ram-options"
                      value={newForm.ram}
                      onChange={(e) => setNewForm({ ...newForm, ram: e.target.value })}
                      placeholder="8GB"
                      className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono focus:border-orange-500 focus:outline-none"
                    />
                    <datalist id="pm-ram-options">
                      {CATALOG_RAM_OPTIONS.map((r) => (
                        <option key={r} value={r} />
                      ))}
                    </datalist>
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="font-medium text-slate-700">Storage / ROM</span>
                    <input
                      type="text"
                      list="pm-storage-options"
                      value={newForm.storage}
                      onChange={(e) => setNewForm({ ...newForm, storage: e.target.value })}
                      placeholder="256GB"
                      className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono focus:border-orange-500 focus:outline-none"
                    />
                    <datalist id="pm-storage-options">
                      {storageOptions.map((s) => (
                        <option key={s} value={s} />
                      ))}
                    </datalist>
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="font-medium text-slate-700">IMEI 1</span>
                    <input
                      type="text"
                      value={newForm.imei}
                      onChange={(e) => setNewForm({ ...newForm, imei: e.target.value })}
                      placeholder="356890124400101"
                      className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono tabular-nums focus:border-orange-500 focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="font-medium text-slate-700">IMEI 2</span>
                    <input
                      type="text"
                      value={newForm.imei2}
                      onChange={(e) => setNewForm({ ...newForm, imei2: e.target.value })}
                      placeholder="356890124400102"
                      className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono tabular-nums focus:border-orange-500 focus:outline-none"
                    />
                  </label>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1.5">
                  <span className="font-medium text-slate-700">
                    {t(lang, 'ဝယ်ဈေး (Ks) *', 'Cost Price (Ks) *')}
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={newForm.costPrice}
                    onChange={(e) => setNewForm({ ...newForm, costPrice: e.target.value })}
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono tabular-nums focus:border-orange-500 focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-medium text-slate-700">
                    {t(lang, 'ရောင်းဈေး (Ks) *', 'Sell Price (Ks) *')}
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={newForm.sellPrice}
                    onChange={(e) => setNewForm({ ...newForm, sellPrice: e.target.value })}
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono tabular-nums focus:border-orange-500 focus:outline-none"
                  />
                </label>
              </div>
              <p className="text-[11px] text-slate-500">
                {t(lang, 'တစ်လုံးချင်း ခန့်မှန်းအမြတ်', 'Estimated unit profit')}:{' '}
                <span
                  className={`font-mono font-semibold tabular-nums ${
                    newMarginPreview >= 0 ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  {formatMMK(newMarginPreview)}
                </span>
              </p>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="flex flex-col gap-1.5">
                  <span className="font-medium text-slate-700">
                    {t(lang, 'လက်ကျန်', 'Stock Qty')}
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={newForm.stock}
                    onChange={(e) => setNewForm({ ...newForm, stock: e.target.value })}
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono tabular-nums focus:border-orange-500 focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-medium text-slate-700">
                    {t(lang, 'နည်းသတိပေး', 'Low Alert')}
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={newForm.lowStockThreshold}
                    onChange={(e) =>
                      setNewForm({ ...newForm, lowStockThreshold: e.target.value })
                    }
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono tabular-nums focus:border-orange-500 focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-medium text-slate-700">
                    {t(lang, 'အာမခံ', 'Warranty')}
                  </span>
                  <select
                    value={newForm.defaultWarrantyMonths}
                    onChange={(e) =>
                      setNewForm({
                        ...newForm,
                        defaultWarrantyMonths: Number(e.target.value) as WarrantyMonths,
                      })
                    }
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-2.5 focus:border-orange-500 focus:outline-none"
                  >
                    <option value={12}>{formatWarranty(12, lang)}</option>
                    <option value={6}>{formatWarranty(6, lang)}</option>
                    <option value={3}>{formatWarranty(3, lang)}</option>
                    <option value={0}>{formatWarranty(0, lang)}</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1.5">
                  <span className="font-medium text-slate-700">
                    {t(lang, 'ပုံစံ', 'Photo Style')}
                  </span>
                  <select
                    value={newForm.imageKey}
                    onChange={(e) =>
                      setNewForm({ ...newForm, imageKey: e.target.value as ProductImageKey })
                    }
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-2.5 focus:border-orange-500 focus:outline-none"
                  >
                    <option value="iphone">Titanium Triple Camera</option>
                    <option value="samsung">Obsidian Matte</option>
                    <option value="xiaomi">Glacier Ring Camera</option>
                    <option value="oppo">Pearl Silver Slim</option>
                    <option value="accessory">Wireless Earbuds &amp; Charger</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-medium text-slate-700">
                    {t(lang, 'ဆိုင်ခွဲ', 'Assigned Branch')}
                  </span>
                  <select
                    value={newForm.branch}
                    onChange={(e) =>
                      setNewForm({ ...newForm, branch: e.target.value as ProductBranchScope })
                    }
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-2.5 focus:border-orange-500 focus:outline-none"
                  >
                    <option value="both">{t(lang, 'နှစ်ဆိုင်လုံး (Both Shops)', 'Both Shops (1 & 2)')}</option>
                    <option value="branch1">{getBranchLabel('branch1', lang)}</option>
                    <option value="branch2">{getBranchLabel('branch2', lang)}</option>
                  </select>
                </label>
              </div>

              {newFormError && <p className="font-medium text-red-700">{newFormError}</p>}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-white/70 bg-white/40 px-5 py-3.5">
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {t(lang, 'ပယ်ဖျက်', 'Cancel')}
              </button>
              <button
                type="submit"
                className="btn-orange min-h-[38px] rounded-xl px-4 py-2 text-xs font-semibold"
              >
                {t(lang, 'ပစ္စည်းထည့်မည်', 'Add Product')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
