import { Printer, X } from 'lucide-react';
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
import { CATEGORY_LABELS, REPAIR_STATUS_LABELS, formatWarranty, t } from '../lib/i18n';
import type {
  Language,
  RepairTicket,
  SaleInvoice,
  ShopSettings,
} from '../types/shop';

export type ReceiptPayload =
  | { type: 'sale'; invoice: SaleInvoice }
  | { type: 'repair'; ticket: RepairTicket };

interface ReceiptModalProps {
  payload: ReceiptPayload | null;
  settings: ShopSettings;
  lang: Language;
  onClose: () => void;
}

export function ReceiptModal({
  payload,
  settings,
  lang,
  onClose,
}: ReceiptModalProps) {
  if (!payload) return null;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      className="print-only-container fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        <div className="no-print flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-slate-900">
            {payload.type === 'sale'
              ? t(lang, 'အရောင်းဘောင်ချာ', 'Sales Receipt')
              : t(lang, 'ပြုပြင်ရေးလက်ခံစာရွက်', 'Repair Claim Slip')}
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="btn-orange inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              {t(lang, 'Print ထုတ်မည်', 'Print')}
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

        <div className="print-sheet max-h-[78vh] overflow-y-auto bg-white p-6 text-slate-900">
          <div className="border-b border-dashed border-slate-300 pb-4 text-center">
            <img
              src="/assets/winn_logo_transparent.png"
              alt={settings.shopName}
              className="mx-auto mb-2 h-14 w-14 object-contain"
            />
            <h2 className="text-lg font-bold tracking-tight text-slate-900">
              {settings.shopName}
            </h2>
            {payload.type === 'sale' && payload.invoice.branch ? (
              <p className="mt-2 text-xs font-medium text-slate-700">
                {getBranchAddress(payload.invoice.branch, settings)}
              </p>
            ) : payload.type === 'repair' && payload.ticket.branch ? (
              <p className="mt-2 text-xs font-medium text-slate-700">
                {getBranchAddress(payload.ticket.branch, settings)}
              </p>
            ) : (
              <>
                <p className="mt-2 text-xs text-slate-600">{settings.address}</p>
                {settings.branch2Address && (
                  <p className="mt-0.5 text-xs text-slate-600">{settings.branch2Address}</p>
                )}
              </>
            )}
            <p className="mt-1 font-mono text-xs text-slate-700 tabular-nums">
              {settings.phone}
            </p>
          </div>

          {payload.type === 'sale' ? (
            <SaleReceiptBody invoice={payload.invoice} settings={settings} lang={lang} />
          ) : (
            <RepairReceiptBody ticket={payload.ticket} settings={settings} lang={lang} />
          )}

          <div className="mt-5 border-t border-dashed border-slate-300 pt-4 text-center text-xs leading-relaxed text-slate-600">
            {settings.receiptFooter}
          </div>
        </div>
      </div>
    </div>
  );
}

function SaleReceiptBody({
  invoice,
  settings,
  lang,
}: {
  invoice: SaleInvoice;
  settings: ShopSettings;
  lang: Language;
}) {
  const activeBranch = invoice.branch ?? settings.defaultBranch ?? 'branch1';
  const branchAddress = getBranchAddress(activeBranch, settings);
  const invoicePayments = getInvoicePayments(invoice);
  const hasMultiPayment = invoicePayments.length > 1;
  const showReceivedAndChange =
    invoice.changeAmount > 0 ||
    invoice.amountReceived > invoice.total ||
    (invoice.paymentMethod === 'cash' && invoice.amountReceived > 0) ||
    hasMultiPayment;
  return (
    <div className="mt-4 space-y-4 text-xs">
      <div className="space-y-1.5 border-b border-dashed border-slate-300 pb-3">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-2">
          <span className="font-medium text-slate-600">
            {t(lang, 'ဘောင်ချာ အမှတ်စဉ်', 'Invoice No.')}
          </span>
          <span className="font-mono text-sm font-bold tracking-wide text-slate-900 tabular-nums">
            {invoice.invoiceNo}
          </span>
        </div>
        <div className="flex items-start justify-between gap-4">
          <span className="shrink-0 text-slate-500">
            {t(lang, 'ဝယ်ယူရာဆိုင်', 'Store / Branch')}
          </span>
          <div className="text-right">
            <div className="font-semibold text-slate-900">
              {settings.shopName} — {getBranchLabel(activeBranch, lang)}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500">
              {branchAddress}
            </div>
          </div>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-slate-500">{t(lang, 'ရက်စွဲ', 'Date')}</span>
          <span className="font-mono font-medium text-slate-800 tabular-nums">
            {formatDateOnly(invoice.createdAt)}
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-slate-500">{t(lang, 'အချိန်', 'Time')}</span>
          <span className="font-mono font-medium text-slate-800 tabular-nums">
            {formatTimeYangon(invoice.createdAt, true)}
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-slate-500">
            {t(lang, 'ဖောက်သည်', 'Customer')}
          </span>
          <span className="text-right font-medium text-slate-900">
            {invoice.customerName}
          </span>
        </div>
        {invoice.customerPhone && (
          <div className="flex justify-between gap-4">
            <span className="text-slate-500">{t(lang, 'ဖုန်း', 'Phone')}</span>
            <span className="font-mono text-slate-700 tabular-nums">
              {invoice.customerPhone}
            </span>
          </div>
        )}
        {(invoice.soldByName || invoice.soldByUsername) && (
          <div className="flex justify-between gap-4">
            <span className="text-slate-500">
              {t(lang, 'အရောင်းစာရေး', 'Cashier')}
            </span>
            <span className="text-right font-medium text-slate-800">
              {invoice.soldByName || invoice.soldByUsername}
              {invoice.soldByName && invoice.soldByUsername
                ? ` (@${invoice.soldByUsername})`
                : ''}
            </span>
          </div>
        )}
        {invoice.status === 'voided' && (
          <div className="flex justify-between gap-4 font-semibold text-red-700">
            <span>{t(lang, 'အခြေအနေ', 'Status')}</span>
            <span>{t(lang, 'ပယ်ဖျက်ပြီး (VOID)', 'VOIDED')}</span>
          </div>
        )}
      </div>

      <div className="space-y-3 border-b border-dashed border-slate-300 pb-3">
        {invoice.items.map((item, idx) => {
          const specs = formatSpecs(item.storage, item.ram);
          const categoryText = item.category ? CATEGORY_LABELS[lang][item.category] : '';
          const metaParts = [
            specs ? `RAM/ROM: ${specs}` : '',
            item.color?.trim() ?? '',
            formatWarranty(item.warrantyMonths, lang),
          ].filter(Boolean);
          const imei1 = item.imei?.trim() ?? '';
          const imei2 = item.imei2?.trim() ?? '';
          return (
            <div key={`${item.productId}-${idx}`} className="space-y-0.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <span className="font-semibold text-slate-900">
                    {item.brand && !item.name.toLowerCase().includes(item.brand.toLowerCase())
                      ? `${item.brand} ${item.name}`
                      : item.name}
                  </span>
                  {(item.sku || categoryText) && (
                    <div className="mt-0.5 font-mono text-[10px] text-slate-500 tabular-nums">
                      {[item.sku ? `SKU: ${item.sku}` : '', categoryText]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  )}
                </div>
                <span className="font-mono font-medium text-slate-900 tabular-nums whitespace-nowrap">
                  {formatMMK(item.unitPrice * item.qty)}
                </span>
              </div>
              <div className="flex items-start justify-between gap-2 text-[11px] text-slate-600">
                <span>{metaParts.join(' · ')}</span>
                <span className="font-mono tabular-nums whitespace-nowrap">
                  {item.qty} × {item.unitPrice.toLocaleString('en-US')}
                </span>
              </div>
              {imei1 && (
                <div className="font-mono text-[11px] text-slate-700 tabular-nums">
                  {imei2 ? 'IMEI 1' : 'IMEI'}: <span className="font-medium text-slate-900">{imei1}</span>
                </div>
              )}
              {imei2 && (
                <div className="font-mono text-[11px] text-slate-700 tabular-nums">
                  IMEI 2: <span className="font-medium text-slate-900">{imei2}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between">
          <span className="text-slate-500">{t(lang, 'စုစုပေါင်း', 'Subtotal')}</span>
          <span className="font-mono text-slate-800 tabular-nums">
            {formatMMK(invoice.subtotal)}
          </span>
        </div>
        {invoice.discount > 0 && (
          <div className="flex justify-between">
            <span className="text-slate-500">{t(lang, 'လျှော့ဈေး', 'Discount')}</span>
            <span className="font-mono text-red-700 tabular-nums">
              −{formatMMK(invoice.discount)}
            </span>
          </div>
        )}
        <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold">
          <span>{t(lang, 'ကျသင့်ငွေ', 'Total')}</span>
          <span className="font-mono tabular-nums">{formatMMK(invoice.total)}</span>
        </div>
        <div className="flex justify-between gap-4 pt-1">
          <span className="shrink-0 text-slate-500">
            {t(lang, 'ငွေပေးချေမှု', 'Payment')}
          </span>
          <span className="text-right font-medium text-slate-900">
            {formatPaymentSummary(invoice, lang)}
          </span>
        </div>
        {hasMultiPayment && (
          <div className="space-y-1 border-t border-dashed border-slate-200 pt-1.5 pl-2">
            {invoicePayments.map((entry, idx) => (
              <div key={`${entry.method}-${idx}`} className="flex justify-between text-[11px]">
                <span className="text-slate-600">
                  {getPaymentMethodLabel(entry.method, lang)}
                </span>
                <span className="font-mono text-slate-800 tabular-nums">
                  {formatMMK(entry.amount)}
                </span>
              </div>
            ))}
          </div>
        )}
        {(showReceivedAndChange || (Number(invoice.balanceDue) || 0) > 0) && (
          <>
            <div className="flex justify-between pt-0.5">
              <span className="text-slate-500">
                {t(lang, 'စုစုပေါင်း လက်ခံငွေ', 'Paid / Received')}
              </span>
              <span className="font-mono tabular-nums">
                {formatMMK((Number(invoice.balanceDue) || 0) > 0 ? invoice.amountReceived : (invoice.amountReceived || invoice.total))}
              </span>
            </div>
            {(Number(invoice.balanceDue) || 0) > 0 ? (
              <>
                <div className="flex justify-between font-bold text-amber-800">
                  <span>{t(lang, 'ပေးချေရန် ကျန်ငွေ', 'Balance Due')}</span>
                  <span className="font-mono tabular-nums">
                    {formatMMK(Number(invoice.balanceDue) || 0)}
                  </span>
                </div>
                {invoice.dueDate && (
                  <div className="flex justify-between text-[11px] text-amber-700">
                    <span>{t(lang, 'ပြန်ဆပ်ရန်ရက်', 'Due Date')}</span>
                    <span className="font-mono tabular-nums">{invoice.dueDate}</span>
                  </div>
                )}
              </>
            ) : (
              <div className="flex justify-between font-medium">
                <span className="text-slate-600">
                  {t(lang, 'ပြန်အမ်းငွေ', 'Change')}
                </span>
                <span className="font-mono text-emerald-700 tabular-nums">
                  {formatMMK(invoice.changeAmount)}
                </span>
              </div>
            )}
          </>
        )}
        {invoice.note && (
          <div className="pt-2 text-[11px] text-slate-600">
            {t(lang, 'မှတ်ချက်', 'Note')}: {invoice.note}
          </div>
        )}
      </div>
    </div>
  );
}

function RepairReceiptBody({
  ticket,
  settings,
  lang,
}: {
  ticket: RepairTicket;
  settings: ShopSettings;
  lang: Language;
}) {
  const activeBranch = ticket.branch ?? settings.defaultBranch ?? 'branch1';
  const branchAddress = getBranchAddress(activeBranch, settings);
  const isCompleted = ticket.status === 'delivered';
  const finalFee = ticket.estimatedCost;
  const balance = isCompleted ? 0 : Math.max(0, ticket.estimatedCost - ticket.deposit);
  return (
    <div className="mt-4 space-y-4 text-xs">
      <div className="text-center">
        <p className="text-[11px] font-bold tracking-wider text-slate-800 uppercase">
          {isCompleted
            ? t(lang, 'ပြုပြင်ရေး ဝန်ဆောင်မှုဘောင်ချာ', 'Repair Service Receipt')
            : t(lang, 'ပြုပြင်ရေး လက်ခံဘောင်ချာ', 'Repair Claim Slip')}
        </p>
      </div>

      <div className="space-y-1.5 border-b border-dashed border-slate-300 pb-3">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-2">
          <span className="font-medium text-slate-600">
            {t(lang, 'ဘောင်ချာ အမှတ်စဉ်', 'Ticket No.')}
          </span>
          <span className="font-mono text-sm font-bold tracking-wide text-slate-900 tabular-nums">
            {ticket.ticketNo}
          </span>
        </div>
        <div className="flex items-start justify-between gap-4">
          <span className="shrink-0 text-slate-500">
            {t(lang, 'လက်ခံရာဆိုင်', 'Store / Branch')}
          </span>
          <div className="text-right">
            <div className="font-semibold text-slate-900">
              {settings.shopName} — {getBranchLabel(activeBranch, lang)}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500">
              {branchAddress}
            </div>
          </div>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-slate-500">{t(lang, 'လက်ခံရက်စွဲ', 'Date')}</span>
          <span className="font-mono font-medium text-slate-800 tabular-nums">
            {formatDateOnly(ticket.createdAt)}
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-slate-500">{t(lang, 'အချိန်', 'Time')}</span>
          <span className="font-mono font-medium text-slate-800 tabular-nums">
            {formatTimeYangon(ticket.createdAt, true)}
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-slate-500">{t(lang, 'အခြေအနေ', 'Status')}</span>
          <span className="font-semibold text-slate-900">
            {REPAIR_STATUS_LABELS[lang][ticket.status]}
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-slate-500">{t(lang, 'ဖောက်သည်', 'Customer')}</span>
          <span className="text-right font-medium text-slate-900">
            {ticket.customerName}
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-slate-500">{t(lang, 'ဖုန်း', 'Phone')}</span>
          <span className="font-mono text-slate-700 tabular-nums">
            {ticket.customerPhone}
          </span>
        </div>
      </div>

      <div className="space-y-1.5 border-b border-dashed border-slate-300 pb-3">
        <div className="flex justify-between gap-4">
          <span className="text-slate-500">{t(lang, 'စက်အမျိုးအစား', 'Device')}</span>
          <span className="font-semibold text-slate-900">
            {ticket.deviceBrand} {ticket.deviceModel}
          </span>
        </div>
        <div className="pt-1">
          <span className="text-slate-500">{t(lang, 'ပျက်စီးမှုအခြေအနေ', 'Issue')}:</span>
          <p className="mt-0.5 font-medium text-slate-900">{ticket.issue}</p>
        </div>
        <div className="flex justify-between gap-4 pt-1">
          <span className="text-slate-500">{t(lang, 'ပြန်ပေးမည့်နေ့', 'Ready Date')}</span>
          <span className="font-mono font-medium text-slate-800 tabular-nums">
            {formatDateOnly(ticket.promisedDate)}
          </span>
        </div>
        {ticket.technician && (
          <div className="flex justify-between gap-4">
            <span className="text-slate-500">{t(lang, 'ပညာရှင်', 'Technician')}</span>
            <span className="text-slate-800">{ticket.technician}</span>
          </div>
        )}
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between">
          <span className="text-slate-500">
            {isCompleted
              ? t(lang, 'ကျသင့်ငွေ', 'Service Total')
              : t(lang, 'ခန့်မှန်းကျသင့်ငွေ', 'Estimated Cost')}
          </span>
          <span className="font-mono text-slate-900 tabular-nums">
            {formatMMK(finalFee)}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-500">{t(lang, 'စရန်ငွေ', 'Deposit')}</span>
          <span className="font-mono text-slate-900 tabular-nums">
            {formatMMK(ticket.deposit)}
          </span>
        </div>
        {ticket.paymentMethod && (
          <div className="flex justify-between">
            <span className="text-slate-500">
              {t(lang, 'ငွေပေးချေမှု', 'Payment')}
            </span>
            <span className="font-medium text-slate-900">
              {getPaymentMethodLabel(ticket.paymentMethod, lang)}
            </span>
          </div>
        )}
        <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold">
          <span>{t(lang, 'ကျန်ငွေ', 'Balance Due')}</span>
          <span className="font-mono tabular-nums">{formatMMK(balance)}</span>
        </div>
        {ticket.notes && (
          <div className="pt-2 text-[11px] text-slate-600">
            {t(lang, 'မှတ်ချက်', 'Notes')}: {ticket.notes}
          </div>
        )}
      </div>

      <div className="space-y-1 border-t border-dashed border-slate-300 pt-3 text-[11px] leading-relaxed text-slate-600">
        <p>
          •{' '}
          {t(
            lang,
            'ဖုန်းပြန်လာယူသည့်အခါ ဤဘောင်ချာအား မဖြစ်မနေ ယူဆောင်လာပေးပါ။',
            'Please present this claim slip when collecting your device.',
          )}
        </p>
        <p>
          •{' '}
          {t(
            lang,
            'မပြုပြင်မီ ဖုန်းအတွင်းရှိ အရေးကြီးဒေတာများကို ကြိုတင် Backup ပြုလုပ်ထားပေးပါ။',
            'Please back up important data prior to repair service.',
          )}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-6 pt-5 text-center text-[11px] text-slate-500">
        <div>
          <div className="h-8 border-b border-slate-300" />
          <p className="mt-1.5">{t(lang, 'ဖောက်သည်လက်မှတ်', 'Customer Sign')}</p>
        </div>
        <div>
          <div className="h-8 border-b border-slate-300" />
          <p className="mt-1.5">{t(lang, 'လက်ခံသူလက်မှတ်', 'Receiver Sign')}</p>
        </div>
      </div>
    </div>
  );
}
