import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Cloud,
  Loader2,
  LogOut,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import loginHeroBg from '../assets/images/winn_login_hero_bg_1798881649673.jpg';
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
      setErrorMsg('Unable to sign in with Google. Please try again.');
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
    <div className="relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-slate-950 p-4 sm:p-6">
      {/* Full-bleed 2027 Flagship Smartphone Twilight Backdrop */}
      <img
        src={loginHeroBg}
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full select-none object-cover object-center"
      />
      {/* Subtle atmospheric scrim so glass card text stays razor-crisp on any display */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-slate-950/35 via-slate-900/20 to-slate-950/55"
      />

      {/* Minimal Back button pinned subtly top-left */}
      {!pendingEmail && (
        <button
          type="button"
          onClick={() => {
            setStage('splash');
            setErrorMsg('');
          }}
          className="fixed top-5 left-5 z-20 inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-medium text-white/90 backdrop-blur-xl transition-all hover:border-white/40 hover:bg-white/20 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back
        </button>
      )}

      {/* Centered 2027 Glassmorphism Card */}
      <div className="relative z-10 w-full max-w-[420px]">
        <div className="relative overflow-hidden rounded-[32px] border border-white/35 bg-gradient-to-b from-white/[0.22] via-white/[0.11] to-white/[0.14] px-7 py-9 text-white shadow-[0_32px_80px_-20px_rgba(0,0,0,0.65),inset_0_1px_0_0_rgba(255,255,255,0.45)] backdrop-blur-2xl sm:px-9 sm:py-10">
          {/* Top-right soft warm edge highlight echoing reference glassmorphism */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 -right-16 h-48 w-48 rounded-full bg-amber-300/20 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-20 -left-16 h-48 w-48 rounded-full bg-sky-300/15 blur-3xl"
          />

          <div className="relative z-10 flex flex-col items-center text-center">
            {/* Brand Emblem */}
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/35 bg-white/90 p-2 shadow-[0_12px_30px_-10px_rgba(0,0,0,0.35)]">
              <img
                src="/assets/winn_logo_transparent.png"
                alt={settings.shopName}
                className="h-full w-full object-contain"
              />
            </div>

            <h1 className="mt-5 text-[30px] font-bold tracking-tight text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.28)]">
              {pendingEmail
                ? pendingReason === 'locked'
                  ? 'Account Locked'
                  : 'Access Pending'
                : 'Welcome Back'}
            </h1>
            <p className="mt-1.5 text-[13px] leading-relaxed text-white/80">
              {pendingEmail
                ? pendingReason === 'locked'
                  ? 'This account has been deactivated by the owner.'
                  : 'Ask the owner to authorize this Google email for your shop.'
                : `Sign in to continue to ${settings.shopName}.`}
            </p>
          </div>

          {pendingEmail ? (
            <div className="relative z-10 mt-7 space-y-4">
              <div className="rounded-2xl border border-amber-200/45 bg-slate-950/35 p-4 text-left backdrop-blur-md">
                <div className="flex items-start gap-2.5">
                  <ShieldAlert
                    className="mt-0.5 h-4 w-4 shrink-0 text-amber-300"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 space-y-1 text-xs">
                    <p className="break-all font-mono text-[11.5px] font-semibold text-amber-100">
                      {pendingEmail}
                    </p>
                    <p className="leading-relaxed text-white/75">
                      {pendingReason === 'locked'
                        ? 'Contact the Owner to reactivate access for this account.'
                        : 'Owners can add this email under Settings → Team Access for Branch (1), Branch (2), or Co-Owner.'}
                    </p>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border border-white/40 bg-white/92 px-5 text-sm font-semibold text-zinc-900 shadow-[0_12px_28px_-10px_rgba(0,0,0,0.45)] transition-all hover:bg-white"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Sign Out &amp; Switch Account
              </button>
            </div>
          ) : (
            <div className="relative z-10 mt-7 space-y-3.5">
              {/* Hairline frosted status rows echoing the reference input geometry */}
              <div className="flex min-h-[46px] items-center gap-3 rounded-full border border-white/30 bg-white/[0.08] px-4 text-xs text-white/85 backdrop-blur-md">
                <Cloud className="h-4 w-4 shrink-0 text-white/75" aria-hidden="true" />
                <span className="truncate font-medium">
                  Branch (1) &amp; Branch (2) · Live Cloud Sync
                </span>
              </div>
              <div className="flex min-h-[46px] items-center gap-3 rounded-full border border-white/30 bg-white/[0.08] px-4 text-xs text-white/85 backdrop-blur-md">
                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
                <span className="truncate font-medium">
                  Verified Google Account Sign-In
                </span>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-2xl border border-red-300/50 bg-red-950/55 px-4 py-2.5 text-center text-xs font-medium text-red-100 backdrop-blur-md"
                >
                  {errorMsg}
                </div>
              )}

              {/* Primary Luminous White CTA Pill */}
              <button
                type="button"
                disabled={submitting || authBusy}
                onClick={() => void handleSignInClick()}
                className="group mt-2 flex min-h-[50px] w-full items-center justify-between rounded-full bg-white/95 px-5 text-sm font-semibold text-zinc-900 shadow-[0_14px_34px_-10px_rgba(0,0,0,0.45)] transition-all hover:scale-[1.01] hover:bg-white disabled:opacity-65 disabled:hover:scale-100"
              >
                <span className="flex items-center gap-2.5">
                  {submitting || authBusy ? (
                    <Loader2 className="h-4.5 w-4.5 animate-spin text-zinc-700" aria-hidden="true" />
                  ) : (
                    <svg className="h-4.5 w-4.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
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
                  )}
                  <span>{submitting || authBusy ? 'Signing in...' : 'Continue with Google'}</span>
                </span>
                <ArrowRight
                  className="h-4 w-4 text-zinc-700 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </button>

              {/* Hairline Footer Divider */}
              <div className="flex items-center gap-3 pt-3">
                <span className="h-px flex-1 bg-white/25" aria-hidden="true" />
                <span className="text-[11px] font-medium tracking-wide text-white/70">
                  Authorized Portal
                </span>
                <span className="h-px flex-1 bg-white/25" aria-hidden="true" />
              </div>

              <p className="text-center text-[11.5px] text-white/70">
                Owner &amp; Branch Staff · Secure access across all devices
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
