import { useMemo, useState } from 'react';
import { Minus, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { formatMMK, formatSpecs } from '../lib/format';
import { CATEGORY_LABELS, formatWarranty, t } from '../lib/i18n';
import type {
  Language,
  Product,
  ProductCategory,
  ProductImageKey,
  WarrantyMonths,
} from '../types/shop';
import { ConfirmDialog } from './ConfirmDialog';
import { ProductImage } from './ProductImage';

interface InventoryViewProps {
  products: Product[];
  defaultLowStock: number;
  lang: Language;
  onAddProduct: (product: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onUpdateProduct: (product: Product) => void;
  onDeleteProduct: (productId: string) => void;
  onAdjustStock: (productId: string, delta: number) => void;
}

type StockFilter = 'all' | 'in_stock' | 'low' | 'out';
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
  costPrice: string;
  sellPrice: string;
  stock: string;
  lowStockThreshold: string;
  defaultWarrantyMonths: WarrantyMonths;
  imageKey: ProductImageKey;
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
    costPrice: '',
    sellPrice: '',
    stock: '1',
    lowStockThreshold: String(defaultLowStock),
    defaultWarrantyMonths: isAccessory ? 6 : 12,
    imageKey: isAccessory ? 'accessory' : 'iphone',
  };
}

export function InventoryView({
  products,
  defaultLowStock,
  lang,
  onAddProduct,
  onUpdateProduct,
  onDeleteProduct,
  onAdjustStock,
}: InventoryViewProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryTab>('all');
  const [stockFilter, setStockFilter] = useState<StockFilter>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState<ProductFormState>(() => emptyForm(defaultLowStock));
  const [formError, setFormError] = useState('');
  const [pendingDelete, setPendingDelete] = useState<Product | null>(null);

  const categoryCounts = useMemo(() => {
    let phones = 0;
    let accessory = 0;
    for (const p of products) {
      if (p.category === 'accessory') accessory += 1;
      else phones += 1;
    }
    return { all: products.length, phones, accessory };
  }, [products]);

  const categoryProducts = useMemo(
    () => products.filter((p) => matchesCategoryTab(p.category, categoryFilter)),
    [products, categoryFilter],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return categoryProducts.filter((p) => {
      if (stockFilter === 'out' && p.stock > 0) return false;
      if (stockFilter === 'low' && (p.stock === 0 || p.stock > p.lowStockThreshold)) return false;
      if (stockFilter === 'in_stock' && p.stock <= p.lowStockThreshold) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.ram ?? '').toLowerCase().includes(q) ||
        p.storage.toLowerCase().includes(q) ||
        p.color.toLowerCase().includes(q)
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
    setEditing(null);
    setForm(emptyForm(defaultLowStock, categoryFilter));
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (product: Product) => {
    setEditing(product);
    setForm({
      sku: product.sku,
      brand: product.brand,
      name: product.name,
      category: product.category,
      ram: product.ram ?? '',
      storage: product.storage,
      color: product.color,
      costPrice: String(product.costPrice),
      sellPrice: String(product.sellPrice),
      stock: String(product.stock),
      lowStockThreshold: String(product.lowStockThreshold),
      defaultWarrantyMonths: product.defaultWarrantyMonths,
      imageKey: product.imageKey,
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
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
        costPrice,
        sellPrice,
        stock,
        lowStockThreshold,
        defaultWarrantyMonths: form.defaultWarrantyMonths,
        imageKey: form.imageKey,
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
        costPrice,
        sellPrice,
        stock,
        lowStockThreshold,
        defaultWarrantyMonths: form.defaultWarrantyMonths,
        imageKey: form.imageKey,
      });
    }
    setModalOpen(false);
  };

  const marginPreview =
    (Number.parseInt(form.sellPrice || '0', 10) || 0) -
    (Number.parseInt(form.costPrice || '0', 10) || 0);

  return (
    <div className="space-y-5">
      {/* Category tabs */}
      <div className="flex items-center justify-between gap-4 border-b border-slate-200">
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
                className={`relative inline-flex min-h-[42px] items-center gap-2 px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'text-[#0B5FFF]'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <span>{label}</span>
                <span className={`font-mono text-xs tabular-nums ${active ? 'text-[#0B5FFF]' : 'text-slate-400'}`}>
                  {count}
                </span>
                {active && (
                  <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-t bg-[#0B5FFF]" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="mb-2 inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#0B5FFF] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#084BCC] whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          {t(lang, 'ပစ္စည်းအသစ်ထည့်မည်', 'Add Product')}
        </button>
      </div>

      {/* Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1 max-w-sm">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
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
              className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-slate-50/70 pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0B5FFF] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(
              [
                ['all', t(lang, 'အားလုံး', 'All')],
                ['in_stock', t(lang, 'လုံလောက်', 'OK')],
                ['low', t(lang, 'နည်းနေ', 'Low')],
                ['out', t(lang, 'ကုန်ပြီ', 'Out')],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStockFilter(key)}
                className={`min-h-[30px] rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  stockFilter === key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="text-xs text-slate-500 tabular-nums">
          <span>{totalUnits} {t(lang, 'ခု', 'units')}</span>
          <span className="mx-1.5" aria-hidden="true">·</span>
          <span>{t(lang, 'လက်ကျန်တန်ဖိုး', 'Cost value')} </span>
          <span className="font-mono font-semibold text-slate-800">{formatMMK(inventoryValue)}</span>
        </div>
      </div>

      {/* Data table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500">
                <th className="px-5 py-3 font-medium">{t(lang, 'ပစ္စည်း', 'Product')}</th>
                <th className="px-3 py-3 font-medium">SKU</th>
                <th className="px-3 py-3 font-medium">{t(lang, 'အမျိုးအစား', 'Category')}</th>
                <th className="px-3 py-3 text-right font-medium">{t(lang, 'ဝယ်ဈေး', 'Cost')}</th>
                <th className="px-3 py-3 text-right font-medium">{t(lang, 'ရောင်းဈေး', 'Sell Price')}</th>
                <th className="px-3 py-3 text-right font-medium">{t(lang, 'အမြတ်', 'Margin')}</th>
                <th className="px-3 py-3 text-center font-medium">{t(lang, 'လက်ကျန်', 'Stock')}</th>
                <th className="px-5 py-3 text-right font-medium">{t(lang, 'လုပ်ဆောင်ချက်', 'Actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-12 text-center text-slate-500">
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
                    <tr key={p.id} className="transition-colors hover:bg-slate-50/70">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-[#F1F3F6]">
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
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                        {p.sku}
                      </td>
                      <td className="px-3 py-3 text-slate-600 whitespace-nowrap">
                        {CATEGORY_LABELS[lang][p.category]}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-slate-600 tabular-nums whitespace-nowrap">
                        {formatMMK(p.costPrice)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatMMK(p.sellPrice)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-emerald-700 tabular-nums whitespace-nowrap">
                        +{formatMMK(margin)}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-col items-center gap-0.5">
                          <div className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white">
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
                          <span className={`text-[10px] font-medium ${statusColor}`}>
                            {statusLabel}
                          </span>
                        </div>
                      </td>
                      <td className="px-5 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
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
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSave}
            className="w-full max-w-lg overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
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
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1.5">
                  <span className="font-medium text-slate-700">SKU *</span>
                  <input
                    type="text"
                    value={form.sku}
                    onChange={(e) => setForm({ ...form, sku: e.target.value })}
                    placeholder="AP-16PM-256"
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 px-3 font-mono focus:border-[#0B5FFF] focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-medium text-slate-700">Brand *</span>
                  <input
                    type="text"
                    value={form.brand}
                    onChange={(e) => setForm({ ...form, brand: e.target.value })}
                    placeholder="Apple, Samsung, Xiaomi..."
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 px-3 focus:border-[#0B5FFF] focus:outline-none"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="font-medium text-slate-700">
                  {t(lang, 'မော်ဒယ် / ပစ္စည်းအမည် *', 'Model / Product Name *')}
                </span>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="iPhone 16 Pro Max"
                  className="min-h-[38px] w-full rounded-lg border border-slate-200 px-3 focus:border-[#0B5FFF] focus:outline-none"
                />
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1.5">
                  <span className="font-medium text-slate-700">
                    {t(lang, 'အမျိုးအစား', 'Category')}
                  </span>
                  <select
                    value={form.category}
                    onChange={(e) =>
                      setForm({ ...form, category: e.target.value as ProductCategory })
                    }
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-2.5 focus:border-[#0B5FFF] focus:outline-none"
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
                    value={form.color}
                    onChange={(e) => setForm({ ...form, color: e.target.value })}
                    placeholder="Titanium Black"
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 px-3 focus:border-[#0B5FFF] focus:outline-none"
                  />
                </label>
              </div>

              {form.category === 'accessory' ? (
                <label className="flex flex-col gap-1.5">
                  <span className="font-medium text-slate-700">
                    {t(lang, 'အသေးစိတ် / Spec', 'Spec / Details')}
                  </span>
                  <input
                    type="text"
                    value={form.storage}
                    onChange={(e) => setForm({ ...form, storage: e.target.value })}
                    placeholder={t(lang, 'ဥပမာ 65W GaN / USB-C / ANC', 'e.g. 65W GaN / USB-C / ANC')}
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 px-3 font-mono focus:border-[#0B5FFF] focus:outline-none"
                  />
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
                      className="min-h-[38px] w-full rounded-lg border border-slate-200 px-3 font-mono focus:border-[#0B5FFF] focus:outline-none"
                    />
                    <datalist id="winn-ram-options">
                      <option value="4GB" />
                      <option value="6GB" />
                      <option value="8GB" />
                      <option value="12GB" />
                      <option value="16GB" />
                      <option value="24GB" />
                    </datalist>
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="font-medium text-slate-700">
                      {t(lang, 'Storage / Spec', 'Storage / Spec')}
                    </span>
                    <input
                      type="text"
                      value={form.storage}
                      onChange={(e) => setForm({ ...form, storage: e.target.value })}
                      placeholder="256GB"
                      className="min-h-[38px] w-full rounded-lg border border-slate-200 px-3 font-mono focus:border-[#0B5FFF] focus:outline-none"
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
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 px-3 font-mono tabular-nums focus:border-[#0B5FFF] focus:outline-none"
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
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 px-3 font-mono tabular-nums focus:border-[#0B5FFF] focus:outline-none"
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
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 px-3 font-mono tabular-nums focus:border-[#0B5FFF] focus:outline-none"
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
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 px-3 font-mono tabular-nums focus:border-[#0B5FFF] focus:outline-none"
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
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-2.5 focus:border-[#0B5FFF] focus:outline-none"
                  >
                    <option value={12}>{formatWarranty(12, lang)}</option>
                    <option value={6}>{formatWarranty(6, lang)}</option>
                    <option value={3}>{formatWarranty(3, lang)}</option>
                    <option value={0}>{formatWarranty(0, lang)}</option>
                  </select>
                </label>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="font-medium text-slate-700">
                  {t(lang, 'ပစ္စည်းပုံစံ ဓာတ်ပုံ', 'Photo Style')}
                </span>
                <select
                  value={form.imageKey}
                  onChange={(e) =>
                    setForm({ ...form, imageKey: e.target.value as ProductImageKey })
                  }
                  className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 focus:border-[#0B5FFF] focus:outline-none"
                >
                  <option value="iphone">Titanium Triple Camera (iPhone / Flagship)</option>
                  <option value="samsung">Obsidian Matte (Samsung / Android)</option>
                  <option value="xiaomi">Glacier Ring Camera (Xiaomi / Redmi)</option>
                  <option value="oppo">Pearl Silver Slim (OPPO / vivo)</option>
                  <option value="accessory">Wireless Earbuds &amp; Charger Kit</option>
                </select>
              </label>

              {formError && (
                <p className="font-medium text-red-700">{formError}</p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50/70 px-5 py-3.5">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {t(lang, 'ပယ်ဖျက်', 'Cancel')}
              </button>
              <button
                type="submit"
                className="min-h-[38px] rounded-lg bg-[#0B5FFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#084BCC]"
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
  );
}
