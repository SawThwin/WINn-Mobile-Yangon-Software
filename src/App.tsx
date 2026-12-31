import { useEffect, useRef, useState } from 'react';
import {
  LayoutDashboard,
  Menu,
  Package,
  Plus,
  ReceiptText,
  Settings,
  ShoppingCart,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { createSeedDatabase } from './data/seedData';
import { generateId, getMaxSequence, nextSequenceNo, nextUniqueSequence } from './lib/format';
import { NAV_LABELS, t } from './lib/i18n';
import { loadDatabase, saveDatabase } from './lib/storage';
import type {
  CartItem,
  Customer,
  Language,
  PaymentEntry,
  PaymentMethod,
  Product,
  RepairTicket,
  SaleInvoice,
  ShopBranch,
  ShopDatabase,
  ShopSettings,
  ViewKey,
} from './types/shop';
import { CustomersView } from './components/CustomersView';
import { DashboardView } from './components/DashboardView';
import { InventoryView } from './components/InventoryView';
import { PosView } from './components/PosView';
import { ReceiptModal, type ReceiptPayload } from './components/ReceiptModal';
import { RepairsView } from './components/RepairsView';
import { SalesView } from './components/SalesView';
import { SettingsView } from './components/SettingsView';

const NAV_ITEMS: Array<{ key: ViewKey; icon: typeof LayoutDashboard }> = [
  { key: 'dashboard', icon: LayoutDashboard },
  { key: 'pos', icon: ShoppingCart },
  { key: 'inventory', icon: Package },
  { key: 'sales', icon: ReceiptText },
  { key: 'repairs', icon: Wrench },
  { key: 'customers', icon: Users },
  { key: 'settings', icon: Settings },
];

export default function App() {
  const [db, setDb] = useState<ShopDatabase>(() => loadDatabase());
  const [lang, setLang] = useState<Language>('my');
  const [view, setView] = useState<ViewKey>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [receipt, setReceipt] = useState<ReceiptPayload | null>(null);
  const [toast, setToast] = useState<string>('');
  const lastInvoiceSeqRef = useRef<number>(
    Math.max(
      db.lastInvoiceSeq ?? 0,
      getMaxSequence('WM', db.sales.map((s) => s.invoiceNo)),
    ),
  );
  const lastRepairSeqRef = useRef<number>(
    Math.max(
      db.lastRepairSeq ?? 0,
      getMaxSequence('RP', db.repairs.map((r) => r.ticketNo)),
    ),
  );

  useEffect(() => {
    lastInvoiceSeqRef.current = Math.max(
      lastInvoiceSeqRef.current,
      db.lastInvoiceSeq ?? 0,
      getMaxSequence('WM', db.sales.map((s) => s.invoiceNo)),
    );
    lastRepairSeqRef.current = Math.max(
      lastRepairSeqRef.current,
      db.lastRepairSeq ?? 0,
      getMaxSequence('RP', db.repairs.map((r) => r.ticketNo)),
    );
    saveDatabase(db);
  }, [db]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? '' : prev));
    }, 2800);
  };

  const navigate = (nextView: ViewKey) => {
    setView(nextView);
    setMobileMenuOpen(false);
  };

  // --- Inventory handlers ---
  const handleAddProduct = (
    data: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>,
  ) => {
    const now = new Date().toISOString();
    const newProduct: Product = {
      ...data,
      id: generateId('PRD'),
      createdAt: now,
      updatedAt: now,
    };
    setDb((prev) => ({ ...prev, products: [newProduct, ...prev.products] }));
    showToast(t(lang, 'ကုန်ပစ္စည်းအသစ် ထည့်ပြီးပါပြီ။', 'Product added to inventory.'));
  };

  const handleUpdateProduct = (updated: Product) => {
    setDb((prev) => ({
      ...prev,
      products: prev.products.map((p) =>
        p.id === updated.id ? { ...updated, updatedAt: new Date().toISOString() } : p,
      ),
    }));
    showToast(t(lang, 'ကုန်ပစ္စည်းအချက်အလက် ပြင်ဆင်ပြီးပါပြီ။', 'Product updated.'));
  };

  const handleDeleteProduct = (productId: string) => {
    setDb((prev) => ({
      ...prev,
      products: prev.products.filter((p) => p.id !== productId),
    }));
    showToast(t(lang, 'ကုန်ပစ္စည်း ဖျက်ပြီးပါပြီ။', 'Product deleted.'));
  };

  const handleAdjustStock = (productId: string, delta: number) => {
    setDb((prev) => ({
      ...prev,
      products: prev.products.map((p) =>
        p.id === productId
          ? {
              ...p,
              stock: Math.max(0, p.stock + delta),
              updatedAt: new Date().toISOString(),
            }
          : p,
      ),
    }));
  };

  // --- Customer handlers ---
  const handleAddCustomer = (data: Omit<Customer, 'id' | 'createdAt'>) => {
    const created: Customer = {
      ...data,
      id: generateId('CUS'),
      createdAt: new Date().toISOString(),
    };
    setDb((prev) => ({ ...prev, customers: [created, ...prev.customers] }));
    showToast(t(lang, 'ဖောက်သည်အသစ် ထည့်ပြီးပါပြီ။', 'Customer added.'));
  };

  const handleUpdateCustomer = (updated: Customer) => {
    setDb((prev) => ({
      ...prev,
      customers: prev.customers.map((c) => (c.id === updated.id ? updated : c)),
    }));
    showToast(t(lang, 'ဖောက်သည်အချက်အလက် ပြင်ဆင်ပြီးပါပြီ။', 'Customer updated.'));
  };

  const handleDeleteCustomer = (customerId: string) => {
    setDb((prev) => ({
      ...prev,
      customers: prev.customers.filter((c) => c.id !== customerId),
    }));
    showToast(t(lang, 'ဖောက်သည်မှတ်တမ်း ဖျက်ပြီးပါပြီ။', 'Customer removed.'));
  };

  // --- POS checkout handler ---
  const handleCompleteSale = (payload: {
    items: CartItem[];
    branch: ShopBranch;
    customerId: string | null;
    customerName: string;
    customerPhone: string;
    discount: number;
    paymentMethod: PaymentMethod;
    payments?: PaymentEntry[];
    cashAmount?: number;
    payAmount?: number;
    amountReceived: number;
    changeAmount?: number;
    note: string;
  }) => {
    const subtotal = payload.items.reduce((sum, i) => sum + i.unitPrice * i.qty, 0);
    const costTotal = payload.items.reduce((sum, i) => sum + i.costPrice * i.qty, 0);
    const total = Math.max(0, subtotal - payload.discount);
    const { code: invoiceNo, seq: invoiceSeq } = nextUniqueSequence(
      'WM',
      db.sales.map((s) => s.invoiceNo),
      lastInvoiceSeqRef.current,
    );
    lastInvoiceSeqRef.current = invoiceSeq;
    const invoice: SaleInvoice = {
      id: generateId('INV'),
      invoiceNo,
      branch: payload.branch,
      createdAt: new Date().toISOString(),
      customerId: payload.customerId,
      customerName: payload.customerName,
      customerPhone: payload.customerPhone,
      items: payload.items.map((i) => ({ ...i })),
      subtotal,
      discount: payload.discount,
      total,
      costTotal,
      paymentMethod: payload.paymentMethod,
      payments: payload.payments,
      cashAmount: payload.cashAmount,
      payAmount: payload.payAmount,
      amountReceived: payload.amountReceived,
      changeAmount:
        payload.changeAmount !== undefined
          ? payload.changeAmount
          : Math.max(0, payload.amountReceived - total),
      note: payload.note,
      status: 'completed',
    };

    setDb((prev) => {
      const qtyById = new Map<string, number>();
      for (const item of payload.items) {
        qtyById.set(item.productId, (qtyById.get(item.productId) ?? 0) + item.qty);
      }
      const nextProducts = prev.products.map((p) => {
        const deducted = qtyById.get(p.id);
        if (!deducted) return p;
        return {
          ...p,
          stock: Math.max(0, p.stock - deducted),
          updatedAt: new Date().toISOString(),
        };
      });
      return {
        ...prev,
        products: nextProducts,
        sales: [invoice, ...prev.sales],
        settings: { ...prev.settings, defaultBranch: payload.branch },
        lastInvoiceSeq: Math.max(prev.lastInvoiceSeq ?? 0, invoiceSeq),
      };
    });

    setReceipt({ type: 'sale', invoice });
    showToast(
      t(lang, `ဘောင်ချာ ${invoiceNo} သိမ်းဆည်းပြီးပါပြီ။`, `Invoice ${invoiceNo} completed.`),
    );
  };

  const handleVoidInvoice = (invoiceId: string) => {
    setDb((prev) => {
      const target = prev.sales.find((s) => s.id === invoiceId);
      if (!target || target.status === 'voided') return prev;
      const restoreMap = new Map<string, number>();
      for (const item of target.items) {
        restoreMap.set(
          item.productId,
          (restoreMap.get(item.productId) ?? 0) + item.qty,
        );
      }
      return {
        ...prev,
        products: prev.products.map((p) => {
          const add = restoreMap.get(p.id);
          if (!add) return p;
          return {
            ...p,
            stock: p.stock + add,
            updatedAt: new Date().toISOString(),
          };
        }),
        sales: prev.sales.map((s) =>
          s.id === invoiceId ? { ...s, status: 'voided' } : s,
        ),
      };
    });
    showToast(t(lang, 'ဘောင်ချာပယ်ဖျက်ပြီး လက်ကျန်ပြန်သွင်းပြီးပါပြီ။', 'Invoice voided and restocked.'));
  };

  // --- Repair handlers ---
  const handleAddRepair = (
    data: Omit<RepairTicket, 'id' | 'ticketNo' | 'createdAt' | 'updatedAt'>,
  ) => {
    const now = new Date().toISOString();
    const { code: ticketNo, seq: repairSeq } = nextUniqueSequence(
      'RP',
      db.repairs.map((r) => r.ticketNo),
      lastRepairSeqRef.current,
    );
    lastRepairSeqRef.current = repairSeq;
    const ticket: RepairTicket = {
      ...data,
      id: generateId('REP'),
      ticketNo,
      createdAt: now,
      updatedAt: now,
    };
    setDb((prev) => ({
      ...prev,
      repairs: [ticket, ...prev.repairs],
      lastRepairSeq: Math.max(prev.lastRepairSeq ?? 0, repairSeq),
    }));
    setReceipt({ type: 'repair', ticket });
    showToast(
      t(lang, `ပြုပြင်ရေး ${ticket.ticketNo} လက်ခံပြီးပါပြီ။`, `Repair ticket ${ticket.ticketNo} created.`),
    );
  };

  const handleUpdateRepair = (updated: RepairTicket) => {
    setDb((prev) => ({
      ...prev,
      repairs: prev.repairs.map((r) => (r.id === updated.id ? updated : r)),
    }));
    showToast(t(lang, 'ပြုပြင်ရေးအခြေအနေ ပြင်ဆင်ပြီးပါပြီ။', 'Repair ticket updated.'));
  };

  const handleDeleteRepair = (ticketId: string) => {
    setDb((prev) => ({
      ...prev,
      repairs: prev.repairs.filter((r) => r.id !== ticketId),
    }));
    showToast(t(lang, 'ပြုပြင်ရေးမှတ်တမ်း ဖျက်ပြီးပါပြီ။', 'Repair ticket deleted.'));
  };

  // --- Settings / Backup handlers ---
  const handleUpdateSettings = (settings: ShopSettings) => {
    setDb((prev) => ({ ...prev, settings }));
  };

  const handleImportDatabase = (nextDb: ShopDatabase) => {
    const nextInvSeq = Math.max(
      nextDb.lastInvoiceSeq ?? 0,
      getMaxSequence('WM', nextDb.sales.map((s) => s.invoiceNo)),
    );
    const nextRepSeq = Math.max(
      nextDb.lastRepairSeq ?? 0,
      getMaxSequence('RP', nextDb.repairs.map((r) => r.ticketNo)),
    );
    lastInvoiceSeqRef.current = nextInvSeq;
    lastRepairSeqRef.current = nextRepSeq;
    setDb({
      ...nextDb,
      lastInvoiceSeq: nextInvSeq,
      lastRepairSeq: nextRepSeq,
    });
    showToast(t(lang, 'Backup ဒေတာ ပြန်သွင်းပြီးပါပြီ။', 'Backup restored successfully.'));
  };

  const handleResetDatabase = () => {
    const seed = createSeedDatabase();
    lastInvoiceSeqRef.current = getMaxSequence('WM', seed.sales.map((s) => s.invoiceNo));
    lastRepairSeqRef.current = getMaxSequence('RP', seed.repairs.map((r) => r.ticketNo));
    setDb({
      ...seed,
      lastInvoiceSeq: lastInvoiceSeqRef.current,
      lastRepairSeq: lastRepairSeqRef.current,
    });
    showToast(t(lang, 'နမူနာဒေတာ ပြန်ထားပြီးပါပြီ။', 'Reset to sample demo data.'));
  };

  const activeRepairCount = db.repairs.filter((r) => r.status !== 'delivered').length;
  const lowStockCount = db.products.filter((p) => p.stock <= p.lowStockThreshold).length;
  const nextInvoiceNo = nextSequenceNo(
    'WM',
    db.sales.map((s) => s.invoiceNo),
    db.lastInvoiceSeq ?? 0,
  );
  const nextTicketNo = nextSequenceNo(
    'RP',
    db.repairs.map((r) => r.ticketNo),
    db.lastRepairSeq ?? 0,
  );

  return (
    <div className="min-h-screen bg-[#F6F7F9] text-[#0F172A]">
      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div
          className="no-print fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`no-print fixed inset-y-0 left-0 z-50 flex w-[252px] flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4">
          <button
            type="button"
            onClick={() => navigate('dashboard')}
            className="flex min-w-0 items-center gap-2.5 text-left"
          >
            <img
              src="/assets/winn_logo_transparent.png"
              alt="WiNn Mobile Yangon"
              className="h-9 w-9 shrink-0 object-contain"
            />
            <span className="truncate text-[15px] font-bold tracking-tight text-slate-900 whitespace-nowrap">
              {db.settings.shopName}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 lg:hidden"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {NAV_ITEMS.map(({ key, icon: Icon }) => {
            const active = view === key;
            const trailingCount =
              key === 'inventory'
                ? lowStockCount
                : key === 'repairs'
                  ? activeRepairCount
                  : 0;
            return (
              <button
                key={key}
                type="button"
                onClick={() => navigate(key)}
                className={`flex min-h-[42px] w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[#EEF4FF] text-[#0B5FFF]'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate whitespace-nowrap">
                    {NAV_LABELS[lang][key]}
                  </span>
                </span>
                {trailingCount > 0 && (
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      active ? 'text-[#0B5FFF]' : 'text-slate-400'
                    }`}
                  >
                    {trailingCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setLang('my')}
              className={`min-h-[32px] flex-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                lang === 'my'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              မြန်မာ
            </button>
            <button
              type="button"
              onClick={() => setLang('en')}
              className={`min-h-[32px] flex-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                lang === 'en'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              English
            </button>
          </div>
          <div className="mt-3 space-y-1 text-[11px] leading-snug text-slate-500">
            <p className="font-medium text-slate-700">{db.settings.tagline}</p>
            <p>{db.settings.address}</p>
            {db.settings.branch2Address && <p>{db.settings.branch2Address}</p>}
            <p className="pt-0.5 font-mono text-slate-600 tabular-nums">
              {db.settings.phone}
            </p>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="lg:pl-[252px]">
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <h1 className="truncate text-base font-semibold tracking-tight text-slate-900 sm:text-lg whitespace-nowrap">
              {NAV_LABELS[lang][view]}
            </h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {view !== 'pos' && (
              <button
                type="button"
                onClick={() => navigate('pos')}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#0B5FFF] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#084BCC] whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                {t(lang, 'အရောင်းအသစ်', 'New Sale')}
              </button>
            )}
          </div>
        </header>

        <main className="mx-auto max-w-[1440px] p-4 sm:p-6 lg:p-8">
          {view === 'dashboard' && (
            <DashboardView
              products={db.products}
              sales={db.sales}
              repairs={db.repairs}
              lang={lang}
              onNavigate={navigate}
              onViewInvoice={(invoice) => setReceipt({ type: 'sale', invoice })}
            />
          )}
          {view === 'pos' && (
            <PosView
              products={db.products}
              customers={db.customers}
              settings={db.settings}
              lang={lang}
              nextInvoiceNo={nextInvoiceNo}
              onCompleteSale={handleCompleteSale}
            />
          )}
          {view === 'inventory' && (
            <InventoryView
              products={db.products}
              defaultLowStock={db.settings.defaultLowStock}
              lang={lang}
              onAddProduct={handleAddProduct}
              onUpdateProduct={handleUpdateProduct}
              onDeleteProduct={handleDeleteProduct}
              onAdjustStock={handleAdjustStock}
            />
          )}
          {view === 'sales' && (
            <SalesView
              sales={db.sales}
              products={db.products}
              settings={db.settings}
              lang={lang}
              onViewReceipt={(invoice) => setReceipt({ type: 'sale', invoice })}
              onVoidInvoice={handleVoidInvoice}
            />
          )}
          {view === 'repairs' && (
            <RepairsView
              repairs={db.repairs}
              settings={db.settings}
              nextTicketNo={nextTicketNo}
              lang={lang}
              onAddRepair={handleAddRepair}
              onUpdateRepair={handleUpdateRepair}
              onDeleteRepair={handleDeleteRepair}
              onPrintSlip={(ticket) => setReceipt({ type: 'repair', ticket })}
            />
          )}
          {view === 'customers' && (
            <CustomersView
              customers={db.customers}
              sales={db.sales}
              repairs={db.repairs}
              lang={lang}
              onAddCustomer={handleAddCustomer}
              onUpdateCustomer={handleUpdateCustomer}
              onDeleteCustomer={handleDeleteCustomer}
              onViewInvoice={(invoice) => setReceipt({ type: 'sale', invoice })}
            />
          )}
          {view === 'settings' && (
            <SettingsView
              db={db}
              lang={lang}
              onUpdateSettings={handleUpdateSettings}
              onImportDatabase={handleImportDatabase}
              onResetDatabase={handleResetDatabase}
            />
          )}
        </main>
      </div>

      {/* Receipt / Claim Slip Print Modal */}
      <ReceiptModal
        payload={receipt}
        settings={db.settings}
        lang={lang}
        onClose={() => setReceipt(null)}
      />

      {/* Clean transient toast */}
      {toast && (
        <div
          role="status"
          className="no-print fixed right-5 bottom-5 z-50 rounded-lg bg-[#0F172A] px-4 py-2.5 text-xs font-medium text-white shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
