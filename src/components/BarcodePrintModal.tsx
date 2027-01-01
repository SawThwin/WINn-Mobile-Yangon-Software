import { useEffect, useMemo, useState } from 'react';
import { Minus, Plus, Printer, X } from 'lucide-react';
import { formatMMK, formatSpecs } from '../lib/format';
import { t } from '../lib/i18n';
import type { Language, Product, ShopSettings } from '../types/shop';
import { SkuBarcode } from './SkuBarcode';

interface BarcodePrintModalProps {
  open: boolean;
  products: Product[];
  settings: ShopSettings;
  lang: Language;
  onClose: () => void;
}

type LabelLayout = 'grid-3' | 'grid-4' | 'thermal';

export function BarcodePrintModal({
  open,
  products,
  settings,
  lang,
  onClose,
}: BarcodePrintModalProps) {
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [layout, setLayout] = useState<LabelLayout>('grid-3');
  const [showShopName, setShowShopName] = useState(true);
  const [showPrice, setShowPrice] = useState(false);

  useEffect(() => {
    if (!open) return;
    const initial: Record<string, number> = {};
    for (const p of products) {
      initial[p.id] = 1;
    }
    setCounts(initial);
  }, [open, products]);

  const expandedLabels = useMemo(() => {
    const out: Array<{ key: string; product: Product }> = [];
    for (const p of products) {
      if (!p.sku.trim()) continue;
      const qty = Math.max(0, Math.min(200, counts[p.id] ?? 0));
      for (let i = 0; i < qty; i += 1) {
        out.push({ key: `${p.id}-${i}`, product: p });
      }
    }
    return out;
  }, [products, counts]);

  if (!open) return null;

  const setQty = (productId: string, nextQty: number) => {
    const clamped = Math.max(0, Math.min(200, nextQty));
    setCounts((prev) => ({ ...prev, [productId]: clamped }));
  };

  const applyOneEach = () => {
    const next: Record<string, number> = {};
    for (const p of products) {
      next[p.id] = p.sku.trim() ? 1 : 0;
    }
    setCounts(next);
  };

  const applyMatchStock = () => {
    const next: Record<string, number> = {};
    for (const p of products) {
      next[p.id] = p.sku.trim() ? Math.max(0, Math.min(200, p.stock)) : 0;
    }
    setCounts(next);
  };

  const gridClass =
    layout === 'thermal'
      ? 'flex flex-col items-center gap-3'
      : layout === 'grid-4'
        ? 'grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 print:grid-cols-4'
        : 'grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-3';

  return (
    <div
      className="print-only-container fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t(lang, 'SKU Barcode Print ထုတ်ရန်', 'Print SKU Barcodes')}
    >
      <div className="w-full max-w-5xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        {/* Top Action Bar */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              {t(lang, 'SKU Barcode Label Print ထုတ်ရန်', 'Print SKU Barcode Labels')}
            </h3>
            <p className="text-[11px] text-slate-500 tabular-nums">
              {t(
                lang,
                `စုစုပေါင်း Barcode စတစ်ကာ ${expandedLabels.length} ခု (Code 128)`,
                `${expandedLabels.length} barcode ${expandedLabels.length === 1 ? 'label' : 'labels'} ready (Code 128)`,
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              disabled={expandedLabels.length === 0}
              className="btn-orange inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold disabled:opacity-45 whitespace-nowrap shrink-0"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              {t(lang, 'Print / PDF ထုတ်မည်', 'Print / Save PDF')}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={t(lang, 'ပိတ်မည်', 'Close')}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Non-print Settings & Quantity Controls */}
        <div className="no-print space-y-3 border-b border-slate-200 bg-slate-50/75 px-5 py-3.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-slate-600">
                {t(lang, 'စာရွက်ပုံစံ', 'Layout')}:
              </span>
              <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
                {(
                  [
                    ['grid-3', t(lang, 'A4 (3 တန်း)', 'A4 (3 col)')],
                    ['grid-4', t(lang, 'A4 (4 တန်း)', 'A4 (4 col)')],
                    ['thermal', t(lang, 'Sticker Roll (50×30mm)', 'Thermal Roll')],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setLayout(key)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                      layout === key
                        ? 'bg-orange-500 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={showShopName}
                  onChange={(e) => setShowShopName(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-orange-600 focus:ring-orange-500"
                />
                {t(lang, 'ဆိုင်အမည်ပြမည်', 'Shop Name')}
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={showPrice}
                  onChange={(e) => setShowPrice(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-orange-600 focus:ring-orange-500"
                />
                {t(lang, 'ရောင်းဈေးပြမည်', 'Price')}
              </label>
            </div>
          </div>

          {products.length > 0 && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-slate-600">
                  {t(lang, 'ထုတ်ယူမည့် စတစ်ကာအရေအတွက်', 'Label Quantities')}
                </span>
                {products.length > 1 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={applyOneEach}
                      className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-orange-300 hover:text-orange-700"
                    >
                      {t(lang, '၁ ခုစီ', '1 Each')}
                    </button>
                    <button
                      type="button"
                      onClick={applyMatchStock}
                      className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-orange-300 hover:text-orange-700"
                    >
                      {t(lang, 'လက်ကျန်အတိုင်း', 'Match Stock')}
                    </button>
                  </div>
                )}
              </div>

              <div className="max-h-36 divide-y divide-slate-200/70 overflow-y-auto rounded-lg border border-slate-200 bg-white">
                {products.map((p) => {
                  const qty = counts[p.id] ?? 0;
                  return (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-3 px-3 py-1.5"
                    >
                      <div className="min-w-0 flex-1">
                        <span className="font-semibold text-slate-900">
                          {p.brand && !p.name.toLowerCase().includes(p.brand.toLowerCase())
                            ? `${p.brand} ${p.name}`
                            : p.name}
                        </span>
                        <span className="ml-2 font-mono text-[11px] text-slate-500 tabular-nums">
                          {p.sku}
                        </span>
                        <span className="ml-2 text-[10.5px] text-slate-400 tabular-nums">
                          ({t(lang, 'လက်ကျန်', 'Stock')}: {p.stock})
                        </span>
                      </div>
                      <div className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-slate-50">
                        <button
                          type="button"
                          onClick={() => setQty(p.id, qty - 1)}
                          aria-label="Decrease label count"
                          className="flex h-6 w-6 items-center justify-center text-slate-600 hover:bg-slate-200/70"
                        >
                          <Minus className="h-3 w-3" aria-hidden="true" />
                        </button>
                        <input
                          type="number"
                          min={0}
                          max={200}
                          value={qty}
                          onChange={(e) => setQty(p.id, Number.parseInt(e.target.value, 10) || 0)}
                          className="w-10 bg-transparent text-center font-mono text-[11px] font-semibold text-slate-900 focus:outline-none tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() => setQty(p.id, qty + 1)}
                          aria-label="Increase label count"
                          className="flex h-6 w-6 items-center justify-center text-slate-600 hover:bg-slate-200/70"
                        >
                          <Plus className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Printable Label Preview Sheet */}
        <div className="print-sheet-wide max-h-[60vh] overflow-y-auto bg-white p-6 text-slate-900">
          {expandedLabels.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">
              {t(
                lang,
                'Print ထုတ်ရန် အနည်းဆုံး SKU Barcode ၁ ခု ရွေးချယ်ပါ။',
                'Select at least 1 barcode label to print.',
              )}
            </div>
          ) : (
            <div className={gridClass}>
              {expandedLabels.map(({ key, product }) => {
                const fullName =
                  product.brand &&
                  !product.name.toLowerCase().includes(product.brand.toLowerCase())
                    ? `${product.brand} ${product.name}`
                    : product.name;
                const specs = [formatSpecs(product.storage, product.ram), product.color]
                  .filter(Boolean)
                  .join(' · ');
                const isThermal = layout === 'thermal';
                const isFourCol = layout === 'grid-4';

                return (
                  <div
                    key={key}
                    className={`barcode-label-card flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-400 bg-white px-2.5 py-2 text-center ${
                      isThermal ? 'w-[215px]' : 'w-full'
                    }`}
                  >
                    {showShopName && (
                      <p className="w-full truncate text-[9px] font-bold tracking-wider text-slate-600 uppercase">
                        {settings.shopName}
                      </p>
                    )}
                    <p
                      className={`mt-0.5 w-full truncate font-bold text-slate-900 ${
                        isFourCol ? 'text-[10px]' : 'text-[11px]'
                      }`}
                    >
                      {fullName}
                    </p>
                    {specs && (
                      <p className="w-full truncate text-[9px] text-slate-600">
                        {specs}
                      </p>
                    )}
                    <div className="mt-1 flex w-full justify-center">
                      <SkuBarcode
                        value={product.sku}
                        height={isThermal ? 36 : isFourCol ? 32 : 40}
                        width={isFourCol ? 1.25 : 1.5}
                        fontSize={isFourCol ? 9 : 11}
                      />
                    </div>
                    {showPrice && (
                      <p className="mt-0.5 font-mono text-[10px] font-bold text-slate-900 tabular-nums">
                        {formatMMK(product.sellPrice)}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
