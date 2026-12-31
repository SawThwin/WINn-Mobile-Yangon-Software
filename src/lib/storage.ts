import { createHistoricalSampleSales, createSeedDatabase } from '../data/seedData';
import type { ShopDatabase } from '../types/shop';
import { getMaxSequence, nextUniqueSequence } from './format';

const STORAGE_KEY = 'winn_mobile_yangon_db_v1';

export function loadDatabase(): ShopDatabase {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedDatabase();
      saveDatabase(seed);
      return seed;
    }
    const parsed = JSON.parse(raw) as Partial<ShopDatabase>;
    if (!isValidDatabase(parsed)) {
      const seed = createSeedDatabase();
      saveDatabase(seed);
      return seed;
    }
    const db = parsed as ShopDatabase;
    let changed = false;
    let nextSettings = db.settings;
    const isLegacyPlaceholder =
      db.settings.address.includes('Anawrahta Road') ||
      db.settings.phone.includes('09-790 882 110');
    if (isLegacyPlaceholder) {
      const seedSettings = createSeedDatabase().settings;
      nextSettings = {
        ...db.settings,
        shopName: seedSettings.shopName,
        tagline: seedSettings.tagline,
        address: seedSettings.address,
        branch2Address: seedSettings.branch2Address,
        phone: seedSettings.phone,
      };
      changed = true;
    }

    const seedById = new Map(
      createSeedDatabase().products.map((p) => [p.id, p]),
    );
    const nextProducts = db.products.map((p) => {
      if (p.ram !== undefined) return p;
      const slashMatch = /^(\d+(?:GB)?)\s*\/\s*(\d+GB.*)$/i.exec(p.storage.trim());
      if (slashMatch) {
        changed = true;
        const ramValue = slashMatch[1].toUpperCase().endsWith('GB')
          ? slashMatch[1]
          : `${slashMatch[1]}GB`;
        return { ...p, ram: ramValue, storage: slashMatch[2] };
      }
      const seeded = seedById.get(p.id);
      if (seeded?.ram) {
        changed = true;
        return { ...p, ram: seeded.ram };
      }
      return p;
    });

    let nextSales = db.sales;
    let nextVersion = db.version ?? 1;
    if (nextVersion < 2) {
      const existingIds = new Set(db.sales.map((s) => s.id));
      const historical = createHistoricalSampleSales().filter(
        (inv) => !existingIds.has(inv.id),
      );
      if (historical.length > 0) {
        nextSales = [...db.sales, ...historical].sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        );
      }
      nextVersion = 2;
      changed = true;
    }

    // Deduplicate any legacy duplicate invoiceNo / ticketNo and persist monotonic counters
    const seenInvoices = new Set<string>();
    const normalizedSales = nextSales.map((inv) => {
      const key = (inv.invoiceNo || '').trim().toUpperCase();
      if (!key || seenInvoices.has(key)) {
        const { code } = nextUniqueSequence(
          'WM',
          Array.from(seenInvoices),
          db.lastInvoiceSeq ?? 0,
        );
        seenInvoices.add(code.toUpperCase());
        changed = true;
        return { ...inv, invoiceNo: code };
      }
      seenInvoices.add(key);
      return inv;
    });

    const seenTickets = new Set<string>();
    const normalizedRepairs = db.repairs.map((rep) => {
      const key = (rep.ticketNo || '').trim().toUpperCase();
      if (!key || seenTickets.has(key)) {
        const { code } = nextUniqueSequence(
          'RP',
          Array.from(seenTickets),
          db.lastRepairSeq ?? 0,
        );
        seenTickets.add(code.toUpperCase());
        changed = true;
        return { ...rep, ticketNo: code };
      }
      seenTickets.add(key);
      return rep;
    });

    const computedLastInvoiceSeq = Math.max(
      db.lastInvoiceSeq ?? 0,
      getMaxSequence('WM', normalizedSales.map((s) => s.invoiceNo)),
    );
    const computedLastRepairSeq = Math.max(
      db.lastRepairSeq ?? 0,
      getMaxSequence('RP', normalizedRepairs.map((r) => r.ticketNo)),
    );
    if (
      db.lastInvoiceSeq !== computedLastInvoiceSeq ||
      db.lastRepairSeq !== computedLastRepairSeq
    ) {
      changed = true;
    }

    if (changed) {
      const migrated: ShopDatabase = {
        ...db,
        version: nextVersion,
        products: nextProducts,
        sales: normalizedSales,
        repairs: normalizedRepairs,
        settings: nextSettings,
        lastInvoiceSeq: computedLastInvoiceSeq,
        lastRepairSeq: computedLastRepairSeq,
      };
      saveDatabase(migrated);
      return migrated;
    }
    return db;
  } catch {
    return createSeedDatabase();
  }
}

export function saveDatabase(db: ShopDatabase): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Storage quota or privacy mode fallback — ignore silently
  }
}

export function isValidDatabase(value: unknown): value is ShopDatabase {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<ShopDatabase>;
  return (
    Array.isArray(candidate.products) &&
    Array.isArray(candidate.sales) &&
    Array.isArray(candidate.repairs) &&
    Array.isArray(candidate.customers) &&
    typeof candidate.settings === 'object' &&
    candidate.settings !== null &&
    typeof candidate.settings.shopName === 'string'
  );
}
