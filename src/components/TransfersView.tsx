import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Download,
  Info,
  Package,
  Search,
  Trash2,
} from 'lucide-react';
import { isProductVisibleToBranch } from '../lib/auth';
import {
  downloadFile,
  escapeCsvCell,
  formatDateTime,
  formatSpecs,
  getBranchLabel,
} from '../lib/format';
import { t } from '../lib/i18n';
import type { Language, Product, ShopBranch, StockTransfer } from '../types/shop';
import { ConfirmDialog } from './ConfirmDialog';

interface TransfersViewProps {
  products: Product[];
  transfers: StockTransfer[];
  lang: Language;
  onCreateTransfer: (payload: {
    sourceProduct: Product;
    fromBranch: ShopBranch;
    toBranch: ShopBranch;
    qty: number;
    note?: string;
  }) => Promise<string | null>;
  onDeleteTransfer: (transferId: string) => void;
}

export function TransfersView({
  products,
  transfers,
  lang,
  onCreateTransfer,
  onDeleteTransfer,
}: TransfersViewProps) {
  const [fromBranch, setFromBranch] = useState<ShopBranch>('branch1');
  const [selectedProductId, setSelectedProductId] = useState('');
  const [qtyInput, setQtyInput] = useState('1');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const [search, setSearch] = useState('');
  const [directionFilter, setDirectionFilter] = useState<'all' | 'b1_to_b2' | 'b2_to_b1'>('all');
  const [pendingDelete, setPendingDelete] = useState<StockTransfer | null>(null);

  const toBranch: ShopBranch = fromBranch === 'branch1' ? 'branch2' : 'branch1';

  const sourceProducts = useMemo(() => {
    return products
      .filter((p) => isProductVisibleToBranch(p, fromBranch))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [products, fromBranch]);

  const selectedProduct = useMemo(
    () => sourceProducts.find((p) => p.id === selectedProductId) ?? null,
    [sourceProducts, selectedProductId],
  );

  const filteredTransfers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transfers.filter((tr) => {
      if (directionFilter === 'b1_to_b2' && !(tr.fromBranch === 'branch1' && tr.toBranch === 'branch2')) {
        return false;
      }
      if (directionFilter === 'b2_to_b1' && !(tr.fromBranch === 'branch2' && tr.toBranch === 'branch1')) {
        return false;
      }
      if (!q) return true;
      return (
        tr.productName.toLowerCase().includes(q) ||
        tr.sku.toLowerCase().includes(q) ||
        (tr.note ?? '').toLowerCase().includes(q) ||
        (tr.transferredByName ?? '').toLowerCase().includes(q)
      );
    });
  }, [transfers, search, directionFilter]);

  const stats = useMemo(() => {
    let totalUnits = 0;
    let b1ToB2Count = 0;
    let b2ToB1Count = 0;
    for (const tr of transfers) {
      totalUnits += tr.qty;
      if (tr.fromBranch === 'branch1' && tr.toBranch === 'branch2') b1ToB2Count += 1;
      else if (tr.fromBranch === 'branch2' && tr.toBranch === 'branch1') b2ToB1Count += 1;
    }
    return { totalEntries: transfers.length, totalUnits, b1ToB2Count, b2ToB1Count };
  }, [transfers]);

  const handleSwapDirection = () => {
    setFromBranch((prev) => (prev === 'branch1' ? 'branch2' : 'branch1'));
    setSelectedProductId('');
    setFormError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!selectedProduct) {
      setFormError(
        t(lang, 'လွှဲပြောင်းမည့် ကုန်ပစ္စည်းကို အရင်ရွေးချယ်ပါ။', 'Please select a product to transfer.'),
      );
      return;
    }
    const qty = Math.round(Number(qtyInput) || 0);
    if (qty < 1) {
      setFormError(t(lang, 'အရေအတွက်သည် ၁ နှင့်အထက် ဖြစ်ရပါမည်။', 'Quantity must be at least 1.'));
      return;
    }
    if (qty > selectedProduct.stock) {
      setFormError(
        t(
          lang,
          `လက်ကျန် မလုံလောက်ပါ (${selectedProduct.stock} ခုသာ ရှိသည်)။`,
          `Insufficient stock (${selectedProduct.stock} available).`,
        ),
      );
      return;
    }
    setSubmitting(true);
    try {
      const err = await onCreateTransfer({
        sourceProduct: selectedProduct,
        fromBranch,
        toBranch,
        qty,
        note: note.trim() || undefined,
      });
      if (err) {
        setFormError(err);
      } else {
        setSelectedProductId('');
        setQtyInput('1');
        setNote('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleExportCsv = () => {
    const header = [
      'Date',
      'From Branch',
      'To Branch',
      'SKU',
      'Product',
      'Qty',
      'Stock Mode',
      'Note',
      'Recorded By',
    ];
    const rows = filteredTransfers.map((tr) => [
      escapeCsvCell(formatDateTime(tr.createdAt)),
      escapeCsvCell(getBranchLabel(tr.fromBranch, 'en')),
      escapeCsvCell(getBranchLabel(tr.toBranch, 'en')),
      escapeCsvCell(tr.sku),
      escapeCsvCell(tr.productName),
      escapeCsvCell(tr.qty),
      escapeCsvCell(tr.sharedStock ? 'Shared (Both)' : 'Moved Branch Stock'),
      escapeCsvCell(tr.note ?? ''),
      escapeCsvCell(tr.transferredByName ?? ''),
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    downloadFile(
      `\uFEFF${csv}`,
      `winn-stock-transfers-${new Date().toISOString().slice(0, 10)}.csv`,
      'text/csv;charset=utf-8;',
    );
  };

  const isSelectedShared = selectedProduct ? (selectedProduct.branch ?? 'both') === 'both' : false;

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="glass-card rounded-2xl p-4">
          <p className="text-[11px] font-medium text-zinc-500">
            {t(lang, 'လွှဲပြောင်းမှတ်တမ်း စုစုပေါင်း', 'Total Transfers')}
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-zinc-900 tabular-nums">
            {stats.totalEntries}
          </p>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <p className="text-[11px] font-medium text-zinc-500">
            {t(lang, 'လွှဲပြောင်းပြီး အရေအတွက်', 'Total Units Moved')}
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-orange-600 tabular-nums">
            {stats.totalUnits}
          </p>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <p className="text-[11px] font-medium text-zinc-500">
            {t(lang, 'ဆိုင်ခွဲ (၁) → (၂)', 'Branch 1 → Branch 2')}
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-zinc-900 tabular-nums">
            {stats.b1ToB2Count}
          </p>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <p className="text-[11px] font-medium text-zinc-500">
            {t(lang, 'ဆိုင်ခွဲ (၂) → (၁)', 'Branch 2 → Branch 1')}
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-zinc-900 tabular-nums">
            {stats.b2ToB1Count}
          </p>
        </div>
      </div>

      {/* New Transfer Form */}
      <form onSubmit={(e) => void handleSubmit(e)} className="glass-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-zinc-900">
              {t(lang, 'ပစ္စည်းလွှဲပြောင်းမှု အသစ်မှတ်တမ်းတင်မည်', 'Record New Branch Transfer')}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              {t(
                lang,
                'ဆိုင်ခွဲ (၁) နှင့် ဆိုင်ခွဲ (၂) အကြား လက်ကျန်ပစ္စည်း ရွှေ့ပြောင်းမှုကို မှတ်တမ်းတင်ပါ။',
                'Move stock between Branch 1 and Branch 2 with automatic audit logging.',
              )}
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-orange-200 bg-orange-50/70 px-3 py-1.5">
            <span className="text-xs font-semibold text-orange-800 whitespace-nowrap">
              {getBranchLabel(fromBranch, lang)}
            </span>
            <ArrowRight className="h-3.5 w-3.5 text-orange-500" aria-hidden="true" />
            <span className="text-xs font-semibold text-orange-800 whitespace-nowrap">
              {getBranchLabel(toBranch, lang)}
            </span>
            <button
              type="button"
              onClick={handleSwapDirection}
              className="ml-1 inline-flex items-center gap-1 rounded-lg border border-orange-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-orange-700 transition-colors hover:bg-orange-100 whitespace-nowrap"
            >
              <ArrowLeftRight className="h-3 w-3" aria-hidden="true" />
              {t(lang, 'လမ်းကြောင်းပြောင်း', 'Swap')}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="md:col-span-5">
            <label className="mb-1 block text-xs font-medium text-zinc-700">
              {t(lang, 'ကုန်ပစ္စည်း ရွေးပါ', 'Product')} ({getBranchLabel(fromBranch, lang)})
            </label>
            <select
              value={selectedProductId}
              onChange={(e) => {
                setSelectedProductId(e.target.value);
                setFormError('');
              }}
              className="min-h-[42px] w-full rounded-xl border border-zinc-200 bg-white px-3 text-xs text-zinc-900 focus:border-orange-500 focus:outline-none"
            >
              <option value="">
                {t(lang, '-- ပစ္စည်း ရွေးချယ်ပါ --', '-- Select a product --')}
              </option>
              {sourceProducts.map((p) => {
                const scopeLabel =
                  (p.branch ?? 'both') === 'both'
                    ? t(lang, 'ဘုံစတော့', 'Shared')
                    : getBranchLabel(p.branch as ShopBranch, lang);
                const spec = formatSpecs(p.storage, p.ram);
                return (
                  <option key={p.id} value={p.id}>
                    {p.sku} · {p.brand} {p.name}
                    {spec ? ` (${spec})` : ''} — {p.stock} {t(lang, 'ခု', 'pcs')} [{scopeLabel}]
                  </option>
                );
              })}
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-medium text-zinc-700">
              {t(lang, 'အရေအတွက်', 'Qty')}
            </label>
            <input
              type="number"
              min={1}
              max={selectedProduct ? Math.max(1, selectedProduct.stock) : 999999}
              step={1}
              value={qtyInput}
              onChange={(e) => {
                setQtyInput(e.target.value);
                setFormError('');
              }}
              className="min-h-[42px] w-full rounded-xl border border-zinc-200 bg-white px-3 font-mono text-xs text-zinc-900 focus:border-orange-500 focus:outline-none tabular-nums"
            />
          </div>

          <div className="md:col-span-3">
            <label className="mb-1 block text-xs font-medium text-zinc-700">
              {t(lang, 'မှတ်ချက် (ထည့်နိုင်)', 'Note (optional)')}
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t(lang, 'ဥပမာ- ဖောက်သည်မှာထားလို့...', 'e.g. Customer request...')}
              className="min-h-[42px] w-full rounded-xl border border-zinc-200 bg-white px-3 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-orange-500 focus:outline-none"
            />
          </div>

          <div className="flex items-end md:col-span-2">
            <button
              type="submit"
              disabled={submitting || !selectedProduct || selectedProduct.stock <= 0}
              className="btn-orange inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-semibold disabled:opacity-50 whitespace-nowrap"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
              {submitting
                ? t(lang, 'သိမ်းနေသည်...', 'Saving...')
                : t(lang, 'လွှဲပြောင်းမည်', 'Transfer')}
            </button>
          </div>
        </div>

        <div className="flex items-start gap-2 rounded-xl border border-sky-200/70 bg-sky-50/60 px-3 py-2 text-[11px] text-sky-900">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-600" aria-hidden="true" />
          <p>
            {isSelectedShared
              ? t(
                  lang,
                  'ဤပစ္စည်းသည် ဆိုင်ခွဲ ၂ ခုလုံး ဘုံသုံးစတော့ (Shared) ဖြစ်သောကြောင့် လက်ကျန်အရေအတွက် မပြောင်းဘဲ လွှဲပြောင်းမှတ်တမ်း (Log) အဖြစ်သာ သိမ်းဆည်းပါမည်။',
                  'This item uses shared stock across both branches, so the transfer will be recorded in the audit log without changing the total count.',
                )
              : t(
                  lang,
                  'ဆိုင်ခွဲသီးသန့် (Branch-only) ပစ္စည်းဖြစ်ပါက မူရင်းဆိုင်ခွဲမှ နှုတ်ပြီး လက်ခံမည့်ဆိုင်ခွဲ SKU တူ ပစ္စည်းထဲသို့ အလိုအလျောက် ပေါင်းထည့်ပေးပါမည် (မရှိသေးပါက အသစ်ခွဲဆောက်ပေးပါမည်)။',
                  'For branch-specific items, stock is deducted from the source branch and added to the matching SKU in the destination branch (or cloned automatically).',
                )}
          </p>
        </div>

        {formError && <p className="text-xs font-medium text-red-700">{formError}</p>}
      </form>

      {/* Transfer History */}
      <div className="glass-card overflow-hidden rounded-2xl">
        <div className="flex flex-col gap-3 border-b border-zinc-200/70 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1 max-w-sm">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t(lang, 'ပစ္စည်း၊ SKU၊ မှတ်ချက် ရှာမည်...', 'Search product, SKU, note...')}
                className="min-h-[38px] w-full rounded-xl border border-zinc-200 bg-white pr-3 pl-9 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-orange-500 focus:outline-none"
              />
            </div>

            <select
              value={directionFilter}
              onChange={(e) =>
                setDirectionFilter(e.target.value as 'all' | 'b1_to_b2' | 'b2_to_b1')
              }
              className="min-h-[38px] rounded-xl border border-zinc-200 bg-white px-3 text-xs text-zinc-800 focus:border-orange-500 focus:outline-none"
            >
              <option value="all">{t(lang, 'လမ်းကြောင်း အားလုံး', 'All Directions')}</option>
              <option value="b1_to_b2">{t(lang, 'ဆိုင်ခွဲ (၁) → (၂)', 'Branch 1 → Branch 2')}</option>
              <option value="b2_to_b1">{t(lang, 'ဆိုင်ခွဲ (၂) → (၁)', 'Branch 2 → Branch 1')}</option>
            </select>
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredTransfers.length === 0}
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 text-xs font-semibold text-zinc-700 transition-colors hover:bg-zinc-50 disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            {t(lang, 'CSV ထုတ်မည်', 'Export CSV')}
          </button>
        </div>

        {filteredTransfers.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-zinc-100 text-zinc-400">
              <Package className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="text-sm font-semibold text-zinc-700">
              {t(lang, 'လွှဲပြောင်းမှတ်တမ်း မရှိသေးပါ', 'No stock transfers yet')}
            </p>
            <p className="max-w-sm text-xs text-zinc-500">
              {t(
                lang,
                'အထက်ပါ ဖောင်မှတစ်ဆင့် ဆိုင်ခွဲ (၁) နှင့် ဆိုင်ခွဲ (၂) အကြား ပစ္စည်းလွှဲပြောင်းမှုကို မှတ်တမ်းတင်နိုင်ပါသည်။',
                'Use the form above to record stock movement between branches.',
              )}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="border-b border-zinc-200/70 bg-zinc-50/70 text-[11px] font-semibold text-zinc-500 uppercase">
                <tr>
                  <th className="px-4 py-3">{t(lang, 'ရက်စွဲ / အချိန်', 'Date / Time')}</th>
                  <th className="px-4 py-3">{t(lang, 'လမ်းကြောင်း', 'Route')}</th>
                  <th className="px-4 py-3">{t(lang, 'ပစ္စည်း / SKU', 'Product / SKU')}</th>
                  <th className="px-4 py-3 text-right">{t(lang, 'အရေအတွက်', 'Qty')}</th>
                  <th className="px-4 py-3">{t(lang, 'ပုံစံ', 'Stock Mode')}</th>
                  <th className="px-4 py-3">{t(lang, 'မှတ်ချက်', 'Note')}</th>
                  <th className="px-4 py-3">{t(lang, 'မှတ်တမ်းတင်သူ', 'Recorded By')}</th>
                  <th className="px-4 py-3 text-right">{t(lang, 'လုပ်ဆောင်ချက်', 'Action')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {filteredTransfers.map((tr) => (
                  <tr key={tr.id} className="hover:bg-orange-50/35 transition-colors">
                    <td className="px-4 py-3 font-mono text-[11px] text-zinc-600 tabular-nums whitespace-nowrap">
                      {formatDateTime(tr.createdAt)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 rounded-lg bg-orange-50 px-2 py-1 text-[11px] font-semibold text-orange-800">
                        {getBranchLabel(tr.fromBranch, lang)}
                        <ArrowRight className="h-3 w-3 text-orange-500" aria-hidden="true" />
                        {getBranchLabel(tr.toBranch, lang)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-zinc-900">{tr.productName}</p>
                      <p className="font-mono text-[11px] text-zinc-500">{tr.sku}</p>
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-zinc-900 tabular-nums">
                      {tr.qty}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex rounded-lg px-2 py-0.5 text-[11px] font-medium ${
                          tr.sharedStock
                            ? 'bg-sky-50 text-sky-700'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {tr.sharedStock
                          ? t(lang, 'ဘုံစတော့ (Log)', 'Shared (Log)')
                          : t(lang, 'စတော့ရွှေ့ပြီး', 'Moved Stock')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-zinc-600 max-w-[180px] truncate">
                      {tr.note || '—'}
                    </td>
                    <td className="px-4 py-3 text-zinc-600 whitespace-nowrap">
                      {tr.transferredByName || '—'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setPendingDelete(tr)}
                        title={t(lang, 'မှတ်တမ်းဖျက်မည်', 'Delete transfer log')}
                        aria-label={t(lang, 'မှတ်တမ်းဖျက်မည်', 'Delete transfer log')}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title={t(lang, 'လွှဲပြောင်းမှတ်တမ်း ဖျက်မည်လား?', 'Delete transfer log?')}
        message={t(
          lang,
          `ဤမှတ်တမ်း (${pendingDelete?.productName ?? ''} · ${pendingDelete?.qty ?? 0} ခု) ကို ဖျက်လိုက်ပါက မှတ်တမ်းစာရင်းမှသာ ဖယ်ရှားမည်ဖြစ်ပြီး လက်ကျန်စတော့ကို ပြန်လည်ပြင်ဆင်မည်မဟုတ်ပါ။`,
          `This removes the log entry for ${pendingDelete?.productName ?? ''} (${pendingDelete?.qty ?? 0} pcs) only. Product stock counts will not be reversed.`,
        )}
        confirmLabel={t(lang, 'ဖျက်မည်', 'Delete')}
        cancelLabel={t(lang, 'မဖျက်တော့ပါ', 'Cancel')}
        danger
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) {
            onDeleteTransfer(pendingDelete.id);
          }
          setPendingDelete(null);
        }}
      />
    </div>
  );
}
