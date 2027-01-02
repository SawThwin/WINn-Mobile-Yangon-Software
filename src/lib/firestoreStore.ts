import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  BOOTSTRAP_OWNER_EMAIL,
  OperationType,
  firestoreDb,
  handleFirestoreError,
} from './firebase';
import { generateId, getMaxSequence } from './format';
import type {
  AuthSession,
  CreditPaymentRecord,
  Customer,
  PaymentMethod,
  PriceChangeEntry,
  Product,
  ProductBranchScope,
  RepairTicket,
  SaleInvoice,
  SalePaymentStatus,
  ShopBranch,
  ShopDatabase,
  ShopExpense,
  ShopSettings,
  StockInRecord,
  StockTransfer,
  Supplier,
} from '../types/shop';

export interface CloudMember {
  uid: string;
  email: string;
  displayName: string;
  role: 'owner' | 'staff';
  branch: 'branch1' | 'branch2' | 'all';
  active: boolean;
  inviteId?: string;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
}

export interface StaffInvite {
  id: string;
  email: string;
  displayName: string;
  role?: 'owner' | 'staff';
  branch: ShopBranch | 'all';
  active: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

// Encode normalized email safely into a Firestore document ID matching ^[a-zA-Z0-9_\-]+$
export function emailToInviteId(email: string): string {
  const norm = email.trim().toLowerCase();
  const encoder = new TextEncoder();
  const bytes = encoder.encode(norm);
  let hex = 'INV-';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex.slice(0, 128);
}

function clampStr(value: unknown, maxLen: number): string {
  const s = typeof value === 'string' ? value.trim() : '';
  return s.slice(0, maxLen);
}

function clampNum(value: unknown, min: number, max: number, fallback = 0): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function safeId(value: unknown, fallbackPrefix: string): string {
  if (typeof value === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(value)) {
    return value;
  }
  return generateId(fallbackPrefix);
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

export function sanitizeSettingsForCloud(settings: ShopSettings) {
  return stripUndefined({
    shopName: clampStr(settings.shopName, 120) || 'WiNn Mobile Yangon',
    tagline: clampStr(settings.tagline, 200),
    address: clampStr(settings.address, 300),
    branch2Address: clampStr(settings.branch2Address, 300),
    defaultBranch: settings.defaultBranch === 'branch2' ? 'branch2' : 'branch1',
    phone: clampStr(settings.phone, 80),
    receiptFooter: clampStr(settings.receiptFooter, 400),
    defaultLowStock: clampNum(settings.defaultLowStock, 0, 10000, 3),
    serverUpdatedAt: serverTimestamp(),
  });
}

export function sanitizeProductForCloud(p: Product) {
  const id = safeId(p.id, 'PRD');
  const validWarranty = ([0, 3, 6, 12].includes(Number(p.defaultWarrantyMonths))
    ? Number(p.defaultWarrantyMonths)
    : 12) as Product['defaultWarrantyMonths'];
  const validImg = ['iphone', 'samsung', 'xiaomi', 'oppo', 'accessory'].includes(p.imageKey)
    ? p.imageKey
    : 'iphone';
  const validBranch: ProductBranchScope =
    p.branch === 'branch1' || p.branch === 'branch2' ? p.branch : 'both';
  const now = new Date().toISOString();

  return stripUndefined({
    id,
    sku: clampStr(p.sku, 64) || id,
    brand: clampStr(p.brand, 64) || 'Brand',
    name: clampStr(p.name, 140) || 'Product',
    category: p.category === 'tablet' || p.category === 'accessory' ? p.category : 'phone',
    ram: clampStr(p.ram, 40),
    storage: clampStr(p.storage, 80),
    color: clampStr(p.color, 64),
    imei: clampStr(p.imei, 64),
    imei2: clampStr(p.imei2, 64),
    costPrice: clampNum(p.costPrice, 0, 1_000_000_000, 0),
    sellPrice: clampNum(p.sellPrice, 0, 1_000_000_000, 0),
    stock: clampNum(p.stock, 0, 1_000_000, 0),
    lowStockThreshold: clampNum(p.lowStockThreshold, 0, 100_000, 0),
    defaultWarrantyMonths: validWarranty,
    imageKey: validImg,
    branch: validBranch,
    stockInDate: clampStr(p.stockInDate, 64) || now,
    lastSoldAt: p.lastSoldAt ? clampStr(p.lastSoldAt, 64) : undefined,
    createdAt: clampStr(p.createdAt, 64) || now,
    updatedAt: clampStr(p.updatedAt, 64) || now,
    serverUpdatedAt: serverTimestamp(),
  });
}

export function sanitizeSaleForCloud(s: SaleInvoice) {
  const id = safeId(s.id, 'INV');
  const safeItems = (Array.isArray(s.items) ? s.items : []).slice(0, 100).map((item) => ({
    productId: clampStr(item.productId, 128),
    sku: clampStr(item.sku, 64),
    brand: clampStr(item.brand, 64),
    name: clampStr(item.name, 140),
    ...(item.category ? { category: item.category } : {}),
    ram: clampStr(item.ram, 40),
    storage: clampStr(item.storage, 80),
    color: clampStr(item.color, 64),
    unitPrice: clampNum(item.unitPrice, 0, 1_000_000_000, 0),
    costPrice: clampNum(item.costPrice, 0, 1_000_000_000, 0),
    qty: clampNum(item.qty, 1, 100_000, 1),
    imei: clampStr(item.imei, 64),
    imei2: clampStr(item.imei2, 64),
    warrantyMonths: [0, 3, 6, 12].includes(Number(item.warrantyMonths))
      ? Number(item.warrantyMonths)
      : 0,
  }));
  const subtotal = safeItems.reduce((sum, i) => sum + i.unitPrice * i.qty, 0);
  const costTotal = safeItems.reduce((sum, i) => sum + i.costPrice * i.qty, 0);
  const discount = Math.min(subtotal, clampNum(s.discount, 0, subtotal, 0));
  const total = Math.max(0, subtotal - discount);
  const rawBalanceDue =
    typeof s.balanceDue === 'number' && Number.isFinite(s.balanceDue)
      ? clampNum(s.balanceDue, 0, total, 0)
      : 0;
  const amountReceived =
    rawBalanceDue > 0
      ? clampNum(s.amountReceived, 0, total, Math.max(0, total - rawBalanceDue))
      : Math.max(total, clampNum(s.amountReceived, 0, 10_000_000_000, total));
  const computedBalanceDue =
    rawBalanceDue > 0 ? Math.max(0, total - Math.min(total, amountReceived)) : 0;
  const paymentStatus: SalePaymentStatus =
    computedBalanceDue === 0 ? 'paid' : amountReceived > 0 ? 'partial' : 'unpaid';
  const validMethod = ['cash', 'kbzpay', 'wavepay', 'ayapay', 'cbpay', 'mmqr'].includes(
    s.paymentMethod,
  )
    ? s.paymentMethod
    : 'cash';
  const safePayments = Array.isArray(s.payments)
    ? s.payments.slice(0, 50).map((p) => ({
        method: ['cash', 'kbzpay', 'wavepay', 'ayapay', 'cbpay', 'mmqr'].includes(p.method)
          ? p.method
          : 'cash',
        amount: clampNum(p.amount, 0, 10_000_000_000, 0),
      }))
    : undefined;
  const safePaymentHistory = Array.isArray(s.paymentHistory)
    ? s.paymentHistory.slice(0, 50).map((entry) =>
        stripUndefined({
          id: safeId(entry.id, 'PAY'),
          amount: clampNum(entry.amount, 0, 10_000_000_000, 0),
          method: ['cash', 'kbzpay', 'wavepay', 'ayapay', 'cbpay', 'mmqr'].includes(entry.method)
            ? entry.method
            : 'cash',
          paidAt: clampStr(entry.paidAt, 64) || new Date().toISOString(),
          note: entry.note ? clampStr(entry.note, 240) : undefined,
          recordedByName: entry.recordedByName ? clampStr(entry.recordedByName, 120) : undefined,
        }),
      )
    : undefined;

  return stripUndefined({
    id,
    invoiceNo: clampStr(s.invoiceNo, 40) || 'WM-0001',
    branch: s.branch === 'branch2' ? 'branch2' : 'branch1',
    createdAt: clampStr(s.createdAt, 64) || new Date().toISOString(),
    customerId: s.customerId ? clampStr(s.customerId, 128) : null,
    customerName: clampStr(s.customerName, 120) || 'Walk-in Customer',
    customerPhone: clampStr(s.customerPhone, 64),
    items: safeItems,
    subtotal,
    discount,
    total,
    costTotal,
    paymentMethod: validMethod,
    payments: safePayments,
    cashAmount:
      typeof s.cashAmount === 'number' ? clampNum(s.cashAmount, 0, 10_000_000_000, 0) : undefined,
    payAmount:
      typeof s.payAmount === 'number' ? clampNum(s.payAmount, 0, 10_000_000_000, 0) : undefined,
    amountReceived,
    changeAmount: computedBalanceDue > 0 ? 0 : Math.max(0, amountReceived - total),
    balanceDue: computedBalanceDue > 0 || s.balanceDue !== undefined ? computedBalanceDue : undefined,
    dueDate: s.dueDate ? clampStr(s.dueDate, 32) : undefined,
    paymentStatus: computedBalanceDue > 0 || s.paymentStatus !== undefined ? paymentStatus : undefined,
    paymentHistory: safePaymentHistory && safePaymentHistory.length > 0 ? safePaymentHistory : undefined,
    note: clampStr(s.note, 500),
    status: s.status === 'voided' ? 'voided' : 'completed',
    soldByUserId: clampStr(s.soldByUserId, 128) || 'unknown',
    soldByUsername: s.soldByUsername ? clampStr(s.soldByUsername, 160) : undefined,
    soldByName: s.soldByName ? clampStr(s.soldByName, 120) : undefined,
    serverUpdatedAt: serverTimestamp(),
  });
}

export function sanitizeExpenseForCloud(e: ShopExpense) {
  const id = safeId(e.id, 'EXP');
  const now = new Date().toISOString();
  const validCat = [
    'rent',
    'utilities',
    'salary',
    'transport',
    'supplies',
    'maintenance',
    'marketing',
    'other',
  ].includes(e.category)
    ? e.category
    : 'other';
  const validMethod = ['cash', 'kbzpay', 'wavepay', 'ayapay', 'cbpay', 'mmqr'].includes(
    e.paymentMethod,
  )
    ? e.paymentMethod
    : 'cash';

  return stripUndefined({
    id,
    date: clampStr(e.date, 32) || now.slice(0, 10),
    branch: e.branch === 'branch2' ? 'branch2' : 'branch1',
    category: validCat,
    title: clampStr(e.title, 180) || 'Expense',
    amount: Math.max(1, clampNum(e.amount, 1, 10_000_000_000, 1)),
    paymentMethod: validMethod,
    note: clampStr(e.note, 500),
    recordedByUserId: clampStr(e.recordedByUserId, 128) || 'unknown',
    recordedByUsername: e.recordedByUsername ? clampStr(e.recordedByUsername, 160) : undefined,
    recordedByName: e.recordedByName ? clampStr(e.recordedByName, 120) : undefined,
    createdAt: clampStr(e.createdAt, 64) || now,
    updatedAt: clampStr(e.updatedAt, 64) || now,
    serverUpdatedAt: serverTimestamp(),
  });
}

export function sanitizeRepairForCloud(r: RepairTicket) {
  const id = safeId(r.id, 'REP');
  const now = new Date().toISOString();
  const validStatus = ['received', 'diagnosing', 'repairing', 'ready', 'delivered'].includes(
    r.status,
  )
    ? r.status
    : 'received';
  const validMethod =
    r.paymentMethod &&
    ['cash', 'kbzpay', 'wavepay', 'ayapay', 'cbpay', 'mmqr'].includes(r.paymentMethod)
      ? r.paymentMethod
      : undefined;

  return stripUndefined({
    id,
    ticketNo: clampStr(r.ticketNo, 40) || 'RP-0001',
    branch: r.branch === 'branch2' ? 'branch2' : r.branch === 'branch1' ? 'branch1' : undefined,
    createdAt: clampStr(r.createdAt, 64) || now,
    updatedAt: clampStr(r.updatedAt, 64) || now,
    customerId: r.customerId ? clampStr(r.customerId, 128) : null,
    customerName: clampStr(r.customerName, 120),
    customerPhone: clampStr(r.customerPhone, 64),
    deviceBrand: clampStr(r.deviceBrand, 80),
    deviceModel: clampStr(r.deviceModel, 120),
    imei: clampStr(r.imei, 64),
    issue: clampStr(r.issue, 500),
    technician: clampStr(r.technician, 100),
    estimatedCost: clampNum(r.estimatedCost, 0, 1_000_000_000, 0),
    deposit: clampNum(r.deposit, 0, 1_000_000_000, 0),
    paymentMethod: validMethod,
    status: validStatus,
    promisedDate: clampStr(r.promisedDate, 32),
    notes: clampStr(r.notes, 500),
    serverUpdatedAt: serverTimestamp(),
  });
}

export function sanitizeCustomerForCloud(c: Customer) {
  const id = safeId(c.id, 'CUS');
  return stripUndefined({
    id,
    name: clampStr(c.name, 120) || 'Customer',
    phone: clampStr(c.phone, 64),
    township: clampStr(c.township, 120),
    notes: clampStr(c.notes, 500),
    createdAt: clampStr(c.createdAt, 64) || new Date().toISOString(),
    serverUpdatedAt: serverTimestamp(),
  });
}

export function sanitizePriceHistoryForCloud(h: PriceChangeEntry) {
  const id = safeId(h.id, 'PRC');
  return stripUndefined({
    id,
    productId: clampStr(h.productId, 128),
    sku: clampStr(h.sku, 64),
    productName: clampStr(h.productName, 140),
    branch: h.branch === 'branch1' || h.branch === 'branch2' ? h.branch : 'both',
    oldCostPrice: clampNum(h.oldCostPrice, 0, 1_000_000_000, 0),
    newCostPrice: clampNum(h.newCostPrice, 0, 1_000_000_000, 0),
    oldSellPrice: clampNum(h.oldSellPrice, 0, 1_000_000_000, 0),
    newSellPrice: clampNum(h.newSellPrice, 0, 1_000_000_000, 0),
    reason: h.reason ? clampStr(h.reason, 240) : undefined,
    changedByUserId: h.changedByUserId ? clampStr(h.changedByUserId, 128) : undefined,
    changedByName: h.changedByName ? clampStr(h.changedByName, 120) : undefined,
    changedAt: clampStr(h.changedAt, 64) || new Date().toISOString(),
    serverUpdatedAt: serverTimestamp(),
  });
}

export function memberToSession(member: CloudMember): AuthSession {
  return {
    userId: member.uid,
    username: member.email,
    displayName: member.displayName,
    role: member.role,
    branch: member.role === 'staff' ? (member.branch === 'branch2' ? 'branch2' : 'branch1') : undefined,
    loggedInAt: member.lastLoginAt || member.updatedAt,
  };
}

export async function resolveOrClaimMember(user: User): Promise<CloudMember | null> {
  const uid = user.uid;
  const email = (user.email || '').trim().toLowerCase();
  if (!uid || !email || !user.emailVerified) return null;

  const memberRef = doc(firestoreDb, 'members', uid);
  const now = new Date().toISOString();

  let snap;
  try {
    snap = await getDoc(memberRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `members/${uid}`);
  }

  if (snap.exists()) {
    const existing = snap.data() as CloudMember;
    if ((existing.email || '').trim().toLowerCase() !== email) {
      return null;
    }
    if (!existing.active) return existing;
    try {
      await updateDoc(memberRef, {
        lastLoginAt: now,
        updatedAt: now,
        serverUpdatedAt: serverTimestamp(),
      });
    } catch {
      // Non-fatal metadata update
    }
    return { ...existing, lastLoginAt: now, updatedAt: now };
  }

  // Bootstrap Owner account (first sign-in creates persistent Owner member doc)
  if (email === BOOTSTRAP_OWNER_EMAIL.toLowerCase()) {
    const ownerDoc: CloudMember = {
      uid,
      email,
      displayName: clampStr(user.displayName, 80) || 'Owner',
      role: 'owner',
      branch: 'all',
      active: true,
      createdAt: now,
      updatedAt: now,
      lastLoginAt: now,
    };
    try {
      await setDoc(memberRef, { ...ownerDoc, serverUpdatedAt: serverTimestamp() });
      return ownerDoc;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `members/${uid}`);
    }
  }

  // Check if Owner invited this Google email as Co-Owner or Staff for Branch 1 / Branch 2
  const inviteId = emailToInviteId(email);
  const inviteRef = doc(firestoreDb, 'staffInvites', inviteId);
  let inviteSnap;
  try {
    inviteSnap = await getDoc(inviteRef);
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : '';
    if (code === 'permission-denied') {
      // Rules deny reading missing or non-matching invite documents for outsiders.
      return null;
    }
    handleFirestoreError(err, OperationType.GET, `staffInvites/${inviteId}`);
  }
  if (!inviteSnap.exists()) return null;

  const invite = inviteSnap.data() as StaffInvite;
  if (!invite.active || invite.email.trim().toLowerCase() !== email) {
    return null;
  }

  const inviteRole: 'owner' | 'staff' = invite.role === 'owner' ? 'owner' : 'staff';
  const claimedMember: CloudMember = {
    uid,
    email,
    displayName:
      clampStr(invite.displayName || user.displayName, 80) ||
      (inviteRole === 'owner' ? 'Owner' : 'Staff'),
    role: inviteRole,
    branch:
      inviteRole === 'owner'
        ? 'all'
        : invite.branch === 'branch2'
          ? 'branch2'
          : 'branch1',
    active: true,
    inviteId,
    createdAt: now,
    updatedAt: now,
    lastLoginAt: now,
  };
  try {
    await setDoc(memberRef, { ...claimedMember, serverUpdatedAt: serverTimestamp() });
    return claimedMember;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `members/${uid}`);
  }
}

export async function saveSettingsCloud(settings: ShopSettings): Promise<void> {
  const path = 'settings/shop';
  try {
    await setDoc(doc(firestoreDb, 'settings', 'shop'), sanitizeSettingsForCloud(settings));
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function upsertStaffInviteCloud(payload: {
  email: string;
  displayName: string;
  role?: 'owner' | 'staff';
  branch: ShopBranch | 'all';
  createdBy: string;
}): Promise<StaffInvite> {
  const normEmail = payload.email.trim().toLowerCase();
  if (normEmail === BOOTSTRAP_OWNER_EMAIL.toLowerCase()) {
    throw new Error('Primary owner account is already permanently authorized.');
  }
  const role: 'owner' | 'staff' = payload.role === 'owner' ? 'owner' : 'staff';
  const branch: ShopBranch | 'all' =
    role === 'owner' ? 'all' : payload.branch === 'branch2' ? 'branch2' : 'branch1';
  const id = emailToInviteId(normEmail);
  const now = new Date().toISOString();
  const invite: StaffInvite = {
    id,
    email: normEmail,
    displayName: clampStr(payload.displayName, 80) || (role === 'owner' ? 'Co-Owner' : 'Staff'),
    role,
    branch,
    active: true,
    createdBy: clampStr(payload.createdBy, 128),
    createdAt: now,
    updatedAt: now,
  };
  try {
    await setDoc(doc(firestoreDb, 'staffInvites', id), {
      ...invite,
      serverUpdatedAt: serverTimestamp(),
    });
    return invite;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `staffInvites/${id}`);
  }
}

export async function toggleStaffInviteCloud(invite: StaffInvite): Promise<void> {
  try {
    await updateDoc(doc(firestoreDb, 'staffInvites', invite.id), {
      active: !invite.active,
      updatedAt: new Date().toISOString(),
      serverUpdatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `staffInvites/${invite.id}`);
  }
}

export async function deleteStaffInviteCloud(inviteId: string): Promise<void> {
  try {
    await deleteDoc(doc(firestoreDb, 'staffInvites', inviteId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `staffInvites/${inviteId}`);
  }
}

export async function toggleMemberActiveCloud(member: CloudMember): Promise<void> {
  const nextActive = !member.active;
  const now = new Date().toISOString();
  try {
    const batch = writeBatch(firestoreDb);
    batch.update(doc(firestoreDb, 'members', member.uid), {
      active: nextActive,
      updatedAt: now,
      serverUpdatedAt: serverTimestamp(),
    });
    const normEmail = member.email.trim().toLowerCase();
    if (normEmail && normEmail !== BOOTSTRAP_OWNER_EMAIL.toLowerCase()) {
      const invId = member.inviteId || emailToInviteId(normEmail);
      const invRef = doc(firestoreDb, 'staffInvites', invId);
      const invSnap = await getDoc(invRef);
      if (invSnap.exists()) {
        batch.update(invRef, {
          active: nextActive,
          updatedAt: now,
          serverUpdatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `members/${member.uid}`);
  }
}

export async function updateMemberDisplayNameCloud(
  memberId: string,
  displayName: string,
): Promise<void> {
  const clean = clampStr(displayName, 80);
  if (!clean) return;
  try {
    await updateDoc(doc(firestoreDb, 'members', memberId), {
      displayName: clean,
      updatedAt: new Date().toISOString(),
      serverUpdatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `members/${memberId}`);
  }
}

export async function updateMemberAccessCloud(
  memberId: string,
  payload: {
    displayName: string;
    role: 'owner' | 'staff';
    branch: ShopBranch | 'all';
  },
  memberEmail?: string,
  inviteId?: string,
): Promise<void> {
  const clean = clampStr(payload.displayName, 80);
  if (!clean) return;
  const role: 'owner' | 'staff' = payload.role === 'owner' ? 'owner' : 'staff';
  const branch: ShopBranch | 'all' =
    role === 'owner' ? 'all' : payload.branch === 'branch2' ? 'branch2' : 'branch1';
  const now = new Date().toISOString();
  try {
    const batch = writeBatch(firestoreDb);
    batch.update(doc(firestoreDb, 'members', memberId), {
      displayName: clean,
      role,
      branch,
      updatedAt: now,
      serverUpdatedAt: serverTimestamp(),
    });
    const normEmail = (memberEmail || '').trim().toLowerCase();
    if (normEmail && normEmail !== BOOTSTRAP_OWNER_EMAIL.toLowerCase()) {
      const invId = inviteId || emailToInviteId(normEmail);
      const invRef = doc(firestoreDb, 'staffInvites', invId);
      const invSnap = await getDoc(invRef);
      if (invSnap.exists()) {
        batch.update(invRef, {
          displayName: clean,
          role,
          branch,
          updatedAt: now,
          serverUpdatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `members/${memberId}`);
  }
}

export async function deleteMemberCloud(
  memberId: string,
  memberEmail?: string,
  inviteId?: string,
): Promise<void> {
  try {
    const batch = writeBatch(firestoreDb);
    batch.delete(doc(firestoreDb, 'members', memberId));
    const inviteIds = new Set<string>();
    if (inviteId) inviteIds.add(inviteId);
    const normEmail = (memberEmail || '').trim().toLowerCase();
    if (normEmail && normEmail !== BOOTSTRAP_OWNER_EMAIL.toLowerCase()) {
      inviteIds.add(emailToInviteId(normEmail));
    }
    for (const id of inviteIds) {
      batch.delete(doc(firestoreDb, 'staffInvites', id));
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `members/${memberId}`);
  }
}

export async function allocateSequenceCloud(
  kind: 'invoice' | 'repair',
  existingCodes: string[],
): Promise<{ seq: number; code: string }> {
  const prefix = kind === 'invoice' ? 'WM' : 'RP';
  const counterRef = doc(firestoreDb, 'counters', 'sequences');
  try {
    const seq = await runTransaction(firestoreDb, async (tx) => {
      const snap = await tx.get(counterRef);
      const localMax = getMaxSequence(prefix, existingCodes);
      if (!snap.exists()) {
        const nextInv = kind === 'invoice' ? localMax + 1 : 0;
        const nextRep = kind === 'repair' ? localMax + 1 : 0;
        tx.set(counterRef, {
          lastInvoiceSeq: nextInv,
          lastRepairSeq: nextRep,
          serverUpdatedAt: serverTimestamp(),
        });
        return kind === 'invoice' ? nextInv : nextRep;
      }
      const data = snap.data() as { lastInvoiceSeq?: number; lastRepairSeq?: number };
      const currInv = Number(data.lastInvoiceSeq) || 0;
      const currRep = Number(data.lastRepairSeq) || 0;
      if (kind === 'invoice') {
        const nextInv = Math.max(currInv, localMax) + 1;
        tx.update(counterRef, {
          lastInvoiceSeq: nextInv,
          serverUpdatedAt: serverTimestamp(),
        });
        return nextInv;
      }
      const nextRep = Math.max(currRep, localMax) + 1;
      tx.update(counterRef, {
        lastRepairSeq: nextRep,
        serverUpdatedAt: serverTimestamp(),
      });
      return nextRep;
    });
    return { seq, code: `${prefix}-${String(seq).padStart(4, '0')}` };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'counters/sequences');
  }
}

export async function addProductCloud(
  data: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>,
): Promise<Product> {
  const now = new Date().toISOString();
  const product: Product = {
    ...data,
    id: generateId('PRD'),
    branch: data.branch ?? 'both',
    stockInDate: data.stockInDate ?? now,
    createdAt: now,
    updatedAt: now,
  };
  try {
    await setDoc(doc(firestoreDb, 'products', product.id), sanitizeProductForCloud(product));
    return product;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `products/${product.id}`);
  }
}

export async function updateProductWithSkuSyncCloud(
  updated: Product,
  allProducts: Product[],
  session: AuthSession,
  reasonLabel: string,
): Promise<void> {
  const now = new Date().toISOString();
  const batch = writeBatch(firestoreDb);
  const existing = allProducts.find((p) => p.id === updated.id);
  const priceChanged =
    existing && (existing.costPrice !== updated.costPrice || existing.sellPrice !== updated.sellPrice);
  const normSku = updated.sku.trim().toLowerCase();

  batch.set(
    doc(firestoreDb, 'products', updated.id),
    sanitizeProductForCloud({
      ...updated,
      stockInDate: updated.stockInDate ?? existing?.stockInDate ?? existing?.createdAt ?? now,
      lastSoldAt: updated.lastSoldAt ?? existing?.lastSoldAt,
      createdAt: existing?.createdAt ?? updated.createdAt ?? now,
      updatedAt: now,
    }),
  );

  if (priceChanged && existing) {
    const entry: PriceChangeEntry = {
      id: generateId('PRC'),
      productId: updated.id,
      sku: updated.sku,
      productName: updated.name,
      branch: updated.branch ?? 'both',
      oldCostPrice: existing.costPrice,
      newCostPrice: updated.costPrice,
      oldSellPrice: existing.sellPrice,
      newSellPrice: updated.sellPrice,
      reason: reasonLabel,
      changedByUserId: session.userId,
      changedByName: session.displayName,
      changedAt: now,
    };
    batch.set(doc(firestoreDb, 'priceHistory', entry.id), sanitizePriceHistoryForCloud(entry));

    if (normSku) {
      for (const p of allProducts) {
        if (p.id === updated.id) continue;
        if (
          p.sku.trim().toLowerCase() === normSku &&
          (p.costPrice !== updated.costPrice || p.sellPrice !== updated.sellPrice)
        ) {
          batch.update(doc(firestoreDb, 'products', p.id), {
            costPrice: clampNum(updated.costPrice, 0, 1_000_000_000, 0),
            sellPrice: clampNum(updated.sellPrice, 0, 1_000_000_000, 0),
            updatedAt: now,
            serverUpdatedAt: serverTimestamp(),
          });
          const syncedEntry: PriceChangeEntry = {
            id: generateId('PRC'),
            productId: p.id,
            sku: p.sku,
            productName: p.name,
            branch: p.branch ?? 'both',
            oldCostPrice: p.costPrice,
            newCostPrice: updated.costPrice,
            oldSellPrice: p.sellPrice,
            newSellPrice: updated.sellPrice,
            reason: 'Auto-synced across branches by SKU',
            changedByUserId: session.userId,
            changedByName: session.displayName,
            changedAt: now,
          };
          batch.set(
            doc(firestoreDb, 'priceHistory', syncedEntry.id),
            sanitizePriceHistoryForCloud(syncedEntry),
          );
        }
      }
    }
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `products/${updated.id}`);
  }
}

export async function applyBulkPriceUpdatesCloud(
  updates: Array<{ productId: string; costPrice: number; sellPrice: number }>,
  allProducts: Product[],
  session: AuthSession,
  reason: string,
  syncBySku: boolean,
): Promise<number> {
  const now = new Date().toISOString();
  const updateMap = new Map(updates.map((u) => [u.productId, u]));
  const skuPriceMap = new Map<string, { costPrice: number; sellPrice: number }>();

  if (syncBySku) {
    for (const p of allProducts) {
      const u = updateMap.get(p.id);
      if (!u) continue;
      const normSku = p.sku.trim().toLowerCase();
      if (normSku) {
        skuPriceMap.set(normSku, {
          costPrice: clampNum(u.costPrice, 0, 1_000_000_000, 0),
          sellPrice: clampNum(u.sellPrice, 0, 1_000_000_000, 0),
        });
      }
    }
  }

  const batch = writeBatch(firestoreDb);
  let count = 0;

  for (const p of allProducts) {
    const direct = updateMap.get(p.id);
    const normSku = p.sku.trim().toLowerCase();
    const synced = !direct && syncBySku && normSku ? skuPriceMap.get(normSku) : undefined;
    const target = direct ?? synced;
    if (!target) continue;
    const nextCost = clampNum(target.costPrice, 0, 1_000_000_000, 0);
    const nextSell = clampNum(target.sellPrice, 0, 1_000_000_000, 0);
    if (nextCost === p.costPrice && nextSell === p.sellPrice) continue;
    count += 1;

    batch.update(doc(firestoreDb, 'products', p.id), {
      costPrice: nextCost,
      sellPrice: nextSell,
      updatedAt: now,
      serverUpdatedAt: serverTimestamp(),
    });
    const entry: PriceChangeEntry = {
      id: generateId('PRC'),
      productId: p.id,
      sku: p.sku,
      productName: p.name,
      branch: p.branch ?? 'both',
      oldCostPrice: p.costPrice,
      newCostPrice: nextCost,
      oldSellPrice: p.sellPrice,
      newSellPrice: nextSell,
      reason: reason.trim() || (synced ? 'Auto-synced across branches by SKU' : undefined),
      changedByUserId: session.userId,
      changedByName: session.displayName,
      changedAt: now,
    };
    batch.set(doc(firestoreDb, 'priceHistory', entry.id), sanitizePriceHistoryForCloud(entry));
  }

  if (count === 0) return 0;
  try {
    await batch.commit();
    return count;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'products');
  }
}

export async function adjustProductStockCloud(product: Product, delta: number): Promise<void> {
  try {
    await updateDoc(doc(firestoreDb, 'products', product.id), {
      stock: Math.max(0, product.stock + Math.round(delta)),
      updatedAt: new Date().toISOString(),
      serverUpdatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `products/${product.id}`);
  }
}

export async function deleteProductCloud(productId: string): Promise<void> {
  try {
    await deleteDoc(doc(firestoreDb, 'products', productId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `products/${productId}`);
  }
}

export async function completeSaleCloud(
  invoice: SaleInvoice,
  allProducts: Product[],
  updateDefaultBranch: boolean,
): Promise<void> {
  const batch = writeBatch(firestoreDb);
  batch.set(doc(firestoreDb, 'sales', invoice.id), sanitizeSaleForCloud(invoice));

  const qtyById = new Map<string, number>();
  const soldSkus = new Set<string>();
  for (const item of invoice.items) {
    qtyById.set(item.productId, (qtyById.get(item.productId) ?? 0) + item.qty);
    const normSku = item.sku.trim().toLowerCase();
    if (normSku) soldSkus.add(normSku);
  }

  for (const p of allProducts) {
    const deducted = qtyById.get(p.id) ?? 0;
    const normProductSku = p.sku.trim().toLowerCase();
    const skuMatched = Boolean(normProductSku && soldSkus.has(normProductSku));
    if (!deducted && !skuMatched) continue;
    batch.update(doc(firestoreDb, 'products', p.id), {
      stock: deducted ? Math.max(0, p.stock - deducted) : p.stock,
      lastSoldAt: invoice.createdAt,
      updatedAt: invoice.createdAt,
      serverUpdatedAt: serverTimestamp(),
    });
  }

  if (updateDefaultBranch && invoice.branch) {
    batch.update(doc(firestoreDb, 'settings', 'shop'), {
      defaultBranch: invoice.branch,
      serverUpdatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `sales/${invoice.id}`);
  }
}

function computeLastSold(nextSales: SaleInvoice[]) {
  const bySku = new Map<string, string>();
  const byId = new Map<string, string>();
  for (const sale of nextSales) {
    if (sale.status !== 'completed') continue;
    for (const item of sale.items) {
      const normSku = item.sku.trim().toLowerCase();
      if (normSku) {
        const prev = bySku.get(normSku);
        if (!prev || sale.createdAt > prev) bySku.set(normSku, sale.createdAt);
      }
      const prevId = byId.get(item.productId);
      if (!prevId || sale.createdAt > prevId) byId.set(item.productId, sale.createdAt);
    }
  }
  return { bySku, byId };
}

export async function voidSaleCloud(
  invoiceId: string,
  allSales: SaleInvoice[],
  allProducts: Product[],
): Promise<void> {
  const target = allSales.find((s) => s.id === invoiceId);
  if (!target || target.status === 'voided') return;
  const nextSales = allSales.map((s) =>
    s.id === invoiceId ? { ...s, status: 'voided' as const } : s,
  );
  const { bySku, byId } = computeLastSold(nextSales);
  const restoreMap = new Map<string, number>();
  const affectedSkus = new Set<string>();
  for (const item of target.items) {
    restoreMap.set(item.productId, (restoreMap.get(item.productId) ?? 0) + item.qty);
    const normSku = item.sku.trim().toLowerCase();
    if (normSku) affectedSkus.add(normSku);
  }
  const now = new Date().toISOString();
  const batch = writeBatch(firestoreDb);
  batch.set(
    doc(firestoreDb, 'sales', invoiceId),
    sanitizeSaleForCloud({ ...target, status: 'voided' }),
  );
  for (const p of allProducts) {
    const add = restoreMap.get(p.id) ?? 0;
    const normSku = p.sku.trim().toLowerCase();
    if (!add && !(normSku && affectedSkus.has(normSku))) continue;
    const nextLastSold = (normSku ? bySku.get(normSku) : undefined) ?? byId.get(p.id);
    batch.update(doc(firestoreDb, 'products', p.id), {
      stock: add ? p.stock + add : p.stock,
      ...(nextLastSold ? { lastSoldAt: nextLastSold } : {}),
      updatedAt: now,
      serverUpdatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `sales/${invoiceId}`);
  }
}

export async function deleteSalesCloud(
  invoiceIds: string[],
  allSales: SaleInvoice[],
  allProducts: Product[],
  restoreStock = true,
): Promise<number> {
  const idSet = new Set(invoiceIds.filter(Boolean));
  const targets = allSales.filter((s) => idSet.has(s.id));
  if (targets.length === 0) return 0;

  const remainingSales = allSales.filter((s) => !idSet.has(s.id));
  const { bySku, byId } = computeLastSold(remainingSales);
  const restoreMap = new Map<string, number>();
  const affectedSkus = new Set<string>();
  const affectedProductIds = new Set<string>();

  for (const inv of targets) {
    for (const item of inv.items) {
      const qty = Math.max(0, Math.round(Number(item.qty) || 0));
      affectedProductIds.add(item.productId);
      const normSku = item.sku.trim().toLowerCase();
      if (normSku) affectedSkus.add(normSku);
      if (restoreStock && inv.status === 'completed' && qty > 0) {
        restoreMap.set(item.productId, (restoreMap.get(item.productId) ?? 0) + qty);
      }
    }
  }

  const now = new Date().toISOString();
  type BatchOp =
    | { kind: 'deleteSale'; id: string }
    | { kind: 'updateProduct'; id: string; data: Record<string, unknown> };
  const ops: BatchOp[] = [];

  for (const inv of targets) {
    ops.push({ kind: 'deleteSale', id: inv.id });
  }

  for (const p of allProducts) {
    const add = restoreMap.get(p.id) ?? 0;
    const normSku = p.sku.trim().toLowerCase();
    const touched =
      add > 0 || affectedProductIds.has(p.id) || Boolean(normSku && affectedSkus.has(normSku));
    if (!touched) continue;

    const nextLastSold = (normSku ? bySku.get(normSku) : undefined) ?? byId.get(p.id);
    const data: Record<string, unknown> = {
      updatedAt: now,
      serverUpdatedAt: serverTimestamp(),
      ...(add > 0 ? { stock: Math.min(1_000_000, p.stock + add) } : {}),
      ...(nextLastSold ? { lastSoldAt: nextLastSold } : { lastSoldAt: deleteField() }),
    };
    ops.push({ kind: 'updateProduct', id: p.id, data });
  }

  const CHUNK = 400;
  for (let i = 0; i < ops.length; i += CHUNK) {
    const batch = writeBatch(firestoreDb);
    for (const op of ops.slice(i, i + CHUNK)) {
      if (op.kind === 'deleteSale') {
        batch.delete(doc(firestoreDb, 'sales', op.id));
      } else {
        batch.update(doc(firestoreDb, 'products', op.id), op.data);
      }
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'sales/batch_delete');
    }
  }

  return targets.length;
}

export async function updateSaleCloud(
  updated: SaleInvoice,
  allSales: SaleInvoice[],
  allProducts: Product[],
): Promise<void> {
  const oldInvoice = allSales.find((s) => s.id === updated.id);
  if (!oldInvoice) return;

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

  const nextSales = allSales.map((s) => (s.id === updated.id ? updated : s));
  const { bySku, byId } = computeLastSold(nextSales);
  const now = new Date().toISOString();
  const batch = writeBatch(firestoreDb);

  batch.set(doc(firestoreDb, 'sales', updated.id), sanitizeSaleForCloud(updated));
  for (const p of allProducts) {
    const delta = stockDeltaById.get(p.id) ?? 0;
    const normSku = p.sku.trim().toLowerCase();
    if (delta === 0 && !(normSku && affectedSkus.has(normSku)) && !stockDeltaById.has(p.id)) {
      continue;
    }
    const nextLastSold = (normSku ? bySku.get(normSku) : undefined) ?? byId.get(p.id);
    batch.update(doc(firestoreDb, 'products', p.id), {
      stock: Math.max(0, p.stock + delta),
      ...(nextLastSold ? { lastSoldAt: nextLastSold } : {}),
      updatedAt: now,
      serverUpdatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `sales/${updated.id}`);
  }
}

export async function addExpenseCloud(expense: ShopExpense): Promise<void> {
  try {
    await setDoc(doc(firestoreDb, 'expenses', expense.id), sanitizeExpenseForCloud(expense));
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `expenses/${expense.id}`);
  }
}

export async function updateExpenseCloud(expense: ShopExpense): Promise<void> {
  try {
    await setDoc(
      doc(firestoreDb, 'expenses', expense.id),
      sanitizeExpenseForCloud({ ...expense, updatedAt: new Date().toISOString() }),
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `expenses/${expense.id}`);
  }
}

export async function deleteExpenseCloud(expenseId: string): Promise<void> {
  try {
    await deleteDoc(doc(firestoreDb, 'expenses', expenseId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `expenses/${expenseId}`);
  }
}

export async function saveRepairCloud(ticket: RepairTicket): Promise<void> {
  try {
    await setDoc(doc(firestoreDb, 'repairs', ticket.id), sanitizeRepairForCloud(ticket));
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `repairs/${ticket.id}`);
  }
}

export async function deleteRepairCloud(ticketId: string): Promise<void> {
  try {
    await deleteDoc(doc(firestoreDb, 'repairs', ticketId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `repairs/${ticketId}`);
  }
}

export async function saveCustomerCloud(customer: Customer): Promise<void> {
  try {
    await setDoc(doc(firestoreDb, 'customers', customer.id), sanitizeCustomerForCloud(customer));
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `customers/${customer.id}`);
  }
}

export async function deleteCustomerCloud(customerId: string): Promise<void> {
  try {
    await deleteDoc(doc(firestoreDb, 'customers', customerId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `customers/${customerId}`);
  }
}

export function sanitizeStockTransferForCloud(tr: StockTransfer) {
  const id = safeId(tr.id, 'TRF');
  return stripUndefined({
    id,
    productId: clampStr(tr.productId, 128),
    targetProductId: tr.targetProductId ? clampStr(tr.targetProductId, 128) : undefined,
    sku: clampStr(tr.sku, 64),
    productName: clampStr(tr.productName, 140) || 'Product',
    fromBranch: tr.fromBranch === 'branch2' ? 'branch2' : 'branch1',
    toBranch: tr.toBranch === 'branch2' ? 'branch2' : 'branch1',
    qty: Math.max(1, clampNum(tr.qty, 1, 1_000_000, 1)),
    sharedStock: typeof tr.sharedStock === 'boolean' ? tr.sharedStock : undefined,
    note: tr.note ? clampStr(tr.note, 500) : undefined,
    transferredByUserId: clampStr(tr.transferredByUserId, 128) || 'unknown',
    transferredByName: tr.transferredByName ? clampStr(tr.transferredByName, 120) : undefined,
    createdAt: clampStr(tr.createdAt, 64) || new Date().toISOString(),
    serverUpdatedAt: serverTimestamp(),
  });
}

export function sanitizeSupplierForCloud(s: Supplier) {
  const id = safeId(s.id, 'SUP');
  const now = new Date().toISOString();
  return stripUndefined({
    id,
    name: clampStr(s.name, 140) || 'Supplier',
    phone: clampStr(s.phone, 80),
    address: clampStr(s.address, 300),
    notes: clampStr(s.notes, 500),
    createdAt: clampStr(s.createdAt, 64) || now,
    updatedAt: clampStr(s.updatedAt, 64) || now,
    serverUpdatedAt: serverTimestamp(),
  });
}

export function sanitizeStockInForCloud(rec: StockInRecord) {
  const id = safeId(rec.id, 'STI');
  const qty = Math.max(1, clampNum(rec.qty, 1, 1_000_000, 1));
  const unitCost = clampNum(rec.unitCost, 0, 1_000_000_000, 0);
  const validBranch: ProductBranchScope =
    rec.branch === 'branch1' || rec.branch === 'branch2' ? rec.branch : 'both';
  return stripUndefined({
    id,
    supplierId: rec.supplierId ? clampStr(rec.supplierId, 128) : null,
    supplierName: clampStr(rec.supplierName, 140) || 'Supplier',
    productId: clampStr(rec.productId, 128),
    sku: clampStr(rec.sku, 64),
    productName: clampStr(rec.productName, 140) || 'Product',
    branch: validBranch,
    qty,
    unitCost,
    totalCost: Math.min(10_000_000_000, qty * unitCost),
    previousCostPrice: clampNum(rec.previousCostPrice, 0, 1_000_000_000, 0),
    costUpdated: Boolean(rec.costUpdated),
    purchasedDate: clampStr(rec.purchasedDate, 32) || new Date().toISOString().slice(0, 10),
    note: rec.note ? clampStr(rec.note, 500) : undefined,
    recordedByUserId: clampStr(rec.recordedByUserId, 128) || 'unknown',
    recordedByName: rec.recordedByName ? clampStr(rec.recordedByName, 120) : undefined,
    createdAt: clampStr(rec.createdAt, 64) || new Date().toISOString(),
    serverUpdatedAt: serverTimestamp(),
  });
}

export async function recordCreditPaymentCloud(
  invoice: SaleInvoice,
  amount: number,
  method: PaymentMethod,
  note: string,
  session: AuthSession,
): Promise<SaleInvoice> {
  const currentDue = Math.max(0, Math.round(Number(invoice.balanceDue) || 0));
  const payAmt = Math.min(currentDue, Math.max(0, Math.round(amount)));
  if (payAmt <= 0) return invoice;

  const now = new Date().toISOString();
  const nextReceived = Math.min(invoice.total, Math.round((invoice.amountReceived || 0) + payAmt));
  const nextDue = Math.max(0, invoice.total - nextReceived);
  const nextStatus: SalePaymentStatus =
    nextDue === 0 ? 'paid' : nextReceived > 0 ? 'partial' : 'unpaid';

  const prevPayments = Array.isArray(invoice.payments) ? invoice.payments : [];
  const nextPayments = [...prevPayments, { method, amount: payAmt }];
  const cashAmount = nextPayments
    .filter((p) => p.method === 'cash')
    .reduce((sum, p) => sum + p.amount, 0);
  const payAmount = nextPayments
    .filter((p) => p.method !== 'cash')
    .reduce((sum, p) => sum + p.amount, 0);

  const prevHistory = Array.isArray(invoice.paymentHistory) ? invoice.paymentHistory : [];
  const newEntry: CreditPaymentRecord = {
    id: generateId('PAY'),
    amount: payAmt,
    method,
    paidAt: now,
    note: note.trim() || undefined,
    recordedByName: session.displayName,
  };

  const updated: SaleInvoice = {
    ...invoice,
    payments: nextPayments,
    cashAmount,
    payAmount,
    amountReceived: nextReceived,
    changeAmount: 0,
    balanceDue: nextDue,
    paymentStatus: nextStatus,
    paymentHistory: [...prevHistory, newEntry],
  };

  try {
    await setDoc(doc(firestoreDb, 'sales', invoice.id), sanitizeSaleForCloud(updated));
    return updated;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `sales/${invoice.id}`);
  }
}

export async function createStockTransferCloud(
  payload: {
    sourceProduct: Product;
    fromBranch: ShopBranch;
    toBranch: ShopBranch;
    qty: number;
    note?: string;
  },
  allProducts: Product[],
  session: AuthSession,
): Promise<StockTransfer> {
  const { sourceProduct, fromBranch, toBranch } = payload;
  const qty = Math.max(1, Math.round(payload.qty));
  if (fromBranch === toBranch) {
    throw new Error('Source and destination branches must be different.');
  }
  const now = new Date().toISOString();
  const isShared = (sourceProduct.branch ?? 'both') === 'both';
  const batch = writeBatch(firestoreDb);
  let targetProductId: string | undefined;

  if (!isShared) {
    // Decrement source branch product stock
    batch.update(doc(firestoreDb, 'products', sourceProduct.id), {
      stock: Math.max(0, sourceProduct.stock - qty),
      updatedAt: now,
      serverUpdatedAt: serverTimestamp(),
    });

    // Find matching destination-branch product by SKU
    const normSku = sourceProduct.sku.trim().toLowerCase();
    const existingTarget = normSku
      ? allProducts.find(
          (p) =>
            p.id !== sourceProduct.id &&
            p.branch === toBranch &&
            p.sku.trim().toLowerCase() === normSku,
        )
      : undefined;

    if (existingTarget) {
      targetProductId = existingTarget.id;
      batch.update(doc(firestoreDb, 'products', existingTarget.id), {
        stock: Math.min(1_000_000, existingTarget.stock + qty),
        updatedAt: now,
        serverUpdatedAt: serverTimestamp(),
      });
    } else {
      const cloned: Product = {
        ...sourceProduct,
        id: generateId('PRD'),
        branch: toBranch,
        stock: qty,
        imei: '',
        imei2: '',
        stockInDate: now,
        lastSoldAt: undefined,
        createdAt: now,
        updatedAt: now,
      };
      targetProductId = cloned.id;
      batch.set(doc(firestoreDb, 'products', cloned.id), sanitizeProductForCloud(cloned));
    }
  }

  const transfer: StockTransfer = {
    id: generateId('TRF'),
    productId: sourceProduct.id,
    targetProductId,
    sku: sourceProduct.sku,
    productName: sourceProduct.name,
    fromBranch,
    toBranch,
    qty,
    sharedStock: isShared,
    note: payload.note?.trim() || undefined,
    transferredByUserId: session.userId,
    transferredByName: session.displayName,
    createdAt: now,
  };
  batch.set(
    doc(firestoreDb, 'stockTransfers', transfer.id),
    sanitizeStockTransferForCloud(transfer),
  );

  try {
    await batch.commit();
    return transfer;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `stockTransfers/${transfer.id}`);
  }
}

export async function deleteStockTransferCloud(transferId: string): Promise<void> {
  try {
    await deleteDoc(doc(firestoreDb, 'stockTransfers', transferId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `stockTransfers/${transferId}`);
  }
}

export async function saveSupplierCloud(supplier: Supplier): Promise<void> {
  try {
    await setDoc(doc(firestoreDb, 'suppliers', supplier.id), sanitizeSupplierForCloud(supplier));
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `suppliers/${supplier.id}`);
  }
}

export async function deleteSupplierCloud(supplierId: string): Promise<void> {
  try {
    await deleteDoc(doc(firestoreDb, 'suppliers', supplierId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `suppliers/${supplierId}`);
  }
}

export async function recordStockInCloud(
  payload: {
    supplierId?: string | null;
    supplierName: string;
    product: Product;
    qty: number;
    unitCost: number;
    purchasedDate: string;
    note?: string;
    updateCostPrice: boolean;
    syncCostBySku: boolean;
  },
  allProducts: Product[],
  session: AuthSession,
): Promise<StockInRecord> {
  const { product, supplierId, supplierName, purchasedDate, note, updateCostPrice, syncCostBySku } =
    payload;
  const qty = Math.max(1, Math.round(payload.qty));
  const unitCost = clampNum(payload.unitCost, 0, 1_000_000_000, product.costPrice);
  const now = new Date().toISOString();
  const costChanged = updateCostPrice && unitCost !== product.costPrice;
  const batch = writeBatch(firestoreDb);

  const productPatch: Record<string, unknown> = {
    stock: Math.min(1_000_000, product.stock + qty),
    stockInDate: purchasedDate || now,
    updatedAt: now,
    serverUpdatedAt: serverTimestamp(),
  };
  if (costChanged) {
    productPatch.costPrice = unitCost;
  }
  batch.update(doc(firestoreDb, 'products', product.id), productPatch);

  if (costChanged) {
    const entry: PriceChangeEntry = {
      id: generateId('PRC'),
      productId: product.id,
      sku: product.sku,
      productName: product.name,
      branch: product.branch ?? 'both',
      oldCostPrice: product.costPrice,
      newCostPrice: unitCost,
      oldSellPrice: product.sellPrice,
      newSellPrice: product.sellPrice,
      reason: `Stock-In from ${supplierName.trim() || 'Supplier'}`,
      changedByUserId: session.userId,
      changedByName: session.displayName,
      changedAt: now,
    };
    batch.set(doc(firestoreDb, 'priceHistory', entry.id), sanitizePriceHistoryForCloud(entry));

    const normSku = product.sku.trim().toLowerCase();
    if (syncCostBySku && normSku) {
      for (const p of allProducts) {
        if (p.id === product.id) continue;
        if (p.sku.trim().toLowerCase() === normSku && p.costPrice !== unitCost) {
          batch.update(doc(firestoreDb, 'products', p.id), {
            costPrice: unitCost,
            updatedAt: now,
            serverUpdatedAt: serverTimestamp(),
          });
          const synced: PriceChangeEntry = {
            id: generateId('PRC'),
            productId: p.id,
            sku: p.sku,
            productName: p.name,
            branch: p.branch ?? 'both',
            oldCostPrice: p.costPrice,
            newCostPrice: unitCost,
            oldSellPrice: p.sellPrice,
            newSellPrice: p.sellPrice,
            reason: 'Auto-synced cost by SKU (Stock-In)',
            changedByUserId: session.userId,
            changedByName: session.displayName,
            changedAt: now,
          };
          batch.set(doc(firestoreDb, 'priceHistory', synced.id), sanitizePriceHistoryForCloud(synced));
        }
      }
    }
  }

  const record: StockInRecord = {
    id: generateId('STI'),
    supplierId: supplierId ?? null,
    supplierName: supplierName.trim() || 'Supplier',
    productId: product.id,
    sku: product.sku,
    productName: product.name,
    branch: product.branch ?? 'both',
    qty,
    unitCost,
    totalCost: Math.min(10_000_000_000, qty * unitCost),
    previousCostPrice: product.costPrice,
    costUpdated: costChanged,
    purchasedDate: purchasedDate || now.slice(0, 10),
    note: note?.trim() || undefined,
    recordedByUserId: session.userId,
    recordedByName: session.displayName,
    createdAt: now,
  };
  batch.set(doc(firestoreDb, 'stockIns', record.id), sanitizeStockInForCloud(record));

  try {
    await batch.commit();
    return record;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `stockIns/${record.id}`);
  }
}

export async function deleteStockInCloud(stockInId: string): Promise<void> {
  try {
    await deleteDoc(doc(firestoreDb, 'stockIns', stockInId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `stockIns/${stockInId}`);
  }
}

// Explicit Owner action: upload a backup JSON or seed dataset to Firestore in safe chunks
export async function importDatabaseToCloud(nextDb: ShopDatabase): Promise<void> {
  const ops: Array<{ col: string; id: string; data: Record<string, unknown> }> = [];
  ops.push({ col: 'settings', id: 'shop', data: sanitizeSettingsForCloud(nextDb.settings) });

  for (const p of nextDb.products) {
    const clean = sanitizeProductForCloud(p);
    ops.push({ col: 'products', id: String(clean.id), data: clean });
  }
  for (const s of nextDb.sales) {
    const clean = sanitizeSaleForCloud(s);
    ops.push({ col: 'sales', id: String(clean.id), data: clean });
  }
  for (const r of nextDb.repairs) {
    const clean = sanitizeRepairForCloud(r);
    ops.push({ col: 'repairs', id: String(clean.id), data: clean });
  }
  for (const c of nextDb.customers) {
    const clean = sanitizeCustomerForCloud(c);
    ops.push({ col: 'customers', id: String(clean.id), data: clean });
  }
  for (const e of nextDb.expenses ?? []) {
    const clean = sanitizeExpenseForCloud(e);
    ops.push({ col: 'expenses', id: String(clean.id), data: clean });
  }
  for (const h of nextDb.priceHistory ?? []) {
    const clean = sanitizePriceHistoryForCloud(h);
    ops.push({ col: 'priceHistory', id: String(clean.id), data: clean });
  }
  for (const tr of nextDb.stockTransfers ?? []) {
    const clean = sanitizeStockTransferForCloud(tr);
    ops.push({ col: 'stockTransfers', id: String(clean.id), data: clean });
  }
  for (const sup of nextDb.suppliers ?? []) {
    const clean = sanitizeSupplierForCloud(sup);
    ops.push({ col: 'suppliers', id: String(clean.id), data: clean });
  }
  for (const si of nextDb.stockIns ?? []) {
    const clean = sanitizeStockInForCloud(si);
    ops.push({ col: 'stockIns', id: String(clean.id), data: clean });
  }

  ops.push({
    col: 'counters',
    id: 'sequences',
    data: {
      lastInvoiceSeq: Math.max(
        nextDb.lastInvoiceSeq ?? 0,
        getMaxSequence('WM', nextDb.sales.map((s) => s.invoiceNo)),
      ),
      lastRepairSeq: Math.max(
        nextDb.lastRepairSeq ?? 0,
        getMaxSequence('RP', nextDb.repairs.map((r) => r.ticketNo)),
      ),
      serverUpdatedAt: serverTimestamp(),
    },
  });

  const CHUNK = 400;
  for (let i = 0; i < ops.length; i += CHUNK) {
    const batch = writeBatch(firestoreDb);
    for (const item of ops.slice(i, i + CHUNK)) {
      batch.set(doc(collection(firestoreDb, item.col), item.id), item.data);
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'batch_import');
    }
  }
}
