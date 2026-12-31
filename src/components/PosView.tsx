import { useEffect, useMemo, useState } from 'react';
import {
  Minus,
  Plus,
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
import { formatWarranty, t } from '../lib/i18n';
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
import { ProductImage } from './ProductImage';

interface PosViewProps {
  products: Product[];
  customers: Customer[];
  settings: ShopSettings;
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
  lang,
  nextInvoiceNo,
  onCompleteSale,
}: PosViewProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryTab>('all');
  const [brandFilter, setBrandFilter] = useState('ALL');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [branch, setBranch] = useState<ShopBranch>(settings.defaultBranch ?? 'branch1');
  const [nowIso, setNowIso] = useState(() => new Date().toISOString());
  const [discountInput, setDiscountInput] = useState('0');
  const [paymentRows, setPaymentRows] = useState<PaymentRow[]>([
    { id: 'pay-1', method: 'kbzpay', amount: '' },
  ]);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [note, setNote] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowIso(new Date().toISOString());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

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
        p.color.toLowerCase().includes(q)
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

  const addToCart = (product: Product) => {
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
          c.productId === product.id ? { ...c, qty: c.qty + 1 } : c,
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
          imei: '',
          imei2: '',
          warrantyMonths: product.defaultWarrantyMonths,
        },
      ];
    });
  };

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
    if (settlement.remaining > 0) {
      setErrorMsg(
        t(
          lang,
          `ပေးချေငွေ မလုံလောက်ပါ (${formatMMK(settlement.remaining)} ကျန်နေသေးသည်)။`,
          `Payment is short by ${formatMMK(settlement.remaining)}.`,
        ),
      );
      return;
    }
    const cleanName = customerName.trim();
    const cleanPhone = customerPhone.trim();
    const matchedCustomer = customers.find(
      (c) =>
        (cleanPhone && c.phone.replace(/\s+/g, '') === cleanPhone.replace(/\s+/g, '')) ||
        (cleanName && c.name.toLowerCase() === cleanName.toLowerCase()),
    );
    const primaryMethod =
      settlement.netPayments[0]?.method ?? paymentRows[0]?.method ?? 'kbzpay';
    const cashAmount = settlement.netPayments
      .filter((p) => p.method === 'cash')
      .reduce((sum, p) => sum + p.amount, 0);
    const payAmount = settlement.netPayments
      .filter((p) => p.method !== 'cash')
      .reduce((sum, p) => sum + p.amount, 0);

    onCompleteSale({
      items: cart,
      branch,
      customerId: matchedCustomer ? matchedCustomer.id : null,
      customerName: cleanName || matchedCustomer?.name || 'Walk-in Customer',
      customerPhone: cleanPhone || matchedCustomer?.phone || '',
      discount,
      paymentMethod: primaryMethod,
      payments: settlement.netPayments,
      cashAmount,
      payAmount,
      amountReceived: settlement.totalPaid,
      changeAmount: settlement.change,
      note: note.trim(),
    });
    setCart([]);
    setDiscountInput('0');
    setPaymentRows([{ id: 'pay-1', method: 'kbzpay', amount: '' }]);
    setNote('');
    setCustomerName('');
    setCustomerPhone('');
  };

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* Left: Product catalog */}
      <div className="space-y-4 xl:col-span-7 2xl:col-span-8">
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t(
                lang,
                'ဖုန်းမော်ဒယ်၊ Brand သို့မဟုတ် SKU ဖြင့် ရှာမည်...',
                'Search phone model, brand, or SKU...',
              )}
              className="min-h-[42px] w-full rounded-lg border border-slate-200 bg-slate-50/70 pr-4 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0B5FFF] focus:bg-white focus:outline-none"
            />
          </div>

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
                      ? 'text-[#0B5FFF]'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <span>{label}</span>
                  <span className={`font-mono text-[11px] tabular-nums ${active ? 'text-[#0B5FFF]' : 'text-slate-400'}`}>
                    {count}
                  </span>
                  {active && (
                    <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-t bg-[#0B5FFF]" aria-hidden="true" />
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
                      ? 'border-[#0B5FFF] ring-1 ring-[#0B5FFF]/20'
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
                    {formatSpecs(product.storage, product.ram)} · {product.color}
                  </p>
                  <div className="mt-auto flex items-center justify-between gap-2 pt-3">
                    <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                      {formatMMK(product.sellPrice)}
                    </span>
                    {inCart > 0 && (
                      <span className="font-mono text-xs font-semibold text-[#0B5FFF] tabular-nums">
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
        <div className="sticky top-20 flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white">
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
                          className="min-h-[34px] rounded-md border border-slate-200 bg-slate-50/70 px-2.5 font-mono text-[11px] text-slate-800 placeholder:text-slate-400 focus:border-[#0B5FFF] focus:bg-white focus:outline-none tabular-nums"
                        />
                        <input
                          type="text"
                          value={item.imei2 ?? ''}
                          onChange={(e) =>
                            updateCartItem(item.productId, { imei2: e.target.value })
                          }
                          placeholder={t(lang, 'IMEI 2 (ထည့်နိုင်)', 'IMEI 2 (optional)')}
                          className="min-h-[34px] rounded-md border border-slate-200 bg-slate-50/70 px-2.5 font-mono text-[11px] text-slate-800 placeholder:text-slate-400 focus:border-[#0B5FFF] focus:bg-white focus:outline-none tabular-nums"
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
                      className="min-h-[34px] w-full rounded-md border border-slate-200 bg-slate-50/70 px-2.5 text-[11px] text-slate-800 focus:border-[#0B5FFF] focus:bg-white focus:outline-none"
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
                          ? 'border-[#0B5FFF] bg-[#EEF4FF] text-[#0B5FFF]'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {getBranchLabel(b, lang)}
                    </button>
                  );
                })}
              </div>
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
                  className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0B5FFF] focus:outline-none"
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
                  className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0B5FFF] focus:outline-none tabular-nums"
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
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0B5FFF] hover:underline whitespace-nowrap shrink-0"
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
                      className="min-h-[36px] w-[112px] shrink-0 rounded-md border border-slate-200 bg-white px-2 text-xs font-medium text-slate-800 focus:border-[#0B5FFF] focus:outline-none"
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
                      className="min-h-[36px] min-w-0 flex-1 rounded-md border border-slate-200 bg-white px-2.5 text-right font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0B5FFF] focus:outline-none tabular-nums"
                    />
                    {(paymentRows.length > 1 || hasExplicitAmounts) &&
                      settlement.remaining > 0 &&
                      total > 0 && (
                        <button
                          type="button"
                          onClick={() => handleFillRemaining(row.id)}
                          className="min-h-[36px] shrink-0 rounded-md border border-slate-200 bg-white px-2 text-[11px] font-medium text-[#0B5FFF] transition-colors hover:bg-[#EEF4FF] whitespace-nowrap"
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
                  {t(
                    lang,
                    'အပြည့်ပေးမည်ဆိုပါက ကွက်လပ်ထားနိုင်ပါသည်။ ၂ မျိုး / ၃ မျိုး ခွဲပေးရန် "+ ထပ်ထည့်မည်" ကို နှိပ်ပါ။',
                    'Leave blank for exact total, or click "+ Add method" to split across 2–3+ payments.',
                  )}
                </p>
              )}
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
                  className="min-h-[34px] w-32 rounded-md border border-slate-200 bg-white px-2.5 text-right font-mono text-xs text-slate-900 focus:border-[#0B5FFF] focus:outline-none tabular-nums"
                />
              </div>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t(lang, 'ဘောင်ချာမှတ်ချက် (ထည့်နိုင်)', 'Invoice note (optional)')}
                className="min-h-[34px] w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#0B5FFF] focus:outline-none"
              />
              <div className="flex items-center justify-between border-t border-slate-200 pt-2.5 text-sm font-bold text-slate-900">
                <span>{t(lang, 'ကျသင့်ငွေ', 'Total')}</span>
                <span className="font-mono tabular-nums">{formatMMK(total)}</span>
              </div>
              {(hasExplicitAmounts || paymentRows.length > 1) && (
                <div className="space-y-1.5 border-t border-dashed border-slate-200 pt-2">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">
                      {t(lang, 'ပေးချေငွေ စုစုပေါင်း', 'Total Paid')}
                    </span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {formatMMK(settlement.totalPaid)}
                    </span>
                  </div>
                  {settlement.remaining > 0 && (
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-amber-800">
                        {t(lang, 'ပေးချေရန်ကျန်ငွေ', 'Remaining Due')}
                      </span>
                      <span className="font-mono font-bold text-amber-700 tabular-nums">
                        {formatMMK(settlement.remaining)}
                      </span>
                    </div>
                  )}
                  {settlement.change > 0 && (
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-emerald-800">
                        {t(lang, 'ပြန်အမ်းငွေ', 'Change Due')}
                      </span>
                      <span className="font-mono font-bold text-emerald-700 tabular-nums">
                        {formatMMK(settlement.change)}
                      </span>
                    </div>
                  )}
                  {settlement.remaining === 0 && settlement.change === 0 && total > 0 && (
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
              className="min-h-[44px] w-full rounded-lg bg-[#0B5FFF] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#084BCC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B5FFF]"
            >
              {t(lang, 'အရောင်းပြီးစီးပြီး ဘောင်ချာထုတ်မည်', 'Complete Sale & Print Receipt')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
