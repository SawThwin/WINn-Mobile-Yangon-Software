import { Printer, X } from 'lucide-react';
import {
  formatDateOnly,
  formatMMK,
  getBranchLabel,
  getPaymentMethodLabel,
} from '../lib/format';
import { EXPENSE_CATEGORY_LABELS, t } from '../lib/i18n';
import type { Language, ShopBranch, ShopExpense, ShopSettings } from '../types/shop';

interface ExpenseReportModalProps {
  open: boolean;
  expenses: ShopExpense[];
  settings: ShopSettings;
  branchFilter: 'all' | ShopBranch;
  monthFilter: string;
  lang: Language;
  onClose: () => void;
}

export function ExpenseReportModal({
  open,
  expenses,
  settings,
  branchFilter,
  monthFilter,
  lang,
  onClose,
}: ExpenseReportModalProps) {
  if (!open) return null;

  const branch1Total = expenses
    .filter((e) => e.branch === 'branch1')
    .reduce((sum, e) => sum + e.amount, 0);
  const branch2Total = expenses
    .filter((e) => e.branch === 'branch2')
    .reduce((sum, e) => sum + e.amount, 0);
  const grandTotal = branch1Total + branch2Total;

  const periodLabel = monthFilter
    ? monthFilter
    : t(lang, 'ရက်စွဲအားလုံး', 'All Dates');
  const branchLabel =
    branchFilter === 'all'
      ? t(lang, 'ဆိုင်ခွဲ (၁) နှင့် ဆိုင်ခွဲ (၂) အားလုံး', 'Both Branches (1 & 2)')
      : getBranchLabel(branchFilter, lang);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-md print-only-container"
      role="dialog"
      aria-modal="true"
    >
      <div className="glass-modal flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl print-sheet-wide">
        {/* Toolbar (hidden in print) */}
        <div className="no-print flex items-center justify-between border-b border-white/70 bg-white/50 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-zinc-900">
            {t(lang, 'အထွေထွေကုန်ကျစရိတ် အစီရင်ခံစာ', 'Expense Report Preview')}
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="btn-orange inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-4 text-xs font-semibold"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              {t(lang, 'Print ထုတ်မည်', 'Print Report')}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex h-9 w-9 items-center justify-center rounded-xl text-zinc-500 hover:bg-white/80 hover:text-zinc-900"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Printable Sheet */}
        <div className="overflow-y-auto bg-white p-6 text-zinc-900 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-200 pb-4">
            <div className="flex items-center gap-3">
              <img
                src="/assets/winn_logo_transparent.png"
                alt={settings.shopName}
                className="h-12 w-12 object-contain"
              />
              <div>
                <h1 className="text-lg font-bold tracking-tight text-zinc-900">
                  {settings.shopName}
                </h1>
                <p className="text-xs font-medium text-zinc-600">
                  {t(lang, 'အထွေထွေကုန်ကျစရိတ် စာရင်း', 'General Expenses Report')}
                </p>
              </div>
            </div>
            <div className="text-right text-xs text-zinc-600">
              <p>
                <span className="font-semibold text-zinc-800">
                  {t(lang, 'ဆိုင်ခွဲ:', 'Branch:')}
                </span>{' '}
                {branchLabel}
              </p>
              <p>
                <span className="font-semibold text-zinc-800">
                  {t(lang, 'ကာလ:', 'Period:')}
                </span>{' '}
                {periodLabel}
              </p>
              <p className="font-mono text-[11px] text-zinc-500">
                {t(lang, 'ထုတ်ယူသည့်ရက်:', 'Printed:')} {formatDateOnly(new Date().toISOString())}
              </p>
            </div>
          </div>

          {/* Summary Boxes */}
          <div className="mt-4 grid grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5">
              <p className="text-[11px] font-medium text-zinc-500">
                {getBranchLabel('branch1', lang)}
              </p>
              <p className="mt-0.5 font-mono text-sm font-bold text-zinc-900 tabular-nums">
                {formatMMK(branch1Total)}
              </p>
            </div>
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5">
              <p className="text-[11px] font-medium text-zinc-500">
                {getBranchLabel('branch2', lang)}
              </p>
              <p className="mt-0.5 font-mono text-sm font-bold text-zinc-900 tabular-nums">
                {formatMMK(branch2Total)}
              </p>
            </div>
            <div className="rounded-xl border border-orange-200 bg-orange-50 px-3.5 py-2.5">
              <p className="text-[11px] font-semibold text-orange-700">
                {t(lang, 'စုစုပေါင်း', 'Total Expenses')}
              </p>
              <p className="mt-0.5 font-mono text-sm font-bold text-orange-700 tabular-nums">
                {formatMMK(grandTotal)}
              </p>
            </div>
          </div>

          {/* Itemized Table */}
          <table className="mt-5 w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-y border-zinc-300 bg-zinc-50 text-[10.5px] font-semibold tracking-wide text-zinc-600 uppercase">
                <th className="px-2 py-2">#</th>
                <th className="px-2 py-2">{t(lang, 'ရက်စွဲ', 'Date')}</th>
                <th className="px-2 py-2">{t(lang, 'ဆိုင်ခွဲ', 'Branch')}</th>
                <th className="px-2 py-2">{t(lang, 'အမျိုးအစား', 'Category')}</th>
                <th className="px-2 py-2">{t(lang, 'အကြောင်းအရာ', 'Description')}</th>
                <th className="px-2 py-2">{t(lang, 'ငွေပေးချေမှု', 'Payment')}</th>
                <th className="px-2 py-2 text-right">{t(lang, 'ပမာဏ', 'Amount')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200">
              {expenses.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-8 text-center text-zinc-500">
                    {t(lang, 'မှတ်တမ်းမရှိပါ။', 'No expense entries found.')}
                  </td>
                </tr>
              ) : (
                expenses.map((item, idx) => (
                  <tr key={item.id}>
                    <td className="px-2 py-2 font-mono text-[11px] text-zinc-500 tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="px-2 py-2 font-mono text-[11px] whitespace-nowrap tabular-nums">
                      {item.date}
                    </td>
                    <td className="px-2 py-2 whitespace-nowrap">
                      {getBranchLabel(item.branch, lang)}
                    </td>
                    <td className="px-2 py-2 whitespace-nowrap">
                      {EXPENSE_CATEGORY_LABELS[lang][item.category]}
                    </td>
                    <td className="px-2 py-2">
                      <p className="font-medium text-zinc-900">{item.title}</p>
                      {item.note && (
                        <p className="text-[11px] text-zinc-500">{item.note}</p>
                      )}
                    </td>
                    <td className="px-2 py-2 whitespace-nowrap text-zinc-700">
                      {getPaymentMethodLabel(item.paymentMethod, lang)}
                    </td>
                    <td className="px-2 py-2 text-right font-mono font-semibold text-zinc-900 whitespace-nowrap tabular-nums">
                      {formatMMK(item.amount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-zinc-300 bg-zinc-50 font-semibold">
                <td colSpan={6} className="px-2 py-2.5 text-right text-zinc-700">
                  {t(lang, 'စုစုပေါင်း ကုန်ကျစရိတ်', 'Grand Total')} ({expenses.length})
                </td>
                <td className="px-2 py-2.5 text-right font-mono text-sm font-bold text-zinc-900 whitespace-nowrap tabular-nums">
                  {formatMMK(grandTotal)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}
