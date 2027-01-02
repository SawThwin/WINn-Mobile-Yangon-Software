import { useEffect, useMemo, useState } from 'react';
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
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { collection, doc, limit, onSnapshot, query, where } from 'firebase/firestore';
import { createSeedDatabase } from './data/seedData';
import { clearPersistedSession, hasOwnerAccess, isProductVisibleToBranch } from './lib/auth';
import {
  OperationType,
  auth,
  firestoreDb,
  googleProvider,
  handleFirestoreError,
} from './lib/firebase';
import {
  addExpenseCloud,
  addProductCloud,
  adjustProductStockCloud,
  allocateSequenceCloud,
  applyBulkPriceUpdatesCloud,
  completeSaleCloud,
  deleteCustomerCloud,
  deleteExpenseCloud,
  deleteMemberCloud,
  deleteProductCloud,
  deleteRepairCloud,
  deleteStaffInviteCloud,
  importDatabaseToCloud,
  memberToSession,
  resolveOrClaimMember,
  saveCustomerCloud,
  saveRepairCloud,
  saveSettingsCloud,
  toggleMemberActiveCloud,
  toggleStaffInviteCloud,
  updateExpenseCloud,
  updateMemberDisplayNameCloud,
  updateProductWithSkuSyncCloud,
  updateSaleCloud,
  upsertStaffInviteCloud,
  voidSaleCloud,
  type CloudMember,
  type StaffInvite,
} from './lib/firestoreStore';
import {
  formatDateOnly,
  formatTimeYangon,
  generateId,
  getBranchLabel,
  nextSequenceNo,
} from './lib/format';
import { NAV_LABELS, t } from './lib/i18n';
import type {
  AuthSession,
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
  ShopExpense,
  ShopSettings,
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
  const [db, setDb] = useState<ShopDatabase>(() => {
    const empty = createSeedDatabase();
    return {
      ...empty,
      products: [],
      sales: [],
      repairs: [],
      customers: [],
      expenses: [],
      priceHistory: [],
      users: [],
    };
  });
  const [session, setSession] = useState<AuthSession | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [pendingReason, setPendingReason] = useState<'uninvited' | 'locked' | null>(null);
  const [cloudMembers, setCloudMembers] = useState<CloudMember[]>([]);
  const [staffInvites, setStaffInvites] = useState<StaffInvite[]>([]);
  const [lang, setLang] = useState<Language>('en');
  const [view, setView] = useState<ViewKey>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [receipt, setReceipt] = useState<ReceiptPayload | null>(null);
  const [toast, setToast] = useState<string>('');
  const [globalSearch, setGlobalSearch] = useState('');
  const [nowIso, setNowIso] = useState(() => new Date().toISOString());
  const [inventoryIntent, setInventoryIntent] = useState<InventoryNavIntent | null>(null);

  const isOwner = hasOwnerAccess(session);
  const lockedBranch = isOwner ? undefined : session?.branch;

  // Firebase Auth Readiness Gate (Google Sign-In)
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      void (async () => {
        if (!firebaseUser) {
          setSession(null);
          setPendingEmail(null);
          setPendingReason(null);
          setCloudMembers([]);
          setStaffInvites([]);
          setAuthReady(true);
          return;
        }
        try {
          const member = await resolveOrClaimMember(firebaseUser);
          if (!member) {
            setSession(null);
            setPendingEmail(firebaseUser.email || 'Unknown email');
            setPendingReason('uninvited');
          } else if (!member.active) {
            setSession(null);
            setPendingEmail(member.email);
            setPendingReason('locked');
          } else {
            clearPersistedSession();
            const nextSess = memberToSession(member);
            setSession(nextSess);
            setPendingEmail(null);
            setPendingReason(null);
            setView((prev) => {
              if (nextSess.role === 'staff') {
                return prev === 'pos' || prev === 'inventory' || prev === 'sales' || prev === 'expenses'
                  ? prev
                  : 'pos';
              }
              return prev;
            });
          }
        } catch (err) {
          console.error('Auth resolution failed:', err);
          setSession(null);
          setPendingEmail(firebaseUser.email || null);
          setPendingReason('uninvited');
        } finally {
          setAuthReady(true);
        }
      })();
    });
    return unsubscribe;
  }, []);

  // Keep clock updated
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowIso(new Date().toISOString());
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  // Real-time Firestore subscriptions (strictly gated on authReady + active session, bounded & role-scoped)
  const sessionUid = session?.userId ?? null;
  const sessionRole = session?.role ?? null;
  const sessionBranch = session?.branch ?? null;

  useEffect(() => {
    if (!authReady || !sessionUid || !sessionRole) return;
    const ownerMode = sessionRole === 'owner';
    const branch: ShopBranch = sessionBranch === 'branch2' ? 'branch2' : 'branch1';
    const unsubs: Array<() => void> = [];

    // Shop Settings
    unsubs.push(
      onSnapshot(
        doc(firestoreDb, 'settings', 'shop'),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data() as ShopSettings;
            setDb((prev) => ({
              ...prev,
              settings: {
                shopName: data.shopName || prev.settings.shopName,
                tagline: data.tagline ?? prev.settings.tagline,
                address: data.address ?? prev.settings.address,
                branch2Address: data.branch2Address ?? prev.settings.branch2Address,
                defaultBranch: data.defaultBranch ?? prev.settings.defaultBranch,
                phone: data.phone ?? prev.settings.phone,
                receiptFooter: data.receiptFooter ?? prev.settings.receiptFooter,
                defaultLowStock:
                  typeof data.defaultLowStock === 'number'
                    ? data.defaultLowStock
                    : prev.settings.defaultLowStock,
              },
            }));
          }
        },
        (error) => {
          handleFirestoreError(error, OperationType.GET, 'settings/shop');
        },
      ),
    );

    // Counters
    unsubs.push(
      onSnapshot(
        doc(firestoreDb, 'counters', 'sequences'),
        (snap) => {
          if (snap.exists()) {
            const d = snap.data() as { lastInvoiceSeq?: number; lastRepairSeq?: number };
            setDb((prev) => ({
              ...prev,
              lastInvoiceSeq: Number(d.lastInvoiceSeq) || 0,
              lastRepairSeq: Number(d.lastRepairSeq) || 0,
            }));
          }
        },
        (error) => {
          handleFirestoreError(error, OperationType.GET, 'counters/sequences');
        },
      ),
    );

    // Products (Owner sees all; Staff queries only their branch + 'both')
    const productsQuery = ownerMode
      ? query(collection(firestoreDb, 'products'), limit(500))
      : query(
          collection(firestoreDb, 'products'),
          where('branch', 'in', ['both', branch]),
          limit(500),
        );
    unsubs.push(
      onSnapshot(
        productsQuery,
        (snap) => {
          const items = snap.docs
            .map((d) => d.data() as Product)
            .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
          setDb((prev) => ({ ...prev, products: items }));
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, 'products');
        },
      ),
    );

    // Sales (Owner sees all; Staff queries only assigned branch)
    const salesQuery = ownerMode
      ? query(collection(firestoreDb, 'sales'), limit(500))
      : query(
          collection(firestoreDb, 'sales'),
          where('branch', '==', branch),
          limit(500),
        );
    unsubs.push(
      onSnapshot(
        salesQuery,
        (snap) => {
          const items = snap.docs
            .map((d) => d.data() as SaleInvoice)
            .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
          setDb((prev) => ({ ...prev, sales: items }));
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, 'sales');
        },
      ),
    );

    // Expenses (Owner sees all; Staff queries only assigned branch)
    const expensesQuery = ownerMode
      ? query(collection(firestoreDb, 'expenses'), limit(500))
      : query(
          collection(firestoreDb, 'expenses'),
          where('branch', '==', branch),
          limit(500),
        );
    unsubs.push(
      onSnapshot(
        expensesQuery,
        (snap) => {
          const items = snap.docs
            .map((d) => d.data() as ShopExpense)
            .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || '').localeCompare(a.createdAt || ''));
          setDb((prev) => ({ ...prev, expenses: items }));
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, 'expenses');
        },
      ),
    );

    // Customers (both Owner & Staff read for POS checkout)
    unsubs.push(
      onSnapshot(
        query(collection(firestoreDb, 'customers'), limit(500)),
        (snap) => {
          const items = snap.docs
            .map((d) => d.data() as Customer)
            .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
          setDb((prev) => ({ ...prev, customers: items }));
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, 'customers');
        },
      ),
    );

    // Owner-only collections
    if (ownerMode) {
      unsubs.push(
        onSnapshot(
          query(collection(firestoreDb, 'repairs'), limit(300)),
          (snap) => {
            const items = snap.docs
              .map((d) => d.data() as RepairTicket)
              .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
            setDb((prev) => ({ ...prev, repairs: items }));
          },
          (error) => {
            handleFirestoreError(error, OperationType.LIST, 'repairs');
          },
        ),
      );
      unsubs.push(
        onSnapshot(
          query(collection(firestoreDb, 'priceHistory'), limit(500)),
          (snap) => {
            const items = snap.docs
              .map((d) => d.data() as NonNullable<ShopDatabase['priceHistory']>[number])
              .sort((a, b) => (b.changedAt || '').localeCompare(a.changedAt || ''));
            setDb((prev) => ({ ...prev, priceHistory: items }));
          },
          (error) => {
            handleFirestoreError(error, OperationType.LIST, 'priceHistory');
          },
        ),
      );
      unsubs.push(
        onSnapshot(
          query(collection(firestoreDb, 'members'), limit(100)),
          (snap) => {
            setCloudMembers(snap.docs.map((d) => d.data() as CloudMember));
          },
          (error) => {
            handleFirestoreError(error, OperationType.LIST, 'members');
          },
        ),
      );
      unsubs.push(
        onSnapshot(
          query(collection(firestoreDb, 'staffInvites'), limit(100)),
          (snap) => {
            setStaffInvites(snap.docs.map((d) => d.data() as StaffInvite));
          },
          (error) => {
            handleFirestoreError(error, OperationType.LIST, 'staffInvites');
          },
        ),
      );
    } else {
      setCloudMembers([]);
      setStaffInvites([]);
    }

    return () => {
      for (const unsub of unsubs) unsub();
    };
  }, [authReady, sessionUid, sessionRole, sessionBranch]);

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

  const handleCloudError = (err: unknown) => {
    const message = err instanceof Error ? err.message : '';
    if (message.includes('Quota exceeded')) {
      showToast(
        t(
          lang,
          'နေ့စဉ် Firebase Quota ပြည့်သွားပါပြီ။ မနက်ဖြန်တွင် ပြန်လည်အသုံးပြုနိုင်ပါမည်။',
          'Daily Firestore quota exceeded. Quota resets tomorrow (midnight Pacific).',
        ),
      );
      return;
    }
    showToast(t(lang, 'Cloud သိမ်းဆည်းမှု မအောင်မြင်ပါ။', 'Cloud sync error. Please try again.'));
    console.error(err);
  };

  // --- Auth & Team Access handlers (Firebase Google Auth + Firestore RBAC) ---
  const handleGoogleSignIn = async (): Promise<string | null> => {
    try {
      await signInWithPopup(auth, googleProvider);
      return null;
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : '';
      if (code === 'auth/popup-closed-by-user') return null;
      return t(lang, 'Google ဖြင့် ဝင်ရောက်၍ မရပါ။', 'Unable to sign in with Google.');
    }
  };

  const handleLogout = () => {
    clearPersistedSession();
    setSession(null);
    setPendingEmail(null);
    setPendingReason(null);
    setReceipt(null);
    setMobileMenuOpen(false);
    void signOut(auth);
  };

  const handleInviteStaff = async (payload: {
    email: string;
    displayName: string;
    branch: ShopBranch;
  }): Promise<string | null> => {
    if (!isOwner || !session) return 'Owner access required.';
    try {
      await upsertStaffInviteCloud({ ...payload, createdBy: session.userId });
      return null;
    } catch (err) {
      handleCloudError(err);
      return t(lang, 'ဝန်ထမ်းဖိတ်ခေါ်မှု မအောင်မြင်ပါ။', 'Failed to authorize staff email.');
    }
  };

  const handleToggleInvite = (invite: StaffInvite) => {
    if (!isOwner) return;
    void toggleStaffInviteCloud(invite).catch(handleCloudError);
  };

  const handleDeleteInvite = (inviteId: string) => {
    if (!isOwner) return;
    void deleteStaffInviteCloud(inviteId)
      .then(() => showToast(t(lang, 'အီးမေးလ်ဖိတ်ခေါ်ချက် ဖျက်ပြီးပါပြီ။', 'Authorization removed.')))
      .catch(handleCloudError);
  };

  const handleToggleMemberActive = (member: CloudMember) => {
    if (!isOwner) return;
    void toggleMemberActiveCloud(member).catch(handleCloudError);
  };

  const handleUpdateMemberName = async (
    memberId: string,
    displayName: string,
  ): Promise<string | null> => {
    if (!isOwner) return 'Owner access required.';
    try {
      await updateMemberDisplayNameCloud(memberId, displayName);
      if (session && session.userId === memberId) {
        setSession({ ...session, displayName });
      }
      return null;
    } catch (err) {
      handleCloudError(err);
      return t(lang, 'အမည်ပြင်ဆင်၍ မရပါ။', 'Failed to update display name.');
    }
  };

  const handleDeleteMember = (memberId: string) => {
    if (!isOwner) return;
    void deleteMemberCloud(memberId)
      .then(() => showToast(t(lang, 'ဝန်ထမ်းအကောင့် ဖယ်ရှားပြီးပါပြီ။', 'Staff account removed.')))
      .catch(handleCloudError);
  };

  // --- Inventory handlers (Owner only) ---
  const handleAddProduct = (data: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>) => {
    if (!isOwner) return;
    void addProductCloud(data)
      .then(() => showToast(t(lang, 'ကုန်ပစ္စည်းအသစ် ထည့်ပြီးပါပြီ။', 'Product added to cloud inventory.')))
      .catch(handleCloudError);
  };

  const handleUpdateProduct = (updated: Product) => {
    if (!isOwner || !session) return;
    void updateProductWithSkuSyncCloud(
      updated,
      db.products,
      session,
      t(lang, 'Inventory မှ ပြင်ဆင်မှု', 'Edited in Inventory'),
    )
      .then(() => showToast(t(lang, 'ကုန်ပစ္စည်းအချက်အလက် ပြင်ဆင်ပြီးပါပြီ။', 'Product updated across all shops.')))
      .catch(handleCloudError);
  };

  const handleApplyPriceUpdates = (
    updates: ProductPriceUpdate[],
    reason: string,
    syncBySku = true,
  ) => {
    if (!isOwner || !session || updates.length === 0) return;
    void applyBulkPriceUpdatesCloud(updates, db.products, session, reason, syncBySku)
      .then((count) => {
        showToast(
          t(
            lang,
            `ဈေးနှုန်း ${count || updates.length} မျိုးကို ဆိုင်ခွဲအားလုံးတွင် update လုပ်ပြီးပါပြီ။`,
            `Updated prices for ${count || updates.length} product(s) across all shops.`,
          ),
        );
      })
      .catch(handleCloudError);
  };

  const handleDeleteProduct = (productId: string) => {
    if (!isOwner) return;
    void deleteProductCloud(productId)
      .then(() => showToast(t(lang, 'ကုန်ပစ္စည်း ဖျက်ပြီးပါပြီ။', 'Product deleted.')))
      .catch(handleCloudError);
  };

  const handleAdjustStock = (productId: string, delta: number) => {
    if (!isOwner) return;
    const target = db.products.find((p) => p.id === productId);
    if (!target) return;
    void adjustProductStockCloud(target, delta).catch(handleCloudError);
  };

  const handleQuickRestock = (product: Product, qtyToAdd: number) => {
    if (!isOwner || qtyToAdd <= 0) return;
    void adjustProductStockCloud(product, qtyToAdd)
      .then(() =>
        showToast(
          t(
            lang,
            `${product.name} (+${qtyToAdd}) လက်ကျန်ဖြည့်ပြီးပါပြီ။`,
            `Restocked ${product.name} (+${qtyToAdd}).`,
          ),
        ),
      )
      .catch(handleCloudError);
  };

  // --- Customer handlers (Owner only) ---
  const handleAddCustomer = (data: Omit<Customer, 'id' | 'createdAt'>) => {
    if (!isOwner) return;
    const created: Customer = {
      ...data,
      id: generateId('CUS'),
      createdAt: new Date().toISOString(),
    };
    void saveCustomerCloud(created)
      .then(() => showToast(t(lang, 'ဖောက်သည်အသစ် ထည့်ပြီးပါပြီ။', 'Customer added.')))
      .catch(handleCloudError);
  };

  const handleUpdateCustomer = (updated: Customer) => {
    if (!isOwner) return;
    void saveCustomerCloud(updated)
      .then(() => showToast(t(lang, 'ဖောက်သည်အချက်အလက် ပြင်ဆင်ပြီးပါပြီ။', 'Customer updated.')))
      .catch(handleCloudError);
  };

  const handleDeleteCustomer = (customerId: string) => {
    if (!isOwner) return;
    void deleteCustomerCloud(customerId)
      .then(() => showToast(t(lang, 'ဖောက်သည်မှတ်တမ်း ဖျက်ပြီးပါပြီ။', 'Customer removed.')))
      .catch(handleCloudError);
  };

  // --- POS checkout handler (Owner & Branch-Locked Staff) ---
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
    const allowedItems = (
      lockedBranch
        ? payload.items.filter((item) => {
            const matched = db.products.find((p) => p.id === item.productId);
            return !matched || isProductVisibleToBranch(matched, lockedBranch);
          })
        : payload.items
    ).map((item) => {
      // Enforce authoritative latest prices from live synced Firestore products
      const normSku = item.sku.trim().toLowerCase();
      const latest =
        db.products.find((p) => p.id === item.productId) ??
        (normSku ? db.products.find((p) => p.sku.trim().toLowerCase() === normSku) : undefined);
      if (!latest) return { ...item };
      return { ...item, unitPrice: latest.sellPrice, costPrice: latest.costPrice };
    });
    if (allowedItems.length === 0) return;

    void (async () => {
      try {
        const { code: invoiceNo } = await allocateSequenceCloud(
          'invoice',
          db.sales.map((s) => s.invoiceNo),
        );
        const subtotal = allowedItems.reduce((sum, i) => sum + i.unitPrice * i.qty, 0);
        const costTotal = allowedItems.reduce((sum, i) => sum + i.costPrice * i.qty, 0);
        const safeDiscount = Math.min(subtotal, Math.max(0, payload.discount));
        const total = Math.max(0, subtotal - safeDiscount);
        const amountReceived = Math.max(payload.amountReceived, total);
        const invoice: SaleInvoice = {
          id: generateId('INV'),
          invoiceNo,
          branch: effectiveBranch,
          createdAt: new Date().toISOString(),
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
          amountReceived,
          changeAmount: Math.max(0, amountReceived - total),
          note: payload.note,
          status: 'completed',
          soldByUserId: session.userId,
          soldByUsername: session.username,
          soldByName: session.displayName,
        };
        await completeSaleCloud(invoice, db.products, isOwner);
        setReceipt({ type: 'sale', invoice });
        showToast(
          t(lang, `ဘောင်ချာ ${invoiceNo} သိမ်းဆည်းပြီးပါပြီ။`, `Invoice ${invoiceNo} completed.`),
        );
      } catch (err) {
        handleCloudError(err);
      }
    })();
  };

  const handleVoidInvoice = (invoiceId: string) => {
    if (!isOwner) return;
    void voidSaleCloud(invoiceId, db.sales, db.products)
      .then(() =>
        showToast(
          t(lang, 'ဘောင်ချာပယ်ဖျက်ပြီး လက်ကျန်ပြန်သွင်းပြီးပါပြီ။', 'Invoice voided and restocked.'),
        ),
      )
      .catch(handleCloudError);
  };

  const handleUpdateSale = (updated: SaleInvoice) => {
    if (!isOwner) return;
    void updateSaleCloud(updated, db.sales, db.products)
      .then(() =>
        showToast(
          t(lang, `ဘောင်ချာ ${updated.invoiceNo} ပြင်ဆင်ပြီးပါပြီ။`, `Invoice ${updated.invoiceNo} updated.`),
        ),
      )
      .catch(handleCloudError);
  };

  // --- Repair handlers (Owner only) ---
  const handleAddRepair = (
    data: Omit<RepairTicket, 'id' | 'ticketNo' | 'createdAt' | 'updatedAt'>,
  ) => {
    if (!isOwner) return;
    void (async () => {
      try {
        const now = new Date().toISOString();
        const { code: ticketNo } = await allocateSequenceCloud(
          'repair',
          db.repairs.map((r) => r.ticketNo),
        );
        const ticket: RepairTicket = {
          ...data,
          id: generateId('REP'),
          ticketNo,
          createdAt: now,
          updatedAt: now,
        };
        await saveRepairCloud(ticket);
        setReceipt({ type: 'repair', ticket });
        showToast(
          t(
            lang,
            `ပြုပြင်ရေး ${ticket.ticketNo} လက်ခံပြီးပါပြီ။`,
            `Repair ticket ${ticket.ticketNo} created.`,
          ),
        );
      } catch (err) {
        handleCloudError(err);
      }
    })();
  };

  const handleUpdateRepair = (updated: RepairTicket) => {
    if (!isOwner) return;
    void saveRepairCloud({ ...updated, updatedAt: new Date().toISOString() })
      .then(() => showToast(t(lang, 'ပြုပြင်ရေးအခြေအနေ ပြင်ဆင်ပြီးပါပြီ။', 'Repair ticket updated.')))
      .catch(handleCloudError);
  };

  const handleDeleteRepair = (ticketId: string) => {
    if (!isOwner) return;
    void deleteRepairCloud(ticketId)
      .then(() => showToast(t(lang, 'ပြုပြင်ရေးမှတ်တမ်း ဖျက်ပြီးပါပြီ။', 'Repair ticket deleted.')))
      .catch(handleCloudError);
  };

  // --- Expense handlers (Owner full control across both branches; Staff add only for assigned branch) ---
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
    const now = new Date().toISOString();
    const created: ShopExpense = {
      ...data,
      branch: isOwner ? data.branch : (lockedBranch as ShopBranch),
      id: generateId('EXP'),
      recordedByUserId: session.userId,
      recordedByUsername: session.username,
      recordedByName: session.displayName,
      createdAt: now,
      updatedAt: now,
    };
    void addExpenseCloud(created)
      .then(() => showToast(t(lang, 'ကုန်ကျစရိတ် မှတ်တမ်းတင်ပြီးပါပြီ။', 'Expense entry recorded.')))
      .catch(handleCloudError);
  };

  const handleUpdateExpense = (updated: ShopExpense) => {
    if (!isOwner) return;
    void updateExpenseCloud(updated)
      .then(() => showToast(t(lang, 'ကုန်ကျစရိတ် ပြင်ဆင်ပြီးပါပြီ။', 'Expense updated.')))
      .catch(handleCloudError);
  };

  const handleDeleteExpense = (expenseId: string) => {
    if (!isOwner) return;
    void deleteExpenseCloud(expenseId)
      .then(() => showToast(t(lang, 'ကုန်ကျစရိတ် ဖျက်ပြီးပါပြီ။', 'Expense deleted.')))
      .catch(handleCloudError);
  };

  // --- Settings / Backup handlers (Owner only) ---
  const handleUpdateSettings = (settings: ShopSettings) => {
    if (!isOwner) return;
    void saveSettingsCloud(settings).catch(handleCloudError);
  };

  const handleImportDatabase = (nextDb: ShopDatabase) => {
    if (!isOwner) return;
    void importDatabaseToCloud(nextDb)
      .then(() => showToast(t(lang, 'Backup ဒေတာ Cloud သို့ ပြန်သွင်းပြီးပါပြီ။', 'Backup restored to Firebase Cloud.')))
      .catch(handleCloudError);
  };

  const handleResetDatabase = () => {
    if (!isOwner) return;
    const seed = createSeedDatabase();
    void importDatabaseToCloud({ ...seed, expenses: [], priceHistory: [] })
      .then(() => showToast(t(lang, 'နမူနာဒေတာ ပြန်ထားပြီးပါပြီ။', 'Demo data loaded to Firebase Cloud.')))
      .catch(handleCloudError);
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

  if (!authReady) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-white">
        <img
          src="/assets/winn_logo_transparent.png"
          alt="WiNn Mobile Yangon"
          className="h-24 w-24 object-contain opacity-90"
        />
        <div className="mt-5 h-5 w-5 animate-spin rounded-full border-2 border-zinc-200 border-t-orange-500" />
      </div>
    );
  }

  if (!session) {
    return (
      <EntryGate
        settings={db.settings}
        lang={lang}
        pendingEmail={pendingEmail}
        pendingReason={pendingReason}
        authBusy={!authReady}
        onGoogleSignIn={handleGoogleSignIn}
        onSignOut={handleLogout}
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
              defaultLowStock={db.settings.defaultLowStock}
              lang={lang}
              onAddProduct={handleAddProduct}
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
              members={cloudMembers}
              invites={staffInvites}
              currentUserId={session.userId}
              lang={lang}
              onUpdateSettings={handleUpdateSettings}
              onImportDatabase={handleImportDatabase}
              onResetDatabase={handleResetDatabase}
              onInviteStaff={handleInviteStaff}
              onToggleInvite={handleToggleInvite}
              onDeleteInvite={handleDeleteInvite}
              onToggleMemberActive={handleToggleMemberActive}
              onUpdateMemberName={handleUpdateMemberName}
              onDeleteMember={handleDeleteMember}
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
