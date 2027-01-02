import { useMemo, useState } from 'react';
import { Pencil, Plus, Printer, Search, Trash2, X } from 'lucide-react';
import {
  formatDateOnly,
  formatMMK,
  getBranchLabel,
  getPaymentMethodLabel,
} from '../lib/format';
import { REPAIR_STATUS_LABELS, REPAIR_STATUS_ORDER, t } from '../lib/i18n';
import type {
  Language,
  PaymentMethod,
  RepairStatus,
  RepairTicket,
  ShopBranch,
  ShopSettings,
} from '../types/shop';
import { CATALOG_MODELS, mergeUniqueOptions } from '../data/productCatalog';
import { ConfirmDialog } from './ConfirmDialog';

interface RepairsViewProps {
  repairs: RepairTicket[];
  settings: ShopSettings;
  nextTicketNo: string;
  lang: Language;
  onAddRepair: (
    ticket: Omit<RepairTicket, 'id' | 'ticketNo' | 'createdAt' | 'updatedAt'>,
  ) => void;
  onUpdateRepair: (ticket: RepairTicket) => void;
  onDeleteRepair: (ticketId: string) => void;
  onPrintSlip: (ticket: RepairTicket) => void;
}

const REPAIR_PAYMENT_METHODS: PaymentMethod[] = [
  'cash',
  'kbzpay',
  'mmqr',
  'wavepay',
  'ayapay',
  'cbpay',
];

interface RepairFormState {
  branch: ShopBranch;
  customerName: string;
  customerPhone: string;
  deviceBrand: string;
  deviceModel: string;
  issue: string;
  technician: string;
  estimatedCost: string;
  deposit: string;
  paymentMethod: PaymentMethod;
  status: RepairStatus;
  promisedDate: string;
  notes: string;
}

function emptyRepairForm(defaultBranch: ShopBranch = 'branch1'): RepairFormState {
  const twoDaysLater = new Date();
  twoDaysLater.setDate(twoDaysLater.getDate() + 2);
  return {
    branch: defaultBranch,
    customerName: '',
    customerPhone: '',
    deviceBrand: 'Apple',
    deviceModel: '',
    issue: '',
    technician: '',
    estimatedCost: '',
    deposit: '0',
    paymentMethod: 'cash',
    status: 'received',
    promisedDate: twoDaysLater.toISOString().slice(0, 10),
    notes: '',
  };
}

export function RepairsView({
  repairs,
  settings,
  nextTicketNo,
  lang,
  onAddRepair,
  onUpdateRepair,
  onDeleteRepair,
  onPrintSlip,
}: RepairsViewProps) {
  const defaultBranch: ShopBranch = settings.defaultBranch ?? 'branch1';
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | RepairStatus>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RepairTicket | null>(null);
  const [form, setForm] = useState<RepairFormState>(() => emptyRepairForm(defaultBranch));
  const [formError, setFormError] = useState('');
  const [pendingDelete, setPendingDelete] = useState<RepairTicket | null>(null);

  const brandOptions = useMemo(
    () =>
      mergeUniqueOptions(
        repairs.map((r) => r.deviceBrand),
        CATALOG_MODELS.filter((m) => m.category !== 'accessory').map((m) => m.brand),
      ),
    [repairs],
  );
  const modelOptions = useMemo(
    () =>
      mergeUniqueOptions(
        repairs.map((r) => r.deviceModel),
        CATALOG_MODELS.filter((m) => m.category !== 'accessory').map((m) => m.name),
      ),
    [repairs],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return repairs.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.ticketNo.toLowerCase().includes(q) ||
        r.customerName.toLowerCase().includes(q) ||
        r.customerPhone.toLowerCase().includes(q) ||
        r.deviceModel.toLowerCase().includes(q) ||
        r.imei.toLowerCase().includes(q)
      );
    });
  }, [repairs, search, statusFilter]);

  const openAdd = () => {
    setEditing(null);
    setForm(emptyRepairForm(defaultBranch));
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (ticket: RepairTicket) => {
    setEditing(ticket);
    setForm({
      branch: ticket.branch ?? defaultBranch,
      customerName: ticket.customerName,
      customerPhone: ticket.customerPhone,
      deviceBrand: ticket.deviceBrand,
      deviceModel: ticket.deviceModel,
      issue: ticket.issue,
      technician: ticket.technician,
      estimatedCost: String(ticket.estimatedCost),
      deposit: String(ticket.deposit),
      paymentMethod: ticket.paymentMethod ?? 'cash',
      status: ticket.status,
      promisedDate: ticket.promisedDate,
      notes: ticket.notes,
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.customerName.trim() || !form.customerPhone.trim() || !form.deviceModel.trim() || !form.issue.trim()) {
      setFormError(
        t(
          lang,
          'ဖောက်သည်အမည်၊ ဖုန်း၊ မော်ဒယ်နှင့် ပျက်စီးမှုအကြောင်းကို မဖြစ်မနေဖြည့်ပါ။',
          'Customer name, phone, device model, and issue are required.',
        ),
      );
      return;
    }
    const estimatedCost = Math.max(0, Number.parseInt(form.estimatedCost || '0', 10) || 0);
    const deposit = Math.max(0, Number.parseInt(form.deposit || '0', 10) || 0);
    const now = new Date().toISOString();

    if (editing) {
      onUpdateRepair({
        ...editing,
        branch: form.branch,
        customerName: form.customerName.trim(),
        customerPhone: form.customerPhone.trim(),
        deviceBrand: form.deviceBrand.trim(),
        deviceModel: form.deviceModel.trim(),
        imei: editing.imei,
        issue: form.issue.trim(),
        technician: form.technician.trim(),
        estimatedCost,
        deposit,
        paymentMethod: form.paymentMethod,
        status: form.status,
        promisedDate: form.promisedDate,
        notes: form.notes.trim(),
        updatedAt: now,
      });
    } else {
      onAddRepair({
        branch: form.branch,
        customerId: null,
        customerName: form.customerName.trim(),
        customerPhone: form.customerPhone.trim(),
        deviceBrand: form.deviceBrand.trim(),
        deviceModel: form.deviceModel.trim(),
        imei: '',
        issue: form.issue.trim(),
        technician: form.technician.trim(),
        estimatedCost,
        deposit,
        paymentMethod: form.paymentMethod,
        status: form.status,
        promisedDate: form.promisedDate,
        notes: form.notes.trim(),
      });
    }
    setModalOpen(false);
  };

  const statusTextColor = (status: RepairStatus) => {
    if (status === 'ready') return 'text-emerald-700';
    if (status === 'delivered') return 'text-slate-500';
    if (status === 'repairing' || status === 'diagnosing') return 'text-amber-700';
    return 'text-[#F97316]';
  };

  return (
    <div className="space-y-5">
      <div className="glass-card flex flex-col gap-3 rounded-2xl p-4 lg:flex-row lg:items-center lg:justify-between">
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
              placeholder={t(lang, 'Ticket၊ ဖောက်သည်၊ မော်ဒယ် ရှာမည်...', 'Search ticket, customer, device...')}
              className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-slate-50/70 pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#F97316] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`min-h-[30px] rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                statusFilter === 'all'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t(lang, 'အားလုံး', 'All')}
            </button>
            {REPAIR_STATUS_ORDER.map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`min-h-[30px] rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                  statusFilter === status
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {REPAIR_STATUS_LABELS[lang][status]}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={openAdd}
          className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-[#F97316] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#EA580C] whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          {t(lang, 'ပြုပြင်ရေးလက်ခံမည်', 'New Repair Ticket')}
        </button>
      </div>

      <div className="glass-card overflow-hidden rounded-2xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500">
                <th className="px-5 py-3 font-medium">Ticket</th>
                <th className="px-3 py-3 font-medium">{t(lang, 'ဖောက်သည်', 'Customer')}</th>
                <th className="px-3 py-3 font-medium">{t(lang, 'စက်နှင့် ပျက်စီးမှု', 'Device & Issue')}</th>
                <th className="px-3 py-3 text-right font-medium">{t(lang, 'ကျသင့်/ကျန်ငွေ', 'Cost / Due')}</th>
                <th className="px-3 py-3 font-medium">{t(lang, 'ပြန်ပေးမည့်နေ့', 'Due Date')}</th>
                <th className="px-3 py-3 font-medium">{t(lang, 'အခြေအနေ', 'Status')}</th>
                <th className="px-5 py-3 text-right font-medium">{t(lang, 'လုပ်ဆောင်ချက်', 'Actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center text-slate-500">
                    {t(lang, 'ပြုပြင်ရေးစာရင်း မတွေ့ပါ။', 'No repair tickets found.')}
                  </td>
                </tr>
              ) : (
                filtered.map((rep) => {
                  const balance = Math.max(0, rep.estimatedCost - rep.deposit);
                  return (
                    <tr key={rep.id} className="transition-colors hover:bg-slate-50/70">
                      <td className="px-5 py-3 whitespace-nowrap">
                        <div className="font-mono font-semibold text-slate-900 tabular-nums">
                          {rep.ticketNo}
                        </div>
                        {rep.branch && (
                          <div className="mt-0.5 text-[10px] text-slate-500">
                            {getBranchLabel(rep.branch, lang)}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <div className="max-w-[170px] truncate font-medium text-slate-900">
                          {rep.customerName}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                          {rep.customerPhone}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-semibold text-slate-900">
                          {rep.deviceBrand} {rep.deviceModel}
                        </div>
                        <div className="mt-0.5 max-w-[260px] truncate text-[11px] text-slate-500">
                          {rep.issue}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <div className="font-semibold text-slate-900">
                          {formatMMK(rep.estimatedCost)}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {rep.status === 'delivered'
                            ? t(lang, 'ပေးအပ်ပြီး', 'Delivered')
                            : `${t(lang, 'ကျန်', 'Due')}: ${formatMMK(balance)}`}
                        </div>
                      </td>
                      <td className="px-3 py-3 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDateOnly(rep.promisedDate)}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <select
                          value={rep.status}
                          onChange={(e) =>
                            onUpdateRepair({
                              ...rep,
                              status: e.target.value as RepairStatus,
                              updatedAt: new Date().toISOString(),
                            })
                          }
                          aria-label="Update repair status"
                          className={`min-h-[32px] rounded-md border border-slate-200 bg-white px-2 text-xs font-medium focus:border-[#F97316] focus:outline-none ${statusTextColor(
                            rep.status,
                          )}`}
                        >
                          {REPAIR_STATUS_ORDER.map((status) => (
                            <option key={status} value={status} className="text-slate-900">
                              {REPAIR_STATUS_LABELS[lang][status]}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onPrintSlip(rep)}
                            title={t(lang, 'လက်ခံစာရွက် Print ထုတ်မည်', 'Print Claim Slip')}
                            className="flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(rep)}
                            title={t(lang, 'ပြင်ဆင်မည်', 'Edit')}
                            className="flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDelete(rep)}
                            title={t(lang, 'ဖျက်မည်', 'Delete')}
                            className="flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-red-50 hover:text-red-700"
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

      {/* Add/Edit Ticket Modal */}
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
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {editing
                    ? t(lang, 'ပြုပြင်ရေးမှတ်တမ်း ပြင်ဆင်မည်', 'Edit Repair Ticket')
                    : t(lang, 'ပြုပြင်ရေး လက်ခံစာရင်းအသစ်', 'New Repair Ticket')}
                </h3>
                <p className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                  {editing ? editing.ticketNo : nextTicketNo}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="max-h-[75vh] space-y-3.5 overflow-y-auto p-5 text-xs">
              <div className="flex flex-col gap-1.5">
                <span className="font-medium text-slate-700">
                  {t(lang, 'လက်ခံရာဆိုင်', 'Store / Branch')}
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {(['branch1', 'branch2'] as ShopBranch[]).map((b) => {
                    const active = form.branch === b;
                    return (
                      <button
                        key={b}
                        type="button"
                        onClick={() => setForm({ ...form, branch: b })}
                        className={`min-h-[36px] rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                          active
                            ? 'border-[#F97316] bg-[#FFF7ED] text-[#F97316]'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {getBranchLabel(b, lang)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1.5">
                  <span className="font-medium text-slate-700">
                    {t(lang, 'ဖောက်သည်အမည် *', 'Customer Name *')}
                  </span>
                  <input
                    type="text"
                    value={form.customerName}
                    onChange={(e) => setForm({ ...form, customerName: e.target.value })}
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 px-3 focus:border-[#F97316] focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-medium text-slate-700">
                    {t(lang, 'ဖုန်းနံပါတ် *', 'Phone *')}
                  </span>
                  <input
                    type="text"
                    value={form.customerPhone}
                    onChange={(e) => setForm({ ...form, customerPhone: e.target.value })}
                    placeholder="09-..."
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 px-3 font-mono focus:border-[#F97316] focus:outline-none"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="flex flex-col gap-1.5">
                  <span className="font-medium text-slate-700">Brand</span>
                  <input
                    type="text"
                    list="repair-brand-options"
                    value={form.deviceBrand}
                    onChange={(e) => setForm({ ...form, deviceBrand: e.target.value })}
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 px-3 focus:border-[#F97316] focus:outline-none"
                  />
                  <datalist id="repair-brand-options">
                    {brandOptions.map((b) => (
                      <option key={b} value={b} />
                    ))}
                  </datalist>
                </label>
                <label className="flex flex-col gap-1.5 sm:col-span-2">
                  <span className="font-medium text-slate-700">
                    {t(lang, 'ဖုန်းမော်ဒယ် *', 'Device Model *')}
                  </span>
                  <input
                    type="text"
                    list="repair-model-options"
                    value={form.deviceModel}
                    onChange={(e) => setForm({ ...form, deviceModel: e.target.value })}
                    placeholder={t(lang, 'ရွေးပါ (သို့) ရိုက်ထည့်ပါ...', 'Select or type model...')}
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 px-3 focus:border-[#F97316] focus:outline-none"
                  />
                  <datalist id="repair-model-options">
                    {modelOptions.map((m) => (
                      <option key={m} value={m} />
                    ))}
                  </datalist>
                </label>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="font-medium text-slate-700">
                  {t(lang, 'တာဝန်ခံပညာရှင်', 'Technician')}
                </span>
                <input
                  type="text"
                  value={form.technician}
                  onChange={(e) => setForm({ ...form, technician: e.target.value })}
                  placeholder="Ko Aung Myo"
                  className="min-h-[38px] w-full rounded-lg border border-slate-200 px-3 focus:border-[#F97316] focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-medium text-slate-700">
                  {t(lang, 'ပျက်စီးမှုအကြောင်းအရာ *', 'Issue / Fault *')}
                </span>
                <textarea
                  rows={2}
                  value={form.issue}
                  onChange={(e) => setForm({ ...form, issue: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 focus:border-[#F97316] focus:outline-none"
                />
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="flex flex-col gap-1.5">
                  <span className="font-medium text-slate-700">
                    {t(lang, 'ခန့်မှန်းကျသင့်ငွေ (Ks)', 'Estimated Cost (Ks)')}
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={form.estimatedCost}
                    onChange={(e) => setForm({ ...form, estimatedCost: e.target.value })}
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 px-3 font-mono tabular-nums focus:border-[#F97316] focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-medium text-slate-700">
                    {t(lang, 'စရန်ငွေ (Ks)', 'Deposit (Ks)')}
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={form.deposit}
                    onChange={(e) => setForm({ ...form, deposit: e.target.value })}
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 px-3 font-mono tabular-nums focus:border-[#F97316] focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-medium text-slate-700">
                    {t(lang, 'ငွေပေးချေမှု', 'Payment')}
                  </span>
                  <select
                    value={form.paymentMethod}
                    onChange={(e) =>
                      setForm({ ...form, paymentMethod: e.target.value as PaymentMethod })
                    }
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-2.5 focus:border-[#F97316] focus:outline-none"
                  >
                    {REPAIR_PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {getPaymentMethodLabel(m, lang)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1.5">
                  <span className="font-medium text-slate-700">
                    {t(lang, 'အခြေအနေ', 'Status')}
                  </span>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as RepairStatus })}
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 focus:border-[#F97316] focus:outline-none"
                  >
                    {REPAIR_STATUS_ORDER.map((status) => (
                      <option key={status} value={status}>
                        {REPAIR_STATUS_LABELS[lang][status]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-medium text-slate-700">
                    {t(lang, 'ပြန်ပေးမည့်နေ့', 'Promised Ready Date')}
                  </span>
                  <input
                    type="date"
                    value={form.promisedDate}
                    onChange={(e) => setForm({ ...form, promisedDate: e.target.value })}
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 px-3 font-mono focus:border-[#F97316] focus:outline-none"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="font-medium text-slate-700">
                  {t(lang, 'မှတ်ချက်', 'Notes')}
                </span>
                <input
                  type="text"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="min-h-[38px] w-full rounded-lg border border-slate-200 px-3 focus:border-[#F97316] focus:outline-none"
                />
              </label>

              {formError && <p className="font-medium text-red-700">{formError}</p>}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/70 px-5 py-3.5">
              <div>
                {editing && (
                  <button
                    type="button"
                    onClick={() => {
                      onPrintSlip(editing);
                      setModalOpen(false);
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                    {t(lang, 'ဘောင်ချာထုတ်မည်', 'Print Receipt')}
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {t(lang, 'ပယ်ဖျက်', 'Cancel')}
                </button>
                <button
                  type="submit"
                  className="min-h-[38px] rounded-lg bg-[#F97316] px-4 py-2 text-xs font-semibold text-white hover:bg-[#EA580C]"
                >
                  {editing
                    ? t(lang, 'ပြင်ဆင်မှု သိမ်းမည်', 'Save Changes')
                    : t(lang, 'လက်ခံစာရင်းသွင်းမည်', 'Create Ticket')}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        title={t(lang, 'ပြုပြင်ရေးမှတ်တမ်း ဖျက်မည်လား?', 'Delete repair ticket?')}
        message={
          pendingDelete
            ? t(
                lang,
                `${pendingDelete.ticketNo} (${pendingDelete.deviceModel}) ကို ဖျက်လိုက်ပါမည်။`,
                `Ticket ${pendingDelete.ticketNo} (${pendingDelete.deviceModel}) will be permanently removed.`,
              )
            : ''
        }
        confirmLabel={t(lang, 'ဖျက်မည်', 'Delete')}
        cancelLabel={t(lang, 'မဖျက်တော့ပါ', 'Cancel')}
        onConfirm={() => {
          if (pendingDelete) {
            onDeleteRepair(pendingDelete.id);
            setPendingDelete(null);
          }
        }}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
