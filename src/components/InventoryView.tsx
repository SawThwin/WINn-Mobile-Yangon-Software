import { useEffect, useMemo, useState } from 'react';
import { Barcode, Minus, Pencil, Plus, Printer, Search, Trash2, X } from 'lucide-react';
import {
  downloadFile,
  escapeCsvCell,
  formatDateOnly,
  formatMMK,
  formatSpecs,
  getBranchLabel,
  toYangonDateKey,
} from '../lib/format';
import { CATEGORY_LABELS, formatWarranty, t } from '../lib/i18n';
import type {
  Language,
  Product,
  ProductBranchScope,
  ProductCategory,
  ProductImageKey,
  ShopSettings,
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
import { BarcodePrintModal } from './BarcodePrintModal';
import { ConfirmDialog } from './ConfirmDialog';
import { ProductImage } from './ProductImage';
import { StockReportModal } from './StockReportModal';

export type InventoryStockFilter = 'all' | 'in_stock' | 'low' | 'out';

interface InventoryViewProps {
  products: Product[];
  defaultLowStock: number;
  settings: ShopSettings;
  canEdit?: boolean;
  lang: Language;
  navIntent?: {
    nonce: number;
    stockFilter?: InventoryStockFilter;
    search?: string;
    openAdd?: boolean;
    editProductId?: string;
  } | null;
  onAddProduct: (product: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onUpdateProduct: (product: Product) => void;
  onDeleteProduct: (productId: string) => void;
  onAdjustStock: (productId: string, delta: number) => void;
}

type StockFilter = InventoryStockFilter;
type CategoryTab = 'all' | 'phones' | 'accessory';

function matchesCategoryTab(category: ProductCategory, tab: CategoryTab): boolean {
  if (tab === 'all') return true;
  if (tab === 'phones') return category === 'phone' || category === 'tablet';
  return category === 'accessory';
}

interface ProductFormState {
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

function emptyForm(defaultLowStock: number, tab: CategoryTab = 'all'): ProductFormState {
  const isAccessory = tab === 'accessory';
  return {
    sku: '',
    brand: isAccessory ? '' : 'Apple',
    name: '',
    category: isAccessory ? 'accessory' : 'phone',
    ram: isAccessory ? '' : '8GB',
    storage: isAccessory ? '' : '256GB',
    color: '',
    imei: '',
    imei2: '',
    costPrice: '',
    sellPrice: '',
    stock: '1',
    lowStockThreshold: String(defaultLowStock),
    defaultWarrantyMonths: isAccessory ? 6 : 12,
    imageKey: isAccessory ? 'accessory' : 'iphone',
    branch: 'both',
  };
}

export function InventoryView({
  products,
  defaultLowStock,
  settings,
  canEdit = true,
  lang,
  navIntent,
  onAddProduct,
  onUpdateProduct,
  onDeleteProduct,
  onAdjustStock,
}: InventoryViewProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryTab>('all');
  const [branchFilter, setBranchFilter] = useState<'all' | ProductBranchScope>('all');
  const [stockFilter, setStockFilter] = useState<StockFilter>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [barcodeTargets, setBarcodeTargets] = useState<Product[] | null>(null);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState<ProductFormState>(() => emptyForm(defaultLowStock));
  const [formError, setFormError] = useState('');
  const [pendingDelete, setPendingDelete] = useState<Product | null>(null);

  useEffect(() => {
    if (!navIntent) return;
    if (navIntent.stockFilter !== undefined) {
      setStockFilter(navIntent.stockFilter);
      setCategoryFilter('all');
    }
    if (navIntent.search !== undefined) {
      setSearch(navIntent.search);
    }
    if (canEdit && navIntent.openAdd) {
      setEditing(null);
      setForm(emptyForm(defaultLowStock, 'all'));
      setFormError('');
      setModalOpen(true);
    } else if (canEdit && navIntent.editProductId) {
      const target = products.find((p) => p.id === navIntent.editProductId);
      if (target) {
        setEditing(target);
        setForm({
          sku: target.sku,
          brand: target.brand,
          name: target.name,
          category: target.category,
          ram: target.ram ?? '',
          storage: target.storage,
          color: target.color,
          imei: target.imei ?? '',
          imei2: target.imei2 ?? '',
          costPrice: String(target.costPrice),
          sellPrice: String(target.sellPrice),
          stock: String(target.stock),
          lowStockThreshold: String(target.lowStockThreshold),
          defaultWarrantyMonths: target.defaultWarrantyMonths,
          imageKey: target.imageKey,
          branch: target.branch ?? 'both',
        });
        setFormError('');
        setModalOpen(true);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navIntent?.nonce]);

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
    const nextStorage = matched.defaultStorage ?? form.storage;
    setForm((prev) => ({
      ...prev,
      brand: matched.brand,
      name: matched.name,
      category: matched.category,
      ram: matched.category === 'accessory' ? '' : (matched.defaultRam ?? prev.ram),
      storage: nextStorage,
      imageKey: matched.imageKey || suggestImageKeyForBrand(matched.brand, matched.category),
      sku: !editing && !prev.sku.trim() ? buildSkuSuggestion(matched.brand, matched.name, nextStorage) : prev.sku,
    }));
  };

  const branchScopedProducts = useMemo(() => {
    if (!canEdit || branchFilter === 'all') return products;
    return products.filter((p) => (p.branch ?? 'both') === branchFilter);
  }, [products, canEdit, branchFilter]);

  const categoryCounts = useMemo(() => {
    let phones = 0;
    let accessory = 0;
    for (const p of branchScopedProducts) {
      if (p.category === 'accessory') accessory += 1;
      else phones += 1;
    }
    return { all: branchScopedProducts.length, phones, accessory };
  }, [branchScopedProducts]);

  const categoryProducts = useMemo(
    () => branchScopedProducts.filter((p) => matchesCategoryTab(p.category, categoryFilter)),
    [branchScopedProducts, categoryFilter],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return categoryProducts.filter((p) => {
      if (stockFilter === 'out' && p.stock > 0) return false;
      if (stockFilter === 'low' && p.stock > p.lowStockThreshold) return false;
      if (stockFilter === 'in_stock' && p.stock <= p.lowStockThreshold) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.ram ?? '').toLowerCase().includes(q) ||
        p.storage.toLowerCase().includes(q) ||
        p.color.toLowerCase().includes(q) ||
        (p.imei ?? '').toLowerCase().includes(q) ||
        (p.imei2 ?? '').toLowerCase().includes(q)
      );
    });
  }, [categoryProducts, search, stockFilter]);

  const inventoryValue = useMemo(
    () => categoryProducts.reduce((sum, p) => sum + p.costPrice * p.stock, 0),
    [categoryProducts],
  );
  const totalUnits = useMemo(
    () => categoryProducts.reduce((sum, p) => sum + p.stock, 0),
    [categoryProducts],
  );

  const openAdd = () => {
    if (!canEdit) return;
    setEditing(null);
    setForm(emptyForm(defaultLowStock, categoryFilter));
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (product: Product) => {
    if (!canEdit) return;
    setEditing(product);
    setForm({
      sku: product.sku,
      brand: product.brand,
      name: product.name,
      category: product.category,
      ram: product.ram ?? '',
      storage: product.storage,
      color: product.color,
      imei: product.imei ?? '',
      imei2: product.imei2 ?? '',
      costPrice: String(product.costPrice),
      sellPrice: String(product.sellPrice),
      stock: String(product.stock),
      lowStockThreshold: String(product.lowStockThreshold),
      defaultWarrantyMonths: product.defaultWarrantyMonths,
      imageKey: product.imageKey,
      branch: product.branch ?? 'both',
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    const name = form.name.trim();
    const brand = form.brand.trim();
    const sku = form.sku.trim();
    const costPrice = Number.parseInt(form.costPrice, 10);
    const sellPrice = Number.parseInt(form.sellPrice, 10);
    const stock = Math.max(0, Number.parseInt(form.stock, 10) || 0);
    const lowStockThreshold = Math.max(
      0,
      Number.parseInt(form.lowStockThreshold, 10) || 0,
    );

    if (!name || !brand || !sku) {
      setFormError(
        t(lang, 'SKU, Brand နှင့် အမည်ကို မဖြစ်မနေဖြည့်ပါ။', 'SKU, brand, and product name are required.'),
      );
      return;
    }
    if (!Number.isFinite(costPrice) || costPrice < 0 || !Number.isFinite(sellPrice) || sellPrice <= 0) {
      setFormError(
        t(lang, 'မှန်ကန်သော ဝယ်ဈေးနှင့် ရောင်းဈေး ထည့်ပါ။', 'Enter valid cost and selling prices.'),
      );
      return;
    }

    const normalizedRam = form.category === 'accessory' ? '' : form.ram.trim();
    const normalizedImei = form.category === 'accessory' ? '' : form.imei.trim();
    const normalizedImei2 = form.category === 'accessory' ? '' : form.imei2.trim();
    if (editing) {
      onUpdateProduct({
        ...editing,
        sku,
        brand,
        name,
        category: form.category,
        ram: normalizedRam,
        storage: form.storage.trim(),
        color: form.color.trim(),
        imei: normalizedImei,
        imei2: normalizedImei2,
        costPrice,
        sellPrice,
        stock,
        lowStockThreshold,
        defaultWarrantyMonths: form.defaultWarrantyMonths,
        imageKey: form.imageKey,
        branch: form.branch,
      });
    } else {
      onAddProduct({
        sku,
        brand,
        name,
        category: form.category,
        ram: normalizedRam,
        storage: form.storage.trim(),
        color: form.color.trim(),
        imei: normalizedImei,
        imei2: normalizedImei2,
        costPrice,
        sellPrice,
        stock,
        lowStockThreshold,
        defaultWarrantyMonths: form.defaultWarrantyMonths,
        imageKey: form.imageKey,
        branch: form.branch,
      });
    }
    setModalOpen(false);
  };

  const marginPreview =
    (Number.parseInt(form.sellPrice || '0', 10) || 0) -
    (Number.parseInt(form.costPrice || '0', 10) || 0);

  const reportFilterLabel = useMemo(() => {
    const branchLabel =
      !canEdit || branchFilter === 'all'
        ? t(lang, 'ဆိုင်ခွဲအားလုံး', 'All Branches')
        : branchFilter === 'both'
          ? t(lang, 'နှစ်ဆိုင်လုံး (Shared)', 'Both Shops (Shared)')
          : getBranchLabel(branchFilter, lang);
    const catLabel =
      categoryFilter === 'all'
        ? t(lang, 'အမျိုးအစားအားလုံး', 'All Categories')
        : categoryFilter === 'phones'
          ? t(lang, 'ဖုန်း / Tablet', 'Phones / Tablets')
          : 'Accessories';
    const stockLabel =
      stockFilter === 'all'
        ? t(lang, 'လက်ကျန်အားလုံး', 'All Stock')
        : stockFilter === 'in_stock'
          ? t(lang, 'လုံလောက်', 'In Stock')
          : stockFilter === 'low'
            ? t(lang, 'နည်းနေ / ကုန်ပြီ', 'Low / Out of Stock')
            : t(lang, 'ကုန်ပြီ', 'Out of Stock');
    return `${branchLabel} · ${catLabel} · ${stockLabel}`;
  }, [canEdit, branchFilter, categoryFilter, stockFilter, lang]);

  const handleExportStockCsv = () => {
    const headers = [
      'SKU',
      'Brand',
      'Name',
      'Category',
      'Branch',
      'RAM',
      'Storage',
      'Color',
      'IMEI 1',
      'IMEI 2',
      'Stock-In Date',
      'Last Sold Date',
      'Stock Qty',
      'Status',
    ];
    const rows = filtered.map((p) => {
      const qty = Math.max(0, p.stock);
      const status =
        qty === 0
          ? 'Out of Stock'
          : qty <= p.lowStockThreshold
            ? 'Low Stock'
            : 'In Stock';
      const branchText =
        !p.branch || p.branch === 'both' ? 'Both Shops' : getBranchLabel(p.branch, 'en');
      return [
        p.sku,
        p.brand,
        p.name,
        CATEGORY_LABELS.en[p.category],
        branchText,
        p.ram ?? '',
        p.storage,
        p.color,
        p.imei?.trim() ?? '',
        p.imei2?.trim() ?? '',
        formatDateOnly(p.stockInDate ?? p.createdAt),
        p.lastSoldAt ? formatDateOnly(p.lastSoldAt) : '',
        qty,
        status,
      ]
        .map(escapeCsvCell)
        .join(',');
    });
    const csv = `\uFEFF${[headers.map(escapeCsvCell).join(','), ...rows].join('\r\n')}`;
    const dateKey = toYangonDateKey(new Date().toISOString());
    downloadFile(csv, `winn-mobile-stock-${dateKey}.csv`, 'text/csv;charset=utf-8');
  };

  return (
    <>
      <div className={reportOpen || barcodeTargets !== null ? 'no-print space-y-5' : 'space-y-5'}>
        {/* Category tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200/80">
        <div className="flex items-center gap-1 overflow-x-auto" role="tablist" aria-label={t(lang, 'ကုန်ပစ္စည်း အမျိုးအစား', 'Product categories')}>
          {(
            [
              ['all', t(lang, 'အားလုံး', 'All'), categoryCounts.all],
              ['phones', t(lang, 'ဖုန်း', 'Phones'), categoryCounts.phones],
              ['accessory', 'Accessories', categoryCounts.accessory],
            ] as const
          ).map(([key, label, count]) => {
            const active = categoryFilter === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategoryFilter(key)}
                className={`relative inline-flex min-h-[42px] items-center gap-2 px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'text-orange-600'
                    : 'text-zinc-500 hover:text-zinc-800'
                }`}
              >
                <span>{label}</span>
                <span className={`font-mono text-xs tabular-nums ${active ? 'text-orange-600' : 'text-zinc-400'}`}>
                  {count}
                </span>
                {active && (
                  <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-t bg-orange-500" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>
        <div className="mb-2 flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setBarcodeTargets(filtered)}
            disabled={filtered.length === 0}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/80 bg-white/62 px-3.5 py-2 text-xs font-semibold text-zinc-700 backdrop-blur-md shadow-[0_6px_20px_-10px_rgba(15,23,42,0.14)] transition-all hover:border-orange-300/75 hover:bg-orange-50/75 hover:text-orange-700 disabled:opacity-45 whitespace-nowrap shrink-0"
          >
            <Barcode className="h-3.5 w-3.5" aria-hidden="true" />
            {t(lang, 'Barcode ထုတ်မည်', 'Barcodes')}
          </button>
          <button
            type="button"
            onClick={() => setReportOpen(true)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/80 bg-white/62 px-3.5 py-2 text-xs font-semibold text-zinc-700 backdrop-blur-md shadow-[0_6px_20px_-10px_rgba(15,23,42,0.14)] transition-all hover:border-orange-300/75 hover:bg-orange-50/75 hover:text-orange-700 whitespace-nowrap shrink-0"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            {t(lang, 'လက်ကျန် Print ထုတ်မည်', 'Print Stock')}
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={openAdd}
              className="btn-orange inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              {t(lang, 'ပစ္စည်းအသစ်ထည့်မည်', 'Add Product')}
            </button>
          )}
        </div>
      </div>

      {/* Toolbar */}
      <div className="glass-card flex flex-col gap-3 rounded-2xl p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1 max-w-sm">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                categoryFilter === 'accessory'
                  ? t(lang, 'Accessories အမည်၊ SKU၊ အရောင် ရှာမည်...', 'Search accessory, SKU, color...')
                  : t(lang, 'ပစ္စည်းအမည်၊ SKU၊ အရောင် ရှာမည်...', 'Search model, SKU, color...')
              }
              className="min-h-[38px] w-full rounded-xl border border-white/80 bg-white/58 pr-3 pl-9 text-xs text-zinc-900 placeholder:text-zinc-400 backdrop-blur-md shadow-[inset_0_1px_2px_rgba(15,23,42,0.03)] transition-colors focus:border-orange-400/80 focus:bg-white/90 focus:outline-none"
            />
          </div>

          {canEdit && (
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value as 'all' | ProductBranchScope)}
              aria-label={t(lang, 'ဆိုင်ခွဲ စစ်ထုတ်မည်', 'Filter by branch')}
              className="min-h-[38px] rounded-xl border border-white/80 bg-white/62 px-3 text-xs font-medium text-zinc-700 backdrop-blur-md transition-colors focus:border-orange-400/80 focus:bg-white/90 focus:outline-none"
            >
              <option value="all">{t(lang, 'ဆိုင်ခွဲအားလုံး', 'All Branches')}</option>
              <option value="both">{t(lang, 'နှစ်ဆိုင်လုံး (Shared)', 'Both Shops')}</option>
              <option value="branch1">{getBranchLabel('branch1', lang)}</option>
              <option value="branch2">{getBranchLabel('branch2', lang)}</option>
            </select>
          )}

          <div className="flex items-center gap-1 rounded-xl border border-white/75 bg-white/42 p-1 backdrop-blur-md">
            {(
              [
                ['all', t(lang, 'အားလုံး', 'All')],
                ['in_stock', t(lang, 'လုံလောက်', 'OK')],
                ['low', t(lang, 'နည်း/ကုန်', 'Low / Out')],
                ['out', t(lang, 'ကုန်ပြီ', 'Out')],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStockFilter(key)}
                className={`min-h-[30px] rounded-lg px-2.5 py-1 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                  stockFilter === key
                    ? 'bg-white/92 text-orange-600 shadow-[0_4px_12px_-6px_rgba(15,23,42,0.16)]'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {canEdit ? (
          <div className="text-xs text-zinc-500 tabular-nums">
            <span>{totalUnits} {t(lang, 'ခု', 'units')}</span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span>{t(lang, 'လက်ကျန်တန်ဖိုး', 'Cost value')} </span>
            <span className="font-mono font-semibold text-zinc-900">{formatMMK(inventoryValue)}</span>
          </div>
        ) : (
          <div className="text-xs font-medium text-zinc-500 tabular-nums">
            <span>{totalUnits} {t(lang, 'ခု', 'units')}</span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span className="text-zinc-600">{t(lang, 'ကြည့်ရှုခွင့်သာ (Read-only)', 'View only')}</span>
          </div>
        )}
      </div>

      {/* Data table */}
      <div className="glass-card overflow-hidden rounded-2xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-200/45 bg-white/40 text-[10.5px] font-semibold tracking-wider text-zinc-500 uppercase backdrop-blur-xs">
                <th className="px-5 py-3">{t(lang, 'ပစ္စည်း', 'Product')}</th>
                <th className="px-3 py-3 font-medium">SKU</th>
                <th className="px-3 py-3 font-medium">{t(lang, 'အမျိုးအစား', 'Category')}</th>
                <th className="px-3 py-3 font-medium">{t(lang, 'အဝင် / ရောင်းရက်', 'In / Sold Date')}</th>
                {canEdit && (
                  <th className="px-3 py-3 text-right font-medium">{t(lang, 'ဝယ်ဈေး', 'Cost')}</th>
                )}
                <th className="px-3 py-3 text-right font-medium">{t(lang, 'ရောင်းဈေး', 'Sell Price')}</th>
                {canEdit && (
                  <th className="px-3 py-3 text-right font-medium">{t(lang, 'အမြတ်', 'Margin')}</th>
                )}
                <th className="px-3 py-3 text-center font-medium">{t(lang, 'လက်ကျန်', 'Stock')}</th>
                <th className="px-5 py-3 text-right font-medium">{t(lang, 'လုပ်ဆောင်ချက်', 'Actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200/45">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={canEdit ? 9 : 7} className="px-5 py-12 text-center text-slate-500">
                    {t(lang, 'ကိုက်ညီသော ကုန်ပစ္စည်း မတွေ့ပါ။', 'No products match the current filter.')}
                  </td>
                </tr>
              ) : (
                filtered.map((p) => {
                  const margin = p.sellPrice - p.costPrice;
                  const statusColor =
                    p.stock === 0
                      ? 'text-red-700'
                      : p.stock <= p.lowStockThreshold
                        ? 'text-amber-700'
                        : 'text-emerald-700';
                  const statusLabel =
                    p.stock === 0
                      ? t(lang, 'ကုန်ပြီ', 'Out')
                      : p.stock <= p.lowStockThreshold
                        ? t(lang, 'နည်းနေ', 'Low')
                        : t(lang, 'ရှိ', 'In Stock');
                  return (
                    <tr key={p.id} className="transition-colors hover:bg-white/55">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <div className="h-10 w-10 shrink-0 overflow-hidden rounded-xl border border-white/75 bg-white/70 shadow-[0_4px_12px_-6px_rgba(15,23,42,0.12)]">
                            <ProductImage
                              imageKey={p.imageKey}
                              category={p.category}
                              alt={p.name}
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-slate-900">{p.name}</p>
                            <p className="mt-0.5 truncate text-[11px] text-slate-500">
                              {[
                                p.brand,
                                formatSpecs(p.storage, p.ram),
                                p.color,
                                formatWarranty(p.defaultWarrantyMonths, lang),
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                            {(p.imei?.trim() || p.imei2?.trim()) && (
                              <p className="mt-0.5 font-mono text-[10.5px] text-zinc-600 tabular-nums">
                                {[
                                  p.imei?.trim() ? `IMEI 1: ${p.imei.trim()}` : '',
                                  p.imei2?.trim() ? `IMEI 2: ${p.imei2.trim()}` : '',
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                        {p.sku}
                      </td>
                      <td className="px-3 py-3 text-slate-600 whitespace-nowrap">
                        <div>{CATEGORY_LABELS[lang][p.category]}</div>
                        <div className="mt-0.5 text-[10px] font-medium text-zinc-400">
                          {!p.branch || p.branch === 'both'
                            ? t(lang, 'နှစ်ဆိုင်လုံး', 'Both Shops')
                            : getBranchLabel(p.branch, lang)}
                        </div>
                      </td>
                      <td className="px-3 py-3 font-mono text-[10.5px] whitespace-nowrap tabular-nums">
                        <div className="text-slate-600">
                          <span className="font-sans text-[10px] text-slate-400">
                            {t(lang, 'အဝင်', 'In')}:{' '}
                          </span>
                          {formatDateOnly(p.stockInDate ?? p.createdAt)}
                        </div>
                        {p.lastSoldAt ? (
                          <div className="mt-0.5 font-medium text-orange-700">
                            <span className="font-sans text-[10px] text-orange-500">
                              {t(lang, 'ရောင်း', 'Sold')}:{' '}
                            </span>
                            {formatDateOnly(p.lastSoldAt)}
                          </div>
                        ) : (
                          <div className="mt-0.5 text-[10px] text-slate-300">—</div>
                        )}
                      </td>
                      {canEdit && (
                        <td className="px-3 py-3 text-right font-mono text-slate-600 tabular-nums whitespace-nowrap">
                          {formatMMK(p.costPrice)}
                        </td>
                      )}
                      <td className="px-3 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatMMK(p.sellPrice)}
                      </td>
                      {canEdit && (
                        <td className="px-3 py-3 text-right font-mono text-emerald-700 tabular-nums whitespace-nowrap">
                          +{formatMMK(margin)}
                        </td>
                      )}
                      <td className="px-3 py-3">
                        <div className="flex flex-col items-center gap-0.5">
                          {canEdit ? (
                            <div className="inline-flex items-center gap-1 rounded-lg border border-white/80 bg-white/65 backdrop-blur-xs shadow-[0_2px_8px_-4px_rgba(15,23,42,0.1)]">
                              <button
                                type="button"
                                disabled={p.stock <= 0}
                                onClick={() => onAdjustStock(p.id, -1)}
                                aria-label="Decrease stock"
                                className="flex h-6 w-6 items-center justify-center text-slate-500 hover:bg-slate-50 disabled:opacity-40"
                              >
                                <Minus className="h-3 w-3" aria-hidden="true" />
                              </button>
                              <span className="min-w-[26px] text-center font-mono text-xs font-semibold text-slate-900 tabular-nums">
                                {p.stock}
                              </span>
                              <button
                                type="button"
                                onClick={() => onAdjustStock(p.id, 1)}
                                aria-label="Increase stock"
                                className="flex h-6 w-6 items-center justify-center text-slate-500 hover:bg-slate-50"
                              >
                                <Plus className="h-3 w-3" aria-hidden="true" />
                              </button>
                            </div>
                          ) : (
                            <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                              {p.stock}
                            </span>
                          )}
                          <span className={`text-[10px] font-medium ${statusColor}`}>
                            {statusLabel}
                          </span>
                        </div>
                      </td>
                      <td className="px-5 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setBarcodeTargets([p])}
                            title={t(lang, 'SKU Barcode ထုတ်မည်', 'Print SKU barcode')}
                            aria-label={t(lang, 'SKU Barcode ထုတ်မည်', 'Print SKU barcode')}
                            className="flex h-8 w-8 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-orange-50 hover:text-orange-700"
                          >
                            <Barcode className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          {canEdit && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEdit(p)}
                                aria-label={t(lang, 'ပြင်ဆင်မည်', 'Edit product')}
                                className="flex h-8 w-8 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setPendingDelete(p)}
                                aria-label={t(lang, 'ဖျက်မည်', 'Delete product')}
                                className="flex h-8 w-8 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-red-50 hover:text-red-700"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/30 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSave}
            className="glass-modal w-full max-w-lg overflow-hidden rounded-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/70 bg-white/40 px-5 py-3.5">
              <h3 className="text-sm font-semibold text-slate-900">
                {editing
                  ? t(lang, 'ပစ္စည်းအချက်အလက် ပြင်ဆင်မည်', 'Edit Product')
                  : t(lang, 'ကုန်ပစ္စည်းအသစ် ထည့်မည်', 'Add New Product')}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="max-h-[75vh] space-y-4 overflow-y-auto p-5 text-xs">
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
                    value={form.sku}
                    onChange={(e) => setForm({ ...form, sku: e.target.value })}
                    placeholder="AP-16PM-256"
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 px-3 font-mono focus:border-orange-500 focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-medium text-slate-700">Brand *</span>
                  <input
                    type="text"
                    list="winn-brand-options"
                    value={form.brand}
                    onChange={(e) => {
                      const nextBrand = e.target.value;
                      setForm((prev) => ({
                        ...prev,
                        brand: nextBrand,
                        imageKey: nextBrand.trim()
                          ? suggestImageKeyForBrand(nextBrand, prev.category)
                          : prev.imageKey,
                      }));
                    }}
                    placeholder="Apple, Samsung, Xiaomi..."
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 px-3 focus:border-orange-500 focus:outline-none"
                  />
                  <datalist id="winn-brand-options">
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
                  list="winn-model-options"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder={t(lang, 'ရွေးပါ (သို့) ကိုယ်တိုင်ရိုက်ပါ...', 'Select or type model name...')}
                  className="min-h-[38px] w-full rounded-lg border border-slate-200 px-3 focus:border-orange-500 focus:outline-none"
                />
                <datalist id="winn-model-options">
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
                    value={form.category}
                    onChange={(e) => {
                      const nextCategory = e.target.value as ProductCategory;
                      setForm((prev) => ({
                        ...prev,
                        category: nextCategory,
                        imageKey: suggestImageKeyForBrand(prev.brand, nextCategory),
                      }));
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
                    list="winn-color-options"
                    value={form.color}
                    onChange={(e) => setForm({ ...form, color: e.target.value })}
                    placeholder="Titanium Black"
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 px-3 focus:border-orange-500 focus:outline-none"
                  />
                  <datalist id="winn-color-options">
                    {colorOptions.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </label>
              </div>

              {form.category === 'accessory' ? (
                <label className="flex flex-col gap-1.5">
                  <span className="font-medium text-slate-700">
                    {t(lang, 'အသေးစိတ် / Spec', 'Spec / Details')}
                  </span>
                  <input
                    type="text"
                    list="winn-storage-options"
                    value={form.storage}
                    onChange={(e) => setForm({ ...form, storage: e.target.value })}
                    placeholder={t(lang, 'ဥပမာ 65W GaN / USB-C / ANC', 'e.g. 65W GaN / USB-C / ANC')}
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 px-3 font-mono focus:border-orange-500 focus:outline-none"
                  />
                  <datalist id="winn-storage-options">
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
                      list="winn-ram-options"
                      value={form.ram}
                      onChange={(e) => setForm({ ...form, ram: e.target.value })}
                      placeholder={t(lang, 'ဥပမာ 8GB / 12GB', 'e.g. 8GB / 12GB')}
                      className="min-h-[38px] w-full rounded-lg border border-slate-200 px-3 font-mono focus:border-orange-500 focus:outline-none"
                    />
                    <datalist id="winn-ram-options">
                      {CATALOG_RAM_OPTIONS.map((r) => (
                        <option key={r} value={r} />
                      ))}
                    </datalist>
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="font-medium text-slate-700">
                      {t(lang, 'Storage / ROM', 'Storage / ROM')}
                    </span>
                    <input
                      type="text"
                      list="winn-storage-options"
                      value={form.storage}
                      onChange={(e) => setForm({ ...form, storage: e.target.value })}
                      placeholder="256GB"
                      className="min-h-[38px] w-full rounded-lg border border-slate-200 px-3 font-mono focus:border-orange-500 focus:outline-none"
                    />
                    <datalist id="winn-storage-options">
                      {storageOptions.map((s) => (
                        <option key={s} value={s} />
                      ))}
                    </datalist>
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="font-medium text-slate-700">
                      IMEI 1
                    </span>
                    <input
                      type="text"
                      value={form.imei}
                      onChange={(e) => setForm({ ...form, imei: e.target.value })}
                      placeholder="356890124400101"
                      className="min-h-[38px] w-full rounded-lg border border-slate-200 px-3 font-mono tabular-nums focus:border-orange-500 focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="font-medium text-slate-700">
                      IMEI 2
                    </span>
                    <input
                      type="text"
                      value={form.imei2}
                      onChange={(e) => setForm({ ...form, imei2: e.target.value })}
                      placeholder="356890124400102"
                      className="min-h-[38px] w-full rounded-lg border border-slate-200 px-3 font-mono tabular-nums focus:border-orange-500 focus:outline-none"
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
                    value={form.costPrice}
                    onChange={(e) => setForm({ ...form, costPrice: e.target.value })}
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 px-3 font-mono tabular-nums focus:border-orange-500 focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-medium text-slate-700">
                    {t(lang, 'ရောင်းဈေး (Ks) *', 'Sell Price (Ks) *')}
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={form.sellPrice}
                    onChange={(e) => setForm({ ...form, sellPrice: e.target.value })}
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 px-3 font-mono tabular-nums focus:border-orange-500 focus:outline-none"
                  />
                </label>
              </div>
              <p className="text-[11px] text-slate-500">
                {t(lang, 'တစ်လုံးချင်း ခန့်မှန်းအမြတ်', 'Estimated unit profit')}:{' '}
                <span
                  className={`font-mono font-semibold tabular-nums ${
                    marginPreview >= 0 ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  {formatMMK(marginPreview)}
                </span>
              </p>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="flex flex-col gap-1.5">
                  <span className="font-medium text-slate-700">
                    {t(lang, 'လက်ကျန်အရေအတွက်', 'Stock Qty')}
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={form.stock}
                    onChange={(e) => setForm({ ...form, stock: e.target.value })}
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 px-3 font-mono tabular-nums focus:border-orange-500 focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-medium text-slate-700">
                    {t(lang, 'နည်းသတိပေးအဆင့်', 'Low Stock Alert')}
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={form.lowStockThreshold}
                    onChange={(e) =>
                      setForm({ ...form, lowStockThreshold: e.target.value })
                    }
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 px-3 font-mono tabular-nums focus:border-orange-500 focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-medium text-slate-700">
                    {t(lang, 'ပုံမှန်အာမခံ', 'Default Warranty')}
                  </span>
                  <select
                    value={form.defaultWarrantyMonths}
                    onChange={(e) =>
                      setForm({
                        ...form,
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
                    {t(lang, 'ပစ္စည်းပုံစံ ဓာတ်ပုံ', 'Photo Style')}
                  </span>
                  <select
                    value={form.imageKey}
                    onChange={(e) =>
                      setForm({ ...form, imageKey: e.target.value as ProductImageKey })
                    }
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 focus:border-orange-500 focus:outline-none"
                  >
                    <option value="iphone">Titanium Triple Camera (iPhone / Flagship)</option>
                    <option value="samsung">Obsidian Matte (Samsung / Android)</option>
                    <option value="xiaomi">Glacier Ring Camera (Xiaomi / Redmi)</option>
                    <option value="oppo">Pearl Silver Slim (OPPO / vivo)</option>
                    <option value="accessory">Wireless Earbuds &amp; Charger Kit</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-medium text-slate-700">
                    {t(lang, 'ထားရှိရာ ဆိုင်ခွဲ', 'Assigned Branch')}
                  </span>
                  <select
                    value={form.branch}
                    onChange={(e) =>
                      setForm({ ...form, branch: e.target.value as ProductBranchScope })
                    }
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 focus:border-orange-500 focus:outline-none"
                  >
                    <option value="both">{t(lang, 'နှစ်ဆိုင်လုံး', 'Both Shops (1 & 2)')}</option>
                    <option value="branch1">{getBranchLabel('branch1', lang)}</option>
                    <option value="branch2">{getBranchLabel('branch2', lang)}</option>
                  </select>
                </label>
              </div>

              <div className="rounded-lg border border-slate-200/80 bg-slate-50/75 px-3 py-2 text-[11px] text-slate-600">
                {editing ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono tabular-nums">
                    <span>
                      <span className="font-sans text-slate-500">
                        {t(lang, 'အဝင်ရက် (အလိုလျှောက်)', 'Stock-In Date')}:{' '}
                      </span>
                      <span className="font-semibold text-slate-800">
                        {formatDateOnly(editing.stockInDate ?? editing.createdAt)}
                      </span>
                    </span>
                    <span>
                      <span className="font-sans text-slate-500">
                        {t(lang, 'ရောင်းထွက်ရက်', 'Last Sold Date')}:{' '}
                      </span>
                      <span className={`font-semibold ${editing.lastSoldAt ? 'text-orange-700' : 'text-slate-400'}`}>
                        {editing.lastSoldAt ? formatDateOnly(editing.lastSoldAt) : '—'}
                      </span>
                    </span>
                  </div>
                ) : (
                  <p>
                    {t(
                      lang,
                      `အဝင်ရက်စွဲ (${formatDateOnly(new Date().toISOString())}) ကို အလိုလျှောက် မှတ်တမ်းတင်ပါမည်။`,
                      `Stock-in date (${formatDateOnly(new Date().toISOString())}) will be recorded automatically.`,
                    )}
                  </p>
                )}
              </div>

              {formError && (
                <p className="font-medium text-red-700">{formError}</p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-white/70 bg-white/40 px-5 py-3.5">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {t(lang, 'ပယ်ဖျက်', 'Cancel')}
              </button>
              <button
                type="submit"
                className="btn-orange min-h-[38px] rounded-xl px-4 py-2 text-xs font-semibold"
              >
                {editing
                  ? t(lang, 'ပြင်ဆင်မှု သိမ်းမည်', 'Save Changes')
                  : t(lang, 'ပစ္စည်းထည့်မည်', 'Add Product')}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        title={t(lang, 'ကုန်ပစ္စည်း ဖျက်မည်လား?', 'Delete product?')}
        message={
          pendingDelete
            ? t(
                lang,
                `${pendingDelete.name} (${pendingDelete.sku}) ကို စာရင်းမှ ဖျက်လိုက်ပါမည်။ ဤလုပ်ဆောင်ချက်ကို ပြန်မပြင်နိုင်ပါ။`,
                `This will remove ${pendingDelete.name} (${pendingDelete.sku}) from inventory permanently.`,
              )
            : ''
        }
        confirmLabel={t(lang, 'ဖျက်မည်', 'Delete')}
        cancelLabel={t(lang, 'မဖျက်တော့ပါ', 'Cancel')}
        onConfirm={() => {
          if (pendingDelete) {
            onDeleteProduct(pendingDelete.id);
            setPendingDelete(null);
          }
        }}
        onCancel={() => setPendingDelete(null)}
      />
      </div>

      <StockReportModal
        open={reportOpen}
        products={filtered}
        filterLabel={reportFilterLabel}
        searchQuery={search}
        settings={settings}
        lang={lang}
        onExportCsv={handleExportStockCsv}
        onClose={() => setReportOpen(false)}
      />

      <BarcodePrintModal
        open={barcodeTargets !== null}
        products={barcodeTargets ?? []}
        settings={settings}
        lang={lang}
        onClose={() => setBarcodeTargets(null)}
      />
    </>
  );
}
