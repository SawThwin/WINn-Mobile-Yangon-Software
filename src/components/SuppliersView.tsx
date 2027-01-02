import { useMemo, useState } from 'react';
import {
  Download,
  MapPin,
  PackagePlus,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import {
  downloadFile,
  escapeCsvCell,
  formatDateOnly,
  formatMMK,
  formatSpecs,
  generateId,
  getBranchLabel,
} from '../lib/format';
import { t } from '../lib/i18n';
import type { Language, Product, ShopBranch, StockInRecord, Supplier } from '../types/shop';
import { ConfirmDialog } from './ConfirmDialog';

interface SuppliersViewProps {
  products: Product[];
  suppliers: Supplier[];
  stockIns: StockInRecord[];
  lang: Language;
  onSaveSupplier: (supplier: Supplier) => void;
  onDeleteSupplier: (supplierId: string) => void;
  onRecordStockIn: (payload: {
    supplierId?: string | null;
    supplierName: string;
    product: Product;
    qty: number;
    unitCost: number;
    purchasedDate: string;
    note?: string;
    updateCostPrice: boolean;
    syncCostBySku: boolean;
  }) => Promise<string | null>;
  onDeleteStockIn: (stockInId: string) => void;
}

export function SuppliersView({
  products,
  suppliers,
  stockIns,
  lang,
  onSaveSupplier,
  onDeleteSupplier,
  onRecordStockIn,
  onDeleteStockIn,
}: SuppliersViewProps) {
  const [tab, setTab] = useState<'stockin' | 'suppliers'>('stockin');
  const [search, setSearch] = useState('');

  // Stock-In modal state
  const [stockInOpen, setStockInOpen] = useState(false);
  const [siSupplierId, setSiSupplierId] = useState('');
  const [siSupplierName, setSiSupplierName] = useState('');
  const [siProductId, setSiProductId] = useState('');
  const [siQty, setSiQty] = useState('1');
  const [siUnitCost, setSiUnitCost] = useState('');
  const [siDate, setSiDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [siNote, setSiNote] = useState('');
  const [siUpdateCost, setSiUpdateCost] = useState(true);
  const [siSyncSku, setSiSyncSku] = useState(true);
  const [siBusy, setSiBusy] = useState(false);
  const [siError, setSiError] = useState('');

  // Supplier modal state
  const [supplierModalOpen, setSupplierModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [supName, setSupName] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supAddress, setSupAddress] = useState('');
  const [supNotes, setSupNotes] = useState('');
  const [supError, setSupError] = useState('');

  const [pendingDeleteStockIn, setPendingDeleteStockIn] = useState<StockInRecord | null>(null);
  const [pendingDeleteSupplier, setPendingDeleteSupplier] = useState<Supplier | null>(null);

  const sortedProducts = useMemo(
    () => [...products].sort((a, b) => a.name.localeCompare(b.name)),
    [products],
  );

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === siProductId) ?? null,
    [products, siProductId],
  );

  const stats = useMemo(() => {
    let totalUnits = 0;
    let totalSpend = 0;
    for (const r of stockIns) {
      totalUnits += r.qty;
      totalSpend += r.totalCost;
    }
    return {
      supplierCount: suppliers.length,
      entryCount: stockIns.length,
      totalUnits,
      totalSpend,
    };
  }, [suppliers, stockIns]);

  const supplierRollup = useMemo(() => {
    const map = new Map<string, { count: number; totalSpend: number; units: number }>();
    for (const rec of stockIns) {
      const key = rec.supplierId || rec.supplierName.trim().toLowerCase();
      if (!key) continue;
      const cur = map.get(key) ?? { count: 0, totalSpend: 0, units: 0 };
      cur.count += 1;
      cur.totalSpend += rec.totalCost;
      cur.units += rec.qty;
      map.set(key, cur);
    }
    return map;
  }, [stockIns]);

  const filteredStockIns = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return stockIns;
    return stockIns.filter(
      (r) =>
        r.productName.toLowerCase().includes(q) ||
        r.sku.toLowerCase().includes(q) ||
        r.supplierName.toLowerCase().includes(q) ||
        (r.note ?? '').toLowerCase().includes(q),
    );
  }, [stockIns, search]);

  const filteredSuppliers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.phone.toLowerCase().includes(q) ||
        s.address.toLowerCase().includes(q) ||
        s.notes.toLowerCase().includes(q),
    );
  }, [suppliers, search]);

  const openNewStockIn = () => {
    setSiSupplierId('');
    setSiSupplierName('');
    setSiProductId('');
    setSiQty('1');
    setSiUnitCost('');
    setSiDate(new Date().toISOString().slice(0, 10));
    setSiNote('');
    setSiUpdateCost(true);
    setSiSyncSku(true);
    setSiError('');
    setStockInOpen(true);
  };

  const handleSelectProduct = (productId: string) => {
    setSiProductId(productId);
    const matched = products.find((p) => p.id === productId);
    if (matched) {
      setSiUnitCost(String(matched.costPrice));
    }
    setSiError('');
  };

  const handleSubmitStockIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setSiError('');
    if (!selectedProduct) {
      setSiError(t(lang, 'ကုန်ပစ္စည်းကို အရင်ရွေးချယ်ပါ။', 'Please select a product.'));
      return;
    }
    const chosenSupplier = suppliers.find((s) => s.id === siSupplierId);
    const finalSupplierName = (chosenSupplier?.name || siSupplierName).trim();
    if (!finalSupplierName) {
      setSiError(
        t(lang, 'Supplier အမည် ရွေးပါ (သို့) ရိုက်ထည့်ပါ။', 'Select or enter a supplier name.'),
      );
      return;
    }
    const qty = Math.round(Number(siQty) || 0);
    if (qty < 1) {
      setSiError(t(lang, 'အရေအတွက်သည် ၁ နှင့်အထက် ဖြစ်ရပါမည်။', 'Quantity must be at least 1.'));
      return;
    }
    const unitCost = Math.max(0, Math.round(Number(siUnitCost) || 0));
    setSiBusy(true);
    try {
      const err = await onRecordStockIn({
        supplierId: chosenSupplier ? chosenSupplier.id : null,
        supplierName: finalSupplierName,
        product: selectedProduct,
        qty,
        unitCost,
        purchasedDate: siDate || new Date().toISOString().slice(0, 10),
        note: siNote.trim() || undefined,
        updateCostPrice: siUpdateCost,
        syncCostBySku: siSyncSku,
      });
      if (err) {
        setSiError(err);
      } else {
        setStockInOpen(false);
      }
    } finally {
      setSiBusy(false);
    }
  };

  const openAddSupplier = () => {
    setEditingSupplier(null);
    setSupName('');
    setSupPhone('');
    setSupAddress('');
    setSupNotes('');
    setSupError('');
    setSupplierModalOpen(true);
  };

  const openEditSupplier = (supplier: Supplier) => {
    setEditingSupplier(supplier);
    setSupName(supplier.name);
    setSupPhone(supplier.phone);
    setSupAddress(supplier.address);
    setSupNotes(supplier.notes);
    setSupError('');
    setSupplierModalOpen(true);
  };

  const handleSubmitSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = supName.trim();
    if (!cleanName) {
      setSupError(t(lang, 'Supplier အမည် ထည့်ပါ။', 'Supplier name is required.'));
      return;
    }
    const now = new Date().toISOString();
    const record: Supplier = editingSupplier
      ? {
          ...editingSupplier,
          name: cleanName,
          phone: supPhone.trim(),
          address: supAddress.trim(),
          notes: supNotes.trim(),
          updatedAt: now,
        }
      : {
          id: generateId('SUP'),
          name: cleanName,
          phone: supPhone.trim(),
          address: supAddress.trim(),
          notes: supNotes.trim(),
          createdAt: now,
          updatedAt: now,
        };
    onSaveSupplier(record);
    setSupplierModalOpen(false);
  };

  const handleExportStockInCsv = () => {
    const header = [
      'Purchased Date',
      'Supplier',
      'SKU',
      'Product',
      'Branch',
      'Qty',
      'Unit Cost',
      'Total Cost',
      'Cost Updated',
      'Note',
      'Recorded By',
    ];
    const rows = filteredStockIns.map((r) => [
      escapeCsvCell(r.purchasedDate),
      escapeCsvCell(r.supplierName),
      escapeCsvCell(r.sku),
      escapeCsvCell(r.productName),
      escapeCsvCell(r.branch === 'both' ? 'Shared' : getBranchLabel(r.branch as ShopBranch, 'en')),
      escapeCsvCell(r.qty),
      escapeCsvCell(r.unitCost),
      escapeCsvCell(r.totalCost),
      escapeCsvCell(r.costUpdated ? 'Yes' : 'No'),
      escapeCsvCell(r.note ?? ''),
      escapeCsvCell(r.recordedByName ?? ''),
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    downloadFile(
      `\uFEFF${csv}`,
      `winn-stock-in-${new Date().toISOString().slice(0, 10)}.csv`,
      'text/csv;charset=utf-8;',
    );
  };

  const liveLineTotal = Math.max(0, Math.round(Number(siQty) || 0)) * Math.max(0, Math.round(Number(siUnitCost) || 0));

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="glass-card rounded-2xl p-4">
          <p className="text-[11px] font-medium text-zinc-500">
            {t(lang, 'Supplier စုစုပေါင်း', 'Total Suppliers')}
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-zinc-900 tabular-nums">
            {stats.supplierCount}
          </p>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <p className="text-[11px] font-medium text-zinc-500">
            {t(lang, 'ပစ္စည်းအဝင် မှတ်တမ်း', 'Stock-In Entries')}
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-zinc-900 tabular-nums">
            {stats.entryCount}
          </p>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <p className="text-[11px] font-medium text-zinc-500">
            {t(lang, 'ဝယ်ယူပြီး အရေအတွက်', 'Units Purchased')}
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
            {stats.totalUnits}
          </p>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <p className="text-[11px] font-medium text-zinc-500">
            {t(lang, 'စုစုပေါင်း ဝယ်ယူတန်ဖိုး', 'Total Purchase Spend')}
          </p>
          <p className="mt-1 font-mono text-xl font-bold text-orange-600 tabular-nums">
            {formatMMK(stats.totalSpend)}
          </p>
        </div>
      </div>

      {/* Main Container */}
      <div className="glass-card overflow-hidden rounded-2xl">
        {/* Toolbar + Tabs */}
        <div className="flex flex-col gap-3 border-b border-zinc-200/70 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-zinc-200 bg-zinc-50 p-1">
              <button
                type="button"
                onClick={() => {
                  setTab('stockin');
                  setSearch('');
                }}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-all whitespace-nowrap ${
                  tab === 'stockin'
                    ? 'bg-orange-500 text-white shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <PackagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                {t(lang, 'ပစ္စည်းအဝင် မှတ်တမ်း', 'Stock-In History')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('suppliers');
                  setSearch('');
                }}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-all whitespace-nowrap ${
                  tab === 'suppliers'
                    ? 'bg-orange-500 text-white shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                {t(lang, 'Supplier စာရင်း', 'Suppliers')}
              </button>
            </div>

            <div className="relative min-w-[200px] flex-1 max-w-xs">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  tab === 'stockin'
                    ? t(lang, 'ပစ္စည်း၊ SKU၊ Supplier ရှာမည်...', 'Search product, SKU, supplier...')
                    : t(lang, 'Supplier အမည်၊ ဖုန်း ရှာမည်...', 'Search supplier name, phone...')
                }
                className="min-h-[38px] w-full rounded-xl border border-zinc-200 bg-white pr-3 pl-9 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-orange-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {tab === 'stockin' ? (
              <>
                <button
                  type="button"
                  onClick={handleExportStockInCsv}
                  disabled={filteredStockIns.length === 0}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  {t(lang, 'CSV ထုတ်မည်', 'Export CSV')}
                </button>
                <button
                  type="button"
                  onClick={openNewStockIn}
                  className="btn-orange inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-4 text-xs font-semibold whitespace-nowrap"
                >
                  <PackagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                  {t(lang, 'ပစ္စည်းအဝင် ထည့်မည်', 'Record Stock-In')}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={openAddSupplier}
                className="btn-orange inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-4 text-xs font-semibold whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                {t(lang, 'Supplier အသစ်ထည့်မည်', 'Add Supplier')}
              </button>
            )}
          </div>
        </div>

        {/* Tab Body */}
        {tab === 'stockin' ? (
          filteredStockIns.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-zinc-100 text-zinc-400">
                <PackagePlus className="h-5 w-5" aria-hidden="true" />
              </div>
              <p className="text-sm font-semibold text-zinc-700">
                {t(lang, 'ပစ္စည်းအဝင်မှတ်တမ်း မရှိသေးပါ', 'No stock-in records yet')}
              </p>
              <p className="max-w-sm text-xs text-zinc-500">
                {t(
                  lang,
                  'Supplier ထံမှ ပစ္စည်းဝယ်ယူဖြည့်တင်းမှုများကို လက်ကျန်နှင့် ဝယ်ဈေးပါ တစ်ခါတည်း အပ်ဒိတ်လုပ်နိုင်ပါသည်။',
                  'Record purchases from suppliers to increment stock and optionally update cost prices automatically.',
                )}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-xs">
                <thead className="border-b border-zinc-200/70 bg-zinc-50/70 text-[11px] font-semibold text-zinc-500 uppercase">
                  <tr>
                    <th className="px-4 py-3">{t(lang, 'ဝယ်ရက်', 'Date')}</th>
                    <th className="px-4 py-3">{t(lang, 'Supplier', 'Supplier')}</th>
                    <th className="px-4 py-3">{t(lang, 'ပစ္စည်း / SKU', 'Product / SKU')}</th>
                    <th className="px-4 py-3 text-right">{t(lang, 'အရေအတွက်', 'Qty')}</th>
                    <th className="px-4 py-3 text-right">{t(lang, 'တစ်ခုဝယ်ဈေး', 'Unit Cost')}</th>
                    <th className="px-4 py-3 text-right">{t(lang, 'စုစုပေါင်း', 'Total')}</th>
                    <th className="px-4 py-3">{t(lang, 'မှတ်ချက်', 'Note')}</th>
                    <th className="px-4 py-3 text-right">{t(lang, 'လုပ်ဆောင်ချက်', 'Action')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {filteredStockIns.map((rec) => (
                    <tr key={rec.id} className="hover:bg-orange-50/35 transition-colors">
                      <td className="px-4 py-3 font-mono text-[11px] text-zinc-600 tabular-nums whitespace-nowrap">
                        {formatDateOnly(rec.purchasedDate || rec.createdAt)}
                      </td>
                      <td className="px-4 py-3 font-medium text-zinc-900 whitespace-nowrap">
                        {rec.supplierName}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-zinc-900">{rec.productName}</p>
                        <p className="font-mono text-[11px] text-zinc-500">
                          {rec.sku}
                          {rec.costUpdated && (
                            <span className="ml-2 rounded bg-emerald-50 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-emerald-700">
                              {t(lang, 'ဝယ်ဈေး update ပြီး', 'Cost updated')}
                            </span>
                          )}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-emerald-700 tabular-nums">
                        +{rec.qty}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-zinc-700 tabular-nums">
                        {formatMMK(rec.unitCost)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-zinc-900 tabular-nums">
                        {formatMMK(rec.totalCost)}
                      </td>
                      <td className="px-4 py-3 text-zinc-500 max-w-[160px] truncate">
                        {rec.note || '—'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setPendingDeleteStockIn(rec)}
                          title={t(lang, 'မှတ်တမ်းဖျက်မည်', 'Delete record')}
                          aria-label={t(lang, 'မှတ်တမ်းဖျက်မည်', 'Delete record')}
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
          )
        ) : filteredSuppliers.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-zinc-100 text-zinc-400">
              <Truck className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="text-sm font-semibold text-zinc-700">
              {t(lang, 'Supplier စာရင်း မရှိသေးပါ', 'No suppliers added yet')}
            </p>
            <p className="max-w-sm text-xs text-zinc-500">
              {t(
                lang,
                'ပစ္စည်းမှာယူသော ဆိုင်ကြီးများနှင့် ဖုန်းနံပါတ်များကို သိမ်းဆည်းထားနိုင်ပါသည်။',
                'Add your suppliers to track contact details and total purchase spend.',
              )}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-2 xl:grid-cols-3">
            {filteredSuppliers.map((sup) => {
              const metrics =
                supplierRollup.get(sup.id) ??
                supplierRollup.get(sup.name.trim().toLowerCase()) ?? {
                  count: 0,
                  totalSpend: 0,
                  units: 0,
                };
              return (
                <div
                  key={sup.id}
                  className="flex flex-col justify-between rounded-2xl border border-zinc-200/80 bg-white/80 p-4 shadow-xs"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-bold text-zinc-900">{sup.name}</h3>
                        {sup.phone && (
                          <p className="mt-0.5 inline-flex items-center gap-1 font-mono text-[11px] text-zinc-600">
                            <Phone className="h-3 w-3 text-zinc-400" aria-hidden="true" />
                            {sup.phone}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditSupplier(sup)}
                          aria-label={t(lang, 'ပြင်ဆင်မည်', 'Edit supplier')}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDeleteSupplier(sup)}
                          aria-label={t(lang, 'ဖျက်မည်', 'Delete supplier')}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {sup.address && (
                      <p className="flex items-start gap-1.5 text-[11px] text-zinc-500">
                        <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-zinc-400" aria-hidden="true" />
                        <span>{sup.address}</span>
                      </p>
                    )}
                    {sup.notes && <p className="text-[11px] text-zinc-500 line-clamp-2">{sup.notes}</p>}
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-2 border-t border-zinc-100 pt-3 text-[11px]">
                    <div>
                      <span className="block text-zinc-400">
                        {t(lang, 'ဝယ်ယူမှုအကြိမ် / အရေအတွက်', 'Orders / Units')}
                      </span>
                      <span className="font-mono font-semibold text-zinc-800 tabular-nums">
                        {metrics.count} / {metrics.units}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="block text-zinc-400">
                        {t(lang, 'စုစုပေါင်း ဝယ်ငွေ', 'Total Spend')}
                      </span>
                      <span className="font-mono font-bold text-orange-600 tabular-nums">
                        {formatMMK(metrics.totalSpend)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Record Stock-In Modal */}
      {stockInOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleSubmitStockIn(e)}
            className="glass-card max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-zinc-900">
                  {t(lang, 'ပစ္စည်းအဝင် မှတ်တမ်းအသစ်', 'Record Stock-In Purchase')}
                </h3>
                <p className="text-xs text-zinc-500">
                  {t(
                    lang,
                    'လက်ကျန်အရေအတွက် တိုးပေးပြီး ဝယ်ဈေးပါ တစ်ခါတည်း ပြင်ဆင်နိုင်ပါသည်။',
                    'Adds stock automatically and optionally updates cost price.',
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStockInOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  {t(lang, 'Supplier ရွေးချယ်ရန်', 'Select Supplier')}
                </label>
                <select
                  value={siSupplierId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSiSupplierId(id);
                    const matched = suppliers.find((s) => s.id === id);
                    if (matched) setSiSupplierName(matched.name);
                  }}
                  className="min-h-[40px] w-full rounded-xl border border-zinc-200 bg-white px-3 text-xs text-zinc-900 focus:border-orange-500 focus:outline-none"
                >
                  <option value="">
                    {t(lang, '-- ကိုယ်တိုင်ရိုက်ထည့်မည် --', '-- Or type supplier name below --')}
                  </option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                      {s.phone ? ` (${s.phone})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              {!siSupplierId && (
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-zinc-700">
                    {t(lang, 'Supplier အမည်', 'Supplier Name')}
                  </label>
                  <input
                    type="text"
                    value={siSupplierName}
                    onChange={(e) => setSiSupplierName(e.target.value)}
                    placeholder={t(lang, 'ဥပမာ- Mingalar Mobile Wholesale', 'e.g. Mingalar Mobile Wholesale')}
                    className="min-h-[40px] w-full rounded-xl border border-zinc-200 bg-white px-3 text-xs text-zinc-900 focus:border-orange-500 focus:outline-none"
                  />
                </div>
              )}

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  {t(lang, 'ကုန်ပစ္စည်း', 'Product')}
                </label>
                <select
                  value={siProductId}
                  onChange={(e) => handleSelectProduct(e.target.value)}
                  className="min-h-[40px] w-full rounded-xl border border-zinc-200 bg-white px-3 text-xs text-zinc-900 focus:border-orange-500 focus:outline-none"
                >
                  <option value="">{t(lang, '-- ပစ္စည်း ရွေးချယ်ပါ --', '-- Select product --')}</option>
                  {sortedProducts.map((p) => {
                    const spec = formatSpecs(p.storage, p.ram);
                    return (
                      <option key={p.id} value={p.id}>
                        {p.sku} · {p.brand} {p.name}
                        {spec ? ` (${spec})` : ''} — {t(lang, 'လက်ကျန်', 'Stock')}: {p.stock}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  {t(lang, 'အရေအတွက်', 'Quantity')}
                </label>
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={siQty}
                  onChange={(e) => setSiQty(e.target.value)}
                  className="min-h-[40px] w-full rounded-xl border border-zinc-200 bg-white px-3 font-mono text-xs text-zinc-900 focus:border-orange-500 focus:outline-none tabular-nums"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  {t(lang, 'တစ်ခုဝယ်ဈေး (Ks)', 'Unit Cost (Ks)')}
                </label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={siUnitCost}
                  onChange={(e) => setSiUnitCost(e.target.value)}
                  placeholder={selectedProduct ? String(selectedProduct.costPrice) : '0'}
                  className="min-h-[40px] w-full rounded-xl border border-zinc-200 bg-white px-3 font-mono text-xs text-zinc-900 focus:border-orange-500 focus:outline-none tabular-nums"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  {t(lang, 'ဝယ်ယူသည့်ရက်', 'Purchase Date')}
                </label>
                <input
                  type="date"
                  value={siDate}
                  onChange={(e) => setSiDate(e.target.value)}
                  className="min-h-[40px] w-full rounded-xl border border-zinc-200 bg-white px-3 text-xs text-zinc-900 focus:border-orange-500 focus:outline-none"
                />
              </div>

              <div className="flex flex-col justify-end rounded-xl border border-orange-200/70 bg-orange-50/70 px-3 py-2">
                <span className="text-[10px] font-medium text-orange-700 uppercase">
                  {t(lang, 'စုစုပေါင်း ကုန်ကျငွေ', 'Total Purchase Cost')}
                </span>
                <span className="font-mono text-sm font-bold text-orange-800 tabular-nums">
                  {formatMMK(liveLineTotal)}
                </span>
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  {t(lang, 'မှတ်ချက် (ထည့်နိုင်)', 'Note (optional)')}
                </label>
                <input
                  type="text"
                  value={siNote}
                  onChange={(e) => setSiNote(e.target.value)}
                  placeholder={t(lang, 'ဘောင်ချာနံပါတ် / မှတ်ချက်...', 'Invoice ref / note...')}
                  className="min-h-[40px] w-full rounded-xl border border-zinc-200 bg-white px-3 text-xs text-zinc-900 focus:border-orange-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 text-xs">
              <label className="flex cursor-pointer items-center justify-between gap-2">
                <span className="font-medium text-zinc-800">
                  {t(lang, 'ကုန်ပစ္စည်း၏ ဝယ်ဈေး (Cost Price) ကို Update လုပ်မည်', 'Update product cost price')}
                </span>
                <input
                  type="checkbox"
                  checked={siUpdateCost}
                  onChange={(e) => setSiUpdateCost(e.target.checked)}
                  className="h-4 w-4 accent-orange-500"
                />
              </label>
              {siUpdateCost && (
                <label className="flex cursor-pointer items-center justify-between gap-2">
                  <span className="text-zinc-600">
                    {t(lang, 'SKU တူ ဆိုင်ခွဲအားလုံး၏ ဝယ်ဈေးပါ ညှိမည်', 'Sync cost price by SKU across branches')}
                  </span>
                  <input
                    type="checkbox"
                    checked={siSyncSku}
                    onChange={(e) => setSiSyncSku(e.target.checked)}
                    className="h-4 w-4 accent-orange-500"
                  />
                </label>
              )}
            </div>

            {siError && <p className="text-xs font-medium text-red-700">{siError}</p>}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setStockInOpen(false)}
                className="min-h-[40px] rounded-xl border border-zinc-200 bg-white px-4 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
              >
                {t(lang, 'ပိတ်မည်', 'Cancel')}
              </button>
              <button
                type="submit"
                disabled={siBusy}
                className="btn-orange min-h-[40px] rounded-xl px-5 text-xs font-semibold disabled:opacity-50"
              >
                {siBusy
                  ? t(lang, 'သိမ်းနေသည်...', 'Saving...')
                  : t(lang, 'သိမ်းဆည်းမည်', 'Save Stock-In')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add / Edit Supplier Modal */}
      {supplierModalOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSubmitSupplier}
            className="glass-card w-full max-w-md rounded-2xl p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-zinc-900">
                {editingSupplier
                  ? t(lang, 'Supplier ပြင်ဆင်မည်', 'Edit Supplier')
                  : t(lang, 'Supplier အသစ်ထည့်မည်', 'Add Supplier')}
              </h3>
              <button
                type="button"
                onClick={() => setSupplierModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  {t(lang, 'Supplier အမည်', 'Supplier Name')} *
                </label>
                <input
                  type="text"
                  value={supName}
                  onChange={(e) => {
                    setSupName(e.target.value);
                    setSupError('');
                  }}
                  className="min-h-[40px] w-full rounded-xl border border-zinc-200 bg-white px-3 text-xs text-zinc-900 focus:border-orange-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  {t(lang, 'ဖုန်းနံပါတ်', 'Phone')}
                </label>
                <input
                  type="text"
                  value={supPhone}
                  onChange={(e) => setSupPhone(e.target.value)}
                  className="min-h-[40px] w-full rounded-xl border border-zinc-200 bg-white px-3 font-mono text-xs text-zinc-900 focus:border-orange-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  {t(lang, 'လိပ်စာ', 'Address')}
                </label>
                <input
                  type="text"
                  value={supAddress}
                  onChange={(e) => setSupAddress(e.target.value)}
                  className="min-h-[40px] w-full rounded-xl border border-zinc-200 bg-white px-3 text-xs text-zinc-900 focus:border-orange-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  {t(lang, 'မှတ်ချက်', 'Notes')}
                </label>
                <textarea
                  rows={2}
                  value={supNotes}
                  onChange={(e) => setSupNotes(e.target.value)}
                  className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 focus:border-orange-500 focus:outline-none"
                />
              </div>
            </div>

            {supError && <p className="text-xs font-medium text-red-700">{supError}</p>}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setSupplierModalOpen(false)}
                className="min-h-[40px] rounded-xl border border-zinc-200 bg-white px-4 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
              >
                {t(lang, 'ပိတ်မည်', 'Cancel')}
              </button>
              <button
                type="submit"
                className="btn-orange min-h-[40px] rounded-xl px-5 text-xs font-semibold"
              >
                {t(lang, 'သိမ်းမည်', 'Save Supplier')}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingDeleteStockIn)}
        title={t(lang, 'ပစ္စည်းအဝင်မှတ်တမ်း ဖျက်မည်လား?', 'Delete stock-in record?')}
        message={t(
          lang,
          `ဤမှတ်တမ်း (${pendingDeleteStockIn?.productName ?? ''} · +${pendingDeleteStockIn?.qty ?? 0}) ကို မှတ်တမ်းစာရင်းမှ ဖယ်ရှားမည်ဖြစ်ပြီး လက်ကျန်စတော့ကို ပြန်နှုတ်မည်မဟုတ်ပါ။`,
          `This removes the history entry for ${pendingDeleteStockIn?.productName ?? ''} (+${pendingDeleteStockIn?.qty ?? 0}) only. Current stock counts will not change.`,
        )}
        confirmLabel={t(lang, 'ဖျက်မည်', 'Delete')}
        cancelLabel={t(lang, 'မဖျက်တော့ပါ', 'Cancel')}
        danger
        onCancel={() => setPendingDeleteStockIn(null)}
        onConfirm={() => {
          if (pendingDeleteStockIn) onDeleteStockIn(pendingDeleteStockIn.id);
          setPendingDeleteStockIn(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(pendingDeleteSupplier)}
        title={t(lang, 'Supplier ဖျက်မည်လား?', 'Delete supplier?')}
        message={t(
          lang,
          `${pendingDeleteSupplier?.name ?? ''} ကို စာရင်းမှ ဖျက်မည်လား။ ယခင် ပစ္စည်းအဝင်မှတ်တမ်းများ မပျက်ပါ။`,
          `Remove ${pendingDeleteSupplier?.name ?? ''}? Past stock-in history entries will remain intact.`,
        )}
        confirmLabel={t(lang, 'ဖျက်မည်', 'Delete')}
        cancelLabel={t(lang, 'မဖျက်တော့ပါ', 'Cancel')}
        danger
        onCancel={() => setPendingDeleteSupplier(null)}
        onConfirm={() => {
          if (pendingDeleteSupplier) onDeleteSupplier(pendingDeleteSupplier.id);
          setPendingDeleteSupplier(null);
        }}
      />
    </div>
  );
}
