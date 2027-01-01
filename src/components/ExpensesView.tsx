import { useMemo, useState } from 'react';
import {
  Download,
  Pencil,
  Plus,
  Printer,
  Search,
  Store,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  PAYMENT_LABELS,
  downloadFile,
  escapeCsvCell,
  formatMMK,
  getBranchLabel,
  getPaymentMethodLabel,
  toYangonDateKey,
} from '../lib/format';
import {
  EXPENSE_CATEGORY_LABELS,
  EXPENSE_CATEGORY_ORDER,
  t,
} from '../lib/i18n';
import type {
  ExpenseCategory,
  Language,
  PaymentMethod,
  ShopBranch,
  ShopExpense,
  ShopSettings,
} from '../types/shop';
import { ConfirmDialog } from './ConfirmDialog';
import { ExpenseReportModal } from './ExpenseReportModal';

interface ExpensesViewProps {
  expenses: ShopExpense[];
  settings: ShopSettings;
  lockedBranch?: ShopBranch;
  canAdd: boolean;
  canEdit: boolean;
  lang: Language;
  onAddExpense: (
    data: Omit<
      ShopExpense,
      | 'id'
      | 'createdAt'
      | 'updatedAt'
      | 'recordedByUserId'
      | 'recordedByUsername'
      | 'recordedByName'
    >,
  ) => void;
  onUpdateExpense: (updated: ShopExpense) => void;
  onDeleteExpense: (expenseId: string) => void;
}

const PAYMENT_METHODS: PaymentMethod[] = [
  'cash',
  'kbzpay',
  'wavepay',
  'ayapay',
  'cbpay',
  'mmqr',
];

function getTodayDateKey(): string {
  return toYangonDateKey(new Date().toISOString()) || new Date().toISOString().slice(0, 10);
}

function getCurrentMonthKey(): string {
  return getTodayDateKey().slice(0, 7);
}

export function ExpensesView({
  expenses,
  settings,
  lockedBranch,
  canAdd,
  canEdit,
  lang,
  onAddExpense,
  onUpdateExpense,
  onDeleteExpense,
}: ExpensesViewProps) {
  const [branchFilter, setBranchFilter] = useState<'all' | ShopBranch>(
    lockedBranch ?? 'all',
  );
  const effectiveBranchFilter: 'all' | ShopBranch = lockedBranch ?? branchFilter;
  const [monthFilter, setMonthFilter] = useState<string>(() => getCurrentMonthKey());
  const [categoryFilter, setCategoryFilter] = useState<'all' | ExpenseCategory>('all');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ShopExpense | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ShopExpense | null>(null);
  const [reportOpen, setReportOpen] = useState(false);

  // Form state
  const [date, setDate] = useState(getTodayDateKey);
  const [branch, setBranch] = useState<ShopBranch>('branch1');
  const [category, setCategory] = useState<ExpenseCategory>('other');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState('');

  const filteredByPeriodAndCategory = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses
      .filter((e) => {
        if (monthFilter && !e.date.startsWith(monthFilter)) return false;
        if (categoryFilter !== 'all' && e.category !== categoryFilter) return false;
        if (q) {
          const hay = `${e.title} ${e.note ?? ''} ${e.recordedByName ?? ''} ${EXPENSE_CATEGORY_LABELS.en[e.category]} ${EXPENSE_CATEGORY_LABELS.my[e.category]}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.date !== b.date) return a.date > b.date ? -1 : 1;
        return a.createdAt > b.createdAt ? -1 : 1;
      });
  }, [expenses, monthFilter, categoryFilter, search]);

  const filteredExpenses = useMemo(() => {
    if (effectiveBranchFilter === 'all') return filteredByPeriodAndCategory;
    return filteredByPeriodAndCategory.filter((e) => e.branch === effectiveBranchFilter);
  }, [filteredByPeriodAndCategory, effectiveBranchFilter]);

  const branch1Total = useMemo(
    () =>
      filteredByPeriodAndCategory
        .filter((e) => e.branch === 'branch1')
        .reduce((sum, e) => sum + e.amount, 0),
    [filteredByPeriodAndCategory],
  );
  const branch2Total = useMemo(
    () =>
      filteredByPeriodAndCategory
        .filter((e) => e.branch === 'branch2')
        .reduce((sum, e) => sum + e.amount, 0),
    [filteredByPeriodAndCategory],
  );
  const combinedTotal = branch1Total + branch2Total;
  const branch1Pct = combinedTotal > 0 ? Math.round((branch1Total / combinedTotal) * 100) : 0;
  const branch2Pct = combinedTotal > 0 ? Math.round((branch2Total / combinedTotal) * 100) : 0;

  const displayedTotal = useMemo(
    () => filteredExpenses.reduce((sum, e) => sum + e.amount, 0),
    [filteredExpenses],
  );

  const categoryTotals = useMemo(() => {
    const map = new Map<ExpenseCategory, number>();
    for (const e of filteredExpenses) {
      map.set(e.category, (map.get(e.category) ?? 0) + e.amount);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [filteredExpenses]);

  const openAddModal = (defaultBranch?: ShopBranch) => {
    if (!canAdd) return;
    setEditing(null);
    setDate(getTodayDateKey());
    setBranch(
      lockedBranch ?? defaultBranch ?? (effectiveBranchFilter === 'all' ? 'branch1' : effectiveBranchFilter),
    );
    setCategory('other');
    setTitle('');
    setAmount('');
    setPaymentMethod('cash');
    setNote('');
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (item: ShopExpense) => {
    if (!canEdit) return;
    setEditing(item);
    setDate(item.date);
    setBranch(item.branch);
    setCategory(item.category);
    setTitle(item.title);
    setAmount(String(item.amount));
    setPaymentMethod(item.paymentMethod);
    setNote(item.note ?? '');
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const cleanTitle = title.trim();
    const numericAmount = Math.round(Number(amount));
    if (!cleanTitle) {
      setFormError(t(lang, 'ကုန်ကျစရိတ် အကြောင်းအရာ ထည့်ပါ။', 'Enter an expense description.'));
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setFormError(t(lang, 'မှန်ကန်သော ပမာဏ ထည့်သွင်းပါ။', 'Enter a valid amount greater than 0.'));
      return;
    }
    if (!date) {
      setFormError(t(lang, 'ရက်စွဲ ရွေးချယ်ပါ။', 'Select a date.'));
      return;
    }

    if (editing) {
      if (!canEdit) return;
      onUpdateExpense({
        ...editing,
        date,
        branch,
        category,
        title: cleanTitle,
        amount: numericAmount,
        paymentMethod,
        note: note.trim() || undefined,
      });
    } else {
      if (!canAdd) return;
      onAddExpense({
        date,
        branch: lockedBranch ?? branch,
        category,
        title: cleanTitle,
        amount: numericAmount,
        paymentMethod,
        note: note.trim() || undefined,
      });
    }
    setModalOpen(false);
  };

  const handleExportCsv = () => {
    const headers = [
      'Date',
      'Branch',
      'Category',
      'Description',
      'Payment Method',
      'Amount (MMK)',
      'Recorded By',
      'Note',
    ];
    const rows = filteredExpenses.map((e) => [
      e.date,
      getBranchLabel(e.branch, 'en'),
      EXPENSE_CATEGORY_LABELS.en[e.category],
      e.title,
      PAYMENT_LABELS[e.paymentMethod],
      e.amount,
      e.recordedByName ?? '',
      e.note ?? '',
    ]);
    const csv = [headers, ...rows]
      .map((row) => row.map(escapeCsvCell).join(','))
      .join('\n');
    const stamp = monthFilter || 'all';
    downloadFile(
      `\uFEFF${csv}`,
      `winn-expenses-${stamp}-${effectiveBranchFilter}.csv`,
      'text/csv;charset=utf-8;',
    );
  };

  return (
    <div className="space-y-5">
      {/* KPI Summary Cards */}
      <div className={`grid grid-cols-1 gap-4 ${lockedBranch ? 'md:grid-cols-1' : 'md:grid-cols-3'}`}>
        <div className="glass-card glass-card-interactive rounded-2xl p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-zinc-500">
                {effectiveBranchFilter === 'all'
                  ? t(lang, 'စုစုပေါင်း ကုန်ကျစရိတ်', 'Total Expenses (Both Branches)')
                  : `${getBranchLabel(effectiveBranchFilter, lang)} ${t(lang, 'ကုန်ကျစရိတ်', 'Expenses')}`}
              </p>
              <p className="mt-1.5 font-mono text-2xl font-bold tracking-tight text-zinc-900 tabular-nums">
                {formatMMK(displayedTotal)}
              </p>
              <p className="mt-1 text-[11px] text-zinc-500 tabular-nums">
                {filteredExpenses.length}{' '}
                {t(lang, 'ခု', filteredExpenses.length === 1 ? 'entry' : 'entries')}
                {monthFilter ? ` · ${monthFilter}` : ` · ${t(lang, 'ရက်စွဲအားလုံး', 'All dates')}`}
              </p>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-zinc-900 text-white shadow-sm">
              <Wallet className="h-5 w-5" aria-hidden="true" />
            </div>
          </div>
        </div>

        {!lockedBranch && (
          <>
            <button
              type="button"
              onClick={() => setBranchFilter((prev) => (prev === 'branch1' ? 'all' : 'branch1'))}
              className={`glass-card glass-card-interactive rounded-2xl p-5 text-left ${
                branchFilter === 'branch1' ? 'ring-2 ring-orange-400/70' : ''
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-zinc-500">
                    {getBranchLabel('branch1', lang)}
                  </p>
                  <p className="mt-1.5 font-mono text-2xl font-bold tracking-tight text-orange-600 tabular-nums">
                    {formatMMK(branch1Total)}
                  </p>
                </div>
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-500/12 text-orange-600">
                  <Store className="h-5 w-5" aria-hidden="true" />
                </div>
              </div>
              <div className="mt-3 flex items-center gap-2">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-200/80">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-orange-500 to-amber-400 transition-all duration-300"
                    style={{ width: `${branch1Pct}%` }}
                  />
                </div>
                <span className="font-mono text-[11px] font-semibold text-zinc-600 tabular-nums">
                  {branch1Pct}%
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setBranchFilter((prev) => (prev === 'branch2' ? 'all' : 'branch2'))}
              className={`glass-card glass-card-interactive rounded-2xl p-5 text-left ${
                branchFilter === 'branch2' ? 'ring-2 ring-sky-400/70' : ''
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-zinc-500">
                    {getBranchLabel('branch2', lang)}
                  </p>
                  <p className="mt-1.5 font-mono text-2xl font-bold tracking-tight text-sky-600 tabular-nums">
                    {formatMMK(branch2Total)}
                  </p>
                </div>
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/12 text-sky-600">
                  <Store className="h-5 w-5" aria-hidden="true" />
                </div>
              </div>
              <div className="mt-3 flex items-center gap-2">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-200/80">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-sky-500 to-cyan-400 transition-all duration-300"
                    style={{ width: `${branch2Pct}%` }}
                  />
                </div>
                <span className="font-mono text-[11px] font-semibold text-zinc-600 tabular-nums">
                  {branch2Pct}%
                </span>
              </div>
            </button>
          </>
        )}
      </div>

      {/* Filters & Toolbar */}
      <div className="glass-card rounded-2xl p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Branch Tabs or Locked Branch Badge */}
          {lockedBranch ? (
            <div className="inline-flex w-fit items-center gap-2 rounded-xl border border-orange-200/80 bg-orange-50/85 px-3 py-1.5 text-xs font-semibold text-orange-800">
              <Store className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{getBranchLabel(lockedBranch, lang)}</span>
            </div>
          ) : (
            <div className="inline-flex w-fit items-center gap-1 rounded-xl border border-white/80 bg-white/55 p-1 backdrop-blur-md">
              {(
                [
                  ['all', t(lang, 'အားလုံး', 'All')],
                  ['branch1', getBranchLabel('branch1', lang)],
                  ['branch2', getBranchLabel('branch2', lang)],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setBranchFilter(key)}
                  className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold transition-all whitespace-nowrap ${
                    branchFilter === key
                      ? 'bg-zinc-900 text-white shadow-xs'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          {/* Right Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/85 bg-white/75 px-3.5 text-xs font-medium text-zinc-700 backdrop-blur-md transition-colors hover:bg-white"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              CSV
            </button>
            <button
              type="button"
              onClick={() => setReportOpen(true)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/85 bg-white/75 px-3.5 text-xs font-medium text-zinc-700 backdrop-blur-md transition-colors hover:bg-white"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              {t(lang, 'Print ထုတ်မည်', 'Print')}
            </button>
            {canAdd && (
              <button
                type="button"
                onClick={() => openAddModal()}
                className="btn-orange inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-4 text-xs font-semibold"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                {t(lang, 'ကုန်ကျစရိတ် ထည့်မည်', 'Add Expense')}
              </button>
            )}
          </div>
        </div>

        {/* Search / Month / Category Filters */}
        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative lg:col-span-2">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t(lang, 'အကြောင်းအရာ၊ မှတ်ချက် ရှာမည်...', 'Search description, note...')}
              className="min-h-[38px] w-full rounded-xl border border-white/85 bg-white/75 pr-3 pl-9 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-orange-400 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <input
              type="month"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              aria-label="Filter by month"
              className="min-h-[38px] w-full rounded-xl border border-white/85 bg-white/75 px-3 font-mono text-xs text-zinc-900 focus:border-orange-400 focus:bg-white focus:outline-none"
            />
            {monthFilter && (
              <button
                type="button"
                onClick={() => setMonthFilter('')}
                className="min-h-[38px] shrink-0 rounded-xl border border-white/85 bg-white/75 px-2.5 text-[11px] font-medium text-zinc-600 hover:bg-white hover:text-zinc-900 whitespace-nowrap"
              >
                {t(lang, 'အားလုံး', 'All')}
              </button>
            )}
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | ExpenseCategory)}
            aria-label="Filter by category"
            className="min-h-[38px] w-full rounded-xl border border-white/85 bg-white/75 px-3 text-xs text-zinc-900 focus:border-orange-400 focus:bg-white focus:outline-none"
          >
            <option value="all">{t(lang, 'အမျိုးအစား အားလုံး', 'All Categories')}</option>
            {EXPENSE_CATEGORY_ORDER.map((cat) => (
              <option key={cat} value={cat}>
                {EXPENSE_CATEGORY_LABELS[lang][cat]}
              </option>
            ))}
          </select>
        </div>

        {/* Category Breakdown Bar */}
        {categoryTotals.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2 border-t border-zinc-200/50 pt-3">
            {categoryTotals.map(([cat, total]) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter((prev) => (prev === cat ? 'all' : cat))}
                className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1 text-[11px] transition-colors ${
                  categoryFilter === cat
                    ? 'border-orange-300 bg-orange-50 text-orange-800'
                    : 'border-white/85 bg-white/65 text-zinc-700 hover:bg-white'
                }`}
              >
                <span className="font-medium">{EXPENSE_CATEGORY_LABELS[lang][cat]}</span>
                <span className="font-mono font-semibold tabular-nums">{formatMMK(total)}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Expenses Table */}
      <div className="glass-card overflow-hidden rounded-2xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-200/60 bg-white/50 text-[10.5px] font-semibold tracking-wider text-zinc-500 uppercase">
                <th className="px-4 py-3">{t(lang, 'ရက်စွဲ', 'Date')}</th>
                <th className="px-3 py-3">{t(lang, 'ဆိုင်ခွဲ', 'Branch')}</th>
                <th className="px-3 py-3">{t(lang, 'အမျိုးအစား', 'Category')}</th>
                <th className="px-3 py-3">{t(lang, 'အကြောင်းအရာ', 'Description')}</th>
                <th className="px-3 py-3">{t(lang, 'ငွေပေးချေမှု', 'Payment')}</th>
                <th className="px-3 py-3">{t(lang, 'မှတ်တမ်းတင်သူ', 'Recorded By')}</th>
                <th className="px-3 py-3 text-right">{t(lang, 'ပမာဏ', 'Amount')}</th>
                {canEdit && (
                  <th className="px-4 py-3 text-right">{t(lang, 'လုပ်ဆောင်ချက်', 'Actions')}</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200/45">
              {filteredExpenses.length === 0 ? (
                <tr>
                  <td colSpan={canEdit ? 8 : 7} className="px-4 py-12 text-center">
                    <p className="text-sm font-medium text-zinc-600">
                      {t(lang, 'ကုန်ကျစရိတ် မှတ်တမ်း မရှိသေးပါ။', 'No expense entries found.')}
                    </p>
                    <p className="mt-1 text-xs text-zinc-400">
                      {canAdd
                        ? t(
                            lang,
                            'မိမိဆိုင်၏ အထွေထွေကုန်ကျစရိတ်များကို စတင်မှတ်တမ်းတင်နိုင်ပါသည်။',
                            'Record rent, utilities, supplies, or daily shop expenses here.',
                          )
                        : t(
                            lang,
                            'အရောင်းဆိုင်ခွဲများမှ တင်သွင်းထားသည့် ကုန်ကျစရိတ်စာရင်းများ ဤနေရာတွင် ပေါ်လာပါမည်။',
                            'Expenses submitted by Branch 1 and Branch 2 will appear here.',
                          )}
                    </p>
                    {canAdd && (
                      <button
                        type="button"
                        onClick={() => openAddModal()}
                        className="btn-orange mt-4 inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-4 text-xs font-semibold"
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        {t(lang, 'ကုန်ကျစရိတ် အသစ်ထည့်မည်', 'Add First Expense')}
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                filteredExpenses.map((item) => (
                  <tr key={item.id} className="transition-colors hover:bg-white/55">
                    <td className="px-4 py-3 font-mono text-[11.5px] text-zinc-700 whitespace-nowrap tabular-nums">
                      {item.date}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                          item.branch === 'branch1'
                            ? 'bg-orange-100/90 text-orange-800'
                            : 'bg-sky-100/90 text-sky-800'
                        }`}
                      >
                        {getBranchLabel(item.branch, lang)}
                      </span>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-zinc-700">
                      {EXPENSE_CATEGORY_LABELS[lang][item.category]}
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-semibold text-zinc-900">{item.title}</p>
                      {item.note && (
                        <p className="mt-0.5 text-[11px] text-zinc-500">{item.note}</p>
                      )}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-zinc-600">
                      {getPaymentMethodLabel(item.paymentMethod, lang)}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-zinc-500">
                      {item.recordedByName ?? '—'}
                    </td>
                    <td className="px-3 py-3 text-right font-mono font-bold text-zinc-900 whitespace-nowrap tabular-nums">
                      {formatMMK(item.amount)}
                    </td>
                    {canEdit && (
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            aria-label={t(lang, 'ပြင်ဆင်မည်', 'Edit expense')}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-orange-50 hover:text-orange-700"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(item)}
                            aria-label={t(lang, 'ဖျက်မည်', 'Delete expense')}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-red-50 hover:text-red-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Expense Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSubmit}
            className="glass-modal w-full max-w-md overflow-hidden rounded-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/70 bg-white/40 px-5 py-3.5">
              <h3 className="text-sm font-semibold text-zinc-900">
                {editing
                  ? t(lang, 'ကုန်ကျစရိတ် ပြင်ဆင်မည်', 'Edit Expense')
                  : t(lang, 'ကုန်ကျစရိတ် အသစ်ထည့်မည်', 'Add New Expense')}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-white/80"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-3.5 p-5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-medium text-zinc-700">
                    {t(lang, 'ဆိုင်ခွဲ *', 'Branch *')}
                  </span>
                  <select
                    value={lockedBranch ?? branch}
                    disabled={Boolean(lockedBranch)}
                    onChange={(e) => setBranch(e.target.value as ShopBranch)}
                    className="min-h-[38px] rounded-xl border border-zinc-200 bg-white px-3 text-zinc-900 disabled:bg-zinc-100 disabled:text-zinc-600 focus:border-orange-400 focus:outline-none"
                  >
                    <option value="branch1">{getBranchLabel('branch1', lang)}</option>
                    <option value="branch2">{getBranchLabel('branch2', lang)}</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-medium text-zinc-700">
                    {t(lang, 'ရက်စွဲ *', 'Date *')}
                  </span>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="min-h-[38px] rounded-xl border border-zinc-200 bg-white px-3 font-mono text-zinc-900 focus:border-orange-400 focus:outline-none"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-medium text-zinc-700">
                    {t(lang, 'အမျိုးအစား', 'Category')}
                  </span>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                    className="min-h-[38px] rounded-xl border border-zinc-200 bg-white px-3 text-zinc-900 focus:border-orange-400 focus:outline-none"
                  >
                    {EXPENSE_CATEGORY_ORDER.map((cat) => (
                      <option key={cat} value={cat}>
                        {EXPENSE_CATEGORY_LABELS[lang][cat]}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-medium text-zinc-700">
                    {t(lang, 'ငွေပေးချေမှု', 'Payment')}
                  </span>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    className="min-h-[38px] rounded-xl border border-zinc-200 bg-white px-3 text-zinc-900 focus:border-orange-400 focus:outline-none"
                  >
                    {PAYMENT_METHODS.map((pm) => (
                      <option key={pm} value={pm}>
                        {getPaymentMethodLabel(pm, lang)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-medium text-zinc-700">
                  {t(lang, 'အကြောင်းအရာ *', 'Description *')}
                </span>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={t(lang, 'ဥပမာ မီးဖိုး၊ ဆိုင်ခန်းငှားခ', 'e.g. Monthly electricity bill')}
                  className="min-h-[38px] rounded-xl border border-zinc-200 bg-white px-3 text-zinc-900 focus:border-orange-400 focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-medium text-zinc-700">
                  {t(lang, 'ပမာဏ (Ks) *', 'Amount (Ks) *')}
                </span>
                <input
                  type="number"
                  required
                  min={1}
                  step={1}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0"
                  className="min-h-[40px] rounded-xl border border-zinc-200 bg-white px-3 font-mono text-sm font-semibold text-zinc-900 tabular-nums focus:border-orange-400 focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-medium text-zinc-700">
                  {t(lang, 'မှတ်ချက် (မထည့်လဲရ)', 'Note (optional)')}
                </span>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={t(lang, 'အသေးစိတ် မှတ်ချက်...', 'Additional details...')}
                  className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-zinc-900 focus:border-orange-400 focus:outline-none"
                />
              </label>

              {formError && <p className="font-medium text-red-700">{formError}</p>}
            </div>

            <div className="flex justify-end gap-2 border-t border-white/70 bg-white/40 px-5 py-3">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[36px] rounded-xl border border-zinc-200 bg-white px-3.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
              >
                {t(lang, 'ပယ်ဖျက်', 'Cancel')}
              </button>
              <button
                type="submit"
                className="btn-orange min-h-[36px] rounded-xl px-4 text-xs font-semibold"
              >
                {editing
                  ? t(lang, 'ပြင်ဆင်သိမ်းဆည်းမည်', 'Save Changes')
                  : t(lang, 'သိမ်းဆည်းမည်', 'Add Expense')}
              </button>
            </div>
          </form>
        </div>
      )}

      <ExpenseReportModal
        open={reportOpen}
        expenses={filteredExpenses}
        settings={settings}
        branchFilter={effectiveBranchFilter}
        monthFilter={monthFilter}
        lang={lang}
        onClose={() => setReportOpen(false)}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        title={t(lang, 'ကုန်ကျစရိတ် ဖျက်မည်လား?', 'Delete expense entry?')}
        message={
          deleteTarget
            ? t(
                lang,
                `"${deleteTarget.title}" (${formatMMK(deleteTarget.amount)}) ကို ဖျက်လိုက်ပါမည်။`,
                `Delete "${deleteTarget.title}" (${formatMMK(deleteTarget.amount)}) from ${getBranchLabel(deleteTarget.branch, lang)}?`,
              )
            : ''
        }
        confirmLabel={t(lang, 'ဖျက်မည်', 'Delete')}
        cancelLabel={t(lang, 'မဖျက်တော့ပါ', 'Cancel')}
        onConfirm={() => {
          if (deleteTarget) {
            onDeleteExpense(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
