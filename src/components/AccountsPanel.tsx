import { useState } from 'react';
import {
  Lock,
  Mail,
  Pencil,
  Plus,
  ShieldCheck,
  Store,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { formatDateOnly, formatTimeYangon, getBranchLabel } from '../lib/format';
import type { CloudMember, StaffInvite } from '../lib/firestoreStore';
import { t } from '../lib/i18n';
import type { Language, ShopBranch } from '../types/shop';
import { ConfirmDialog } from './ConfirmDialog';

interface AccountsPanelProps {
  members: CloudMember[];
  invites: StaffInvite[];
  currentUserId: string;
  lang: Language;
  onInviteStaff: (payload: {
    email: string;
    displayName: string;
    branch: ShopBranch;
  }) => Promise<string | null>;
  onToggleInvite: (invite: StaffInvite) => void;
  onDeleteInvite: (inviteId: string) => void;
  onToggleMemberActive: (member: CloudMember) => void;
  onUpdateMemberName: (memberId: string, displayName: string) => Promise<string | null>;
  onDeleteMember: (memberId: string) => void;
}

export function AccountsPanel({
  members,
  invites,
  currentUserId,
  lang,
  onInviteStaff,
  onToggleInvite,
  onDeleteInvite,
  onToggleMemberActive,
  onUpdateMemberName,
  onDeleteMember,
}: AccountsPanelProps) {
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [branch, setBranch] = useState<ShopBranch>('branch1');
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const [editMember, setEditMember] = useState<CloudMember | null>(null);
  const [editName, setEditName] = useState('');
  const [editError, setEditError] = useState('');
  const [editBusy, setEditBusy] = useState(false);

  const [deleteMemberTarget, setDeleteMemberTarget] = useState<CloudMember | null>(null);
  const [deleteInviteTarget, setDeleteInviteTarget] = useState<StaffInvite | null>(null);

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setNotice('');
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = displayName.trim();
    if (!cleanName) {
      setFormError(t(lang, 'ဝန်ထမ်းအမည် ထည့်သွင်းပါ။', 'Enter a staff display name.'));
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setFormError(t(lang, 'မှန်ကန်သော Google Email ထည့်သွင်းပါ။', 'Enter a valid Google email address.'));
      return;
    }

    setBusy(true);
    try {
      const err = await onInviteStaff({ email: cleanEmail, displayName: cleanName, branch });
      if (err) {
        setFormError(err);
        return;
      }
      setDisplayName('');
      setEmail('');
      setNotice(
        t(
          lang,
          `${cleanEmail} အား ${getBranchLabel(branch, lang)} တွင် ဝင်ရောက်ခွင့် ပေးပြီးပါပြီ။`,
          `Authorized ${cleanEmail} for ${getBranchLabel(branch, lang)}.`,
        ),
      );
      window.setTimeout(() => setNotice(''), 3500);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editMember) return;
    setEditError('');
    const clean = editName.trim();
    if (!clean) {
      setEditError(t(lang, 'အမည် ထည့်သွင်းပါ။', 'Display name is required.'));
      return;
    }
    setEditBusy(true);
    try {
      const err = await onUpdateMemberName(editMember.uid, clean);
      if (err) {
        setEditError(err);
        return;
      }
      setEditMember(null);
      setNotice(t(lang, 'အကောင့်အမည် ပြင်ဆင်ပြီးပါပြီ။', 'Display name updated.'));
      window.setTimeout(() => setNotice(''), 3000);
    } finally {
      setEditBusy(false);
    }
  };

  const activeEmails = new Set(members.map((m) => m.email.trim().toLowerCase()));
  const pendingInvites = invites.filter((inv) => !activeEmails.has(inv.email.trim().toLowerCase()));

  return (
    <div className="glass-card space-y-6 rounded-2xl p-6">
      <div>
        <h2 className="text-base font-semibold text-zinc-900">
          {t(lang, 'အကောင့်နှင့် ဆိုင်ခွဲဝင်ရောက်ခွင့် စီမံခန့်ခွဲမှု', 'Team Access & Branch Permissions')}
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-zinc-500">
          {t(
            lang,
            'ဆိုင်ခွဲ (၁) နှင့် ဆိုင်ခွဲ (၂) ဝန်ထမ်းများ၏ Google Email ကို ထည့်သွင်းပြီး ဝင်ရောက်ခွင့် ပေးနိုင်ပါသည်။ ဝန်ထမ်းများသည် သက်ဆိုင်ရာ ဆိုင်ခွဲ၏ POS၊ လက်ကျန်၊ အရောင်းစာရင်းနှင့် ကုန်ကျစရိတ်မှတ်တမ်းသစ်ကိုသာ သုံးစွဲနိုင်ပါသည်။',
            'Authorize staff Google emails for Shop 1 or Shop 2. Staff sign in once with Google on any device and only access their assigned branch.',
          )}
        </p>
      </div>

      {/* Invite Staff by Google Email */}
      <form
        onSubmit={(e) => void handleInviteSubmit(e)}
        className="grid grid-cols-1 gap-3 rounded-2xl border border-zinc-200/80 bg-zinc-50/70 p-4 sm:grid-cols-2 lg:grid-cols-12"
      >
        <div className="lg:col-span-3">
          <label className="mb-1 block text-[11px] font-semibold text-zinc-600">
            {t(lang, 'အမည် (Display Name)', 'Display Name')}
          </label>
          <input
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder={t(lang, 'ဥပမာ - မဆု (ဆိုင် ၁)', 'e.g. Su Su (Shop 1)')}
            className="min-h-[40px] w-full rounded-xl border border-zinc-200 bg-white px-3 text-xs text-zinc-900 focus:border-orange-400 focus:outline-none"
          />
        </div>
        <div className="lg:col-span-4">
          <label className="mb-1 block text-[11px] font-semibold text-zinc-600">
            {t(lang, 'ဝန်ထမ်း Google Email', 'Staff Google Email')}
          </label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="staff@gmail.com"
            className="min-h-[40px] w-full rounded-xl border border-zinc-200 bg-white px-3 font-mono text-xs text-zinc-900 focus:border-orange-400 focus:outline-none"
          />
        </div>
        <div className="lg:col-span-3">
          <label className="mb-1 block text-[11px] font-semibold text-zinc-600">
            {t(lang, 'တာဝန်ကျ ဆိုင်ခွဲ', 'Assigned Branch')}
          </label>
          <select
            value={branch}
            onChange={(e) => setBranch(e.target.value === 'branch2' ? 'branch2' : 'branch1')}
            className="min-h-[40px] w-full rounded-xl border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-900 focus:border-orange-400 focus:outline-none"
          >
            <option value="branch1">{getBranchLabel('branch1', lang)}</option>
            <option value="branch2">{getBranchLabel('branch2', lang)}</option>
          </select>
        </div>
        <div className="flex items-end lg:col-span-2">
          <button
            type="submit"
            disabled={busy}
            className="btn-orange inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-white disabled:opacity-60"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {busy ? t(lang, 'သိမ်းနေ...', 'Saving...') : t(lang, 'ထည့်သွင်းမည်', 'Authorize')}
          </button>
        </div>
        {formError && (
          <p className="text-xs font-medium text-red-600 sm:col-span-2 lg:col-span-12">
            {formError}
          </p>
        )}
        {notice && (
          <p className="text-xs font-medium text-emerald-700 sm:col-span-2 lg:col-span-12">
            {notice}
          </p>
        )}
      </form>

      {/* Active Signed-in Members */}
      <div className="space-y-2.5">
        <h3 className="text-xs font-semibold tracking-wider text-zinc-500 uppercase">
          {t(lang, 'ဝင်ရောက်ထားသော အကောင့်များ', 'Active Accounts')} ({members.length})
        </h3>
        <div className="divide-y divide-zinc-100 rounded-2xl border border-zinc-200/80 bg-white">
          {members.map((m) => {
            const isSelf = m.uid === currentUserId;
            const isOwnerRole = m.role === 'owner';
            return (
              <div
                key={m.uid}
                className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                      isOwnerRole
                        ? 'bg-orange-100 text-orange-600'
                        : 'bg-sky-100 text-sky-700'
                    }`}
                  >
                    {isOwnerRole ? (
                      <ShieldCheck className="h-4.5 w-4.5" aria-hidden="true" />
                    ) : (
                      <Store className="h-4.5 w-4.5" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-semibold text-zinc-900">
                        {m.displayName}
                      </span>
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                          isOwnerRole
                            ? 'bg-orange-50 text-orange-700'
                            : 'bg-sky-50 text-sky-700'
                        }`}
                      >
                        {isOwnerRole
                          ? 'Owner'
                          : getBranchLabel(m.branch === 'branch2' ? 'branch2' : 'branch1', lang)}
                      </span>
                      {!m.active && (
                        <span className="rounded-md bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-700">
                          {t(lang, 'ပိတ်ထားသည်', 'Locked')}
                        </span>
                      )}
                      {isSelf && (
                        <span className="text-[10px] font-medium text-emerald-700">
                          ({t(lang, 'လက်ရှိအကောင့်', 'You')})
                        </span>
                      )}
                    </div>
                    <p className="truncate font-mono text-[11px] text-zinc-500">{m.email}</p>
                    {m.lastLoginAt && (
                      <p className="text-[10.5px] text-zinc-400">
                        {t(lang, 'နောက်ဆုံးဝင်ရောက်ချိန်', 'Last sign-in')}:{' '}
                        {formatDateOnly(m.lastLoginAt)} {formatTimeYangon(m.lastLoginAt, false)}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={() => {
                      setEditMember(m);
                      setEditName(m.displayName);
                      setEditError('');
                    }}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-zinc-200 px-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    {t(lang, 'ပြင်မည်', 'Edit')}
                  </button>
                  {!isOwnerRole && (
                    <>
                      <button
                        type="button"
                        onClick={() => onToggleMemberActive(m)}
                        title={m.active ? 'Lock account' : 'Activate account'}
                        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                          m.active
                            ? 'border-amber-200 text-amber-700 hover:bg-amber-50'
                            : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                        }`}
                      >
                        {m.active ? (
                          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteMemberTarget(m)}
                        title="Remove account"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Pending Email Invitations */}
      {pendingInvites.length > 0 && (
        <div className="space-y-2.5">
          <h3 className="text-xs font-semibold tracking-wider text-zinc-500 uppercase">
            {t(lang, 'ဝင်ရောက်ရန် စောင့်နေသော အီးမေးလ်များ', 'Authorized Emails (Pending First Sign-in)')} (
            {pendingInvites.length})
          </h3>
          <div className="divide-y divide-zinc-100 rounded-2xl border border-zinc-200/80 bg-white">
            {pendingInvites.map((inv) => (
              <div
                key={inv.id}
                className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-zinc-600">
                    <Mail className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-semibold text-zinc-900">
                        {inv.displayName}
                      </span>
                      <span className="rounded-md bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700">
                        {getBranchLabel(inv.branch, lang)}
                      </span>
                      {!inv.active && (
                        <span className="rounded-md bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-700">
                          {t(lang, 'ပိတ်ထားသည်', 'Paused')}
                        </span>
                      )}
                    </div>
                    <p className="truncate font-mono text-[11px] text-zinc-500">{inv.email}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={() => onToggleInvite(inv)}
                    className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                      inv.active
                        ? 'border-amber-200 text-amber-700 hover:bg-amber-50'
                        : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                    }`}
                  >
                    {inv.active ? (
                      <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteInviteTarget(inv)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Edit Display Name Modal */}
      {editMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4 backdrop-blur-xs">
          <form
            onSubmit={(e) => void handleSaveName(e)}
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-semibold text-zinc-900">
                {t(lang, 'အကောင့်အမည် ပြင်ဆင်မည်', 'Edit Account Name')}
              </h3>
              <button
                type="button"
                onClick={() => setEditMember(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <p className="mb-3 rounded-lg bg-zinc-50 px-3 py-2 font-mono text-xs text-zinc-600">
              {editMember.email}
            </p>
            <label className="block space-y-1.5 text-xs">
              <span className="font-medium text-zinc-700">
                {t(lang, 'ပြသမည့် အမည်', 'Display Name')}
              </span>
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-zinc-200 px-3 text-sm focus:border-orange-400 focus:outline-none"
              />
            </label>
            {editError && <p className="mt-2 text-xs font-medium text-red-600">{editError}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditMember(null)}
                className="min-h-[38px] rounded-xl border border-zinc-200 px-4 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
              >
                {t(lang, 'ပယ်ဖျက်', 'Cancel')}
              </button>
              <button
                type="submit"
                disabled={editBusy}
                className="btn-orange min-h-[38px] rounded-xl px-4 text-xs font-semibold text-white disabled:opacity-60"
              >
                {editBusy ? t(lang, 'သိမ်းနေ...', 'Saving...') : t(lang, 'သိမ်းမည်', 'Save')}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteMemberTarget)}
        title={t(lang, 'ဝန်ထမ်းအကောင့် ဖယ်ရှားမည်လား?', 'Remove staff account?')}
        message={
          deleteMemberTarget
            ? `${deleteMemberTarget.displayName} (${deleteMemberTarget.email}) will immediately lose access to this shop.`
            : ''
        }
        confirmLabel={t(lang, 'ဖယ်ရှားမည်', 'Remove')}
        cancelLabel={t(lang, 'ပယ်ဖျက်', 'Cancel')}
        onConfirm={() => {
          if (deleteMemberTarget) onDeleteMember(deleteMemberTarget.uid);
          setDeleteMemberTarget(null);
        }}
        onCancel={() => setDeleteMemberTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteInviteTarget)}
        title={t(lang, 'အီးမေးလ်ဖိတ်ခေါ်ချက် ဖျက်မည်လား?', 'Remove email authorization?')}
        message={deleteInviteTarget ? `${deleteInviteTarget.email} will no longer be able to join.` : ''}
        confirmLabel={t(lang, 'ဖျက်မည်', 'Delete')}
        cancelLabel={t(lang, 'ပယ်ဖျက်', 'Cancel')}
        onConfirm={() => {
          if (deleteInviteTarget) onDeleteInvite(deleteInviteTarget.id);
          setDeleteInviteTarget(null);
        }}
        onCancel={() => setDeleteInviteTarget(null)}
      />
    </div>
  );
}
