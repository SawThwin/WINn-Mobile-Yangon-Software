import { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { formatDateOnly, formatMMK } from '../lib/format';
import { REPAIR_STATUS_LABELS, t } from '../lib/i18n';
import type {
  Customer,
  Language,
  RepairTicket,
  SaleInvoice,
} from '../types/shop';
import { ConfirmDialog } from './ConfirmDialog';

interface CustomersViewProps {
  customers: Customer[];
  sales: SaleInvoice[];
  repairs: RepairTicket[];
  lang: Language;
  onAddCustomer: (data: Omit<Customer, 'id' | 'createdAt'>) => void;
  onUpdateCustomer: (customer: Customer) => void;
  onDeleteCustomer: (customerId: string) => void;
  onViewInvoice: (invoice: SaleInvoice) => void;
}

export function CustomersView({
  customers,
  sales,
  repairs,
  lang,
  onAddCustomer,
  onUpdateCustomer,
  onDeleteCustomer,
  onViewInvoice,
}: CustomersViewProps) {
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [detailCustomer, setDetailCustomer] = useState<Customer | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Customer | null>(null);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [township, setTownship] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');

  const enriched = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers
      .map((c) => {
        const customerSales = sales.filter(
          (s) =>
            s.status === 'completed' &&
            (s.customerId === c.id || (c.phone && s.customerPhone === c.phone)),
        );
        const customerRepairs = repairs.filter(
          (r) =>
            r.customerId === c.id || (c.phone && r.customerPhone === c.phone),
        );
        return {
          ...c,
          sales: customerSales,
          repairs: customerRepairs,
          totalSpent: customerSales.reduce((sum, s) => sum + s.total, 0),
        };
      })
      .filter((c) => {
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q) ||
          c.township.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.totalSpent - a.totalSpent);
  }, [customers, sales, repairs, search]);

  const openAdd = () => {
    setEditing(null);
    setName('');
    setPhone('');
    setTownship('');
    setNotes('');
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (c: Customer) => {
    setEditing(c);
    setName(c.name);
    setPhone(c.phone);
    setTownship(c.township);
    setNotes(c.notes);
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) {
      setFormError(
        t(lang, 'အမည်နှင့် ဖုန်းနံပါတ် ထည့်ပါ။', 'Name and phone number are required.'),
      );
      return;
    }
    if (editing) {
      onUpdateCustomer({
        ...editing,
        name: name.trim(),
        phone: phone.trim(),
        township: township.trim() || 'Yangon',
        notes: notes.trim(),
      });
    } else {
      onAddCustomer({
        name: name.trim(),
        phone: phone.trim(),
        township: township.trim() || 'Yangon',
        notes: notes.trim(),
      });
    }
    setModalOpen(false);
  };

  const detailData = detailCustomer
    ? enriched.find((e) => e.id === detailCustomer.id) ?? null
    : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t(lang, 'ဖောက်သည်အမည်၊ ဖုန်း၊ မြို့နယ် ရှာမည်...', 'Search name, phone, township...')}
            className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-slate-50/70 pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0B5FFF] focus:bg-white focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-[#0B5FFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#084BCC] whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          {t(lang, 'ဖောက်သည်အသစ်', 'Add Customer')}
        </button>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500">
                <th className="px-5 py-3 font-medium">{t(lang, 'ဖောက်သည်အမည်', 'Customer')}</th>
                <th className="px-3 py-3 font-medium">{t(lang, 'ဖုန်းနံပါတ်', 'Phone')}</th>
                <th className="px-3 py-3 font-medium">{t(lang, 'မြို့နယ်', 'Township')}</th>
                <th className="px-3 py-3 text-right font-medium">{t(lang, 'ဝယ်ယူမှုအကြိမ်', 'Orders')}</th>
                <th className="px-3 py-3 text-right font-medium">{t(lang, 'ပြုပြင်မှု', 'Repairs')}</th>
                <th className="px-3 py-3 text-right font-medium">{t(lang, 'စုစုပေါင်းဝယ်ယူငွေ', 'Total Spent')}</th>
                <th className="px-5 py-3 text-right font-medium">{t(lang, 'လုပ်ဆောင်ချက်', 'Actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {enriched.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center text-slate-500">
                    {t(lang, 'ဖောက်သည်မှတ်တမ်း မတွေ့ပါ။', 'No customers found.')}
                  </td>
                </tr>
              ) : (
                enriched.map((c) => (
                  <tr
                    key={c.id}
                    onClick={() => setDetailCustomer(c)}
                    className="cursor-pointer transition-colors hover:bg-slate-50/70"
                  >
                    <td className="px-5 py-3 font-semibold text-slate-900">
                      {c.name}
                    </td>
                    <td className="px-3 py-3 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                      {c.phone}
                    </td>
                    <td className="px-3 py-3 text-slate-600">{c.township}</td>
                    <td className="px-3 py-3 text-right font-mono text-slate-700 tabular-nums">
                      {c.sales.length}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-slate-700 tabular-nums">
                      {c.repairs.length}
                    </td>
                    <td className="px-3 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatMMK(c.totalSpent)}
                    </td>
                    <td
                      className="px-5 py-3 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(c)}
                          aria-label={t(lang, 'ပြင်ဆင်မည်', 'Edit customer')}
                          className="flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDelete(c)}
                          aria-label={t(lang, 'ဖျက်မည်', 'Delete customer')}
                          className="flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Customer History Modal */}
      {detailData && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {detailData.name}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  <span className="font-mono tabular-nums">{detailData.phone}</span>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span>{detailData.township}</span>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span className="font-mono font-semibold text-slate-800 tabular-nums">
                    {formatMMK(detailData.totalSpent)}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailCustomer(null)}
                aria-label="Close"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="max-h-[70vh] space-y-5 overflow-y-auto p-5 text-xs">
              <div>
                <h4 className="mb-2 font-semibold text-slate-900">
                  {t(lang, 'ဝယ်ယူမှုမှတ်တမ်း', 'Purchase History')} ({detailData.sales.length})
                </h4>
                {detailData.sales.length === 0 ? (
                  <p className="text-slate-500">{t(lang, 'ဝယ်ယူမှု မရှိသေးပါ။', 'No purchases yet.')}</p>
                ) : (
                  <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                    {detailData.sales.map((inv) => (
                      <button
                        key={inv.id}
                        type="button"
                        onClick={() => {
                          setDetailCustomer(null);
                          onViewInvoice(inv);
                        }}
                        className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-slate-50"
                      >
                        <div>
                          <span className="font-mono font-semibold text-slate-900">{inv.invoiceNo}</span>
                          <span className="ml-2 text-slate-500">{formatDateOnly(inv.createdAt)}</span>
                        </div>
                        <span className="font-mono font-semibold text-slate-900 tabular-nums">
                          {formatMMK(inv.total)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h4 className="mb-2 font-semibold text-slate-900">
                  {t(lang, 'ပြုပြင်ရေးမှတ်တမ်း', 'Repair History')} ({detailData.repairs.length})
                </h4>
                {detailData.repairs.length === 0 ? (
                  <p className="text-slate-500">{t(lang, 'ပြုပြင်မှုမှတ်တမ်း မရှိသေးပါ။', 'No repair tickets yet.')}</p>
                ) : (
                  <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                    {detailData.repairs.map((rep) => (
                      <div key={rep.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                        <div className="min-w-0">
                          <p className="truncate font-medium text-slate-900">
                            {rep.deviceModel} · {rep.ticketNo}
                          </p>
                          <p className="truncate text-[11px] text-slate-500">{rep.issue}</p>
                        </div>
                        <span className="text-[11px] font-medium text-slate-700 whitespace-nowrap shrink-0">
                          {REPAIR_STATUS_LABELS[lang][rep.status]}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add/Edit Customer Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSave}
            className="w-full max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h3 className="text-sm font-semibold text-slate-900">
                {editing
                  ? t(lang, 'ဖောက်သည် ပြင်ဆင်မည်', 'Edit Customer')
                  : t(lang, 'ဖောက်သည်အသစ် ထည့်မည်', 'Add Customer')}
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
            <div className="space-y-3.5 p-5 text-xs">
              <label className="flex flex-col gap-1.5">
                <span className="font-medium text-slate-700">{t(lang, 'အမည် *', 'Name *')}</span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="min-h-[38px] w-full rounded-lg border border-slate-200 px-3 focus:border-[#0B5FFF] focus:outline-none"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-medium text-slate-700">{t(lang, 'ဖုန်းနံပါတ် *', 'Phone *')}</span>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="min-h-[38px] w-full rounded-lg border border-slate-200 px-3 font-mono focus:border-[#0B5FFF] focus:outline-none"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-medium text-slate-700">{t(lang, 'မြို့နယ်', 'Township')}</span>
                <input
                  type="text"
                  value={township}
                  onChange={(e) => setTownship(e.target.value)}
                  placeholder="Sanchaung, Kamayut, Bahan..."
                  className="min-h-[38px] w-full rounded-lg border border-slate-200 px-3 focus:border-[#0B5FFF] focus:outline-none"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-medium text-slate-700">{t(lang, 'မှတ်ချက်', 'Notes')}</span>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="min-h-[38px] w-full rounded-lg border border-slate-200 px-3 focus:border-[#0B5FFF] focus:outline-none"
                />
              </label>
              {formError && <p className="font-medium text-red-700">{formError}</p>}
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
                {t(lang, 'သိမ်းဆည်းမည်', 'Save')}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        title={t(lang, 'ဖောက်သည်မှတ်တမ်း ဖျက်မည်လား?', 'Delete customer?')}
        message={
          pendingDelete
            ? t(
                lang,
                `${pendingDelete.name} ကို ဖောက်သည်စာရင်းမှ ဖျက်လိုက်ပါမည်။ အရောင်းဘောင်ချာများ ဆက်လက်ကျန်ရှိပါမည်။`,
                `${pendingDelete.name} will be removed from the directory. Past invoices remain intact.`,
              )
            : ''
        }
        confirmLabel={t(lang, 'ဖျက်မည်', 'Delete')}
        cancelLabel={t(lang, 'မဖျက်တော့ပါ', 'Cancel')}
        onConfirm={() => {
          if (pendingDelete) {
            onDeleteCustomer(pendingDelete.id);
            setPendingDelete(null);
          }
        }}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
