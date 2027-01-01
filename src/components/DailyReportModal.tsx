import { Download, Printer, X } from 'lucide-react';
import {
  formatDateOnly,
  formatMMK,
  formatPaymentSummary,
  formatSpecs,
  formatTimeYangon,
  getBranchAddress,
  getBranchLabel,
  getInvoicePayments,
  getPaymentMethodLabel,
} from '../lib/format';
import { t } from '../lib/i18n';
import type {
  Language,
  PaymentMethod,
  SaleInvoice,
  ShopBranch,
  ShopSettings,
} from '../types/shop';

export interface DailyReportSummary {
  dateKey: string;
  branchFilter: 'all' | ShopBranch;
  invoices: SaleInvoice[];
  completedCount: number;
  voidedCount: number;
  unitsSold: number;
  phoneUnits: number;
  accessoryUnits: number;
  grossSubtotal: number;
  totalDiscount: number;
  totalRevenue: number;
  totalProfit: number;
  totalChange: number;
  cashTotal: number;
  digitalTotal: number;
  paymentBreakdown: Array<{ method: PaymentMethod; amount: number; share: number }>;
}

interface DailyReportModalProps {
  open: boolean;
  summary: DailyReportSummary;
  settings: ShopSettings;
  lang: Language;
  onExportDailyCsv: () => void;
  onClose: () => void;
}

function formatDateKeyDisplay(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function DailyReportModal({
  open,
  summary,
  settings,
  lang,
  onExportDailyCsv,
  onClose,
}: DailyReportModalProps) {
  if (!open) return null;

  const generatedAt = new Date().toISOString();
  const branchText =
    summary.branchFilter === 'all'
      ? t(lang, 'ဆိုင်ခွဲအားလုံး', 'All Branches')
      : getBranchLabel(summary.branchFilter, lang);
  const marginPct =
    summary.totalRevenue > 0
      ? ((summary.totalProfit / summary.totalRevenue) * 100).toFixed(1)
      : '0.0';

  return (
    <div
      className="print-only-container fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t(lang, 'နေ့စဉ် အရောင်းအစီရင်ခံစာ', 'Daily Sales Report')}
    >
      <div className="w-full max-w-4xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-slate-900">
            {t(lang, 'နေ့စဉ် အရောင်းအစီရင်ခံစာ', 'Daily Sales Report')}
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onExportDailyCsv}
              disabled={summary.invoices.length === 0}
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

        <div className="print-sheet-wide max-h-[80vh] overflow-y-auto bg-white p-6 text-slate-900 sm:p-8">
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
                {summary.branchFilter === 'all' ? (
                  <>
                    <p className="text-xs text-slate-600">{settings.address}</p>
                    {settings.branch2Address && (
                      <p className="text-xs text-slate-600">{settings.branch2Address}</p>
                    )}
                  </>
                ) : (
                  <p className="text-xs text-slate-600">
                    {getBranchAddress(summary.branchFilter, settings)}
                  </p>
                )}
                <p className="font-mono text-xs text-slate-600 tabular-nums">
                  {settings.phone}
                </p>
              </div>
            </div>

            <div className="mt-3 sm:mt-0 sm:text-right">
              <p className="text-sm font-bold tracking-wide text-slate-900 uppercase">
                {t(lang, 'နေ့စဉ် အရောင်းအစီရင်ခံစာ', 'Daily Sales Report')}
              </p>
              <p className="mt-1 font-mono text-xs font-semibold text-slate-800 tabular-nums">
                {formatDateKeyDisplay(summary.dateKey)}
              </p>
              <p className="mt-0.5 text-xs text-slate-600">{branchText}</p>
              <p className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                {t(lang, 'ထုတ်ယူချိန်', 'Printed')}: {formatDateOnly(generatedAt)}{' '}
                {formatTimeYangon(generatedAt, true)}
              </p>
            </div>
          </div>

          {/* Summary Totals Grid */}
          <div className="mt-5 grid grid-cols-2 divide-y divide-slate-200 overflow-hidden rounded-lg border border-slate-300 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <div className="p-3.5">
              <p className="text-[11px] font-medium text-slate-500">
                {t(lang, 'အရောင်းရငွေ (Net)', 'Net Sales')}
              </p>
              <p className="mt-1 font-mono text-base font-bold text-slate-900 tabular-nums">
                {formatMMK(summary.totalRevenue)}
              </p>
              <p className="mt-0.5 text-[10px] text-slate-500 tabular-nums">
                {summary.completedCount} {t(lang, 'ဘောင်ချာ', 'invoices')}
                {summary.voidedCount > 0
                  ? ` · ${summary.voidedCount} ${t(lang, 'ပယ်ဖျက်', 'voided')}`
                  : ''}
              </p>
            </div>
            <div className="p-3.5">
              <p className="text-[11px] font-medium text-slate-500">
                {t(lang, 'ခန့်မှန်းအမြတ်', 'Est. Profit')}
              </p>
              <p className="mt-1 font-mono text-base font-bold text-emerald-700 tabular-nums">
                {formatMMK(summary.totalProfit)}
              </p>
              <p className="mt-0.5 font-mono text-[10px] text-slate-500 tabular-nums">
                {t(lang, 'အမြတ်ရာခိုင်နှုန်း', 'Margin')} {marginPct}%
              </p>
            </div>
            <div className="p-3.5">
              <p className="text-[11px] font-medium text-slate-500">
                {t(lang, 'လျှော့ဈေး စုစုပေါင်း', 'Total Discounts')}
              </p>
              <p className="mt-1 font-mono text-base font-bold text-slate-900 tabular-nums">
                {formatMMK(summary.totalDiscount)}
              </p>
              <p className="mt-0.5 font-mono text-[10px] text-slate-500 tabular-nums">
                {t(lang, 'မလျှော့မီ', 'Gross')} {formatMMK(summary.grossSubtotal)}
              </p>
            </div>
            <div className="p-3.5">
              <p className="text-[11px] font-medium text-slate-500">
                {t(lang, 'ငွေသား / ဒစ်ဂျစ်တယ်', 'Cash / Digital')}
              </p>
              <p className="mt-1 font-mono text-base font-bold text-slate-900 tabular-nums">
                {formatMMK(summary.cashTotal)}
              </p>
              <p className="mt-0.5 font-mono text-[10px] text-slate-500 tabular-nums">
                {t(lang, 'Pay/MMQR', 'Digital')} {formatMMK(summary.digitalTotal)}
              </p>
            </div>
          </div>

          {/* Payment Breakdown */}
          <div className="mt-5">
            <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-700">
              {t(lang, 'ငွေပေးချေမှု အလိုက် ခွဲခြမ်းစာရင်း', 'Payment Method Breakdown')}
            </h4>
            <table className="w-full border-collapse border border-slate-300 text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-600">
                  <th className="border border-slate-300 px-3 py-2 text-left font-semibold">
                    {t(lang, 'ငွေပေးချေမှု အမျိုးအစား', 'Method')}
                  </th>
                  <th className="border border-slate-300 px-3 py-2 text-right font-semibold">
                    {t(lang, 'ပမာဏ (MMK)', 'Net Amount (MMK)')}
                  </th>
                  <th className="border border-slate-300 px-3 py-2 text-right font-semibold">
                    {t(lang, 'အချိုး (%)', 'Share')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {summary.paymentBreakdown.length === 0 ? (
                  <tr>
                    <td
                      colSpan={3}
                      className="border border-slate-300 px-3 py-4 text-center text-slate-500"
                    >
                      {t(lang, 'ဤနေ့အတွက် ပြီးစီးသော အရောင်းမရှိပါ။', 'No completed sales on this date.')}
                    </td>
                  </tr>
                ) : (
                  <>
                    {summary.paymentBreakdown.map((entry) => (
                      <tr key={entry.method}>
                        <td className="border border-slate-300 px-3 py-1.5 font-medium text-slate-800">
                          {getPaymentMethodLabel(entry.method, lang)}
                        </td>
                        <td className="border border-slate-300 px-3 py-1.5 text-right font-mono tabular-nums">
                          {formatMMK(entry.amount)}
                        </td>
                        <td className="border border-slate-300 px-3 py-1.5 text-right font-mono text-slate-600 tabular-nums">
                          {entry.share}%
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-slate-50 font-bold">
                      <td className="border border-slate-300 px-3 py-2">
                        {t(lang, 'စုစုပေါင်း', 'Total')}
                      </td>
                      <td className="border border-slate-300 px-3 py-2 text-right font-mono tabular-nums">
                        {formatMMK(summary.totalRevenue)}
                      </td>
                      <td className="border border-slate-300 px-3 py-2 text-right font-mono tabular-nums">
                        100%
                      </td>
                    </tr>
                  </>
                )}
              </tbody>
            </table>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-700 tabular-nums">
              <p className="font-mono">
                <span className="font-sans font-medium text-slate-600">
                  {t(lang, 'ရောင်းချရသည့်အရေအတွက်', 'Total Units Sold')}:{' '}
                </span>
                <span className="font-bold text-slate-900">
                  {summary.unitsSold} {t(lang, 'ခု', 'units')}
                </span>
              </p>
              <p className="font-mono text-slate-600">
                {t(lang, 'ဖုန်း', 'Phones')}:{' '}
                <span className="font-semibold text-slate-900">{summary.phoneUnits}</span>{' '}
                {t(lang, 'လုံး', '')}
                <span className="mx-1.5" aria-hidden="true">·</span>
                Accessories:{' '}
                <span className="font-semibold text-slate-900">{summary.accessoryUnits}</span>{' '}
                {t(lang, 'ခု', '')}
              </p>
            </div>
          </div>

          {/* Invoice List */}
          <div className="mt-6">
            <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-700">
              {t(lang, 'ဘောင်ချာ အသေးစိတ်စာရင်း', 'Invoice Details')}
            </h4>
            <table className="w-full border-collapse border border-slate-300 text-[11px]">
              <thead>
                <tr className="bg-slate-100 text-slate-600">
                  <th className="border border-slate-300 px-2.5 py-2 text-left font-semibold">
                    {t(lang, 'ဘောင်ချာ', 'Invoice')}
                  </th>
                  <th className="border border-slate-300 px-2.5 py-2 text-left font-semibold">
                    {t(lang, 'အချိန်', 'Time')}
                  </th>
                  <th className="border border-slate-300 px-2.5 py-2 text-left font-semibold">
                    {t(lang, 'ဖောက်သည်', 'Customer')}
                  </th>
                  <th className="border border-slate-300 px-2.5 py-2 text-left font-semibold">
                    {t(lang, 'ပစ္စည်းနှင့် IMEI', 'Items & IMEI')}
                  </th>
                  <th className="border border-slate-300 px-2.5 py-2 text-left font-semibold">
                    {t(lang, 'ငွေပေးချေမှု', 'Payment')}
                  </th>
                  <th className="border border-slate-300 px-2.5 py-2 text-right font-semibold">
                    {t(lang, 'စုစုပေါင်း', 'Total')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {summary.invoices.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="border border-slate-300 px-3 py-6 text-center text-slate-500"
                    >
                      {t(lang, 'ဤရက်စွဲအတွက် အရောင်းဘောင်ချာ မရှိပါ။', 'No invoices recorded for this date.')}
                    </td>
                  </tr>
                ) : (
                  summary.invoices.map((inv) => {
                    const payments = getInvoicePayments(inv);
                    const isVoided = inv.status === 'voided';
                    return (
                      <tr
                        key={inv.id}
                        className={isVoided ? 'bg-red-50/40 text-slate-400 line-through' : ''}
                      >
                        <td className="border border-slate-300 px-2.5 py-1.5 font-mono font-semibold whitespace-nowrap tabular-nums">
                          {inv.invoiceNo}
                          {isVoided && (
                            <span className="ml-1 inline-block text-[9px] font-bold text-red-700 no-underline">
                              VOID
                            </span>
                          )}
                        </td>
                        <td className="border border-slate-300 px-2.5 py-1.5 font-mono whitespace-nowrap tabular-nums">
                          <div>{formatTimeYangon(inv.createdAt, false)}</div>
                          {inv.soldByName && (
                            <div className="font-sans text-[9.5px] font-medium text-slate-600">
                              {inv.soldByName}
                            </div>
                          )}
                        </td>
                        <td className="border border-slate-300 px-2.5 py-1.5">
                          <div className="font-medium text-slate-900">{inv.customerName}</div>
                          {inv.customerPhone && (
                            <div className="font-mono text-[10px] text-slate-500 tabular-nums">
                              {inv.customerPhone}
                            </div>
                          )}
                        </td>
                        <td className="border border-slate-300 px-2.5 py-1.5">
                          <div className="space-y-0.5">
                            {inv.items.map((item, idx) => {
                              const specs = formatSpecs(item.storage, item.ram);
                              const imei1 = item.imei?.trim() ?? '';
                              const imei2 = item.imei2?.trim() ?? '';
                              return (
                                <div key={`${item.productId}-${idx}`} className="space-y-0.5">
                                  <div>
                                    <span className="font-medium">
                                      {item.brand && !item.name.toLowerCase().includes(item.brand.toLowerCase())
                                        ? `${item.brand} ${item.name}`
                                        : item.name}
                                    </span>
                                    <span className="ml-1 font-mono text-slate-500">×{item.qty}</span>
                                  </div>
                                  {(item.sku || specs) && (
                                    <div className="font-mono text-[9.5px] text-slate-500 tabular-nums">
                                      {[item.sku ? `SKU: ${item.sku}` : '', specs]
                                        .filter(Boolean)
                                        .join(' · ')}
                                    </div>
                                  )}
                                  {(imei1 || imei2) && (
                                    <div className="font-mono text-[9.5px] text-slate-600 tabular-nums">
                                      {[
                                        imei1 ? `${imei2 ? 'IMEI 1' : 'IMEI'}: ${imei1}` : '',
                                        imei2 ? `IMEI 2: ${imei2}` : '',
                                      ]
                                        .filter(Boolean)
                                        .join(' · ')}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </td>
                        <td className="border border-slate-300 px-2.5 py-1.5">
                          <div className="whitespace-nowrap">
                            {formatPaymentSummary(inv, lang)}
                          </div>
                          {payments.length > 1 && (
                            <div className="font-mono text-[9px] text-slate-600 tabular-nums">
                              {payments
                                .map(
                                  (p) =>
                                    `${getPaymentMethodLabel(p.method, lang)} ${p.amount.toLocaleString('en-US')}`,
                                )
                                .join(' · ')}
                            </div>
                          )}
                        </td>
                        <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono font-semibold whitespace-nowrap tabular-nums">
                          {formatMMK(inv.total)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Signatures for daily closing */}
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
