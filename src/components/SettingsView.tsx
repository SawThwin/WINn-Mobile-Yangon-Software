import { useRef, useState } from 'react';
import { Download, RotateCcw, Upload } from 'lucide-react';
import { downloadFile } from '../lib/format';
import type { CloudMember, StaffInvite } from '../lib/firestoreStore';
import { t } from '../lib/i18n';
import { isValidDatabase } from '../lib/storage';
import type { Language, ShopBranch, ShopDatabase, ShopSettings } from '../types/shop';
import { AccountsPanel } from './AccountsPanel';
import { ConfirmDialog } from './ConfirmDialog';

interface SettingsViewProps {
  db: ShopDatabase;
  members: CloudMember[];
  invites: StaffInvite[];
  currentUserId: string;
  currentUserEmail: string;
  lang: Language;
  onUpdateSettings: (settings: ShopSettings) => void;
  onImportDatabase: (nextDb: ShopDatabase) => void;
  onResetDatabase: () => void;
  onInviteStaff: (payload: {
    email: string;
    displayName: string;
    role: 'owner' | 'staff';
    branch: ShopBranch | 'all';
  }) => Promise<string | null>;
  onToggleInvite: (invite: StaffInvite) => void;
  onDeleteInvite: (inviteId: string) => void;
  onToggleMemberActive: (member: CloudMember) => void;
  onUpdateMemberAccess: (
    memberId: string,
    payload: {
      displayName: string;
      role: 'owner' | 'staff';
      branch: ShopBranch | 'all';
    },
  ) => Promise<string | null>;
  onDeleteMember: (memberId: string) => void;
}

export function SettingsView({
  db,
  members,
  invites,
  currentUserId,
  currentUserEmail,
  lang,
  onUpdateSettings,
  onImportDatabase,
  onResetDatabase,
  onInviteStaff,
  onToggleInvite,
  onDeleteInvite,
  onToggleMemberActive,
  onUpdateMemberAccess,
  onDeleteMember,
}: SettingsViewProps) {
  const [form, setForm] = useState<ShopSettings>(db.settings);
  const [savedNotice, setSavedNotice] = useState('');
  const [importError, setImportError] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSettings({
      ...form,
      shopName: form.shopName.trim() || 'WiNn Mobile Yangon',
      defaultLowStock: Math.max(0, Number(form.defaultLowStock) || 0),
    });
    setSavedNotice(t(lang, 'ဆိုင်အချက်အလက်များ သိမ်းဆည်းပြီးပါပြီ။', 'Shop settings saved.'));
    setTimeout(() => setSavedNotice(''), 3000);
  };

  const handleExportJson = () => {
    const dateStamp = new Date().toISOString().slice(0, 10);
    downloadFile(
      JSON.stringify(db, null, 2),
      `winn-mobile-yangon-backup-${dateStamp}.json`,
      'application/json',
    );
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError('');
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!isValidDatabase(parsed)) {
          setImportError(
            t(lang, 'ဖိုင်ပုံစံ မမှန်ကန်ပါ။', 'Invalid backup file format.'),
          );
          return;
        }
        onImportDatabase(parsed);
        setForm(parsed.settings);
      } catch {
        setImportError(t(lang, 'JSON ဖိုင် ဖတ်မရပါ။', 'Unable to parse JSON backup file.'));
      } finally {
        e.target.value = '';
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6">
      <AccountsPanel
        members={members}
        invites={invites}
        currentUserId={currentUserId}
        currentUserEmail={currentUserEmail}
        lang={lang}
        onInviteStaff={onInviteStaff}
        onToggleInvite={onToggleInvite}
        onDeleteInvite={onDeleteInvite}
        onToggleMemberActive={onToggleMemberActive}
        onUpdateMemberAccess={onUpdateMemberAccess}
        onDeleteMember={onDeleteMember}
      />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      <form
        onSubmit={handleSave}
        className="glass-card space-y-5 rounded-2xl p-6 lg:col-span-2"
      >
        <div>
          <h2 className="text-base font-semibold leading-relaxed text-slate-900">
            {t(lang, 'ဆိုင်အချက်အလက်နှင့် ဘောင်ချာခေါင်းစဉ်', 'Shop Profile & Receipt Header')}
          </h2>
          <p className="mt-1.5 text-[13px] leading-relaxed text-slate-500">
            {t(
              lang,
              'ဤအချက်အလက်များသည် အရောင်းဘောင်ချာနှင့် ပြုပြင်ရေးလက်ခံစာရွက် Print ထုတ်ရာတွင် ပါဝင်ပါမည်။',
              'These details appear on printed sales receipts and repair claim slips.',
            )}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 text-[13px] sm:grid-cols-2">
          <label className="flex flex-col gap-2">
            <span className="font-medium leading-normal text-slate-700">{t(lang, 'ဆိုင်အမည်', 'Shop Name')}</span>
            <input
              type="text"
              value={form.shopName}
              onChange={(e) => setForm({ ...form, shopName: e.target.value })}
              className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3.5 py-2 leading-relaxed focus:border-[#F97316] focus:outline-none"
            />
          </label>
          <label className="flex flex-col gap-2">
            <span className="font-medium leading-normal text-slate-700">{t(lang, 'ဖုန်းနံပါတ်', 'Phone')}</span>
            <input
              type="text"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3.5 py-2 font-mono leading-relaxed focus:border-[#F97316] focus:outline-none"
            />
          </label>
        </div>

        <label className="flex flex-col gap-2 text-[13px]">
          <span className="font-medium leading-normal text-slate-700">{t(lang, 'ဆိုင်ဆောင်ပုဒ်', 'Tagline')}</span>
          <input
            type="text"
            value={form.tagline}
            onChange={(e) => setForm({ ...form, tagline: e.target.value })}
            className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3.5 py-2 leading-relaxed focus:border-[#F97316] focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-2 text-[13px]">
          <span className="font-medium leading-normal text-slate-700">
            {t(lang, 'ဆိုင်ခွဲ (၁) လိပ်စာ', 'Branch (1) Address')}
          </span>
          <input
            type="text"
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3.5 py-2 leading-relaxed focus:border-[#F97316] focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-2 text-[13px]">
          <span className="font-medium leading-normal text-slate-700">
            {t(lang, 'ဆိုင်ခွဲ (၂) လိပ်စာ', 'Branch (2) Address')}
          </span>
          <input
            type="text"
            value={form.branch2Address ?? ''}
            onChange={(e) => setForm({ ...form, branch2Address: e.target.value })}
            className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3.5 py-2 leading-relaxed focus:border-[#F97316] focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-2 text-[13px]">
          <span className="font-medium leading-normal text-slate-700">
            {t(lang, 'ဘောင်ချာအောက်ခြေ စာသား', 'Receipt Footer Note')}
          </span>
          <textarea
            rows={2}
            value={form.receiptFooter}
            onChange={(e) => setForm({ ...form, receiptFooter: e.target.value })}
            className="w-full rounded-lg border border-slate-200 px-3.5 py-2.5 leading-relaxed focus:border-[#F97316] focus:outline-none"
          />
        </label>

        <label className="flex max-w-[240px] flex-col gap-2 text-[13px]">
          <span className="font-medium leading-normal text-slate-700">
            {t(lang, 'ပုံမှန် လက်ကျန်နည်း သတိပေးအဆင့်', 'Default Low-Stock Threshold')}
          </span>
          <input
            type="number"
            min={0}
            value={form.defaultLowStock}
            onChange={(e) =>
              setForm({ ...form, defaultLowStock: Number(e.target.value) || 0 })
            }
            className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3.5 py-2 font-mono leading-relaxed tabular-nums focus:border-[#F97316] focus:outline-none"
          />
        </label>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="submit"
            className="min-h-[40px] rounded-lg bg-[#F97316] px-5 py-2 text-xs font-semibold text-white hover:bg-[#EA580C]"
          >
            {t(lang, 'အပြင်အဆင် သိမ်းဆည်းမည်', 'Save Settings')}
          </button>
          {savedNotice && (
            <span className="text-xs font-medium text-emerald-700">{savedNotice}</span>
          )}
        </div>
      </form>

      <div className="glass-card space-y-4 rounded-2xl p-6">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            {t(lang, 'ဒေတာအရန်သိမ်းမှု (Backup)', 'Data Backup & Restore')}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            {t(
              lang,
              'ဒေတာအားလုံးကို Firebase Cloud ပေါ်တွင် ဆိုင်ခွဲအားလုံး၊ စက်အားလုံး တစ်ပြိုင်တည်း သိမ်းဆည်းနေပါသည်။ ထပ်မံအရန်သိမ်းရန် JSON ဖိုင် ထုတ်ယူနိုင်ပါသည်။',
              'All records sync live across every branch and device in Firebase Cloud. Export a JSON backup anytime for offline archiving.',
            )}
          </p>
        </div>

        <div className="space-y-2.5 border-t border-slate-100 pt-4 text-xs text-slate-600 tabular-nums">
          <div className="flex justify-between">
            <span>{t(lang, 'ကုန်ပစ္စည်း', 'Products')}</span>
            <span className="font-mono font-semibold text-slate-900">{db.products.length}</span>
          </div>
          <div className="flex justify-between">
            <span>{t(lang, 'အရောင်းဘောင်ချာ', 'Invoices')}</span>
            <span className="font-mono font-semibold text-slate-900">{db.sales.length}</span>
          </div>
          <div className="flex justify-between">
            <span>{t(lang, 'ပြုပြင်ရေး', 'Repairs')}</span>
            <span className="font-mono font-semibold text-slate-900">{db.repairs.length}</span>
          </div>
          <div className="flex justify-between">
            <span>{t(lang, 'ဖောက်သည်', 'Customers')}</span>
            <span className="font-mono font-semibold text-slate-900">{db.customers.length}</span>
          </div>
        </div>

        <div className="space-y-2.5 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            {t(lang, 'JSON Backup ဒေါင်းလုဒ်', 'Export JSON Backup')}
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            {t(lang, 'Backup ပြန်သွင်းမည်', 'Restore from JSON')}
          </button>
          {importError && (
            <p className="text-xs font-medium text-red-700">{importError}</p>
          )}

          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-red-200 bg-red-50/50 px-4 py-2 text-xs font-medium text-red-700 hover:bg-red-50"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            {t(lang, 'နမူနာဒေတာ ပြန်ထားမည်', 'Reset to Demo Data')}
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmReset}
        title={t(lang, 'နမူနာဒေတာ ပြန်ထားမည်လား?', 'Reset all data to demo?')}
        message={t(
          lang,
          'လက်ရှိထည့်ထားသော ဒေတာအားလုံးကို ဖျက်ပြီး မူလနမူနာဒေတာများဖြင့် အစားထိုးပါမည်။ အရင် JSON Backup သိမ်းထားရန် အကြံပြုပါသည်။',
          'This replaces all current records with sample WINn Mobile Yangon demo data. Export a JSON backup first if needed.',
        )}
        confirmLabel={t(lang, 'ပြန်ထားမည်', 'Reset Data')}
        cancelLabel={t(lang, 'ပယ်ဖျက်', 'Cancel')}
        onConfirm={() => {
          onResetDatabase();
          setConfirmReset(false);
        }}
        onCancel={() => setConfirmReset(false)}
      />
      </div>
    </div>
  );
}
