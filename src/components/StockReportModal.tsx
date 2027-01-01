import { Download, Printer, X } from 'lucide-react';
import {
  formatDateOnly,
  formatSpecs,
  formatTimeYangon,
} from '../lib/format';
import { CATEGORY_LABELS, t } from '../lib/i18n';
import type { Language, Product, ShopSettings } from '../types/shop';

interface StockReportModalProps {
  open: boolean;
  products: Product[];
  filterLabel: string;
  searchQuery?: string;
  settings: ShopSettings;
  lang: Language;
  onExportCsv: () => void;
  onClose: () => void;
}

export function StockReportModal({
  open,
  products,
  filterLabel,
  searchQuery,
  settings,
  lang,
  onExportCsv,
  onClose,
}: StockReportModalProps) {
  if (!open) return null;

  const generatedAt = new Date().toISOString();

  let totalUnits = 0;
  let phoneUnits = 0;
  let accessoryUnits = 0;
  let inStockCount = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;

  for (const p of products) {
    const qty = Math.max(0, p.stock);
    totalUnits += qty;
    if (p.category === 'accessory') {
      accessoryUnits += qty;
    } else {
      phoneUnits += qty;
    }

    if (qty === 0) {
      outOfStockCount += 1;
    } else if (qty <= p.lowStockThreshold) {
      lowStockCount += 1;
    } else {
      inStockCount += 1;
    }
  }

  return (
    <div
      className="print-only-container fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t(lang, 'ကုန်ပစ္စည်း လက်ကျန်စာရင်း အစီရင်ခံစာ', 'Inventory Stock Report')}
    >
      <div className="w-full max-w-4xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-slate-900">
            {t(lang, 'ကုန်ပစ္စည်း လက်ကျန်စာရင်း အစီရင်ခံစာ', 'Inventory Stock Report')}
          </h3>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onExportCsv}
              disabled={products.length === 0}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-45 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {t(lang, 'CSV ထုတ်မည်', 'Export CSV')}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="btn-orange inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0"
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

        <div className="print-sheet-wide max-h-[82vh] overflow-y-auto bg-white p-6 text-slate-900 sm:p-8">
          {/* Report Header */}
          <div className="flex flex-col items-center border-b border-slate-300 pb-4 text-center sm:flex-row sm:items-start sm:justify-between sm:text-left">
            <div className="flex items-center gap-3">
              <img
                src="/assets/winn_logo_transparent.png"
                alt={settings.shopName}
                className="h-12 w-12 shrink-0 object-contain"
              />
              <div>
                <h2 className="text-lg font-bold tracking-tight text-slate-900">
                  {settings.shopName}
                </h2>
                <p className="text-xs text-slate-600">{settings.address}</p>
                {settings.branch2Address && (
                  <p className="text-xs text-slate-600">{settings.branch2Address}</p>
                )}
                <p className="font-mono text-xs text-slate-600 tabular-nums">
                  {settings.phone}
                </p>
              </div>
            </div>

            <div className="mt-3 sm:mt-0 sm:text-right">
              <p className="text-sm font-bold tracking-wide text-slate-900 uppercase">
                {t(lang, 'ကုန်ပစ္စည်း လက်ကျန်စာရင်း', 'Inventory Stock Report')}
              </p>
              <p className="mt-1 text-xs font-semibold text-slate-800">{filterLabel}</p>
              {searchQuery?.trim() && (
                <p className="mt-0.5 text-[11px] text-slate-600">
                  {t(lang, 'ရှာဖွေမှု', 'Search')}: &ldquo;{searchQuery.trim()}&rdquo;
                </p>
              )}
              <p className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                {t(lang, 'ထုတ်ယူချိန်', 'Printed')}: {formatDateOnly(generatedAt)}{' '}
                {formatTimeYangon(generatedAt, true)}
              </p>
            </div>
          </div>

          {/* Summary Strip (Quantities & Status Only) */}
          <div className="mt-5 grid grid-cols-3 divide-x divide-slate-200 overflow-hidden rounded-lg border border-slate-300">
            <div className="p-3.5">
              <p className="text-[11px] font-medium text-slate-500">
                {t(lang, 'ပစ္စည်းအမျိုးအစား', 'Total SKUs')}
              </p>
              <p className="mt-1 font-mono text-base font-bold text-slate-900 tabular-nums">
                {products.length.toLocaleString('en-US')}
              </p>
              <p className="mt-0.5 text-[10px] text-slate-500 tabular-nums">
                {t(lang, 'လုံလောက်', 'OK')}: {inStockCount}
              </p>
            </div>
            <div className="p-3.5">
              <p className="text-[11px] font-medium text-slate-500">
                {t(lang, 'စုစုပေါင်း လက်ကျန်', 'Total Units')}
              </p>
              <p className="mt-1 font-mono text-base font-bold text-slate-900 tabular-nums">
                {totalUnits.toLocaleString('en-US')} {t(lang, 'ခု', '')}
              </p>
              <p className="mt-0.5 text-[10px] text-slate-500 tabular-nums">
                {t(lang, 'ဖုန်း/Tablet', 'Phones')}: {phoneUnits} · Acc: {accessoryUnits}
              </p>
            </div>
            <div className="p-3.5">
              <p className="text-[11px] font-medium text-slate-500">
                {t(lang, 'နည်းနေ / ကုန်ပြီ', 'Low / Out')}
              </p>
              <p className="mt-1 font-mono text-base font-bold text-slate-900 tabular-nums">
                {(lowStockCount + outOfStockCount).toLocaleString('en-US')}
              </p>
              <p className="mt-0.5 text-[10px] text-slate-500 tabular-nums">
                {t(lang, 'နည်းနေ', 'Low')}: {lowStockCount} · {t(lang, 'ကုန်ပြီ', 'Out')}: {outOfStockCount}
              </p>
            </div>
          </div>

          {/* Itemized Stock Table (No Prices, No Warranty) */}
          <div className="mt-6">
            <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-700">
              {t(lang, 'ကုန်ပစ္စည်း လက်ကျန်အသေးစိတ်', 'Stock Details')}
            </h4>
            <table className="w-full border-collapse border border-slate-300 text-[11px]">
              <thead>
                <tr className="bg-slate-100 text-slate-600">
                  <th className="w-9 border border-slate-300 px-2 py-2 text-center font-semibold">
                    #
                  </th>
                  <th className="border border-slate-300 px-2.5 py-2 text-left font-semibold">
                    {t(lang, 'ပစ္စည်းနှင့် IMEI', 'Product & IMEI')}
                  </th>
                  <th className="border border-slate-300 px-2.5 py-2 text-left font-semibold">
                    SKU
                  </th>
                  <th className="border border-slate-300 px-2.5 py-2 text-left font-semibold">
                    {t(lang, 'အမျိုးအစား', 'Category')}
                  </th>
                  <th className="border border-slate-300 px-2.5 py-2 text-left font-semibold">
                    {t(lang, 'အဝင် / ရောင်းရက်', 'In / Sold Date')}
                  </th>
                  <th className="w-24 border border-slate-300 px-2.5 py-2 text-center font-semibold">
                    {t(lang, 'လက်ကျန်', 'Stock')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {products.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="border border-slate-300 px-3 py-6 text-center text-slate-500"
                    >
                      {t(lang, 'စာရင်းထဲတွင် ကုန်ပစ္စည်း မရှိပါ။', 'No products match the current filter.')}
                    </td>
                  </tr>
                ) : (
                  <>
                    {products.map((p, idx) => {
                      const specs = formatSpecs(p.storage, p.ram);
                      const imei1 = p.imei?.trim() ?? '';
                      const imei2 = p.imei2?.trim() ?? '';
                      const fullName =
                        p.brand && !p.name.toLowerCase().includes(p.brand.toLowerCase())
                          ? `${p.brand} ${p.name}`
                          : p.name;
                      const detailParts = [specs, p.color].filter(Boolean);
                      const statusLabel =
                        p.stock === 0
                          ? t(lang, 'ကုန်ပြီ', 'Out')
                          : p.stock <= p.lowStockThreshold
                            ? t(lang, 'နည်းနေ', 'Low')
                            : t(lang, 'ရှိ', 'OK');
                      const statusCls =
                        p.stock === 0
                          ? 'text-red-700 font-semibold'
                          : p.stock <= p.lowStockThreshold
                            ? 'text-amber-700 font-semibold'
                            : 'text-emerald-700';

                      return (
                        <tr key={p.id} className={p.stock === 0 ? 'bg-red-50/35' : ''}>
                          <td className="border border-slate-300 px-2 py-2 text-center font-mono text-slate-500 tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="border border-slate-300 px-2.5 py-2">
                            <div className="font-semibold text-slate-900">{fullName}</div>
                            {detailParts.length > 0 && (
                              <div className="text-[10px] text-slate-500">
                                {detailParts.join(' · ')}
                              </div>
                            )}
                            {(imei1 || imei2) && (
                              <div className="font-mono text-[10px] text-slate-700 tabular-nums">
                                {[
                                  imei1 ? `${imei2 ? 'IMEI 1' : 'IMEI'}: ${imei1}` : '',
                                  imei2 ? `IMEI 2: ${imei2}` : '',
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </div>
                            )}
                          </td>
                          <td className="border border-slate-300 px-2.5 py-2 font-mono text-slate-700 whitespace-nowrap tabular-nums">
                            {p.sku}
                          </td>
                          <td className="border border-slate-300 px-2.5 py-2 text-slate-600 whitespace-nowrap">
                            {CATEGORY_LABELS[lang][p.category]}
                          </td>
                          <td className="border border-slate-300 px-2.5 py-2 font-mono text-[9.5px] whitespace-nowrap tabular-nums">
                            <div className="text-slate-700">
                              <span className="font-sans text-slate-500">{t(lang, 'အဝင်', 'In')}: </span>
                              {formatDateOnly(p.stockInDate ?? p.createdAt)}
                            </div>
                            {p.lastSoldAt && (
                              <div className="text-slate-800 font-semibold">
                                <span className="font-sans font-normal text-slate-500">{t(lang, 'ရောင်း', 'Sold')}: </span>
                                {formatDateOnly(p.lastSoldAt)}
                              </div>
                            )}
                          </td>
                          <td className="border border-slate-300 px-2.5 py-2 text-center whitespace-nowrap">
                            <div className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                              {p.stock}
                            </div>
                            <div className={`text-[9.5px] leading-tight ${statusCls}`}>
                              {statusLabel}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    <tr className="bg-slate-50 font-bold">
                      <td
                        colSpan={5}
                        className="border border-slate-300 px-2.5 py-2 text-right"
                      >
                        {t(lang, 'စုစုပေါင်း', 'Total')} ({products.length}{' '}
                        {t(lang, 'မျိုး', 'SKUs')})
                      </td>
                      <td className="border border-slate-300 px-2.5 py-2 text-center font-mono text-xs tabular-nums">
                        {totalUnits.toLocaleString('en-US')}
                      </td>
                    </tr>
                  </>
                )}
              </tbody>
            </table>
          </div>

          {/* Signatures */}
          <div className="mt-8 grid grid-cols-2 gap-12 pt-4 text-center text-xs text-slate-600">
            <div>
              <div className="mx-auto h-10 max-w-[200px] border-b border-slate-400" />
              <p className="mt-1.5">{t(lang, 'ပြုစုသူလက်မှတ်', 'Prepared By')}</p>
            </div>
            <div>
              <div className="mx-auto h-10 max-w-[200px] border-b border-slate-400" />
              <p className="mt-1.5">{t(lang, 'စစ်ဆေးသူလက်မှတ်', 'Verified By')}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
