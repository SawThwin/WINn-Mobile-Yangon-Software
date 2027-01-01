import { useState } from 'react';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  Store,
  User,
} from 'lucide-react';
import {
  createUserCredentials,
  isValidUsername,
  normalizeUsername,
  verifyPassword,
} from '../lib/auth';
import { generateId, getBranchLabel } from '../lib/format';
import { t } from '../lib/i18n';
import type { Language, ShopSettings, UserAccount } from '../types/shop';

type LoginPortal = 'branch1' | 'branch2' | 'owner';

interface EntryGateProps {
  users: UserAccount[];
  settings: ShopSettings;
  lang: Language;
  onCreateInitialOwner: (owner: UserAccount, remember: boolean) => void;
  onLoginSuccess: (user: UserAccount, remember: boolean) => void;
}

export function EntryGate({
  users,
  settings,
  lang,
  onCreateInitialOwner,
  onLoginSuccess,
}: EntryGateProps) {
  const hasOwner = users.some((u) => u.role === 'owner' && u.active);
  const [stage, setStage] = useState<'splash' | 'auth'>('splash');
  const [portal, setPortal] = useState<LoginPortal>('branch1');

  // Login form state
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [rememberLogin, setRememberLogin] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // First-run Owner setup state
  const [ownerDisplayName, setOwnerDisplayName] = useState('Owner');
  const [ownerUsername, setOwnerUsername] = useState('owner');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [ownerConfirm, setOwnerConfirm] = useState('');

  const handleOpenAuth = () => {
    setErrorMsg('');
    setPassword('');
    setStage('auth');
  };

  const handleSelectPortal = (next: LoginPortal) => {
    setPortal(next);
    setErrorMsg('');
    setPassword('');
  };

  const handleSetupOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const displayName = ownerDisplayName.trim() || 'Owner';
    const normUser = normalizeUsername(ownerUsername);

    if (!isValidUsername(normUser)) {
      setErrorMsg(
        t(
          lang,
          'Username သည် အနည်းဆုံး ၃ လုံး (အင်္ဂလိပ်စာလုံး၊ ဂဏန်း၊ . _ -) ဖြစ်ရပါမည်။',
          'Username must be 3–32 characters (letters, numbers, ., _, -).',
        ),
      );
      return;
    }
    if (ownerPassword.length < 6) {
      setErrorMsg(
        t(
          lang,
          'စကားဝှက် (Password) အနည်းဆုံး ၆ လုံး ထည့်သွင်းပါ။',
          'Password must be at least 6 characters.',
        ),
      );
      return;
    }
    if (ownerPassword !== ownerConfirm) {
      setErrorMsg(
        t(lang, 'စကားဝှက်နှစ်ခု မတူညီပါ။', 'Passwords do not match.'),
      );
      return;
    }

    setSubmitting(true);
    try {
      const { passwordSalt, passwordHash } = await createUserCredentials(ownerPassword);
      const now = new Date().toISOString();
      const ownerAccount: UserAccount = {
        id: generateId('USR'),
        username: normUser,
        displayName,
        role: 'owner',
        passwordSalt,
        passwordHash,
        active: true,
        createdAt: now,
        lastLoginAt: now,
      };
      onCreateInitialOwner(ownerAccount, rememberLogin);
    } catch {
      setErrorMsg(
        t(
          lang,
          'Owner အကောင့် ဖန်တီးမရပါ။ ပြန်လည်ကြိုးစားပါ။',
          'Unable to create owner account. Please try again.',
        ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const normUser = normalizeUsername(username);
    if (!normUser || !password) {
      setErrorMsg(
        t(
          lang,
          'Username နှင့် Password ကို ပြည့်စုံစွာ ထည့်သွင်းပါ။',
          'Enter both username and password.',
        ),
      );
      return;
    }

    setSubmitting(true);
    try {
      const target = users.find((u) => normalizeUsername(u.username) === normUser);
      if (!target) {
        setErrorMsg(
          t(lang, 'Username သို့မဟုတ် Password မှားယွင်းနေပါသည်။', 'Invalid username or password.'),
        );
        return;
      }

      const valid = await verifyPassword(password, target.passwordSalt, target.passwordHash);
      if (!valid) {
        setErrorMsg(
          t(lang, 'Username သို့မဟုတ် Password မှားယွင်းနေပါသည်။', 'Invalid username or password.'),
        );
        return;
      }

      if (!target.active) {
        setErrorMsg(
          t(
            lang,
            'ဤအကောင့်ကို ပိုင်ရှင်မှ ခေတ္တပိတ်ထားပါသည်။',
            'This account has been locked by the owner.',
          ),
        );
        return;
      }

      if (portal === 'owner' && target.role !== 'owner') {
        setErrorMsg(
          t(
            lang,
            'ဤအကောင့်သည် Owner အကောင့်မဟုတ်ပါ။ မိမိတာဝန်ကျရာ ဆိုင်ခွဲ Tab မှ ဝင်ရောက်ပါ။',
            'This account is not an owner account. Please sign in under your assigned branch.',
          ),
        );
        return;
      }

      if (
        (portal === 'branch1' || portal === 'branch2') &&
        target.role === 'staff' &&
        target.branch !== portal
      ) {
        setErrorMsg(
          t(
            lang,
            `ဤအကောင့်သည် ${getBranchLabel(target.branch, lang)} အတွက်သာ ခွင့်ပြုထားပါသည်။`,
            `This account is only authorized for ${getBranchLabel(target.branch, lang)}.`,
          ),
        );
        return;
      }

      onLoginSuccess(target, rememberLogin);
    } catch {
      setErrorMsg(
        t(lang, 'ဝင်ရောက်စစ်ဆေးရာတွင် အမှားဖြစ်ပွားပါသည်။', 'Sign-in verification failed.'),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const branch1StaffCount = users.filter(
    (u) => u.role === 'staff' && u.branch === 'branch1' && u.active,
  ).length;
  const branch2StaffCount = users.filter(
    (u) => u.role === 'staff' && u.branch === 'branch2' && u.active,
  ).length;

  if (stage === 'splash') {
    const bluePhone = '/src/assets/images/item_phone_blue_1798804489396.jpg';
    const foldPhone = '/src/assets/images/item_phone_fold_1798804488856.jpg';
    const watch = '/src/assets/images/item_watch_ultra_1798804491032.jpg';
    const earbuds = '/src/assets/images/item_earbuds_case_1798804490769.jpg';

    const row1Half = [
      { src: bluePhone, cls: '-rotate-6 scale-100' },
      { src: earbuds, cls: 'rotate-6 scale-95' },
      { src: foldPhone, cls: 'rotate-3 scale-105' },
      { src: watch, cls: '-rotate-12 scale-90' },
      { src: bluePhone, cls: 'rotate-12 scale-95' },
      { src: foldPhone, cls: '-rotate-6 scale-100' },
      { src: earbuds, cls: '-rotate-3 scale-95' },
      { src: watch, cls: 'rotate-6 scale-95' },
    ];
    const row2Half = [
      { src: watch, cls: 'rotate-6 scale-90' },
      { src: bluePhone, cls: '-rotate-12 scale-100' },
      { src: earbuds, cls: '-rotate-6 scale-95' },
      { src: foldPhone, cls: 'rotate-6 scale-105' },
      { src: watch, cls: '-rotate-6 scale-95' },
      { src: earbuds, cls: 'rotate-12 scale-90' },
      { src: bluePhone, cls: 'rotate-3 scale-100' },
      { src: foldPhone, cls: '-rotate-3 scale-100' },
    ];
    const row3Half = [
      { src: foldPhone, cls: '-rotate-3 scale-100' },
      { src: watch, cls: 'rotate-12 scale-95' },
      { src: bluePhone, cls: '-rotate-6 scale-105' },
      { src: earbuds, cls: 'rotate-3 scale-95' },
      { src: foldPhone, cls: 'rotate-6 scale-100' },
      { src: bluePhone, cls: '-rotate-12 scale-95' },
      { src: watch, cls: '-rotate-6 scale-90' },
      { src: earbuds, cls: '-rotate-6 scale-95' },
    ];

    const rows = [
      {
        key: 'r1',
        items: [...row1Half, ...row1Half],
        anim: 'animate-splash-marquee-left',
        opacity: 'opacity-95',
      },
      {
        key: 'r2',
        items: [...row2Half, ...row2Half],
        anim: 'animate-splash-marquee-left-mid',
        opacity: 'opacity-45',
      },
      {
        key: 'r3',
        items: [...row3Half, ...row3Half],
        anim: 'animate-splash-marquee-left-alt',
        opacity: 'opacity-95',
      },
    ];

    return (
      <div className="relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-white">
        {/* Seamless, calm, unbroken individual product showcase gliding smoothly left */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex select-none flex-col justify-evenly overflow-hidden bg-white py-3 sm:py-5"
        >
          {rows.map((row) => (
            <div key={row.key} className="relative flex h-[28vh] min-h-[150px] max-h-[260px] w-full items-center overflow-hidden">
              <div className={`flex h-full w-max items-center ${row.anim} ${row.opacity}`}>
                {row.items.map((item, idx) => (
                  <div
                    key={`${row.key}-${idx}`}
                    className="mr-6 flex h-full aspect-square shrink-0 items-center justify-center sm:mr-10 md:mr-12"
                  >
                    <img
                      src={item.src}
                      alt=""
                      referrerPolicy="no-referrer"
                      className={`h-[88%] w-[88%] object-contain brightness-[1.03] contrast-[1.02] mix-blend-multiply transition-transform ${item.cls}`}
                    />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Soft feathered white radial halo so the centered logo pops crisply with no hard box */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[5] bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.98)_0%,rgba(255,255,255,0.94)_170px,rgba(255,255,255,0.68)_250px,rgba(255,255,255,0)_390px)] sm:bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.98)_0%,rgba(255,255,255,0.94)_210px,rgba(255,255,255,0.62)_320px,rgba(255,255,255,0)_480px)]"
        />

        {/* Centered WiNn Mobile Yangon Logo (click once to open login) */}
        <button
          type="button"
          onClick={handleOpenAuth}
          aria-label="WiNn Mobile Yangon Logo"
          className="group relative z-10 flex items-center justify-center rounded-full p-4 transition-transform duration-300 hover:scale-[1.04] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-orange-500"
        >
          <img
            src="/assets/winn_logo_transparent.png"
            alt={settings.shopName}
            referrerPolicy="no-referrer"
            className="h-auto w-[235px] max-w-[70vw] object-contain drop-shadow-[0_10px_28px_rgba(255,255,255,0.95)] sm:w-[310px] md:w-[360px]"
          />
        </button>
      </div>
    );
  }

  return (
    <div className="app-canvas-bg relative flex min-h-screen flex-col items-center justify-center overflow-hidden p-4 sm:p-6">
      <div className="w-full max-w-md space-y-4">
        <button
          type="button"
          onClick={() => {
            setStage('splash');
            setErrorMsg('');
          }}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/80 bg-white/60 px-3 py-1.5 text-xs font-semibold text-zinc-700 backdrop-blur-md transition-colors hover:bg-white/90 hover:text-zinc-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          {t(lang, 'Logo စာမျက်နှာသို့ ပြန်သွားမည်', 'Back to Logo')}
        </button>

          <div className="glass-card overflow-hidden rounded-3xl p-6 sm:p-7">
            <div className="mb-5 flex flex-col items-center text-center">
              <img
                src="/assets/winn_logo_transparent.png"
                alt={settings.shopName}
                className="h-24 w-auto object-contain sm:h-28"
              />
              {!hasOwner ? (
                <>
                  <h1 className="mt-3 text-base font-bold text-zinc-900">
                    {t(lang, 'Owner အကောင့် စတင်သတ်မှတ်ရန်', 'Initial Owner Account Setup')}
                  </h1>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-600">
                    {t(
                      lang,
                      'ပိုင်ရှင် (Owner) အကောင့်ကို အရင်ဖန်တီးပါ။ ပြီးပါက ဆိုင်ခွဲ (၁) နှင့် ဆိုင်ခွဲ (၂) အရောင်းစာရေး အကောင့်များကို ဆက်လက်ဖန်တီးနိုင်ပါမည်။',
                      'Create your owner account first. You can then create staff logins for Shop 1 and Shop 2 inside Settings.',
                    )}
                  </p>
                </>
              ) : (
                <h1 className="mt-2.5 text-base font-bold text-zinc-900">
                  {t(lang, 'အကောင့်ဖြင့် ဝင်ရောက်ပါ', 'Sign In to Continue')}
                </h1>
              )}
            </div>

            {!hasOwner ? (
              <form onSubmit={handleSetupOwner} className="space-y-3.5 text-xs">
                <label className="flex flex-col gap-1.5">
                  <span className="font-semibold text-zinc-700">
                    {t(lang, 'ပိုင်ရှင်အမည်', 'Display Name')}
                  </span>
                  <input
                    type="text"
                    required
                    value={ownerDisplayName}
                    onChange={(e) => setOwnerDisplayName(e.target.value)}
                    placeholder="Owner"
                    className="min-h-[42px] w-full rounded-xl border border-white/80 bg-white/75 px-3.5 text-sm text-zinc-900 focus:border-orange-400 focus:bg-white focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-semibold text-zinc-700">Username</span>
                  <div className="relative">
                    <User
                      className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      required
                      autoComplete="username"
                      value={ownerUsername}
                      onChange={(e) => setOwnerUsername(e.target.value)}
                      placeholder="owner"
                      className="min-h-[42px] w-full rounded-xl border border-white/80 bg-white/75 pr-3.5 pl-10 font-mono text-sm text-zinc-900 focus:border-orange-400 focus:bg-white focus:outline-none"
                    />
                  </div>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-semibold text-zinc-700">
                    {t(lang, 'စကားဝှက် (အနည်းဆုံး ၆ လုံး)', 'Password (min 6 characters)')}
                  </span>
                  <div className="relative">
                    <Lock
                      className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400"
                      aria-hidden="true"
                    />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="new-password"
                      value={ownerPassword}
                      onChange={(e) => setOwnerPassword(e.target.value)}
                      className="min-h-[42px] w-full rounded-xl border border-white/80 bg-white/75 pr-10 pl-10 text-sm text-zinc-900 focus:border-orange-400 focus:bg-white focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1 text-zinc-400 hover:text-zinc-700"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-semibold text-zinc-700">
                    {t(lang, 'စကားဝှက် အတည်ပြုပါ', 'Confirm Password')}
                  </span>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={ownerConfirm}
                    onChange={(e) => setOwnerConfirm(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-white/80 bg-white/75 px-3.5 text-sm text-zinc-900 focus:border-orange-400 focus:bg-white focus:outline-none"
                  />
                </label>

                <label className="flex cursor-pointer items-center gap-2.5 select-none pt-0.5">
                  <input
                    type="checkbox"
                    checked={rememberLogin}
                    onChange={(e) => setRememberLogin(e.target.checked)}
                    className="h-4 w-4 rounded border-zinc-300 text-orange-500 accent-orange-500 focus:ring-orange-500"
                  />
                  <span className="text-xs font-medium text-zinc-700">
                    {t(lang, 'အကောင့်ဝင်မှု မှတ်ထားမည် (Save login)', 'Save login (stay signed in)')}
                  </span>
                </label>

                {errorMsg && (
                  <p className="rounded-xl border border-red-200 bg-red-50/90 px-3 py-2 text-xs font-medium text-red-700">
                    {errorMsg}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-orange mt-1 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold disabled:opacity-60"
                >
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  {submitting
                    ? t(lang, 'ဖန်တီးနေပါသည်...', 'Creating...')
                    : t(lang, 'Owner အကောင့် ဖန်တီးပြီး ဝင်မည်', 'Create Owner Account & Enter')}
                </button>
              </form>
            ) : (
              <div className="space-y-4">
                {/* Branch / Owner Portal Tabs */}
                <div
                  className="grid grid-cols-3 gap-1.5 rounded-2xl border border-white/75 bg-white/45 p-1 backdrop-blur-md"
                  role="tablist"
                >
                  {(
                    [
                      ['branch1', t(lang, 'ဆိုင်ခွဲ (၁)', 'Shop 1'), Store],
                      ['branch2', t(lang, 'ဆိုင်ခွဲ (၂)', 'Shop 2'), Store],
                      ['owner', 'Owner', ShieldCheck],
                    ] as const
                  ).map(([key, label, Icon]) => {
                    const active = portal === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => handleSelectPortal(key)}
                        className={`flex min-h-[40px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1.5 text-[11px] font-semibold transition-all whitespace-nowrap ${
                          active
                            ? key === 'owner'
                              ? 'bg-[#18191d] text-white shadow-sm'
                              : 'btn-orange text-white'
                            : 'text-zinc-600 hover:bg-white/60 hover:text-zinc-900'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>

                {((portal === 'branch1' && branch1StaffCount === 0) ||
                  (portal === 'branch2' && branch2StaffCount === 0)) && (
                  <p className="rounded-xl border border-amber-200/80 bg-amber-50/80 px-3 py-2 text-[11.5px] leading-relaxed text-amber-800">
                    {t(
                      lang,
                      `${getBranchLabel(portal, lang)} အရောင်းစာရေး အကောင့် မဖန်တီးရသေးပါ။ Owner အကောင့်ဖြင့် ဝင်ပြီး Settings မှ အကောင့်ဖန်တီးနိုင်ပါသည်။`,
                      `No active staff login for ${getBranchLabel(portal, lang)} yet. Sign in as Owner to create branch logins in Settings.`,
                    )}
                  </p>
                )}

                <form onSubmit={handleLogin} className="space-y-3.5 text-xs">
                  <label className="flex flex-col gap-1.5">
                    <span className="font-semibold text-zinc-700">Username</span>
                    <div className="relative">
                      <User
                        className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400"
                        aria-hidden="true"
                      />
                      <input
                        type="text"
                        required
                        autoComplete="username"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder={
                          portal === 'owner'
                            ? 'owner'
                            : portal === 'branch1'
                              ? 'shop1_staff'
                              : 'shop2_staff'
                        }
                        className="min-h-[42px] w-full rounded-xl border border-white/80 bg-white/75 pr-3.5 pl-10 font-mono text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-orange-400 focus:bg-white focus:outline-none"
                      />
                    </div>
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="font-semibold text-zinc-700">Password</span>
                    <div className="relative">
                      <Lock
                        className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400"
                        aria-hidden="true"
                      />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••"
                        className="min-h-[42px] w-full rounded-xl border border-white/80 bg-white/75 pr-10 pl-10 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-orange-400 focus:bg-white focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1 text-zinc-400 hover:text-zinc-700"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </label>

                  <label className="flex cursor-pointer items-center gap-2.5 select-none pt-0.5">
                    <input
                      type="checkbox"
                      checked={rememberLogin}
                      onChange={(e) => setRememberLogin(e.target.checked)}
                      className="h-4 w-4 rounded border-zinc-300 text-orange-500 accent-orange-500 focus:ring-orange-500"
                    />
                    <span className="text-xs font-medium text-zinc-700">
                      {t(lang, 'အကောင့်ဝင်မှု မှတ်ထားမည် (Save login)', 'Save login (stay signed in)')}
                    </span>
                  </label>

                  {errorMsg && (
                    <p className="rounded-xl border border-red-200 bg-red-50/90 px-3 py-2 text-xs font-medium text-red-700">
                      {errorMsg}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className={`mt-1 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-white transition-all disabled:opacity-60 ${
                      portal === 'owner'
                        ? 'bg-[#18191d] hover:bg-[#272930]'
                        : 'btn-orange'
                    }`}
                  >
                    {submitting
                      ? t(lang, 'စစ်ဆေးနေပါသည်...', 'Signing in...')
                      : portal === 'owner'
                        ? t(lang, 'Owner အကောင့်ဖြင့် ဝင်မည်', 'Sign In as Owner')
                        : t(
                            lang,
                            `${getBranchLabel(portal, lang)} POS ဝင်မည်`,
                            `Sign In to ${getBranchLabel(portal, lang)} POS`,
                          )}
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
    </div>
  );
}
