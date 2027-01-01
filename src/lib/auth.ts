import type {
  AuthSession,
  Product,
  ProductBranchScope,
  ShopBranch,
  UserAccount,
} from '../types/shop';

const PBKDF2_ITERATIONS = 100_000;
const SALT_BYTES = 16;
const HASH_BITS = 256;

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const len = Math.floor(clean.length / 2);
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constantTimeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidUsername(raw: string): boolean {
  const norm = normalizeUsername(raw);
  return /^[a-z0-9._-]{3,32}$/.test(norm);
}

export function generateSaltHex(): string {
  const bytes = new Uint8Array(SALT_BYTES);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

export async function hashPassword(password: string, saltHex: string): Promise<string> {
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const saltBytes = hexToBytes(saltHex);
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes.buffer as ArrayBuffer,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    HASH_BITS,
  );
  return bytesToHex(new Uint8Array(derivedBits));
}

export async function verifyPassword(
  password: string,
  saltHex: string,
  expectedHashHex: string,
): Promise<boolean> {
  if (!password || !saltHex || !expectedHashHex) return false;
  const computed = await hashPassword(password, saltHex);
  return constantTimeEqualHex(computed, expectedHashHex);
}

export async function createUserCredentials(password: string): Promise<{
  passwordSalt: string;
  passwordHash: string;
}> {
  const passwordSalt = generateSaltHex();
  const passwordHash = await hashPassword(password, passwordSalt);
  return { passwordSalt, passwordHash };
}

export function createSessionFromUser(user: UserAccount): AuthSession {
  return {
    userId: user.id,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    branch: user.branch,
    loggedInAt: new Date().toISOString(),
  };
}

export function isProductVisibleToBranch(
  product: Pick<Product, 'branch'>,
  branch: ShopBranch,
): boolean {
  const scope: ProductBranchScope = product.branch ?? 'both';
  return scope === 'both' || scope === branch;
}

export function hasOwnerAccess(session: AuthSession | null): boolean {
  return session?.role === 'owner';
}

const SAVED_SESSION_KEY = 'winn_mobile_yangon_session_v1';

interface SavedSessionRecord {
  userId: string;
  loggedInAt: string;
}

export function getSavedSessionUserId(): string | null {
  try {
    const raw = window.localStorage.getItem(SAVED_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedSessionRecord>;
    return typeof parsed.userId === 'string' && parsed.userId ? parsed.userId : null;
  } catch {
    return null;
  }
}

export function savePersistedSession(user: UserAccount): void {
  try {
    const record: SavedSessionRecord = {
      userId: user.id,
      loggedInAt: new Date().toISOString(),
    };
    window.localStorage.setItem(SAVED_SESSION_KEY, JSON.stringify(record));
  } catch {
    // Ignore storage quota or restricted-mode errors
  }
}

export function clearPersistedSession(): void {
  try {
    window.localStorage.removeItem(SAVED_SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function loadPersistedSession(users: UserAccount[]): AuthSession | null {
  try {
    const raw = window.localStorage.getItem(SAVED_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedSessionRecord>;
    if (typeof parsed.userId !== 'string' || !parsed.userId) {
      clearPersistedSession();
      return null;
    }
    const matched = users.find((u) => u.id === parsed.userId && u.active);
    if (!matched) {
      clearPersistedSession();
      return null;
    }
    return {
      userId: matched.id,
      username: matched.username,
      displayName: matched.displayName,
      role: matched.role,
      branch: matched.branch,
      loggedInAt:
        typeof parsed.loggedInAt === 'string'
          ? parsed.loggedInAt
          : new Date().toISOString(),
    };
  } catch {
    clearPersistedSession();
    return null;
  }
}
