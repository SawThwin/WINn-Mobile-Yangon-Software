import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Minus,
  Plus,
  ScanBarcode,
  Search,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import {
  calculatePaymentSettlement,
  formatDateOnly,
  formatMMK,
  formatSpecs,
  formatTimeYangon,
  getBranchLabel,
  getPaymentMethodLabel,
} from '../lib/format';
import { CATEGORY_LABELS, formatWarranty, t } from '../lib/i18n';
import type {
  CartItem,
  Customer,
  Language,
  PaymentEntry,
  PaymentMethod,
  Product,
  ProductCategory,
  ShopBranch,
  ShopSettings,
  WarrantyMonths,
} from '../types/shop';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import { ProductImage } from './ProductImage';

interface PosViewProps {
  products: Product[];
  customers: Customer[];
  settings: ShopSettings;
  lockedBranch?: ShopBranch;
  currentUserLabel?: string;
  lang: Language;
  nextInvoiceNo: string;
  onCompleteSale: (payload: {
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
    balanceDue?: number;
    dueDate?: string;
    note: string;
  }) => void;
}

type CategoryTab = 'all' | 'phones' | 'accessory';

function matchesCategoryTab(category: ProductCategory, tab: CategoryTab): boolean {
  if (tab === 'all') return true;
  if (tab === 'phones') return category === 'phone' || category === 'tablet';
  return category === 'accessory';
}

const PAYMENT_METHODS: PaymentMethod[] = [
  'kbzpay',
  'mmqr',
  'wavepay',
  'ayapay',
  'cbpay',
  'cash',
];
const NEXT_PAYMENT_PREFERENCE: PaymentMethod[] = [
  'cash',
  'mmqr',
  'wavepay',
  'ayapay',
  'cbpay',
  'kbzpay',
];
const WARRANTY_OPTIONS: WarrantyMonths[] = [12, 6, 3, 0];

interface PaymentRow {
  id: string;
  method: PaymentMethod;
  amount: string;
}

function parseMoneyInput(value: string): number {
  const cleaned = value.replace(/,/g, '').trim();
  if (!cleaned) return 0;
  const num = Number(cleaned);
  return Number.isFinite(num) ? Math.max(0, Math.round(num)) : 0;
}

export function PosView({
  products,
  customers,
  settings,
  lockedBranch,
  currentUserLabel,
  lang,
  nextInvoiceNo,
  onCompleteSale,
}: PosViewProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryTab>('all');
  const [brandFilter, setBrandFilter] = useState('ALL');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [branch, setBranch] = useState<ShopBranch>(
    lockedBranch ?? settings.defaultBranch ?? 'branch1',
  );
  const [nowIso, setNowIso] = useState(() => new Date().toISOString());
  const [discountInput, setDiscountInput] = useState('0');
  const [paymentRows, setPaymentRows] = useState<PaymentRow[]>([
    { id: 'pay-1', method: 'kbzpay', amount: '' },
  ]);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [allowCredit, setAllowCredit] = useState(false);
  const [dueDate, setDueDate] = useState('');
  const [note, setNote] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scanFeedback, setScanFeedback] = useState<{
    type: 'success' | 'error';
    code: string;
    message: string;
    product?: Product;
  } | null>(null);
  const scanTimerRef = useRef<number | null>(null);

  const showScanFeedback = useCallback(
    (feedback: {
      type: 'success' | 'error';
      code: string;
      message: string;
      product?: Product;
    }) => {
      setScanFeedback(feedback);
      if (scanTimerRef.current !== null) {
        window.clearTimeout(scanTimerRef.current);
      }
      scanTimerRef.current = window.setTimeout(() => {
        setScanFeedback(null);
      }, 4200);
    },
    [],
  );

  useEffect(() => {
    if (lockedBranch) {
      setBranch(lockedBranch);
    }
  }, [lockedBranch]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowIso(new Date().toISOString());
    }, 1000);
    return () => {
      window.clearInterval(id);
      if (scanTimerRef.current !== null) {
        window.clearTimeout(scanTimerRef.current);
      }
    };
  }, []);

  // Keep open cart items synced with latest Owner-updated prices across all branches
  useEffect(() => {
    if (cart.length === 0) return;
    const byId = new Map(products.map((p) => [p.id, p]));
    let priceUpdatedCount = 0;
    let changed = false;
    const nextCart = cart.map((item) => {
      const latest = byId.get(item.productId);
      if (!latest) return item;
      const priceChanged =
        latest.sellPrice !== item.unitPrice || latest.costPrice !== item.costPrice;
      const metaChanged =
        latest.name !== item.name ||
        latest.sku !== item.sku ||
        latest.brand !== item.brand ||
        (latest.ram ?? '') !== (item.ram ?? '') ||
        latest.storage !== item.storage ||
        latest.color !== item.color;
      if (!priceChanged && !metaChanged) return item;
      changed = true;
      if (priceChanged) priceUpdatedCount += 1;
      return {
        ...item,
        name: latest.name,
        sku: latest.sku,
        brand: latest.brand,
        ram: latest.ram ?? '',
        storage: latest.storage,
        color: latest.color,
        unitPrice: latest.sellPrice,
        costPrice: latest.costPrice,
      };
    });
    if (changed) {
      setCart(nextCart);
      if (priceUpdatedCount > 0) {
        setErrorMsg(
          t(
            lang,
            `Owner မှ ဈေးနှုန်းပြင်ဆင်ထားသဖြင့် ဘောင်ချာထဲရှိ ပစ္စည်း ${priceUpdatedCount} မျိုး၏ ဈေးကို အလိုလျှောက် update လုပ်ပြီးပါပြီ။`,
            `Updated prices for ${priceUpdatedCount} cart item(s) to match latest Owner pricing.`,
          ),
        );
      }
    }
  }, [products, cart, lang]);

  const categoryCounts = useMemo(() => {
    let phones = 0;
    let accessory = 0;
    for (const p of products) {
      if (p.category === 'accessory') accessory += 1;
      else phones += 1;
    }
    return { all: products.length, phones, accessory };
  }, [products]);

  const categoryProducts = useMemo(
    () => products.filter((p) => matchesCategoryTab(p.category, categoryFilter)),
    [products, categoryFilter],
  );

  const brandFilters = useMemo(() => {
    const unique = Array.from(new Set(categoryProducts.map((p) => p.brand)));
    return ['ALL', ...unique];
  }, [categoryProducts]);

  const exactSkuMatch = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return null;
    return (
      products.find((p) => p.sku.trim().toLowerCase() === q) ??
      products.find(
        (p) =>
          (p.imei && p.imei.trim().toLowerCase() === q) ||
          (p.imei2 && p.imei2.trim().toLowerCase() === q),
      ) ??
      null
    );
  }, [products, search]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return categoryProducts.filter((p) => {
      if (brandFilter !== 'ALL' && p.brand !== brandFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.ram ?? '').toLowerCase().includes(q) ||
        p.storage.toLowerCase().includes(q) ||
        p.color.toLowerCase().includes(q) ||
        (p.imei ?? '').toLowerCase().includes(q) ||
        (p.imei2 ?? '').toLowerCase().includes(q)
      );
    });
  }, [categoryProducts, search, brandFilter]);

  const subtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.unitPrice * item.qty, 0),
    [cart],
  );
  const discount = Math.max(
    0,
    Math.min(subtotal, Number.parseInt(discountInput || '0', 10) || 0),
  );
  const total = Math.max(0, subtotal - discount);
  const isSingleBlankPayment =
    paymentRows.length === 1 && paymentRows[0].amount.trim() === '';
  const hasExplicitAmounts = paymentRows.some((r) => r.amount.trim() !== '');

  const settlement = useMemo(() => {
    if (isSingleBlankPayment) {
      return {
        totalPaid: total,
        remaining: 0,
        change: 0,
        netPayments:
          total > 0
            ? [{ method: paymentRows[0].method, amount: total }]
            : ([] as PaymentEntry[]),
      };
    }
    const entries: PaymentEntry[] = paymentRows.map((row) => ({
      method: row.method,
      amount: parseMoneyInput(row.amount),
    }));
    return calculatePaymentSettlement(entries, total);
  }, [isSingleBlankPayment, paymentRows, total]);

  const handleAddPaymentRow = () => {
    setErrorMsg('');
    if (paymentRows.length >= PAYMENT_METHODS.length) return;
    const used = new Set(paymentRows.map((r) => r.method));
    const nextMethod =
      NEXT_PAYMENT_PREFERENCE.find((m) => !used.has(m)) ?? 'cash';
    const shouldPrefill =
      hasExplicitAmounts && settlement.remaining > 0;
    setPaymentRows((prev) => [
      ...prev,
      {
        id: `pay-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        method: nextMethod,
        amount: shouldPrefill ? String(settlement.remaining) : '',
      },
    ]);
  };

  const handleUpdatePaymentRow = (
    id: string,
    patch: Partial<Pick<PaymentRow, 'method' | 'amount'>>,
  ) => {
    setErrorMsg('');
    setPaymentRows((prev) =>
      prev.map((row) => (row.id === id ? { ...row, ...patch } : row)),
    );
  };

  const handleFillRemaining = (id: string) => {
    setErrorMsg('');
    setPaymentRows((prev) => {
      const otherTotal = prev
        .filter((row) => row.id !== id)
        .reduce((sum, row) => sum + parseMoneyInput(row.amount), 0);
      const needed = Math.max(0, total - otherTotal);
      return prev.map((row) =>
        row.id === id ? { ...row, amount: String(needed) } : row,
      );
    });
  };

  const handleRemovePaymentRow = (id: string) => {
    setErrorMsg('');
    setPaymentRows((prev) => (prev.length <= 1 ? prev : prev.filter((r) => r.id !== id)));
  };

  const getProductQtyInCart = (productId: string) =>
    cart.find((c) => c.productId === productId)?.qty ?? 0;

  const addToCart = useCallback(
    (product: Product) => {
      setErrorMsg('');
      if (product.stock <= 0) {
        setErrorMsg(t(lang, 'လက်ကျန်ကုန်နေပါသည်။', 'This item is out of stock.'));
        return;
      }
      setCart((prev) => {
        const existing = prev.find((c) => c.productId === product.id);
        if (existing) {
          if (existing.qty >= product.stock) {
            setErrorMsg(
              t(
                lang,
                `လက်ကျန် ${product.stock} ခုသာ ရှိပါသည်။`,
                `Only ${product.stock} left in stock.`,
              ),
            );
            return prev;
          }
          return prev.map((c) =>
            c.productId === product.id
              ? {
                  ...c,
                  qty: c.qty + 1,
                  unitPrice: product.sellPrice,
                  costPrice: product.costPrice,
                }
              : c,
          );
        }
        return [
          ...prev,
          {
            productId: product.id,
            sku: product.sku,
            brand: product.brand,
            name: product.name,
            category: product.category,
            ram: product.ram ?? '',
            storage: product.storage,
            color: product.color,
            unitPrice: product.sellPrice,
            costPrice: product.costPrice,
            qty: 1,
            imei: product.imei?.trim() ?? '',
            imei2: product.imei2?.trim() ?? '',
            warrantyMonths: product.defaultWarrantyMonths,
          },
        ];
      });
    },
    [lang],
  );

  const playScanBeep = useCallback(() => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 1150;
      gain.gain.value = 0.06;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.09);
      window.setTimeout(() => {
        void ctx.close().catch(() => {});
      }, 180);
    } catch {
      // Ignore audio errors if blocked
    }
  }, []);

  const handleBarcodeScan = useCallback(
    (rawCode: string) => {
      const clean = rawCode.trim();
      if (!clean) return;
      const q = clean.toLowerCase();
      const compact = q.replace(/[^a-z0-9]/g, '');

      const matched =
        products.find((p) => p.sku.trim().toLowerCase() === q) ??
        products.find(
          (p) =>
            (p.imei && p.imei.trim().toLowerCase() === q) ||
            (p.imei2 && p.imei2.trim().toLowerCase() === q),
        ) ??
        (compact
          ? products.find(
              (p) => p.sku.trim().toLowerCase().replace(/[^a-z0-9]/g, '') === compact,
            )
          : undefined) ??
        (() => {
          const partial = products.filter(
            (p) =>
              p.sku.toLowerCase().includes(q) ||
              (p.imei && p.imei.toLowerCase().includes(q)) ||
              (p.imei2 && p.imei2.toLowerCase().includes(q)),
          );
          return partial.length === 1 ? partial[0] : null;
        })();

      if (!matched) {
        showScanFeedback({
          type: 'error',
          code: clean,
          message: t(
            lang,
            `Barcode / SKU "${clean}" နှင့် ကိုက်ညီသော ကုန်ပစ္စည်း မတွေ့ပါ။`,
            `No product matched barcode / SKU "${clean}".`,
          ),
        });
        return;
      }

      if (matched.stock <= 0) {
        setSearch(matched.sku);
        showScanFeedback({
          type: 'error',
          code: clean,
          product: matched,
          message: t(
            lang,
            `${matched.brand} ${matched.name} (${matched.sku}) လက်ကျန်ကုန်နေပါသည်။`,
            `${matched.brand} ${matched.name} (${matched.sku}) is out of stock.`,
          ),
        });
        return;
      }

      playScanBeep();
      addToCart(matched);
      setSearch('');
      showScanFeedback({
        type: 'success',
        code: clean,
        product: matched,
        message: t(
          lang,
          `Scan အောင်မြင်သည် — ${matched.brand} ${matched.name} ကို ဘောင်ချာထဲ ထည့်ပြီးပါပြီ။`,
          `Matched & added ${matched.brand} ${matched.name} to order.`,
        ),
      });
    },
    [products, lang, addToCart, playScanBeep, showScanFeedback],
  );

  // Support USB / Bluetooth handheld HID barcode scanners anywhere on POS screen
  useEffect(() => {
    if (scannerOpen) return;
    let buffer = '';
    let lastKeyTime = 0;

    const onKeyDown = (e: KeyboardEvent) => {
      const active = document.activeElement;
      const isFormField =
        active instanceof HTMLInputElement ||
        active instanceof HTMLTextAreaElement ||
        active instanceof HTMLSelectElement ||
        (active instanceof HTMLElement && active.isContentEditable);
      if (isFormField) return;
      if (e.ctrlKey || e.altKey || e.metaKey) return;

      const now = Date.now();
      if (now - lastKeyTime > 85) {
        buffer = '';
      }
      lastKeyTime = now;

      if (e.key === 'Enter') {
        if (buffer.trim().length >= 3) {
          e.preventDefault();
          const scanned = buffer.trim();
          buffer = '';
          handleBarcodeScan(scanned);
        } else {
          buffer = '';
        }
        return;
      }

      if (e.key.length === 1) {
        buffer += e.key;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [scannerOpen, handleBarcodeScan]);

  const updateCartQty = (productId: string, delta: number) => {
    setErrorMsg('');
    const prod = products.find((p) => p.id === productId);
    const maxStock = prod?.stock ?? 999;
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.productId !== productId) return item;
          const nextQty = item.qty + delta;
          if (nextQty > maxStock) {
            setErrorMsg(
              t(
                lang,
                `လက်ကျန် ${maxStock} ခုသာ ရှိပါသည်။`,
                `Only ${maxStock} left in stock.`,
              ),
            );
            return item;
          }
          return { ...item, qty: nextQty };
        })
        .filter((item) => item.qty > 0),
    );
  };

  const updateCartItem = (
    productId: string,
    patch: Partial<Pick<CartItem, 'imei' | 'imei2' | 'warrantyMonths'>>,
  ) => {
    setCart((prev) =>
      prev.map((item) =>
        item.productId === productId ? { ...item, ...patch } : item,
      ),
    );
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.productId !== productId));
  };

  const handleCustomerNameChange = (value: string) => {
    setCustomerName(value);
    const matched = customers.find(
      (c) => c.name.toLowerCase() === value.trim().toLowerCase(),
    );
    if (matched && !customerPhone.trim()) {
      setCustomerPhone(matched.phone);
    }
  };

  const handleCheckout = () => {
    setErrorMsg('');
    if (cart.length === 0) {
      setErrorMsg(
        t(lang, 'ရောင်းချမည့်ပစ္စည်းကို အရင်ရွေးပါ။', 'Add at least one item to checkout.'),
      );
      return;
    }
    const cleanName = customerName.trim();
    const cleanPhone = customerPhone.trim();
    const isCreditSale = allowCredit && settlement.remaining > 0;
    const paidNow = allowCredit && !hasExplicitAmounts ? 0 : settlement.totalPaid;
    const effectiveBalanceDue = allowCredit ? Math.max(0, total - paidNow) : 0;

    if (!allowCredit && settlement.remaining > 0) {
      setErrorMsg(
        t(
          lang,
          `ပေးချေငွေ မလုံလောက်ပါ (${formatMMK(settlement.remaining)} ကျန်နေသေးသည်)။`,
          `Payment is short by ${formatMMK(settlement.remaining)}.`,
        ),
      );
      return;
    }
    if (allowCredit && effectiveBalanceDue > 0 && (!cleanName || !cleanPhone)) {
      setErrorMsg(
        t(
          lang,
          'စရန်/အကြွေး အရောင်းအတွက် ဖောက်သည်အမည်နှင့် ဖုန်းနံပါတ် မဖြစ်မနေ ဖြည့်ပါ။',
          'Customer name and phone are required for deposit/credit sales.',
        ),
      );
      return;
    }
    const matchedCustomer = customers.find(
      (c) =>
        (cleanPhone && c.phone.replace(/\s+/g, '') === cleanPhone.replace(/\s+/g, '')) ||
        (cleanName && c.name.toLowerCase() === cleanName.toLowerCase()),
    );
    const activeNetPayments = allowCredit && !hasExplicitAmounts ? [] : settlement.netPayments;
    const primaryMethod =
      activeNetPayments[0]?.method ?? paymentRows[0]?.method ?? 'kbzpay';
    const cashAmount = activeNetPayments
      .filter((p) => p.method === 'cash')
      .reduce((sum, p) => sum + p.amount, 0);
    const payAmount = activeNetPayments
      .filter((p) => p.method !== 'cash')
      .reduce((sum, p) => sum + p.amount, 0);

    onCompleteSale({
      items: cart,
      branch: lockedBranch ?? branch,
      customerId: matchedCustomer ? matchedCustomer.id : null,
      customerName: cleanName || matchedCustomer?.name || 'Walk-in Customer',
      customerPhone: cleanPhone || matchedCustomer?.phone || '',
      discount,
      paymentMethod: primaryMethod,
      payments: activeNetPayments,
      cashAmount,
      payAmount,
      amountReceived: paidNow,
      changeAmount: effectiveBalanceDue > 0 ? 0 : settlement.change,
      balanceDue: effectiveBalanceDue > 0 ? effectiveBalanceDue : undefined,
      dueDate: isCreditSale || effectiveBalanceDue > 0 ? dueDate.trim() || undefined : undefined,
      note: note.trim(),
    });
    setCart([]);
    setDiscountInput('0');
    setPaymentRows([{ id: 'pay-1', method: 'kbzpay', amount: '' }]);
    setAllowCredit(false);
    setDueDate('');
    setNote('');
    setCustomerName('');
    setCustomerPhone('');
  };

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* Left: Product catalog */}
      <div className="space-y-4 xl:col-span-7 2xl:col-span-8">
        <div className="glass-card flex flex-col gap-3 rounded-2xl p-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (exactSkuMatch) {
                      handleBarcodeScan(search);
                    } else if (filteredProducts.length === 1) {
                      addToCart(filteredProducts[0]);
                      setSearch('');
                    } else if (search.trim()) {
                      handleBarcodeScan(search);
                    }
                  }
                }}
                placeholder={t(
                  lang,
                  'SKU Barcode Scan / ရိုက်ပါ၊ IMEI သို့ မော်ဒယ် ရှာမည်...',
                  'Scan/type SKU barcode, IMEI, model, or brand...',
                )}
                className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white/75 pr-4 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#F97316] focus:bg-white focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="btn-orange inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold whitespace-nowrap"
            >
              <ScanBarcode className="h-4 w-4" aria-hidden="true" />
              {t(lang, 'Barcode Scan', 'Scan Barcode')}
            </button>
          </div>

          {scanFeedback && (
            <div
              role="status"
              className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs ${
                scanFeedback.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50/90 text-emerald-900'
                  : 'border-red-200 bg-red-50/90 text-red-800'
              }`}
            >
              {scanFeedback.type === 'success' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
              ) : (
                <ScanBarcode className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
              )}
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="font-semibold">{scanFeedback.message}</p>
                {scanFeedback.product && (
                  <p className="font-mono text-[11px] opacity-85 tabular-nums">
                    {[
                      `SKU: ${scanFeedback.product.sku}`,
                      formatSpecs(scanFeedback.product.storage, scanFeedback.product.ram),
                      scanFeedback.product.imei?.trim()
                        ? `IMEI 1: ${scanFeedback.product.imei.trim()}`
                        : '',
                      scanFeedback.product.imei2?.trim()
                        ? `IMEI 2: ${scanFeedback.product.imei2.trim()}`
                        : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}
              </div>
            </div>
          )}

          {exactSkuMatch && (
            <div className="rounded-xl border border-orange-300/80 bg-orange-50/75 p-3.5 text-xs">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] font-bold text-orange-700 tabular-nums">
                      {exactSkuMatch.sku}
                    </span>
                    <span className="text-[11px] text-zinc-500">
                      · {CATEGORY_LABELS[lang][exactSkuMatch.category]}
                    </span>
                    <span className="text-sm font-bold text-zinc-900">
                      {exactSkuMatch.brand} {exactSkuMatch.name}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-zinc-700">
                    <span>
                      {t(lang, 'RAM / ROM', 'RAM / ROM')}:{' '}
                      <span className="font-mono font-semibold text-zinc-900">
                        {formatSpecs(exactSkuMatch.storage, exactSkuMatch.ram) || '—'}
                      </span>
                    </span>
                    {exactSkuMatch.color && (
                      <span>
                        {t(lang, 'အရောင်', 'Color')}:{' '}
                        <span className="font-medium text-zinc-900">{exactSkuMatch.color}</span>
                      </span>
                    )}
                    <span className="font-mono font-semibold text-zinc-900 tabular-nums">
                      {formatMMK(exactSkuMatch.sellPrice)}
                    </span>
                    <span
                      className={`font-mono tabular-nums ${
                        exactSkuMatch.stock <= 0
                          ? 'font-semibold text-red-700'
                          : 'text-emerald-700'
                      }`}
                    >
                      {exactSkuMatch.stock <= 0
                        ? t(lang, 'ကုန်ပြီ', 'Out of stock')
                        : `${exactSkuMatch.stock} ${t(lang, 'ခုရှိ', 'in stock')}`}
                    </span>
                  </div>
                  {exactSkuMatch.category !== 'accessory' && (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-0.5 pt-0.5 font-mono text-[11px] text-zinc-800 tabular-nums">
                      <span>
                        <span className="text-zinc-500">IMEI 1: </span>
                        <span className="font-semibold">
                          {exactSkuMatch.imei?.trim() || '—'}
                        </span>
                      </span>
                      <span>
                        <span className="text-zinc-500">IMEI 2: </span>
                        <span className="font-semibold">
                          {exactSkuMatch.imei2?.trim() || '—'}
                        </span>
                      </span>
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  disabled={exactSkuMatch.stock <= 0}
                  onClick={() => {
                    addToCart(exactSkuMatch);
                    setSearch('');
                  }}
                  className="btn-orange inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-semibold disabled:opacity-50 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  {t(lang, 'ဘောင်ချာထဲထည့်မည်', 'Add to Order')}
                </button>
              </div>
            </div>
          )}

          <div className="flex items-center gap-1 border-b border-slate-100" role="tablist" aria-label={t(lang, 'ကုန်ပစ္စည်း အမျိုးအစား', 'Product categories')}>
            {(
              [
                ['all', t(lang, 'အားလုံး', 'All'), categoryCounts.all],
                ['phones', t(lang, 'ဖုန်း', 'Phones'), categoryCounts.phones],
                ['accessory', 'Accessories', categoryCounts.accessory],
              ] as const
            ).map(([key, label, count]) => {
              const active = categoryFilter === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setCategoryFilter(key);
                    setBrandFilter('ALL');
                  }}
                  className={`relative inline-flex min-h-[38px] items-center gap-1.5 px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-[#F97316]'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <span>{label}</span>
                  <span className={`font-mono text-[11px] tabular-nums ${active ? 'text-[#F97316]' : 'text-slate-400'}`}>
                    {count}
                  </span>
                  {active && (
                    <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-t bg-[#F97316]" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {brandFilters.map((brand) => {
              const active = brandFilter === brand;
              return (
                <button
                  key={brand}
                  type="button"
                  onClick={() => setBrandFilter(brand)}
                  className={`min-h-[34px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#0F172A] text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                  }`}
                >
                  {brand === 'ALL' ? t(lang, 'အားလုံး', 'All') : brand}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredProducts.map((product) => {
            const inCart = getProductQtyInCart(product.id);
            const outOfStock = product.stock <= 0;
            return (
              <button
                key={product.id}
                type="button"
                disabled={outOfStock}
                onClick={() => addToCart(product)}
                className={`group flex flex-col overflow-hidden rounded-xl border bg-white text-left transition-all duration-150 ${
                  outOfStock
                    ? 'cursor-not-allowed border-slate-200 opacity-55'
                    : inCart > 0
                      ? 'border-[#F97316] ring-1 ring-[#F97316]/20'
                      : 'border-slate-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-sm'
                }`}
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#F1F3F6]">
                  <ProductImage
                    imageKey={product.imageKey}
                    category={product.category}
                    alt={`${product.brand} ${product.name}`}
                    className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="flex flex-1 flex-col p-3.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span>{product.brand}</span>
                    <span
                      className={`font-mono tabular-nums ${
                        outOfStock
                          ? 'text-red-700'
                          : product.stock <= product.lowStockThreshold
                            ? 'text-amber-700'
                            : 'text-slate-500'
                      }`}
                    >
                      {outOfStock
                        ? t(lang, 'ကုန်ပြီ', 'Out')
                        : `${product.stock} ${t(lang, 'ခုရှိ', 'in stock')}`}
                    </span>
                  </div>
                  <h3 className="mt-1 truncate text-sm font-semibold text-slate-900">
                    {product.name}
                  </h3>
                  <p className="mt-0.5 truncate text-xs text-slate-500">
                    {[
                      product.sku,
                      formatSpecs(product.storage, product.ram),
                      product.color,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  {product.category !== 'accessory' &&
                    (product.imei?.trim() || product.imei2?.trim()) && (
                      <div className="mt-1 space-y-0.5 font-mono text-[10.5px] leading-tight text-slate-600 tabular-nums">
                        {product.imei?.trim() && (
                          <p className="truncate">IMEI 1: {product.imei.trim()}</p>
                        )}
                        {product.imei2?.trim() && (
                          <p className="truncate">IMEI 2: {product.imei2.trim()}</p>
                        )}
                      </div>
                    )}
                  <div className="mt-auto flex items-center justify-between gap-2 pt-3">
                    <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                      {formatMMK(product.sellPrice)}
                    </span>
                    {inCart > 0 && (
                      <span className="font-mono text-xs font-semibold text-[#F97316] tabular-nums">
                        ×{inCart} {t(lang, 'ထည့်ပြီး', 'added')}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
          {filteredProducts.length === 0 && (
            <div className="col-span-full rounded-xl border border-slate-200 bg-white px-6 py-14 text-center text-sm text-slate-500">
              {t(lang, 'ရှာဖွေသော ပစ္စည်းမတွေ့ပါ။', 'No matching products found.')}
            </div>
          )}
        </div>
      </div>

      {/* Right: Checkout panel */}
      <div className="xl:col-span-5 2xl:col-span-4">
        <div className="glass-card sticky top-20 flex flex-col overflow-hidden rounded-2xl">
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <ShoppingBag className="h-4 w-4 shrink-0 text-slate-600" aria-hidden="true" />
                <h2 className="truncate text-sm font-semibold text-slate-900">
                  {t(lang, 'ဘောင်ချာစာရင်း', 'Current Order')}
                </h2>
              </div>
              <p className="mt-0.5 pl-6 font-mono text-[11px] font-medium text-slate-500 tabular-nums">
                {nextInvoiceNo}
              </p>
            </div>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={() => setCart([])}
                className="text-xs font-medium text-red-700 hover:underline whitespace-nowrap shrink-0"
              >
                {t(lang, 'ရှင်းမည်', 'Clear')}
              </button>
            )}
          </div>

          <div className="max-h-[340px] divide-y divide-slate-100 overflow-y-auto">
            {cart.length === 0 ? (
              <div className="px-5 py-12 text-center text-xs text-slate-500">
                {t(
                  lang,
                  'ဘယ်ဘက်မှ ဖုန်း သို့မဟုတ် ပစ္စည်းများကို နှိပ်၍ ထည့်ပါ',
                  'Select phones or accessories from the catalog to start a sale',
                )}
              </div>
            ) : (
              cart.map((item) => (
                <div key={item.productId} className="space-y-2.5 px-5 py-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {item.name}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {formatSpecs(item.storage, item.ram)} · {item.color} ·{' '}
                        <span className="font-mono tabular-nums">
                          {formatMMK(item.unitPrice)}
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeFromCart(item.productId)}
                      aria-label={t(lang, 'ဖယ်ရှားမည်', 'Remove item')}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex items-center rounded-lg border border-slate-200">
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.productId, -1)}
                        aria-label="Decrease quantity"
                        className="flex h-8 w-8 items-center justify-center text-slate-600 hover:bg-slate-50"
                      >
                        <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <span className="w-8 text-center font-mono text-xs font-semibold tabular-nums">
                        {item.qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.productId, 1)}
                        aria-label="Increase quantity"
                        className="flex h-8 w-8 items-center justify-center text-slate-600 hover:bg-slate-50"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                    <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      {formatMMK(item.unitPrice * item.qty)}
                    </span>
                  </div>

                  <div className="space-y-2">
                    {item.category !== 'accessory' && (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <input
                          type="text"
                          value={item.imei}
                          onChange={(e) =>
                            updateCartItem(item.productId, { imei: e.target.value })
                          }
                          placeholder={t(lang, 'IMEI 1 (ထည့်နိုင်)', 'IMEI 1 (optional)')}
                          className="min-h-[34px] rounded-md border border-slate-200 bg-slate-50/70 px-2.5 font-mono text-[11px] text-slate-800 placeholder:text-slate-400 focus:border-[#F97316] focus:bg-white focus:outline-none tabular-nums"
                        />
                        <input
                          type="text"
                          value={item.imei2 ?? ''}
                          onChange={(e) =>
                            updateCartItem(item.productId, { imei2: e.target.value })
                          }
                          placeholder={t(lang, 'IMEI 2 (ထည့်နိုင်)', 'IMEI 2 (optional)')}
                          className="min-h-[34px] rounded-md border border-slate-200 bg-slate-50/70 px-2.5 font-mono text-[11px] text-slate-800 placeholder:text-slate-400 focus:border-[#F97316] focus:bg-white focus:outline-none tabular-nums"
                        />
                      </div>
                    )}
                    <select
                      value={item.warrantyMonths}
                      onChange={(e) =>
                        updateCartItem(item.productId, {
                          warrantyMonths: Number(e.target.value) as WarrantyMonths,
                        })
                      }
                      aria-label={t(lang, 'အာမခံကာလ', 'Warranty period')}
                      className="min-h-[34px] w-full rounded-md border border-slate-200 bg-slate-50/70 px-2.5 text-[11px] text-slate-800 focus:border-[#F97316] focus:bg-white focus:outline-none"
                    >
                      {WARRANTY_OPTIONS.map((m) => (
                        <option key={m} value={m}>
                          {formatWarranty(m, lang)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="space-y-4 border-t border-slate-200 bg-slate-50/50 p-5">
            {/* Branch selector + live Yangon date/time */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-700">
                  {t(lang, 'ဝယ်ယူရာဆိုင်', 'Store / Branch')}
                </span>
                <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                  {formatDateOnly(nowIso)} · {formatTimeYangon(nowIso, true)}
                </span>
              </div>
              {lockedBranch ? (
                <div className="flex items-center justify-between rounded-lg border border-orange-200 bg-orange-50/75 px-3 py-2 text-xs">
                  <span className="font-semibold text-orange-800">
                    {getBranchLabel(lockedBranch, lang)}
                  </span>
                  {currentUserLabel && (
                    <span className="truncate pl-2 text-[11px] font-medium text-orange-700">
                      {currentUserLabel}
                    </span>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-1.5">
                  {(['branch1', 'branch2'] as ShopBranch[]).map((b) => {
                    const active = branch === b;
                    return (
                      <button
                        key={b}
                        type="button"
                        onClick={() => setBranch(b)}
                        className={`min-h-[36px] rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          active
                            ? 'border-[#F97316] bg-[#FFF7ED] text-[#F97316]'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {getBranchLabel(b, lang)}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Customer name & phone */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-slate-700">
                  {t(lang, 'ဖောက်သည်အမည်', 'Customer Name')}
                </span>
                <input
                  type="text"
                  list="winn-customer-names"
                  value={customerName}
                  onChange={(e) => handleCustomerNameChange(e.target.value)}
                  placeholder={t(lang, 'Walk-in ဖောက်သည်', 'Walk-in Customer')}
                  className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#F97316] focus:outline-none"
                />
                <datalist id="winn-customer-names">
                  {customers.map((c) => (
                    <option key={c.id} value={c.name} />
                  ))}
                </datalist>
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-slate-700">
                  {t(lang, 'ဖုန်းနံပါတ်', 'Phone Number')}
                </span>
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="09-..."
                  className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#F97316] focus:outline-none tabular-nums"
                />
              </label>
            </div>

            {/* Payment methods (supports 2-3+ combined methods) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-700">
                  {t(lang, 'ငွေပေးချေမှု', 'Payment Methods')}
                </span>
                {paymentRows.length < PAYMENT_METHODS.length && (
                  <button
                    type="button"
                    onClick={handleAddPaymentRow}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#F97316] hover:underline whitespace-nowrap shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    {t(lang, 'ထပ်ထည့်မည်', 'Add method')}
                  </button>
                )}
              </div>

              <div className="space-y-2">
                {paymentRows.map((row, idx) => (
                  <div key={row.id} className="flex items-center gap-1.5">
                    <select
                      value={row.method}
                      onChange={(e) =>
                        handleUpdatePaymentRow(row.id, {
                          method: e.target.value as PaymentMethod,
                        })
                      }
                      aria-label={t(
                        lang,
                        `ငွေပေးချေမှု အမျိုးအစား ${idx + 1}`,
                        `Payment method ${idx + 1}`,
                      )}
                      className="min-h-[36px] w-[112px] shrink-0 rounded-md border border-slate-200 bg-white px-2 text-xs font-medium text-slate-800 focus:border-[#F97316] focus:outline-none"
                    >
                      {PAYMENT_METHODS.map((method) => (
                        <option key={method} value={method}>
                          {getPaymentMethodLabel(method, lang)}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={row.amount}
                      onChange={(e) =>
                        handleUpdatePaymentRow(row.id, { amount: e.target.value })
                      }
                      placeholder={
                        paymentRows.length === 1 ? String(total) : '0'
                      }
                      aria-label={t(
                        lang,
                        `ပေးချေငွေ ${idx + 1} (Ks)`,
                        `Payment amount ${idx + 1} (Ks)`,
                      )}
                      className="min-h-[36px] min-w-0 flex-1 rounded-md border border-slate-200 bg-white px-2.5 text-right font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#F97316] focus:outline-none tabular-nums"
                    />
                    {(paymentRows.length > 1 || hasExplicitAmounts) &&
                      settlement.remaining > 0 &&
                      total > 0 && (
                        <button
                          type="button"
                          onClick={() => handleFillRemaining(row.id)}
                          className="min-h-[36px] shrink-0 rounded-md border border-slate-200 bg-white px-2 text-[11px] font-medium text-[#F97316] transition-colors hover:bg-[#FFF7ED] whitespace-nowrap"
                          title={t(lang, 'ကျန်ငွေအပြည့်ဖြည့်မည်', 'Fill remaining balance')}
                        >
                          {t(lang, 'ကျန်ငွေ', 'Fill')}
                        </button>
                      )}
                    {paymentRows.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemovePaymentRow(row.id)}
                        aria-label={t(lang, 'ဖယ်ရှားမည်', 'Remove payment method')}
                        className="flex h-9 w-8 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              {paymentRows.length === 1 && !hasExplicitAmounts && (
                <p className="text-[11px] text-slate-500">
                  {allowCredit
                    ? t(
                        lang,
                        'စရန်ငွေရှိပါက ပမာဏရိုက်ထည့်ပါ (အကြွေးအပြည့်ဆို 0 သို့ ကွက်လပ်ထားနိုင်သည်)။',
                        'Enter deposit amount now, or leave blank / 0 for full credit.',
                      )
                    : t(
                        lang,
                        'အပြည့်ပေးမည်ဆိုပါက ကွက်လပ်ထားနိုင်ပါသည်။ ၂ မျိုး / ၃ မျိုး ခွဲပေးရန် "+ ထပ်ထည့်မည်" ကို နှိပ်ပါ။',
                        'Leave blank for exact total, or click "+ Add method" to split across 2–3+ payments.',
                      )}
                </p>
              )}

              {/* Optional Deposit / Credit Toggle */}
              <div className="rounded-lg border border-amber-200/75 bg-amber-50/55 px-3 py-2 space-y-2">
                <label className="flex cursor-pointer items-center justify-between gap-2 text-xs font-medium text-amber-900">
                  <span>{t(lang, 'စရန် / အကြွေး အရောင်း (Deposit / Credit)', 'Allow Deposit / Credit')}</span>
                  <input
                    type="checkbox"
                    checked={allowCredit}
                    onChange={(e) => setAllowCredit(e.target.checked)}
                    className="h-4 w-4 accent-orange-500"
                  />
                </label>
                {allowCredit && (
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-amber-800">{t(lang, 'ပြန်ဆပ်ရက် (ထည့်နိုင်)', 'Due Date (optional)')}</span>
                    <input
                      type="date"
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                      className="min-h-[30px] rounded-md border border-amber-200 bg-white px-2 text-[11px] text-slate-800 focus:border-[#F97316] focus:outline-none"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Totals & exact settlement */}
            <div className="space-y-2 border-t border-slate-200 pt-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-600">{t(lang, 'စုစုပေါင်း', 'Subtotal')}</span>
                <span className="font-mono font-medium text-slate-900 tabular-nums">
                  {formatMMK(subtotal)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <label className="text-slate-600">
                  {t(lang, 'လျှော့ဈေး (Ks)', 'Discount (Ks)')}
                </label>
                <input
                  type="number"
                  min={0}
                  value={discountInput}
                  onChange={(e) => setDiscountInput(e.target.value)}
                  className="min-h-[34px] w-32 rounded-md border border-slate-200 bg-white px-2.5 text-right font-mono text-xs text-slate-900 focus:border-[#F97316] focus:outline-none tabular-nums"
                />
              </div>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t(lang, 'ဘောင်ချာမှတ်ချက် (ထည့်နိုင်)', 'Invoice note (optional)')}
                className="min-h-[34px] w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#F97316] focus:outline-none"
              />
              <div className="flex items-center justify-between border-t border-slate-200 pt-2.5 text-sm font-bold text-slate-900">
                <span>{t(lang, 'ကျသင့်ငွေ', 'Total')}</span>
                <span className="font-mono tabular-nums">{formatMMK(total)}</span>
              </div>
              {(hasExplicitAmounts || paymentRows.length > 1 || allowCredit) && (
                <div className="space-y-1.5 border-t border-dashed border-slate-200 pt-2">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">
                      {t(lang, 'ပေးချေငွေ စုစုပေါင်း', 'Total Paid')}
                    </span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {formatMMK(allowCredit && !hasExplicitAmounts ? 0 : settlement.totalPaid)}
                    </span>
                  </div>
                  {(allowCredit && !hasExplicitAmounts ? total : settlement.remaining) > 0 && (
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-amber-800">
                        {t(lang, 'ပေးချေရန်ကျန်ငွေ', 'Remaining Due')}
                      </span>
                      <span className="font-mono font-bold text-amber-700 tabular-nums">
                        {formatMMK(allowCredit && !hasExplicitAmounts ? total : settlement.remaining)}
                      </span>
                    </div>
                  )}
                  {!(allowCredit && !hasExplicitAmounts) && settlement.change > 0 && (
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-emerald-800">
                        {t(lang, 'ပြန်အမ်းငွေ', 'Change Due')}
                      </span>
                      <span className="font-mono font-bold text-emerald-700 tabular-nums">
                        {formatMMK(settlement.change)}
                      </span>
                    </div>
                  )}
                  {!(allowCredit && !hasExplicitAmounts) && settlement.remaining === 0 && settlement.change === 0 && total > 0 && (
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600">
                        {t(lang, 'ပြန်အမ်းငွေ', 'Change Due')}
                      </span>
                      <span className="font-mono font-medium text-emerald-700 tabular-nums">
                        {formatMMK(0)}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {errorMsg && (
              <p className="text-xs font-medium text-red-700">{errorMsg}</p>
            )}

            <button
              type="button"
              onClick={handleCheckout}
              className="min-h-[44px] w-full rounded-lg bg-[#F97316] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#EA580C] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F97316]"
            >
              {t(lang, 'အရောင်းပြီးစီးပြီး ဘောင်ချာထုတ်မည်', 'Complete Sale & Print Receipt')}
            </button>
          </div>
        </div>
      </div>

      <BarcodeScannerModal
        open={scannerOpen}
        lang={lang}
        onDetected={(code) => {
          setScannerOpen(false);
          handleBarcodeScan(code);
        }}
        onClose={() => setScannerOpen(false)}
      />
    </div>
  );
}
