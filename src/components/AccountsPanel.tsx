import { useState } from 'react';
import {
  Eye,
  EyeOff,
  Lock,
  Pencil,
  Plus,
  ShieldCheck,
  Store,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import {
  createUserCredentials,
  isValidUsername,
  normalizeUsername,
  verifyPassword,
} from '../lib/auth';
import {
  formatDateOnly,
  formatTimeYangon,
  generateId,
  getBranchLabel,
} from '../lib/format';
import { t } from '../lib/i18n';
import type { Language, ShopBranch, UserAccount } from '../types/shop';
import { ConfirmDialog } from './ConfirmDialog';

interface AccountsPanelProps {
  users: UserAccount[];
  currentUserId: string;
  lang: Language;
  onAddUser: (user: UserAccount) => void;
  onToggleUserActive: (userId: string) => void;
  onUpdateProfile: (
    userId: string,
    updates: {
      displayName: string;
      username: string;
      passwordSalt?: string;
      passwordHash?: string;
    },
  ) => void;
  onDeleteUser: (userId: string) => void;
}

export function AccountsPanel({
  users,
  currentUserId,
  lang,
  onAddUser,
  onToggleUserActive,
  onUpdateProfile,
  onDeleteUser,
}: AccountsPanelProps) {
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [branch, setBranch] = useState<ShopBranch>('branch1');
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const [editTarget, setEditTarget] = useState<UserAccount | null>(null);
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [currentOwnerPass, setCurrentOwnerPass] = useState('');
  const [showEditPasswords, setShowEditPasswords] = useState(false);
  const [editError, setEditError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<UserAccount | null>(null);

  const flashNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((prev) => (prev === msg ? '' : prev));
    }, 3200);
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const cleanName = displayName.trim();
    const normUser = normalizeUsername(username);

    if (!cleanName) {
      setFormError(t(lang, 'အရောင်းစာရေးအမည် ထည့်ပါ။', 'Enter staff display name.'));
      return;
    }
    if (!isValidUsername(normUser)) {
      setFormError(
        t(
          lang,
          'Username သည် ၃–၃၂ လုံး (အင်္ဂလိပ်စာလုံး၊ ဂဏန်း၊ . _ -) ဖြစ်ရပါမည်။',
          'Username must be 3–32 characters (letters, numbers, ., _, -).',
        ),
      );
      return;
    }
    if (users.some((u) => normalizeUsername(u.username) === normUser)) {
      setFormError(
        t(lang, 'ဤ Username ကို အသုံးပြုပြီးသားဖြစ်နေပါသည်။', 'This username is already taken.'),
      );
      return;
    }
    if (password.length < 6) {
      setFormError(
        t(lang, 'စကားဝှက် အနည်းဆုံး ၆ လုံး ထည့်ပါ။', 'Password must be at least 6 characters.'),
      );
      return;
    }

    setBusy(true);
    try {
      const { passwordSalt, passwordHash } = await createUserCredentials(password);
      const staff: UserAccount = {
        id: generateId('USR'),
        username: normUser,
        displayName: cleanName,
        role: 'staff',
        branch,
        passwordSalt,
        passwordHash,
        active: true,
        createdAt: new Date().toISOString(),
      };
      onAddUser(staff);
      setDisplayName('');
      setUsername('');
      setPassword('');
      flashNotice(
        t(
          lang,
          `${cleanName} (${getBranchLabel(branch, lang)}) အကောင့် ဖန်တီးပြီးပါပြီ။`,
          `Created login for ${cleanName} (${getBranchLabel(branch, lang)}).`,
        ),
      );
    } finally {
      setBusy(false);
    }
  };

  const openEditModal = (user: UserAccount) => {
    setEditTarget(user);
    setEditDisplayName(user.displayName);
    setEditUsername(user.username);
    setEditPassword('');
    setCurrentOwnerPass('');
    setShowEditPasswords(false);
    setEditError('');
  };

  const handleConfirmEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setEditError('');

    const cleanName = editDisplayName.trim();
    const normUser = normalizeUsername(editUsername);
    if (!cleanName) {
      setEditError(t(lang, 'အမည် ထည့်သွင်းပါ။', 'Enter a display name.'));
      return;
    }
    if (!isValidUsername(normUser)) {
      setEditError(
        t(
          lang,
          'Username သည် ၃–၃၂ လုံး (အင်္ဂလိပ်စာလုံး၊ ဂဏန်း၊ . _ -) ဖြစ်ရပါမည်။',
          'Username must be 3–32 characters (letters, numbers, ., _, -).',
        ),
      );
      return;
    }
    if (
      users.some(
        (u) => u.id !== editTarget.id && normalizeUsername(u.username) === normUser,
      )
    ) {
      setEditError(
        t(lang, 'ဤ Username ကို အသုံးပြုပြီးသားဖြစ်နေပါသည်။', 'This username is already taken.'),
      );
      return;
    }
    if (editPassword && editPassword.length < 6) {
      setEditError(
        t(lang, 'စကားဝှက်အသစ် အနည်းဆုံး ၆ လုံး ထည့်ပါ။', 'New password must be at least 6 characters.'),
      );
      return;
    }

    setBusy(true);
    try {
      if (editTarget.id === currentUserId) {
        if (!currentOwnerPass) {
          setEditError(
            t(
              lang,
              'ပြောင်းလဲရန် လက်ရှိ Owner စကားဝှက်ကို ထည့်သွင်းပါ။',
              'Enter your current password to save changes.',
            ),
          );
          return;
        }
        const validCurrent = await verifyPassword(
          currentOwnerPass,
          editTarget.passwordSalt,
          editTarget.passwordHash,
        );
        if (!validCurrent) {
          setEditError(
            t(lang, 'လက်ရှိ Owner စကားဝှက် မမှန်ကန်ပါ။', 'Current password is incorrect.'),
          );
          return;
        }
      }

      let passwordSalt: string | undefined;
      let passwordHash: string | undefined;
      if (editPassword) {
        const creds = await createUserCredentials(editPassword);
        passwordSalt = creds.passwordSalt;
        passwordHash = creds.passwordHash;
      }

      onUpdateProfile(editTarget.id, {
        displayName: cleanName,
        username: normUser,
        ...(passwordSalt && passwordHash ? { passwordSalt, passwordHash } : {}),
      });
      setEditTarget(null);
      setEditPassword('');
      setCurrentOwnerPass('');
      flashNotice(
        t(
          lang,
          `${cleanName} အကောင့်အချက်အလက် ပြင်ဆင်ပြီးပါပြီ။`,
          `Updated account profile for ${cleanName}.`,
        ),
      );
    } finally {
      setBusy(false);
    }
  };

  const sortedUsers = [...users].sort((a, b) => {
    if (a.role !== b.role) return a.role === 'owner' ? -1 : 1;
    if (a.branch !== b.branch) return (a.branch ?? '') < (b.branch ?? '') ? -1 : 1;
    return a.displayName.localeCompare(b.displayName);
  });

  return (
    <div className="glass-card space-y-5 rounded-2xl p-6">
      <div>
        <h2 className="text-base font-semibold text-zinc-900">
          {t(lang, 'အရောင်းဆိုင် အကောင့်များ စီမံခန့်ခွဲမှု', 'Shop Login Accounts')}
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-zinc-500">
          {t(
            lang,
            'ဆိုင်ခွဲ (၁) နှင့် ဆိုင်ခွဲ (၂) အရောင်းစာရေးများအတွက် ကိုယ်ပိုင် Username / Password ဖန်တီးပေးနိုင်ပါသည်။ အရောင်းစာရေးများသည် မိမိတာဝန်ကျရာ ဆိုင်၏ ပစ္စည်းစာရင်းကို ကြည့်ရှုရန်နှင့် အရောင်းဖွင့်ရန်သာ ခွင့်ပြုထားပြီး ပြင်ဆင်ဖျက်သိမ်းခွင့် မရှိပါ။',
            'Create dedicated login accounts for Shop 1 and Shop 2 sales staff. Staff can only view their assigned branch stock and process sales, with zero edit or delete permissions.',
          )}
        </p>
      </div>

      {/* Create Staff Account Form */}
      <form
        onSubmit={handleCreateStaff}
        className="space-y-3 rounded-2xl border border-white/80 bg-white/50 p-4 text-xs backdrop-blur-md"
      >
        <p className="font-semibold text-zinc-800">
          {t(lang, 'အရောင်းစာရေး အကောင့်အသစ် ဖန်တီးမည်', 'Create Branch Staff Account')}
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="flex flex-col gap-1">
            <span className="font-medium text-zinc-600">
              {t(lang, 'တာဝန်ကျရာဆိုင်', 'Assigned Branch')}
            </span>
            <select
              value={branch}
              onChange={(e) => setBranch(e.target.value as ShopBranch)}
              className="min-h-[38px] rounded-xl border border-white/80 bg-white/85 px-2.5 text-xs text-zinc-900 focus:border-orange-400 focus:outline-none"
            >
              <option value="branch1">{getBranchLabel('branch1', lang)}</option>
              <option value="branch2">{getBranchLabel('branch2', lang)}</option>
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-medium text-zinc-600">
              {t(lang, 'အရောင်းစာရေး အမည် *', 'Staff Name *')}
            </span>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={t(lang, 'ဥပမာ မောင်အောင်', 'e.g. Mg Aung')}
              className="min-h-[38px] rounded-xl border border-white/80 bg-white/85 px-3 text-xs text-zinc-900 focus:border-orange-400 focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-medium text-zinc-600">Username *</span>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={branch === 'branch1' ? 'shop1_aung' : 'shop2_su'}
              className="min-h-[38px] rounded-xl border border-white/80 bg-white/85 px-3 font-mono text-xs text-zinc-900 focus:border-orange-400 focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-medium text-zinc-600">Password * (6+)</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••"
              className="min-h-[38px] rounded-xl border border-white/80 bg-white/85 px-3 text-xs text-zinc-900 focus:border-orange-400 focus:outline-none"
            />
          </label>
        </div>

        {formError && <p className="font-medium text-red-700">{formError}</p>}
        {notice && <p className="font-medium text-emerald-700">{notice}</p>}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={busy}
            className="btn-orange inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-4 text-xs font-semibold disabled:opacity-60"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {t(lang, 'အကောင့်ဖန်တီးမည်', 'Create Login Account')}
          </button>
        </div>
      </form>

      {/* Accounts List */}
      <div className="overflow-hidden rounded-2xl border border-white/80 bg-white/45">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-200/50 bg-white/45 text-[10.5px] font-semibold tracking-wider text-zinc-500 uppercase">
                <th className="px-4 py-2.5">{t(lang, 'အမည် / Username', 'Account')}</th>
                <th className="px-3 py-2.5">{t(lang, 'အခန်းကဏ္ဍ / ဆိုင်', 'Role / Branch')}</th>
                <th className="px-3 py-2.5">{t(lang, 'နောက်ဆုံးဝင်ရောက်ချိန်', 'Last Login')}</th>
                <th className="px-3 py-2.5">{t(lang, 'အခြေအနေ', 'Status')}</th>
                <th className="px-4 py-2.5 text-right">{t(lang, 'လုပ်ဆောင်ချက်', 'Actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200/45">
              {sortedUsers.map((u) => {
                const isOwner = u.role === 'owner';
                return (
                  <tr key={u.id} className="hover:bg-white/50">
                    <td className="px-4 py-2.5">
                      <p className="font-semibold text-zinc-900">{u.displayName}</p>
                      <p className="font-mono text-[11px] text-zinc-500">@{u.username}</p>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                          isOwner
                            ? 'bg-zinc-900 text-white'
                            : u.branch === 'branch1'
                              ? 'bg-orange-100/90 text-orange-800'
                              : 'bg-sky-100/90 text-sky-800'
                        }`}
                      >
                        {isOwner ? (
                          <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          <Store className="h-3 w-3" aria-hidden="true" />
                        )}
                        {isOwner
                          ? 'Owner'
                          : getBranchLabel(u.branch, lang)}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-zinc-600 tabular-nums whitespace-nowrap">
                      {u.lastLoginAt
                        ? `${formatDateOnly(u.lastLoginAt)} ${formatTimeYangon(u.lastLoginAt, false)}`
                        : '—'}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <span
                        className={`text-[11px] font-semibold ${
                          u.active ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {u.active
                          ? t(lang, 'ဖွင့်ထား', 'Active')
                          : t(lang, 'ပိတ်ထား', 'Locked')}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(u)}
                          title={t(lang, 'အမည် / Username / Password ပြင်မည်', 'Edit name, username & password')}
                          aria-label={t(lang, 'အမည် / Username / Password ပြင်မည်', 'Edit name, username & password')}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-orange-50 hover:text-orange-700"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        {!isOwner && (
                          <>
                            <button
                              type="button"
                              onClick={() => onToggleUserActive(u.id)}
                              title={
                                u.active
                                  ? t(lang, 'အကောင့်ပိတ်မည်', 'Lock account')
                                  : t(lang, 'အကောင့်ပြန်ဖွင့်မည်', 'Unlock account')
                              }
                              aria-label={
                                u.active
                                  ? t(lang, 'အကောင့်ပိတ်မည်', 'Lock account')
                                  : t(lang, 'အကောင့်ပြန်ဖွင့်မည်', 'Unlock account')
                              }
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-amber-50 hover:text-amber-700"
                            >
                              {u.active ? (
                                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(u)}
                              title={t(lang, 'ဖျက်မည်', 'Delete account')}
                              aria-label={t(lang, 'ဖျက်မည်', 'Delete account')}
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-red-50 hover:text-red-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Account Name, Username & Password Modal */}
      {editTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleConfirmEdit}
            className="glass-modal w-full max-w-sm overflow-hidden rounded-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/70 bg-white/40 px-5 py-3.5">
              <h3 className="text-sm font-semibold text-zinc-900">
                {t(lang, 'အကောင့်ပြင်ဆင်မည်', 'Edit Account')} — {editTarget.displayName}
              </h3>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                aria-label="Close"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-white/80"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="space-y-3 p-5 text-xs">
              <label className="flex flex-col gap-1.5">
                <span className="font-medium text-zinc-700">
                  {t(lang, 'အမည် (Display Name)', 'Display Name')}
                </span>
                <input
                  type="text"
                  required
                  value={editDisplayName}
                  onChange={(e) => setEditDisplayName(e.target.value)}
                  className="min-h-[38px] rounded-xl border border-zinc-200 bg-white px-3 text-zinc-900 focus:border-orange-400 focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-medium text-zinc-700">Username</span>
                <input
                  type="text"
                  required
                  value={editUsername}
                  onChange={(e) => setEditUsername(e.target.value)}
                  className="min-h-[38px] rounded-xl border border-zinc-200 bg-white px-3 font-mono text-zinc-900 focus:border-orange-400 focus:outline-none"
                />
              </label>

              {editTarget.id === currentUserId && (
                <label className="flex flex-col gap-1.5">
                  <span className="font-medium text-zinc-700">
                    {t(lang, 'လက်ရှိ စကားဝှက် *', 'Current Password *')}
                  </span>
                  <div className="relative">
                    <input
                      type={showEditPasswords ? 'text' : 'password'}
                      required
                      value={currentOwnerPass}
                      onChange={(e) => setCurrentOwnerPass(e.target.value)}
                      placeholder="••••••"
                      className="min-h-[38px] w-full rounded-xl border border-zinc-200 bg-white pr-9 pl-3 focus:border-orange-400 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowEditPasswords((prev) => !prev)}
                      aria-label={showEditPasswords ? 'Hide password' : 'Show password'}
                      className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-zinc-400 hover:text-zinc-700"
                    >
                      {showEditPasswords ? (
                        <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </label>
              )}

              <label className="flex flex-col gap-1.5">
                <span className="font-medium text-zinc-700">
                  {t(
                    lang,
                    'စကားဝှက်အသစ် (ပြောင်းလိုမှသာ ထည့်ပါ)',
                    'New Password (leave blank to keep current)',
                  )}
                </span>
                <input
                  type={showEditPasswords ? 'text' : 'password'}
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  placeholder="Min 6 characters"
                  className="min-h-[38px] rounded-xl border border-zinc-200 bg-white px-3 focus:border-orange-400 focus:outline-none"
                />
              </label>

              {editError && <p className="font-medium text-red-700">{editError}</p>}
            </div>
            <div className="flex justify-end gap-2 border-t border-white/70 bg-white/40 px-5 py-3">
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="min-h-[36px] rounded-xl border border-zinc-200 bg-white px-3.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
              >
                {t(lang, 'ပယ်ဖျက်', 'Cancel')}
              </button>
              <button
                type="submit"
                disabled={busy}
                className="btn-orange min-h-[36px] rounded-xl px-4 text-xs font-semibold disabled:opacity-60"
              >
                {t(lang, 'သိမ်းဆည်းမည်', 'Save Changes')}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title={t(lang, 'အကောင့် ဖျက်မည်လား?', 'Delete account?')}
        message={
          deleteTarget
            ? t(
                lang,
                `${deleteTarget.displayName} (@${deleteTarget.username}) အကောင့်ကို ဖျက်လိုက်ပါမည်။ ယခင်ရောင်းချခဲ့သော ဘောင်ချာမှတ်တမ်းများကို မထိခိုက်ပါ။`,
                `Delete login account ${deleteTarget.displayName} (@${deleteTarget.username})? Past sales records will keep their cashier history.`,
              )
            : ''
        }
        confirmLabel={t(lang, 'ဖျက်မည်', 'Delete')}
        cancelLabel={t(lang, 'မဖျက်တော့ပါ', 'Cancel')}
        onConfirm={() => {
          if (deleteTarget) {
            onDeleteUser(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
