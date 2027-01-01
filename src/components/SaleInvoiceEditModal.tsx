import { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import {
  PAYMENT_LABELS,
  calculatePaymentSettlement,
  formatMMK,
  fromYangonDateTimeInput,
  getBranchLabel,
  getInvoicePayments,
  getPaymentMethodLabel,
  toYangonDateTimeInput,
} from '../lib/format';
import { formatWarranty, t } from '../lib/i18n';
import type {
  InvoiceStatus,
  Language,
  PaymentEntry,
  PaymentMethod,
  Product,
  SaleInvoice,
  SaleInvoiceItem,
  ShopBranch,
  WarrantyMonths,
} from '../types/shop';

interface SaleInvoiceEditModalProps {
  invoice: SaleInvoice | null;
  products: Product[];
  lang: Language;
  onSave: (updated: SaleInvoice) => void;
  onClose: () => void;
}

const PAYMENT_METHODS = Object.keys(PAYMENT_LABELS) as PaymentMethod[];

export function SaleInvoiceEditModal({
  invoice,
  products,
  lang,
  onSave,
  onClose,
}: SaleInvoiceEditModalProps) {
  const [branch, setBranch] = useState<ShopBranch>('branch1');
  const [dateTimeInput, setDateTimeInput] = useState('');
  const [status, setStatus] = useState<InvoiceStatus>('completed');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [note, setNote] = useState('');
  const [discountInput, setDiscountInput] = useState('0');
  const [items, setItems] = useState<SaleInvoiceItem[]>([]);
  const [payments, setPayments] = useState<PaymentEntry[]>([]);
  const [addProductId, setAddProductId] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!invoice) return;
    setBranch(invoice.branch ?? 'branch1');
    setDateTimeInput(toYangonDateTimeInput(invoice.createdAt));
    setStatus(invoice.status);
    setCustomerName(invoice.customerName);
    setCustomerPhone(invoice.customerPhone);
    setNote(invoice.note ?? '');
    setDiscountInput(String(invoice.discount || 0));
    setItems(invoice.items.map((item) => ({ ...item })));
    const existingPayments = getInvoicePayments(invoice);
    setPayments(
      existingPayments.length > 0
        ? existingPayments.map((p) => ({ ...p }))
        : [{ method: invoice.paymentMethod, amount: invoice.total }],
    );
    setAddProductId('');
    setError('');
  }, [invoice]);

  const subtotal = useMemo(
    () =>
      items.reduce(
        (sum, item) =>
          sum + Math.max(0, Math.round(item.unitPrice || 0)) * Math.max(1, Math.round(item.qty || 1)),
        0,
      ),
    [items],
  );
  const costTotal = useMemo(
    () =>
      items.reduce(
        (sum, item) =>
          sum + Math.max(0, Math.round(item.costPrice || 0)) * Math.max(1, Math.round(item.qty || 1)),
        0,
      ),
    [items],
  );
  const discount = Math.max(0, Number.parseInt(discountInput, 10) || 0);
  const total = Math.max(0, subtotal - discount);

  const settlement = useMemo(
    () => calculatePaymentSettlement(payments, total),
    [payments, total],
  );

  if (!invoice) return null;

  const updateItem = (idx: number, patch: Partial<SaleInvoiceItem>) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
    setError('');
  };

  const removeItem = (idx: number) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((_, i) => i !== idx));
    setError('');
  };

  const handleAddProductItem = () => {
    if (!addProductId) return;
    const p = products.find((prod) => prod.id === addProductId);
    if (!p) return;
    setItems((prev) => [
      ...prev,
      {
        productId: p.id,
        sku: p.sku,
        brand: p.brand,
        name: p.name,
        category: p.category,
        ram: p.ram,
        storage: p.storage,
        color: p.color,
        unitPrice: p.sellPrice,
        costPrice: p.costPrice,
        qty: 1,
        imei: p.imei ?? '',
        imei2: p.imei2 ?? '',
        warrantyMonths: p.defaultWarrantyMonths,
      },
    ]);
    setAddProductId('');
    setError('');
  };

  const updatePayment = (idx: number, patch: Partial<PaymentEntry>) => {
    setPayments((prev) => prev.map((p, i) => (i === idx ? { ...p, ...patch } : p)));
    setError('');
  };

  const addPaymentRow = () => {
    const used = new Set(payments.map((p) => p.method));
    const nextMethod = PAYMENT_METHODS.find((m) => !used.has(m)) ?? 'cash';
    const remaining = Math.max(
      0,
      total - payments.reduce((sum, p) => sum + (Number.isFinite(p.amount) ? p.amount : 0), 0),
    );
    setPayments((prev) => [...prev, { method: nextMethod, amount: remaining }]);
  };

  const removePaymentRow = (idx: number) => {
    if (payments.length <= 1) return;
    setPayments((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleMatchTotal = () => {
    if (payments.length === 0) {
      setPayments([{ method: 'cash', amount: total }]);
      return;
    }
    if (payments.length === 1) {
      setPayments([{ ...payments[0], amount: total }]);
      return;
    }
    const othersSum = payments
      .slice(0, -1)
      .reduce((sum, p) => sum + Math.max(0, Math.round(p.amount || 0)), 0);
    const lastAmount = Math.max(0, total - othersSum);
    setPayments((prev) =>
      prev.map((p, i) => (i === prev.length - 1 ? { ...p, amount: lastAmount } : p)),
    );
    setError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) {
      setError(t(lang, 'အနည်းဆုံး ပစ္စည်း (၁) ခု ရှိရပါမည်။', 'At least one item is required.'));
      return;
    }
    const normalizedItems: SaleInvoiceItem[] = items.map((item) => ({
      ...item,
      name: item.name.trim() || item.sku,
      imei: item.imei.trim(),
      imei2: item.imei2?.trim() || undefined,
      unitPrice: Math.max(0, Math.round(Number(item.unitPrice) || 0)),
      costPrice: Math.max(0, Math.round(Number(item.costPrice) || 0)),
      qty: Math.max(1, Math.round(Number(item.qty) || 1)),
    }));
    const nextSubtotal = normalizedItems.reduce((sum, i) => sum + i.unitPrice * i.qty, 0);
    const nextCostTotal = normalizedItems.reduce((sum, i) => sum + i.costPrice * i.qty, 0);
    const nextDiscount = Math.min(nextSubtotal, Math.max(0, Number.parseInt(discountInput, 10) || 0));
    const nextTotal = Math.max(0, nextSubtotal - nextDiscount);

    let normalizedPayments = payments
      .map((p) => ({
        method: p.method,
        amount: Math.max(0, Math.round(Number(p.amount) || 0)),
      }))
      .filter((p) => p.amount > 0);

    if (normalizedPayments.length === 0 && nextTotal > 0) {
      normalizedPayments = [{ method: payments[0]?.method ?? invoice.paymentMethod, amount: nextTotal }];
    }

    const finalSettlement = calculatePaymentSettlement(normalizedPayments, nextTotal);
    if (status === 'completed' && nextTotal > 0 && finalSettlement.remaining > 0) {
      setError(
        t(
          lang,
          `ပေးချေငွေ မပြည့်သေးပါ (${formatMMK(finalSettlement.remaining)} လိုနေသေးသည်)။ "Total နှင့် ညှိမည်" ကို နှိပ်ပါ။`,
          `Payment is short by ${formatMMK(finalSettlement.remaining)}. Click "Match Total" to adjust.`,
        ),
      );
      return;
    }

    const netPayments =
      finalSettlement.netPayments.length > 0
        ? finalSettlement.netPayments
        : [{ method: payments[0]?.method ?? 'cash', amount: nextTotal }];
    const primaryPayment =
      netPayments.find((p) => p.method !== 'cash')?.method ??
      netPayments[0]?.method ??
      'cash';
    const cashAmount = netPayments
      .filter((p) => p.method === 'cash')
      .reduce((sum, p) => sum + p.amount, 0);
    const payAmount = netPayments
      .filter((p) => p.method !== 'cash')
      .reduce((sum, p) => sum + p.amount, 0);

    const updated: SaleInvoice = {
      ...invoice,
      branch,
      createdAt: fromYangonDateTimeInput(dateTimeInput, invoice.createdAt),
      status,
      customerName: customerName.trim() || t(lang, 'Walk-in Customer', 'Walk-in Customer'),
      customerPhone: customerPhone.trim(),
      note: note.trim(),
      items: normalizedItems,
      subtotal: nextSubtotal,
      discount: nextDiscount,
      total: nextTotal,
      costTotal: nextCostTotal,
      paymentMethod: primaryPayment,
      payments: netPayments,
      cashAmount,
      payAmount,
      amountReceived: finalSettlement.totalPaid || nextTotal,
      changeAmount: finalSettlement.change,
    };

    onSave(updated);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/35 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={t(lang, 'အရောင်းဘောင်ချာ ပြင်ဆင်မည်', 'Edit Sale Invoice')}
    >
      <form
        onSubmit={handleSubmit}
        className="glass-modal my-auto w-full max-w-3xl overflow-hidden rounded-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/70 bg-white/45 px-5 py-3.5">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              {t(lang, 'အရောင်းဘောင်ချာ ပြင်ဆင်မည်', 'Edit Sale Invoice')}{' '}
              <span className="font-mono text-orange-600">{invoice.invoiceNo}</span>
            </h3>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {t(
                lang,
                'အရေအတွက် / ပစ္စည်း သို့ အခြေအနေ ပြင်ပါက လက်ကျန်စာရင်းကို အလိုလျှောက် ညှိပေးပါမည်။',
                'Inventory stock and last-sold dates adjust automatically on save.',
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t(lang, 'ပိတ်မည်', 'Close')}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="max-h-[76vh] space-y-5 overflow-y-auto p-5 text-xs">
          {/* Core metadata */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="flex flex-col gap-1.5">
              <span className="font-medium text-slate-700">{t(lang, 'ဆိုင်ခွဲ', 'Branch')}</span>
              <select
                value={branch}
                onChange={(e) => setBranch(e.target.value as ShopBranch)}
                className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-2.5 focus:border-orange-500 focus:outline-none"
              >
                <option value="branch1">{getBranchLabel('branch1', lang)}</option>
                <option value="branch2">{getBranchLabel('branch2', lang)}</option>
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-medium text-slate-700">
                {t(lang, 'ရောင်းချသည့် ရက်/အချိန်', 'Sale Date & Time (MMT)')}
              </span>
              <input
                type="datetime-local"
                value={dateTimeInput}
                onChange={(e) => setDateTimeInput(e.target.value)}
                className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono tabular-nums focus:border-orange-500 focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-medium text-slate-700">{t(lang, 'အခြေအနေ', 'Status')}</span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as InvoiceStatus)}
                className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-2.5 focus:border-orange-500 focus:outline-none"
              >
                <option value="completed">{t(lang, 'ပြီးစီး (Completed)', 'Completed')}</option>
                <option value="voided">{t(lang, 'ပယ်ဖျက်ပြီး (Voided)', 'Voided')}</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5">
              <span className="font-medium text-slate-700">{t(lang, 'ဖောက်သည်အမည်', 'Customer Name')}</span>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Walk-in Customer"
                className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 focus:border-orange-500 focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-medium text-slate-700">{t(lang, 'ဖုန်းနံပါတ်', 'Customer Phone')}</span>
              <input
                type="text"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="09..."
                className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono tabular-nums focus:border-orange-500 focus:outline-none"
              />
            </label>
          </div>

          {/* Line items */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-semibold text-slate-900">
                {t(lang, 'ဝယ်ယူသည့် ပစ္စည်းများ', 'Invoice Items')} ({items.length})
              </h4>
              <div className="flex items-center gap-1.5">
                <select
                  value={addProductId}
                  onChange={(e) => setAddProductId(e.target.value)}
                  className="min-h-[34px] max-w-[240px] rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] focus:border-orange-500 focus:outline-none"
                >
                  <option value="">{t(lang, '+ ပစ္စည်းအသစ် ရွေးထည့်ရန်...', '+ Add product from inventory...')}</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.sku}) — {formatMMK(p.sellPrice)}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleAddProductItem}
                  disabled={!addProductId}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-orange-200 bg-orange-50 px-2.5 text-[11px] font-semibold text-orange-700 hover:bg-orange-100 disabled:opacity-40 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  {t(lang, 'ထည့်မည်', 'Add')}
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              {items.map((item, idx) => (
                <div
                  key={`${item.productId}-${idx}`}
                  className="rounded-xl border border-slate-200/80 bg-white/75 p-3"
                >
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                    <label className="flex flex-col gap-1 sm:col-span-5">
                      <span className="text-[10.5px] font-medium text-slate-500">
                        {t(lang, 'ပစ္စည်းအမည်', 'Item Name')} ({item.sku})
                      </span>
                      <input
                        type="text"
                        value={item.name}
                        onChange={(e) => updateItem(idx, { name: e.target.value })}
                        className="min-h-[34px] rounded-lg border border-slate-200 bg-white px-2.5 focus:border-orange-500 focus:outline-none"
                      />
                    </label>
                    <label className="flex flex-col gap-1 sm:col-span-2">
                      <span className="text-[10.5px] font-medium text-slate-500">
                        {t(lang, 'အရေအတွက်', 'Qty')}
                      </span>
                      <input
                        type="number"
                        min={1}
                        value={item.qty}
                        onChange={(e) =>
                          updateItem(idx, { qty: Math.max(1, Number.parseInt(e.target.value, 10) || 1) })
                        }
                        className="min-h-[34px] rounded-lg border border-slate-200 bg-white px-2.5 font-mono tabular-nums focus:border-orange-500 focus:outline-none"
                      />
                    </label>
                    <label className="flex flex-col gap-1 sm:col-span-4">
                      <span className="text-[10.5px] font-medium text-slate-500">
                        {t(lang, 'တစ်ခုချင်းဈေး (Ks)', 'Unit Price (Ks)')}
                      </span>
                      <input
                        type="number"
                        min={0}
                        value={item.unitPrice}
                        onChange={(e) =>
                          updateItem(idx, {
                            unitPrice: Math.max(0, Number.parseInt(e.target.value, 10) || 0),
                          })
                        }
                        className="min-h-[34px] rounded-lg border border-slate-200 bg-white px-2.5 font-mono tabular-nums focus:border-orange-500 focus:outline-none"
                      />
                    </label>
                    <div className="flex items-end justify-end sm:col-span-1">
                      <button
                        type="button"
                        onClick={() => removeItem(idx)}
                        disabled={items.length <= 1}
                        aria-label={t(lang, 'ပစ္စည်းဖယ်ရှားမည်', 'Remove item')}
                        className="flex h-[34px] w-[34px] items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <label className="flex flex-col gap-1">
                      <span className="text-[10.5px] font-medium text-slate-500">IMEI 1</span>
                      <input
                        type="text"
                        value={item.imei}
                        onChange={(e) => updateItem(idx, { imei: e.target.value })}
                        placeholder="—"
                        className="min-h-[32px] rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-[11px] tabular-nums focus:border-orange-500 focus:outline-none"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[10.5px] font-medium text-slate-500">IMEI 2</span>
                      <input
                        type="text"
                        value={item.imei2 ?? ''}
                        onChange={(e) => updateItem(idx, { imei2: e.target.value })}
                        placeholder="—"
                        className="min-h-[32px] rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-[11px] tabular-nums focus:border-orange-500 focus:outline-none"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[10.5px] font-medium text-slate-500">
                        {t(lang, 'အာမခံ', 'Warranty')}
                      </span>
                      <select
                        value={item.warrantyMonths}
                        onChange={(e) =>
                          updateItem(idx, {
                            warrantyMonths: Number(e.target.value) as WarrantyMonths,
                          })
                        }
                        className="min-h-[32px] rounded-lg border border-slate-200 bg-white px-2 text-[11px] focus:border-orange-500 focus:outline-none"
                      >
                        <option value={12}>{formatWarranty(12, lang)}</option>
                        <option value={6}>{formatWarranty(6, lang)}</option>
                        <option value={3}>{formatWarranty(3, lang)}</option>
                        <option value={0}>{formatWarranty(0, lang)}</option>
                      </select>
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Discount & Totals */}
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200/80 bg-slate-50/75 p-3.5 sm:grid-cols-4">
            <label className="flex flex-col gap-1 sm:col-span-1">
              <span className="font-medium text-slate-700">{t(lang, 'လျှော့ဈေး (Ks)', 'Discount (Ks)')}</span>
              <input
                type="number"
                min={0}
                value={discountInput}
                onChange={(e) => {
                  setDiscountInput(e.target.value);
                  setError('');
                }}
                className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2.5 font-mono tabular-nums focus:border-orange-500 focus:outline-none"
              />
            </label>
            <div className="flex flex-col justify-center">
              <span className="text-[10.5px] text-slate-500">{t(lang, 'မလျှော့မီ စုစုပေါင်း', 'Subtotal')}</span>
              <span className="font-mono text-sm font-semibold text-slate-800 tabular-nums">
                {formatMMK(subtotal)}
              </span>
            </div>
            <div className="flex flex-col justify-center">
              <span className="text-[10.5px] text-slate-500">{t(lang, 'အသားတင် ကျသင့်ငွေ', 'Net Total')}</span>
              <span className="font-mono text-base font-bold text-slate-900 tabular-nums">
                {formatMMK(total)}
              </span>
            </div>
            <div className="flex flex-col justify-center">
              <span className="text-[10.5px] text-slate-500">{t(lang, 'ခန့်မှန်းအမြတ်', 'Est. Profit')}</span>
              <span className="font-mono text-sm font-semibold text-emerald-700 tabular-nums">
                {formatMMK(total - costTotal)}
              </span>
            </div>
          </div>

          {/* Payment breakdown */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-semibold text-slate-900">
                {t(lang, 'ပေးချေမှု အသေးစိတ်', 'Payment Breakdown')}
              </h4>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleMatchTotal}
                  className="min-h-[30px] rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                >
                  {t(lang, 'Total နှင့် ညှိမည်', 'Match Total')}
                </button>
                <button
                  type="button"
                  onClick={addPaymentRow}
                  className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-orange-200 bg-orange-50 px-2.5 text-[11px] font-semibold text-orange-700 hover:bg-orange-100"
                >
                  <Plus className="h-3 w-3" aria-hidden="true" />
                  {t(lang, 'Split ထည့်မည်', 'Add Split')}
                </button>
              </div>
            </div>

            <div className="space-y-2">
              {payments.map((entry, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <select
                    value={entry.method}
                    onChange={(e) =>
                      updatePayment(idx, { method: e.target.value as PaymentMethod })
                    }
                    className="min-h-[36px] flex-1 rounded-lg border border-slate-200 bg-white px-2.5 focus:border-orange-500 focus:outline-none"
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {getPaymentMethodLabel(m, lang)}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={0}
                    value={entry.amount}
                    onChange={(e) =>
                      updatePayment(idx, {
                        amount: Math.max(0, Number.parseInt(e.target.value, 10) || 0),
                      })
                    }
                    className="min-h-[36px] w-44 rounded-lg border border-slate-200 bg-white px-3 font-mono tabular-nums focus:border-orange-500 focus:outline-none"
                  />
                  {payments.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removePaymentRow(idx)}
                      aria-label={t(lang, 'ဖယ်ရှားမည်', 'Remove payment')}
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono tabular-nums text-slate-600">
              <span>
                {t(lang, 'ပေးချေငွေ', 'Paid')}: <strong className="text-slate-900">{formatMMK(settlement.totalPaid)}</strong>
              </span>
              {settlement.remaining > 0 && (
                <span className="text-red-700 font-semibold">
                  {t(lang, 'လိုငွေ', 'Short')}: {formatMMK(settlement.remaining)}
                </span>
              )}
              {settlement.change > 0 && (
                <span className="text-emerald-700 font-semibold">
                  {t(lang, 'ပြန်အမ်းငွေ', 'Change')}: {formatMMK(settlement.change)}
                </span>
              )}
            </div>
          </div>

          {/* Note */}
          <label className="flex flex-col gap-1.5">
            <span className="font-medium text-slate-700">{t(lang, 'မှတ်ချက်', 'Note')}</span>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t(lang, 'ပြင်ဆင်မှု သို့ အရောင်းမှတ်ချက်...', 'Correction or sale note...')}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 focus:border-orange-500 focus:outline-none"
            />
          </label>

          {error && <p className="font-medium text-red-700">{error}</p>}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-white/70 bg-white/45 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            {t(lang, 'ပယ်ဖျက်', 'Cancel')}
          </button>
          <button
            type="submit"
            className="btn-orange min-h-[38px] rounded-xl px-4 py-2 text-xs font-semibold"
          >
            {t(lang, 'ပြင်ဆင်မှု သိမ်းမည်', 'Save Changes')}
          </button>
        </div>
      </form>
    </div>
  );
}
