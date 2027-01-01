import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  CalendarDays,
  ChevronRight,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  ReceiptText,
  Search,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Store,
  Tag,
  Users,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import { createSeedDatabase } from './data/seedData';
import {
  clearPersistedSession,
  createSessionFromUser,
  getSavedSessionUserId,
  hasOwnerAccess,
  isProductVisibleToBranch,
  loadPersistedSession,
  savePersistedSession,
} from './lib/auth';
import {
  formatDateOnly,
  formatTimeYangon,
  generateId,
  getBranchLabel,
  getMaxSequence,
  nextSequenceNo,
  nextUniqueSequence,
} from './lib/format';
import { NAV_LABELS, t } from './lib/i18n';
import { STORAGE_KEY, loadDatabase, saveDatabase } from './lib/storage';
import type {
  AuthSession,
  CartItem,
  Customer,
  Language,
  PaymentEntry,
  PaymentMethod,
  PriceChangeEntry,
  Product,
  RepairTicket,
  SaleInvoice,
  ShopBranch,
  ShopDatabase,
  ShopExpense,
  ShopSettings,
  UserAccount,
  ViewKey,
} from './types/shop';
import { CustomersView } from './components/CustomersView';
import { DashboardView } from './components/DashboardView';
import { EntryGate } from './components/EntryGate';
import { ExpensesView } from './components/ExpensesView';
import { InventoryView, type InventoryStockFilter } from './components/InventoryView';
import { PosView } from './components/PosView';
import { PriceManagementView, type ProductPriceUpdate } from './components/PriceManagementView';
import { ReceiptModal, type ReceiptPayload } from './components/ReceiptModal';
import { RepairsView } from './components/RepairsView';
import { SalesView } from './components/SalesView';
import { SettingsView } from './components/SettingsView';

const MAIN_NAV_ITEMS: Array<{ key: ViewKey; icon: typeof LayoutDashboard }> = [
  { key: 'dashboard', icon: LayoutDashboard },
  { key: 'pos', icon: ShoppingCart },
  { key: 'inventory', icon: Package },
  { key: 'sales', icon: ReceiptText },
  { key: 'expenses', icon: Wallet },
  { key: 'repairs', icon: Wrench },
];

const SYSTEM_NAV_ITEMS: Array<{ key: ViewKey; icon: typeof LayoutDashboard }> = [
  { key: 'prices', icon: Tag },
  { key: 'customers', icon: Users },
  { key: 'settings', icon: Settings },
];

export interface InventoryNavIntent {
  nonce: number;
  stockFilter?: InventoryStockFilter;
  search?: string;
  openAdd?: boolean;
  editProductId?: string;
}

export default function App() {
  const initialDbRef = useRef<ShopDatabase | null>(null);
  if (!initialDbRef.current) {
    initialDbRef.current = loadDatabase();
  }
  const initialSessionRef = useRef<AuthSession | null | undefined>(undefined);
  if (initialSessionRef.current === undefined) {
    initialSessionRef.current = loadPersistedSession(initialDbRef.current.users ?? []);
  }
  const [db, setDb] = useState<ShopDatabase>(() => initialDbRef.current as ShopDatabase);
  const [session, setSession] = useState<AuthSession | null>(
    () => initialSessionRef.current ?? null,
  );
  const [lang, setLang] = useState<Language>('en');
  const [view, setView] = useState<ViewKey>(() =>
    initialSessionRef.current?.role === 'staff' ? 'pos' : 'dashboard',
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [receipt, setReceipt] = useState<ReceiptPayload | null>(null);
  const [toast, setToast] = useState<string>('');
  const [globalSearch, setGlobalSearch] = useState('');
  const [nowIso, setNowIso] = useState(() => new Date().toISOString());
  const [inventoryIntent, setInventoryIntent] = useState<InventoryNavIntent | null>(null);

  const isOwner = hasOwnerAccess(session);
  const lockedBranch = isOwner ? undefined : session?.branch;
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
    const timer = window.setInterval(() => {
      setNowIso(new Date().toISOString());
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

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

  // Real-time sync across open shop tabs (e.g. Owner tab -> Shop 1 / Shop 2 tabs)
  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY) return;
      const fresh = loadDatabase();
      setDb(fresh);
      if (session) {
        const latestUser = (fresh.users ?? []).find(
          (u) => u.id === session.userId && u.active,
        );
        if (!latestUser) {
          clearPersistedSession();
          setSession(null);
        }
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [session]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? '' : prev));
    }, 2800);
  };

  const isViewAllowed = (target: ViewKey): boolean => {
    if (isOwner) return true;
    return target === 'pos' || target === 'inventory' || target === 'sales' || target === 'expenses';
  };

  const navigate = (nextView: ViewKey) => {
    if (!isViewAllowed(nextView)) return;
    setView(nextView);
    setMobileMenuOpen(false);
  };

  const navigateToInventory = (options?: {
    stockFilter?: InventoryStockFilter;
    search?: string;
    openAdd?: boolean;
    editProductId?: string;
  }) => {
    setInventoryIntent({
      nonce: Date.now() + Math.random(),
      stockFilter: options?.stockFilter,
      search: options?.search,
      openAdd: isOwner ? options?.openAdd : false,
      editProductId: isOwner ? options?.editProductId : undefined,
    });
    setView('inventory');
    setMobileMenuOpen(false);
  };

  const handleGlobalSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = globalSearch.trim();
    if (!q) return;
    navigateToInventory({ stockFilter: 'all', search: q });
  };

  // --- Auth & Account handlers ---
  const handleCreateInitialOwner = (owner: UserAccount, remember: boolean) => {
    if ((db.users ?? []).some((u) => u.role === 'owner' && u.active)) return;
    setDb((prev) => {
      if ((prev.users ?? []).some((u) => u.role === 'owner' && u.active)) return prev;
      return {
        ...prev,
        users: [...(prev.users ?? []), owner],
      };
    });
    if (remember) {
      savePersistedSession(owner);
    } else {
      clearPersistedSession();
    }
    setSession(createSessionFromUser(owner));
    setView('dashboard');
    showToast(t(lang, 'Owner အကောင့် ဖန်တီးပြီး ဝင်ရောက်ပြီးပါပြီ။', 'Owner account created & signed in.'));
  };

  const handleLoginSuccess = (user: UserAccount, remember: boolean) => {
    const loginTime = new Date().toISOString();
    setDb((prev) => ({
      ...prev,
      users: (prev.users ?? []).map((u) =>
        u.id === user.id ? { ...u, lastLoginAt: loginTime } : u,
      ),
    }));
    if (remember) {
      savePersistedSession(user);
    } else {
      clearPersistedSession();
    }
    const nextSession = createSessionFromUser({ ...user, lastLoginAt: loginTime });
    setSession(nextSession);
    setReceipt(null);
    setMobileMenuOpen(false);
    setView(user.role === 'owner' ? 'dashboard' : 'pos');
  };

  const handleLogout = () => {
    clearPersistedSession();
    setSession(null);
    setReceipt(null);
    setMobileMenuOpen(false);
  };

  const handleAddUser = (user: UserAccount) => {
    if (!isOwner) return;
    setDb((prev) => ({ ...prev, users: [...(prev.users ?? []), user] }));
  };

  const handleToggleUserActive = (userId: string) => {
    if (!isOwner) return;
    if (getSavedSessionUserId() === userId) {
      const target = (db.users ?? []).find((u) => u.id === userId);
      if (target && target.active) {
        clearPersistedSession();
      }
    }
    setDb((prev) => ({
      ...prev,
      users: (prev.users ?? []).map((u) =>
        u.id === userId && u.role !== 'owner' ? { ...u, active: !u.active } : u,
      ),
    }));
  };

  const handleUpdateUserProfile = (
    userId: string,
    updates: {
      displayName: string;
      username: string;
      passwordSalt?: string;
      passwordHash?: string;
    },
  ) => {
    if (!isOwner) return;
    const cleanName = updates.displayName.trim();
    const normUser = updates.username.trim().toLowerCase();
    if (!cleanName || !normUser) return;

    setDb((prev) => {
      const list = prev.users ?? [];
      if (list.some((u) => u.id !== userId && u.username.trim().toLowerCase() === normUser)) {
        return prev;
      }
      return {
        ...prev,
        users: list.map((u) =>
          u.id === userId
            ? {
                ...u,
                displayName: cleanName,
                username: normUser,
                ...(updates.passwordSalt && updates.passwordHash
                  ? {
                      passwordSalt: updates.passwordSalt,
                      passwordHash: updates.passwordHash,
                    }
                  : {}),
              }
            : u,
        ),
      };
    });
    setSession((prev) =>
      prev && prev.userId === userId
        ? { ...prev, displayName: cleanName, username: normUser }
        : prev,
    );
  };

  const handleDeleteUser = (userId: string) => {
    if (!isOwner) return;
    if (getSavedSessionUserId() === userId) {
      clearPersistedSession();
    }
    setDb((prev) => ({
      ...prev,
      users: (prev.users ?? []).filter((u) => !(u.id === userId && u.role !== 'owner')),
    }));
    showToast(t(lang, 'အကောင့် ဖျက်ပြီးပါပြီ။', 'Account deleted.'));
  };

  // --- Inventory handlers (Owner only) ---
  const handleAddProduct = (
    data: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>,
  ) => {
    if (!isOwner) return;
    const now = new Date().toISOString();
    const newProduct: Product = {
      ...data,
      id: generateId('PRD'),
      stockInDate: data.stockInDate ?? now,
      createdAt: now,
      updatedAt: now,
    };
    setDb((prev) => ({ ...prev, products: [newProduct, ...prev.products] }));
    showToast(t(lang, 'ကုန်ပစ္စည်းအသစ် ထည့်ပြီးပါပြီ။', 'Product added to inventory.'));
  };

  const handleUpdateProduct = (updated: Product) => {
    if (!isOwner) return;
    const now = new Date().toISOString();
    const targetSkuNorm = updated.sku.trim().toLowerCase();
    setDb((prev) => {
      const existing = prev.products.find((p) => p.id === updated.id);
      const priceChanged =
        existing &&
        (existing.costPrice !== updated.costPrice || existing.sellPrice !== updated.sellPrice);
      const newEntries: PriceChangeEntry[] = [];
      const nextProducts = prev.products.map((p) => {
        if (p.id === updated.id) {
          if (priceChanged && existing) {
            newEntries.push({
              id: generateId('PRC'),
              productId: updated.id,
              sku: updated.sku,
              productName: updated.name,
              branch: updated.branch ?? 'both',
              oldCostPrice: existing.costPrice,
              newCostPrice: updated.costPrice,
              oldSellPrice: existing.sellPrice,
              newSellPrice: updated.sellPrice,
              reason: t(lang, 'Inventory မှ ပြင်ဆင်မှု', 'Edited in Inventory'),
              changedByUserId: session?.userId,
              changedByName: session?.displayName,
              changedAt: now,
            });
          }
          return {
            ...updated,
            stockInDate: updated.stockInDate ?? p.stockInDate ?? p.createdAt,
            lastSoldAt: updated.lastSoldAt ?? p.lastSoldAt,
            updatedAt: now,
          };
        }
        // Keep identical SKU priced consistently across all branches
        if (
          priceChanged &&
          targetSkuNorm &&
          p.sku.trim().toLowerCase() === targetSkuNorm &&
          (p.costPrice !== updated.costPrice || p.sellPrice !== updated.sellPrice)
        ) {
          newEntries.push({
            id: generateId('PRC'),
            productId: p.id,
            sku: p.sku,
            productName: p.name,
            branch: p.branch ?? 'both',
            oldCostPrice: p.costPrice,
            newCostPrice: updated.costPrice,
            oldSellPrice: p.sellPrice,
            newSellPrice: updated.sellPrice,
            reason: t(lang, 'SKU တူ ဆိုင်ခွဲအားလုံး အလိုလျှောက် ညှိမှု', 'Auto-synced across branches by SKU'),
            changedByUserId: session?.userId,
            changedByName: session?.displayName,
            changedAt: now,
          });
          return {
            ...p,
            costPrice: updated.costPrice,
            sellPrice: updated.sellPrice,
            updatedAt: now,
          };
        }
        return p;
      });
      return {
        ...prev,
        products: nextProducts,
        priceHistory:
          newEntries.length > 0
            ? [...newEntries, ...(prev.priceHistory ?? [])]
            : (prev.priceHistory ?? []),
      };
    });
    showToast(t(lang, 'ကုန်ပစ္စည်းအချက်အလက် ပြင်ဆင်ပြီးပါပြီ။', 'Product updated.'));
  };

  const handleApplyPriceUpdates = (
    updates: ProductPriceUpdate[],
    reason: string,
    syncBySku = true,
  ) => {
    if (!isOwner || !session || updates.length === 0) return;
    const now = new Date().toISOString();
    const updateMap = new Map(updates.map((u) => [u.productId, u]));
    let changedCount = 0;
    setDb((prev) => {
      const skuPriceMap = new Map<string, { costPrice: number; sellPrice: number }>();
      if (syncBySku) {
        for (const p of prev.products) {
          const u = updateMap.get(p.id);
          if (!u) continue;
          const normSku = p.sku.trim().toLowerCase();
          if (normSku) {
            skuPriceMap.set(normSku, {
              costPrice: Math.max(0, Math.round(u.costPrice)),
              sellPrice: Math.max(0, Math.round(u.sellPrice)),
            });
          }
        }
      }
      const newEntries: PriceChangeEntry[] = [];
      const nextProducts = prev.products.map((p) => {
        const direct = updateMap.get(p.id);
        const normSku = p.sku.trim().toLowerCase();
        const synced = !direct && syncBySku && normSku ? skuPriceMap.get(normSku) : undefined;
        const target = direct ?? synced;
        if (!target) return p;
        const nextCost = Math.max(0, Math.round(target.costPrice));
        const nextSell = Math.max(0, Math.round(target.sellPrice));
        if (nextCost === p.costPrice && nextSell === p.sellPrice) return p;
        changedCount += 1;
        newEntries.push({
          id: generateId('PRC'),
          productId: p.id,
          sku: p.sku,
          productName: p.name,
          branch: p.branch ?? 'both',
          oldCostPrice: p.costPrice,
          newCostPrice: nextCost,
          oldSellPrice: p.sellPrice,
          newSellPrice: nextSell,
          reason:
            reason.trim() ||
            (synced
              ? t(lang, 'SKU တူ ဆိုင်ခွဲအားလုံး အလိုလျှောက် ညှိမှု', 'Auto-synced across branches by SKU')
              : undefined),
          changedByUserId: session.userId,
          changedByName: session.displayName,
          changedAt: now,
        });
        return {
          ...p,
          costPrice: nextCost,
          sellPrice: nextSell,
          updatedAt: now,
        };
      });
      if (newEntries.length === 0) return prev;
      return {
        ...prev,
        products: nextProducts,
        priceHistory: [...newEntries, ...(prev.priceHistory ?? [])],
      };
    });
    showToast(
      t(
        lang,
        `ဈေးနှုန်း ${changedCount || updates.length} မျိုးကို ဆိုင်ခွဲအားလုံးတွင် update လုပ်ပြီးပါပြီ။`,
        `Updated prices for ${changedCount || updates.length} product(s) across all shops.`,
      ),
    );
  };

  const handleDeleteProduct = (productId: string) => {
    if (!isOwner) return;
    setDb((prev) => ({
      ...prev,
      products: prev.products.filter((p) => p.id !== productId),
    }));
    showToast(t(lang, 'ကုန်ပစ္စည်း ဖျက်ပြီးပါပြီ။', 'Product deleted.'));
  };

  const handleAdjustStock = (productId: string, delta: number) => {
    if (!isOwner) return;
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

  const handleQuickRestock = (product: Product, qtyToAdd: number) => {
    if (!isOwner || qtyToAdd <= 0) return;
    handleAdjustStock(product.id, qtyToAdd);
    showToast(
      t(
        lang,
        `${product.name} (+${qtyToAdd}) လက်ကျန်ဖြည့်ပြီးပါပြီ။`,
        `Restocked ${product.name} (+${qtyToAdd}).`,
      ),
    );
  };

  // --- Customer handlers (Owner only) ---
  const handleAddCustomer = (data: Omit<Customer, 'id' | 'createdAt'>) => {
    if (!isOwner) return;
    const created: Customer = {
      ...data,
      id: generateId('CUS'),
      createdAt: new Date().toISOString(),
    };
    setDb((prev) => ({ ...prev, customers: [created, ...prev.customers] }));
    showToast(t(lang, 'ဖောက်သည်အသစ် ထည့်ပြီးပါပြီ။', 'Customer added.'));
  };

  const handleUpdateCustomer = (updated: Customer) => {
    if (!isOwner) return;
    setDb((prev) => ({
      ...prev,
      customers: prev.customers.map((c) => (c.id === updated.id ? updated : c)),
    }));
    showToast(t(lang, 'ဖောက်သည်အချက်အလက် ပြင်ဆင်ပြီးပါပြီ။', 'Customer updated.'));
  };

  const handleDeleteCustomer = (customerId: string) => {
    if (!isOwner) return;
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
    if (!session) return;
    const effectiveBranch: ShopBranch = lockedBranch ?? payload.branch;
    const allowedItems = (lockedBranch
      ? payload.items.filter((item) => {
          const matched = db.products.find((p) => p.id === item.productId);
          return !matched || isProductVisibleToBranch(matched, lockedBranch);
        })
      : payload.items
    ).map((item) => {
      // Always enforce authoritative latest prices from current inventory
      const normSku = item.sku.trim().toLowerCase();
      const latest =
        db.products.find((p) => p.id === item.productId) ??
        (normSku ? db.products.find((p) => p.sku.trim().toLowerCase() === normSku) : undefined);
      if (!latest) return { ...item };
      return {
        ...item,
        unitPrice: latest.sellPrice,
        costPrice: latest.costPrice,
      };
    });
    if (allowedItems.length === 0) return;

    const subtotal = allowedItems.reduce((sum, i) => sum + i.unitPrice * i.qty, 0);
    const costTotal = allowedItems.reduce((sum, i) => sum + i.costPrice * i.qty, 0);
    const safeDiscount = Math.min(subtotal, Math.max(0, payload.discount));
    const total = Math.max(0, subtotal - safeDiscount);
    const { code: invoiceNo, seq: invoiceSeq } = nextUniqueSequence(
      'WM',
      db.sales.map((s) => s.invoiceNo),
      lastInvoiceSeqRef.current,
    );
    lastInvoiceSeqRef.current = invoiceSeq;
    const saleTimestamp = new Date().toISOString();
    const invoice: SaleInvoice = {
      id: generateId('INV'),
      invoiceNo,
      branch: effectiveBranch,
      createdAt: saleTimestamp,
      customerId: payload.customerId,
      customerName: payload.customerName,
      customerPhone: payload.customerPhone,
      items: allowedItems.map((i) => ({ ...i })),
      subtotal,
      discount: safeDiscount,
      total,
      costTotal,
      paymentMethod: payload.paymentMethod,
      payments: payload.payments,
      cashAmount: payload.cashAmount,
      payAmount: payload.payAmount,
      amountReceived: Math.max(payload.amountReceived, total),
      changeAmount:
        payload.changeAmount !== undefined
          ? Math.max(0, payload.amountReceived - total)
          : Math.max(0, payload.amountReceived - total),
      note: payload.note,
      status: 'completed',
      soldByUserId: session.userId,
      soldByUsername: session.username,
      soldByName: session.displayName,
    };

    setDb((prev) => {
      const qtyById = new Map<string, number>();
      const soldSkus = new Set<string>();
      for (const item of allowedItems) {
        qtyById.set(item.productId, (qtyById.get(item.productId) ?? 0) + item.qty);
        const normSku = item.sku.trim().toLowerCase();
        if (normSku) soldSkus.add(normSku);
      }
      const nextProducts = prev.products.map((p) => {
        const deducted = qtyById.get(p.id);
        const normProductSku = p.sku.trim().toLowerCase();
        const skuMatched = Boolean(normProductSku && soldSkus.has(normProductSku));
        if (!deducted && !skuMatched) return p;
        return {
          ...p,
          stock: deducted ? Math.max(0, p.stock - deducted) : p.stock,
          lastSoldAt: saleTimestamp,
          updatedAt: saleTimestamp,
        };
      });
      return {
        ...prev,
        products: nextProducts,
        sales: [invoice, ...prev.sales],
        settings: isOwner
          ? { ...prev.settings, defaultBranch: effectiveBranch }
          : prev.settings,
        lastInvoiceSeq: Math.max(prev.lastInvoiceSeq ?? 0, invoiceSeq),
      };
    });

    setReceipt({ type: 'sale', invoice });
    showToast(
      t(lang, `ဘောင်ချာ ${invoiceNo} သိမ်းဆည်းပြီးပါပြီ။`, `Invoice ${invoiceNo} completed.`),
    );
  };

  const handleVoidInvoice = (invoiceId: string) => {
    if (!isOwner) return;
    setDb((prev) => {
      const target = prev.sales.find((s) => s.id === invoiceId);
      if (!target || target.status === 'voided') return prev;
      const restoreMap = new Map<string, number>();
      const affectedSkus = new Set<string>();
      for (const item of target.items) {
        restoreMap.set(
          item.productId,
          (restoreMap.get(item.productId) ?? 0) + item.qty,
        );
        const normSku = item.sku.trim().toLowerCase();
        if (normSku) affectedSkus.add(normSku);
      }
      const nextSales = prev.sales.map((s) =>
        s.id === invoiceId ? { ...s, status: 'voided' as const } : s,
      );
      const latestSoldBySku = new Map<string, string>();
      const latestSoldById = new Map<string, string>();
      for (const sale of nextSales) {
        if (sale.status !== 'completed') continue;
        for (const item of sale.items) {
          const normSku = item.sku.trim().toLowerCase();
          if (normSku) {
            const prevDate = latestSoldBySku.get(normSku);
            if (!prevDate || sale.createdAt > prevDate) {
              latestSoldBySku.set(normSku, sale.createdAt);
            }
          }
          const prevIdDate = latestSoldById.get(item.productId);
          if (!prevIdDate || sale.createdAt > prevIdDate) {
            latestSoldById.set(item.productId, sale.createdAt);
          }
        }
      }
      const now = new Date().toISOString();
      return {
        ...prev,
        products: prev.products.map((p) => {
          const add = restoreMap.get(p.id);
          const normProductSku = p.sku.trim().toLowerCase();
          const skuAffected = Boolean(normProductSku && affectedSkus.has(normProductSku));
          if (!add && !skuAffected) return p;
          const nextLastSold =
            (normProductSku ? latestSoldBySku.get(normProductSku) : undefined) ??
            latestSoldById.get(p.id);
          return {
            ...p,
            stock: add ? p.stock + add : p.stock,
            lastSoldAt: nextLastSold,
            updatedAt: now,
          };
        }),
        sales: nextSales,
      };
    });
    showToast(t(lang, 'ဘောင်ချာပယ်ဖျက်ပြီး လက်ကျန်ပြန်သွင်းပြီးပါပြီ။', 'Invoice voided and restocked.'));
  };

  const handleUpdateSale = (updated: SaleInvoice) => {
    if (!isOwner) return;
    setDb((prev) => {
      const oldInvoice = prev.sales.find((s) => s.id === updated.id);
      if (!oldInvoice) return prev;

      const stockDeltaById = new Map<string, number>();
      const affectedSkus = new Set<string>();

      if (oldInvoice.status === 'completed') {
        for (const item of oldInvoice.items) {
          stockDeltaById.set(
            item.productId,
            (stockDeltaById.get(item.productId) ?? 0) + Math.max(0, Math.round(item.qty || 0)),
          );
          const normSku = item.sku.trim().toLowerCase();
          if (normSku) affectedSkus.add(normSku);
        }
      }
      if (updated.status === 'completed') {
        for (const item of updated.items) {
          stockDeltaById.set(
            item.productId,
            (stockDeltaById.get(item.productId) ?? 0) - Math.max(0, Math.round(item.qty || 0)),
          );
          const normSku = item.sku.trim().toLowerCase();
          if (normSku) affectedSkus.add(normSku);
        }
      }

      const nextSales = prev.sales.map((s) => (s.id === updated.id ? updated : s));
      const latestSoldBySku = new Map<string, string>();
      const latestSoldById = new Map<string, string>();
      for (const sale of nextSales) {
        if (sale.status !== 'completed') continue;
        for (const item of sale.items) {
          const normSku = item.sku.trim().toLowerCase();
          if (normSku) {
            const prevDate = latestSoldBySku.get(normSku);
            if (!prevDate || sale.createdAt > prevDate) {
              latestSoldBySku.set(normSku, sale.createdAt);
            }
          }
          const prevIdDate = latestSoldById.get(item.productId);
          if (!prevIdDate || sale.createdAt > prevIdDate) {
            latestSoldById.set(item.productId, sale.createdAt);
          }
        }
      }

      const now = new Date().toISOString();
      return {
        ...prev,
        products: prev.products.map((p) => {
          const delta = stockDeltaById.get(p.id) ?? 0;
          const normProductSku = p.sku.trim().toLowerCase();
          const skuAffected = Boolean(normProductSku && affectedSkus.has(normProductSku));
          if (delta === 0 && !skuAffected && !stockDeltaById.has(p.id)) return p;
          const nextLastSold =
            (normProductSku ? latestSoldBySku.get(normProductSku) : undefined) ??
            latestSoldById.get(p.id);
          return {
            ...p,
            stock: Math.max(0, p.stock + delta),
            lastSoldAt: nextLastSold,
            updatedAt: now,
          };
        }),
        sales: nextSales,
      };
    });
    showToast(
      t(lang, `ဘောင်ချာ ${updated.invoiceNo} ပြင်ဆင်ပြီးပါပြီ။`, `Invoice ${updated.invoiceNo} updated.`),
    );
  };

  // --- Repair handlers (Owner only) ---
  const handleAddRepair = (
    data: Omit<RepairTicket, 'id' | 'ticketNo' | 'createdAt' | 'updatedAt'>,
  ) => {
    if (!isOwner) return;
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
    if (!isOwner) return;
    setDb((prev) => ({
      ...prev,
      repairs: prev.repairs.map((r) => (r.id === updated.id ? updated : r)),
    }));
    showToast(t(lang, 'ပြုပြင်ရေးအခြေအနေ ပြင်ဆင်ပြီးပါပြီ။', 'Repair ticket updated.'));
  };

  const handleDeleteRepair = (ticketId: string) => {
    if (!isOwner) return;
    setDb((prev) => ({
      ...prev,
      repairs: prev.repairs.filter((r) => r.id !== ticketId),
    }));
    showToast(t(lang, 'ပြုပြင်ရေးမှတ်တမ်း ဖျက်ပြီးပါပြီ။', 'Repair ticket deleted.'));
  };

  // --- Expense handlers (Owner has full control across both branches; Staff record only for assigned branch) ---
  const handleAddExpense = (
    data: Omit<
      ShopExpense,
      | 'id'
      | 'createdAt'
      | 'updatedAt'
      | 'recordedByUserId'
      | 'recordedByUsername'
      | 'recordedByName'
    >,
  ) => {
    if (!session) return;
    if (!isOwner && !lockedBranch) return;
    const effectiveBranch: ShopBranch = isOwner ? data.branch : (lockedBranch as ShopBranch);
    const now = new Date().toISOString();
    const created: ShopExpense = {
      ...data,
      branch: effectiveBranch,
      id: generateId('EXP'),
      recordedByUserId: session.userId,
      recordedByUsername: session.username,
      recordedByName: session.displayName,
      createdAt: now,
      updatedAt: now,
    };
    setDb((prev) => ({
      ...prev,
      expenses: [created, ...(prev.expenses ?? [])],
    }));
    showToast(t(lang, 'ကုန်ကျစရိတ် မှတ်တမ်းတင်ပြီးပါပြီ။', 'Expense entry recorded.'));
  };

  const handleUpdateExpense = (updated: ShopExpense) => {
    if (!isOwner) return;
    const now = new Date().toISOString();
    setDb((prev) => ({
      ...prev,
      expenses: (prev.expenses ?? []).map((e) =>
        e.id === updated.id ? { ...updated, updatedAt: now } : e,
      ),
    }));
    showToast(t(lang, 'ကုန်ကျစရိတ် ပြင်ဆင်ပြီးပါပြီ။', 'Expense updated.'));
  };

  const handleDeleteExpense = (expenseId: string) => {
    if (!isOwner) return;
    setDb((prev) => ({
      ...prev,
      expenses: (prev.expenses ?? []).filter((e) => e.id !== expenseId),
    }));
    showToast(t(lang, 'ကုန်ကျစရိတ် ဖျက်ပြီးပါပြီ။', 'Expense deleted.'));
  };

  // --- Settings / Backup handlers (Owner only) ---
  const handleUpdateSettings = (settings: ShopSettings) => {
    if (!isOwner) return;
    setDb((prev) => ({ ...prev, settings }));
  };

  const handleImportDatabase = (nextDb: ShopDatabase) => {
    if (!isOwner) return;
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
      users: Array.isArray(nextDb.users) && nextDb.users.length > 0 ? nextDb.users : db.users,
      expenses: Array.isArray(nextDb.expenses) ? nextDb.expenses : (db.expenses ?? []),
      priceHistory: Array.isArray(nextDb.priceHistory)
        ? nextDb.priceHistory
        : (db.priceHistory ?? []),
      lastInvoiceSeq: nextInvSeq,
      lastRepairSeq: nextRepSeq,
    });
    showToast(t(lang, 'Backup ဒေတာ ပြန်သွင်းပြီးပါပြီ။', 'Backup restored successfully.'));
  };

  const handleResetDatabase = () => {
    if (!isOwner) return;
    const seed = createSeedDatabase();
    lastInvoiceSeqRef.current = getMaxSequence('WM', seed.sales.map((s) => s.invoiceNo));
    lastRepairSeqRef.current = getMaxSequence('RP', seed.repairs.map((r) => r.ticketNo));
    setDb({
      ...seed,
      users: db.users,
      lastInvoiceSeq: lastInvoiceSeqRef.current,
      lastRepairSeq: lastRepairSeqRef.current,
    });
    showToast(t(lang, 'နမူနာဒေတာ ပြန်ထားပြီးပါပြီ။', 'Reset to sample demo data.'));
  };

  const visibleProducts = useMemo(() => {
    if (!lockedBranch) return db.products;
    return db.products.filter((p) => isProductVisibleToBranch(p, lockedBranch));
  }, [db.products, lockedBranch]);

  const visibleSales = useMemo(() => {
    if (!lockedBranch) return db.sales;
    return db.sales.filter((s) => (s.branch ?? 'branch1') === lockedBranch);
  }, [db.sales, lockedBranch]);

  const visibleExpenses = useMemo(() => {
    const all = db.expenses ?? [];
    if (!lockedBranch) return all;
    return all.filter((e) => e.branch === lockedBranch);
  }, [db.expenses, lockedBranch]);

  const activeRepairCount = useMemo(
    () => db.repairs.filter((r) => r.status !== 'delivered').length,
    [db.repairs],
  );
  const lowStockCount = useMemo(
    () => visibleProducts.filter((p) => p.stock <= p.lowStockThreshold).length,
    [visibleProducts],
  );
  const stockHealthPct = useMemo(() => {
    if (visibleProducts.length === 0) return 100;
    const healthy = visibleProducts.filter((p) => p.stock > p.lowStockThreshold).length;
    return Math.round((healthy / visibleProducts.length) * 100);
  }, [visibleProducts]);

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

  const viewSubtitle = (() => {
    switch (view) {
      case 'dashboard':
        return t(
          lang,
          'ဆိုင်၏ အရောင်း၊ လက်ကျန်နှင့် ပြုပြင်ရေး အခြေအနေများ',
          'Live overview of inventory, sales, and service activity.',
        );
      case 'pos':
        return t(lang, 'အရောင်းဘောင်ချာအသစ် ဖွင့်ရန်', 'Process a new checkout and issue receipt.');
      case 'inventory':
        return t(lang, 'ဖုန်းနှင့် Accessories လက်ကျန်စီမံခန့်ခွဲမှု', 'Manage stock levels, pricing, and SKUs.');
      case 'sales':
        return t(lang, 'တစ်ရက်ချင်း အရောင်းစာရင်းနှင့် အစီရင်ခံစာ', 'Review invoices, daily totals, and exports.');
      case 'repairs':
        return t(lang, 'ပြုပြင်ရေး လက်ခံမှတ်တမ်းနှင့် ဘောင်ချာများ', 'Track device intake, status, and service slips.');
      case 'expenses':
        return t(
          lang,
          'ဆိုင်ခွဲ (၁) နှင့် ဆိုင်ခွဲ (၂) အထွေထွေကုန်ကျစရိတ် စာရင်း',
          'Track general operating expenses across Branch 1 and Branch 2.',
        );
      case 'prices':
        return t(
          lang,
          'ကုန်ပစ္စည်း ဝယ်ဈေး၊ ရောင်းဈေး ပြင်ဆင်မှုနှင့် ပြောင်းလဲမှုမှတ်တမ်း',
          'Update product cost/selling prices, run bulk adjustments, and review history.',
        );
      case 'customers':
        return t(lang, 'ဖောက်သည်အချက်အလက်နှင့် ဝယ်ယူမှုမှတ်တမ်း', 'Customer directory and purchase history.');
      case 'settings':
        return t(lang, 'ဆိုင်လိပ်စာ၊ ဘောင်ချာခေါင်းစဉ်နှင့် Backup', 'Shop profile, receipt settings, and backup.');
    }
  })();

  const renderNavItem = ({ key, icon: Icon }: { key: ViewKey; icon: typeof LayoutDashboard }) => {
    const active = view === key;
    const trailingCount =
      key === 'inventory'
        ? lowStockCount
        : key === 'repairs'
          ? activeRepairCount
          : 0;
    const isAlertBadge = key === 'inventory' && lowStockCount > 0;

    return (
      <button
        key={key}
        type="button"
        onClick={() => navigate(key)}
        className={`group flex min-h-[42px] w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium transition-all duration-150 ${
          active
            ? 'btn-orange font-semibold text-white'
            : 'text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100'
        }`}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <Icon
            className={`h-[17px] w-[17px] shrink-0 transition-colors ${
              active ? 'text-white' : 'text-zinc-500 group-hover:text-orange-400'
            }`}
            aria-hidden="true"
          />
          <span className="truncate whitespace-nowrap">
            {NAV_LABELS[lang][key]}
          </span>
        </span>
        {trailingCount > 0 && (
          <span
            className={`inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${
              active
                ? 'bg-white/25 text-white'
                : isAlertBadge
                  ? 'bg-orange-500 text-white'
                  : 'bg-white/[0.08] text-zinc-300'
            }`}
          >
            {trailingCount}
          </span>
        )}
      </button>
    );
  };

  if (!session) {
    return (
      <EntryGate
        users={db.users ?? []}
        settings={db.settings}
        lang={lang}
        onCreateInitialOwner={handleCreateInitialOwner}
        onLoginSuccess={handleLoginSuccess}
      />
    );
  }

  const visibleMainNav = isOwner
    ? MAIN_NAV_ITEMS
    : MAIN_NAV_ITEMS.filter(
        (item) =>
          item.key === 'pos' ||
          item.key === 'inventory' ||
          item.key === 'sales' ||
          item.key === 'expenses',
      );
  const effectiveView: ViewKey = isViewAllowed(view) ? view : 'pos';

  return (
    <div className="app-canvas-bg min-h-screen text-zinc-900">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="no-print fixed inset-0 z-40 bg-zinc-950/55 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Dark Charcoal Obsidian Sidebar */}
      <aside
        className={`no-print sidebar-glass fixed inset-y-0 left-0 z-50 flex w-[258px] flex-col text-zinc-100 transition-transform duration-200 lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="flex h-[70px] items-center justify-between border-b border-white/[0.07] px-4">
          <button
            type="button"
            onClick={() => navigate(isOwner ? 'dashboard' : 'pos')}
            className="flex min-w-0 items-center gap-3 text-left"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white p-1 shadow-[0_8px_18px_-6px_rgba(249,115,22,0.5)]">
              <img
                src="/assets/winn_logo_transparent.png"
                alt={db.settings.shopName}
                className="h-full w-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <span className="block truncate text-[14.5px] font-bold tracking-tight text-white whitespace-nowrap">
                {db.settings.shopName}
              </span>
              <span className="block truncate text-[10px] font-semibold tracking-[0.08em] text-orange-400/90 uppercase whitespace-nowrap">
                {isOwner
                  ? t(lang, 'Owner စီမံခန့်ခွဲမှု', 'Owner Console')
                  : getBranchLabel(session.branch, lang)}
              </span>
            </div>
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/10 hover:text-white lg:hidden"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Navigation Sections */}
        <nav className="flex-1 space-y-5 overflow-y-auto px-3.5 py-5">
          <div>
            <p className="mb-2 px-3 text-[10px] font-semibold tracking-[0.12em] text-zinc-500 uppercase">
              {t(lang, 'အဓိက မီနူး', 'Main Menu')}
            </p>
            <div className="space-y-1">
              {visibleMainNav.map(renderNavItem)}
            </div>
          </div>

          {isOwner && (
            <div>
              <p className="mb-2 px-3 text-[10px] font-semibold tracking-[0.12em] text-zinc-500 uppercase">
                {t(lang, 'စီမံခန့်ခွဲမှု', 'Management')}
              </p>
              <div className="space-y-1">
                {SYSTEM_NAV_ITEMS.map(renderNavItem)}
              </div>
            </div>
          )}
        </nav>

        {/* Bottom Stock Health Card + Language + Shop Info */}
        <div className="space-y-3 border-t border-white/[0.07] p-3.5">
          {/* Real Stock Health Meter */}
          <div className="rounded-xl border border-white/[0.08] bg-white/[0.04] p-3 backdrop-blur-md">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-semibold text-zinc-200">
                {t(lang, 'လက်ကျန်အခြေအနေ', 'Stock Health')}
              </span>
              <span className="font-mono font-semibold text-orange-400 tabular-nums">
                {stockHealthPct}%
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-orange-500 to-amber-400 transition-all duration-300"
                style={{ width: `${stockHealthPct}%` }}
              />
            </div>
            <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px]">
              <span className="text-zinc-400 tabular-nums">
                {lowStockCount > 0
                  ? t(lang, `${lowStockCount} မျိုး နည်းနေ`, `${lowStockCount} need reorder`)
                  : t(lang, 'အားလုံး လုံလောက်', 'All stocked')}
              </span>
              <button
                type="button"
                onClick={() =>
                  navigateToInventory({
                    stockFilter: lowStockCount > 0 ? 'low' : 'all',
                  })
                }
                className="inline-flex items-center gap-0.5 font-medium text-orange-400 transition-colors hover:text-orange-300 whitespace-nowrap"
              >
                {t(lang, 'စစ်မည်', 'Review')}
                <ChevronRight className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Language Switcher */}
          <div className="flex items-center gap-1 rounded-xl border border-white/[0.07] bg-white/[0.04] p-1">
            <button
              type="button"
              onClick={() => setLang('my')}
              className={`min-h-[30px] flex-1 rounded-lg text-xs font-medium transition-all whitespace-nowrap ${
                lang === 'my'
                  ? 'bg-orange-500 text-white shadow-xs'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              မြန်မာ
            </button>
            <button
              type="button"
              onClick={() => setLang('en')}
              className={`min-h-[30px] flex-1 rounded-lg text-xs font-medium transition-all whitespace-nowrap ${
                lang === 'en'
                  ? 'bg-orange-500 text-white shadow-xs'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              English
            </button>
          </div>

          {/* Signed-in Account Card + Lock / Logout */}
          <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-white/[0.05] px-2.5 py-2">
            <div className="flex min-w-0 items-center gap-2">
              <div
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                  isOwner
                    ? 'bg-orange-500/20 text-orange-400'
                    : 'bg-sky-500/20 text-sky-300'
                }`}
              >
                {isOwner ? (
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Store className="h-4 w-4" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0">
                <p className="truncate text-[11.5px] font-semibold text-white">
                  {session.displayName}
                </p>
                <p className="truncate font-mono text-[10px] text-zinc-400">
                  @{session.username}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title={t(lang, 'အကောင့်ထွက် / Lock ချမည်', 'Sign out & lock')}
              aria-label={t(lang, 'အကောင့်ထွက် / Lock ချမည်', 'Sign out & lock')}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-white/10 hover:text-orange-400"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Wrapper */}
      <div className="lg:pl-[258px]">
        {/* Frosted Glass Top Header */}
        <header className="no-print glass-topbar sticky top-0 z-30 flex min-h-[68px] items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-zinc-200/80 bg-white/70 text-zinc-700 hover:bg-white lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-bold tracking-tight text-zinc-900 sm:text-xl whitespace-nowrap">
                {NAV_LABELS[lang][effectiveView]}
              </h1>
              <p className="hidden truncate text-xs text-zinc-500 sm:block">
                {viewSubtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Functional Quick Search */}
            <form
              onSubmit={handleGlobalSearchSubmit}
              className="relative hidden md:block"
            >
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder={t(lang, 'ပစ္စည်း၊ SKU ရှာမည်...', 'Search products, SKU...')}
                className="h-10 w-[210px] rounded-xl border border-zinc-200/80 bg-white/75 pr-3 pl-9 text-xs text-zinc-900 placeholder:text-zinc-400 backdrop-blur-md transition-all focus:w-[250px] focus:border-orange-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/15 xl:w-[240px]"
              />
            </form>

            {/* Real Yangon Date / Time */}
            <div className="hidden items-center gap-2 rounded-xl border border-zinc-200/75 bg-white/70 px-3 py-1.5 backdrop-blur-md xl:flex shrink-0">
              <CalendarDays className="h-4 w-4 text-orange-500 shrink-0" aria-hidden="true" />
              <div className="leading-tight">
                <p className="font-mono text-[11px] font-semibold text-zinc-800 tabular-nums whitespace-nowrap">
                  {formatDateOnly(nowIso)}
                </p>
                <p className="font-mono text-[10px] text-zinc-500 tabular-nums whitespace-nowrap">
                  {formatTimeYangon(nowIso, false)}
                </p>
              </div>
            </div>

            {/* Functional Low Stock Notification Bell */}
            <button
              type="button"
              onClick={() =>
                navigateToInventory({
                  stockFilter: lowStockCount > 0 ? 'low' : 'all',
                })
              }
              aria-label={t(
                lang,
                `လက်ကျန်နည်း သတိပေးချက် ${lowStockCount} ခု`,
                `${lowStockCount} low stock alerts`,
              )}
              title={t(
                lang,
                lowStockCount > 0
                  ? `လက်ကျန်နည်း ပစ္စည်း ${lowStockCount} မျိုး ကြည့်မည်`
                  : 'လက်ကျန်စာရင်း ကြည့်မည်',
                lowStockCount > 0
                  ? `View ${lowStockCount} low stock items`
                  : 'View inventory',
              )}
              className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-zinc-200/80 bg-white/75 text-zinc-700 backdrop-blur-md transition-colors hover:border-orange-300 hover:bg-orange-50 hover:text-orange-600"
            >
              <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
              {lowStockCount > 0 && (
                <span className="absolute -top-1 -right-1 inline-flex min-w-[18px] items-center justify-center rounded-full bg-orange-500 px-1 py-0.5 font-mono text-[10px] font-bold leading-none text-white shadow-sm ring-2 ring-white tabular-nums">
                  {lowStockCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={handleLogout}
              aria-label={t(lang, 'အကောင့်ထွက်မည်', 'Sign out')}
              title={t(lang, 'အကောင့်ထွက် / Lock ချမည်', 'Sign out & lock')}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-zinc-200/80 bg-white/75 text-zinc-700 backdrop-blur-md transition-colors hover:border-orange-300 hover:bg-orange-50 hover:text-orange-600"
            >
              <LogOut className="h-[17px] w-[17px]" aria-hidden="true" />
            </button>
          </div>
        </header>

        <main className="mx-auto max-w-[1480px] p-4 sm:p-6 lg:p-7">
          {effectiveView === 'dashboard' && isOwner && (
            <DashboardView
              products={visibleProducts}
              sales={visibleSales}
              repairs={db.repairs}
              lang={lang}
              onNavigate={navigate}
              onOpenInventory={navigateToInventory}
              onQuickRestock={handleQuickRestock}
              onViewInvoice={(invoice) => setReceipt({ type: 'sale', invoice })}
            />
          )}
          {effectiveView === 'pos' && (
            <PosView
              products={visibleProducts}
              customers={db.customers}
              settings={db.settings}
              lockedBranch={lockedBranch}
              currentUserLabel={session.displayName}
              lang={lang}
              nextInvoiceNo={nextInvoiceNo}
              onCompleteSale={handleCompleteSale}
            />
          )}
          {effectiveView === 'inventory' && (
            <InventoryView
              products={visibleProducts}
              defaultLowStock={db.settings.defaultLowStock}
              settings={db.settings}
              canEdit={isOwner}
              lang={lang}
              navIntent={inventoryIntent}
              onAddProduct={handleAddProduct}
              onUpdateProduct={handleUpdateProduct}
              onDeleteProduct={handleDeleteProduct}
              onAdjustStock={handleAdjustStock}
            />
          )}
          {effectiveView === 'sales' && (
            <SalesView
              sales={visibleSales}
              products={visibleProducts}
              settings={db.settings}
              canVoid={isOwner}
              canEdit={isOwner}
              lockedBranch={lockedBranch}
              lang={lang}
              onViewReceipt={(invoice) => setReceipt({ type: 'sale', invoice })}
              onVoidInvoice={handleVoidInvoice}
              onUpdateInvoice={handleUpdateSale}
            />
          )}
          {effectiveView === 'expenses' && (
            <ExpensesView
              expenses={visibleExpenses}
              settings={db.settings}
              lockedBranch={lockedBranch}
              canAdd={isOwner || Boolean(lockedBranch)}
              canEdit={isOwner}
              lang={lang}
              onAddExpense={handleAddExpense}
              onUpdateExpense={handleUpdateExpense}
              onDeleteExpense={handleDeleteExpense}
            />
          )}
          {effectiveView === 'repairs' && isOwner && (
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
          {effectiveView === 'prices' && isOwner && (
            <PriceManagementView
              products={db.products}
              priceHistory={db.priceHistory ?? []}
              lang={lang}
              onApplyPriceUpdates={handleApplyPriceUpdates}
            />
          )}
          {effectiveView === 'customers' && isOwner && (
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
          {effectiveView === 'settings' && isOwner && (
            <SettingsView
              db={db}
              currentUserId={session.userId}
              lang={lang}
              onUpdateSettings={handleUpdateSettings}
              onImportDatabase={handleImportDatabase}
              onResetDatabase={handleResetDatabase}
              onAddUser={handleAddUser}
              onToggleUserActive={handleToggleUserActive}
              onUpdateUserProfile={handleUpdateUserProfile}
              onDeleteUser={handleDeleteUser}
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

      {/* Dark Glass Toast */}
      {toast && (
        <div
          role="status"
          className="no-print dark-glass-panel fixed right-5 bottom-5 z-50 flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-medium text-white"
        >
          <span className="h-2 w-2 rounded-full bg-orange-400" aria-hidden="true" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
