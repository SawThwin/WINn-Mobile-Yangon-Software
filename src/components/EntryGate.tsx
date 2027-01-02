import { useState } from 'react';
import { ArrowLeft, LogOut, ShieldAlert, ShieldCheck } from 'lucide-react';
import { t } from '../lib/i18n';
import type { Language, ShopSettings } from '../types/shop';

interface EntryGateProps {
  settings: ShopSettings;
  lang: Language;
  pendingEmail?: string | null;
  pendingReason?: 'uninvited' | 'locked' | null;
  authBusy?: boolean;
  onGoogleSignIn: () => Promise<string | null>;
  onSignOut: () => void;
}

export function EntryGate({
  settings,
  lang,
  pendingEmail,
  pendingReason,
  authBusy = false,
  onGoogleSignIn,
  onSignOut,
}: EntryGateProps) {
  const [stage, setStage] = useState<'splash' | 'auth'>(() =>
    pendingEmail ? 'auth' : 'splash',
  );
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleOpenAuth = () => {
    setErrorMsg('');
    setStage('auth');
  };

  const handleSignInClick = async () => {
    setErrorMsg('');
    setSubmitting(true);
    try {
      const err = await onGoogleSignIn();
      if (err) setErrorMsg(err);
    } catch {
      setErrorMsg(
        t(
          lang,
          'Google ဖြင့် ဝင်ရောက်ရာတွင် အမှားဖြစ်ပွားပါသည်။',
          'Unable to sign in with Google. Please try again.',
        ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (stage === 'splash' && !pendingEmail) {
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
            <div
              key={row.key}
              className="relative flex h-[28vh] max-h-[260px] min-h-[150px] w-full items-center overflow-hidden"
            >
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

        {/* Centered WiNn Mobile Yangon Logo (click once to open sign-in) */}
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
        {!pendingEmail && (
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
        )}

        <div className="glass-card overflow-hidden rounded-3xl p-6 sm:p-8">
          <div className="flex flex-col items-center text-center">
            <img
              src="/assets/winn_logo_transparent.png"
              alt={settings.shopName}
              className="h-24 w-auto object-contain sm:h-28"
            />
            <h1 className="mt-3 text-lg font-bold tracking-tight text-zinc-900">
              {settings.shopName}
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-zinc-500">
              {pendingEmail
                ? pendingReason === 'locked'
                  ? 'This account has been deactivated by the owner.'
                  : 'Your Google account has not been authorized for a shop branch yet.'
                : 'Sign in with Google to access your shop portal across all devices.'}
            </p>
          </div>

          {pendingEmail ? (
            <div className="mt-6 space-y-4">
              <div className="rounded-2xl border border-amber-200 bg-amber-50/90 p-4 text-left">
                <div className="flex items-start gap-2.5">
                  <ShieldAlert
                    className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 space-y-1 text-xs">
                    <p className="font-semibold text-amber-900">
                      {pendingReason === 'locked' ? 'Account Locked' : 'Access Pending'}
                    </p>
                    <p className="break-all font-mono text-[11px] text-amber-800">
                      {pendingEmail}
                    </p>
                    <p className="leading-relaxed text-amber-800/90">
                      {pendingReason === 'locked'
                        ? 'Contact the Owner to reactivate access for this account.'
                        : 'Ask the Owner to add this email under Settings → Team Access for Branch (1) or Branch (2), then sign in again.'}
                    </p>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 text-sm font-semibold text-zinc-800 transition-colors hover:bg-zinc-50"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Sign Out &amp; Switch Account
              </button>
            </div>
          ) : (
            <div className="mt-6 space-y-4">
              <div className="flex items-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50/70 px-3.5 py-2.5 text-[11.5px] text-emerald-900">
                <ShieldCheck
                  className="h-4 w-4 shrink-0 text-emerald-600"
                  aria-hidden="true"
                />
                <span>
                  Owner &amp; Branch Staff sign in once with Google — live sync across every device.
                </span>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
                >
                  {errorMsg}
                </div>
              )}

              <button
                type="button"
                disabled={submitting || authBusy}
                onClick={() => void handleSignInClick()}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-3 rounded-xl border border-zinc-200 bg-white px-4 text-sm font-semibold text-zinc-900 shadow-xs transition-all hover:border-orange-300 hover:bg-orange-50/40 disabled:opacity-60"
              >
                <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                {submitting || authBusy ? 'Signing in...' : 'Continue with Google'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
