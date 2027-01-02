import type { Product, ProductCategory, ProductImageKey } from '../types/shop';

export interface CatalogModelPreset {
  brand: string;
  name: string;
  category: ProductCategory;
  defaultRam?: string;
  defaultStorage?: string;
  imageKey: ProductImageKey;
}

export const CATALOG_MODELS: CatalogModelPreset[] = [
  // Apple iPhone
  { brand: 'Apple', name: 'iPhone 17 Pro Max', category: 'phone', defaultRam: '12GB', defaultStorage: '256GB', imageKey: 'iphone' },
  { brand: 'Apple', name: 'iPhone 17 Pro', category: 'phone', defaultRam: '12GB', defaultStorage: '256GB', imageKey: 'iphone' },
  { brand: 'Apple', name: 'iPhone 17 Air', category: 'phone', defaultRam: '8GB', defaultStorage: '256GB', imageKey: 'iphone' },
  { brand: 'Apple', name: 'iPhone 17', category: 'phone', defaultRam: '8GB', defaultStorage: '128GB', imageKey: 'iphone' },
  { brand: 'Apple', name: 'iPhone 16 Pro Max', category: 'phone', defaultRam: '8GB', defaultStorage: '256GB', imageKey: 'iphone' },
  { brand: 'Apple', name: 'iPhone 16 Pro', category: 'phone', defaultRam: '8GB', defaultStorage: '128GB', imageKey: 'iphone' },
  { brand: 'Apple', name: 'iPhone 16 Plus', category: 'phone', defaultRam: '8GB', defaultStorage: '128GB', imageKey: 'iphone' },
  { brand: 'Apple', name: 'iPhone 16', category: 'phone', defaultRam: '8GB', defaultStorage: '128GB', imageKey: 'iphone' },
  { brand: 'Apple', name: 'iPhone 16e', category: 'phone', defaultRam: '8GB', defaultStorage: '128GB', imageKey: 'iphone' },
  { brand: 'Apple', name: 'iPhone 15 Pro Max', category: 'phone', defaultRam: '8GB', defaultStorage: '256GB', imageKey: 'iphone' },
  { brand: 'Apple', name: 'iPhone 15 Pro', category: 'phone', defaultRam: '8GB', defaultStorage: '128GB', imageKey: 'iphone' },
  { brand: 'Apple', name: 'iPhone 15 Plus', category: 'phone', defaultRam: '6GB', defaultStorage: '128GB', imageKey: 'iphone' },
  { brand: 'Apple', name: 'iPhone 15', category: 'phone', defaultRam: '6GB', defaultStorage: '128GB', imageKey: 'iphone' },
  { brand: 'Apple', name: 'iPhone 14 Pro Max', category: 'phone', defaultRam: '6GB', defaultStorage: '256GB', imageKey: 'iphone' },
  { brand: 'Apple', name: 'iPhone 14 Pro', category: 'phone', defaultRam: '6GB', defaultStorage: '128GB', imageKey: 'iphone' },
  { brand: 'Apple', name: 'iPhone 14', category: 'phone', defaultRam: '6GB', defaultStorage: '128GB', imageKey: 'iphone' },
  { brand: 'Apple', name: 'iPhone 13 Pro Max', category: 'phone', defaultRam: '6GB', defaultStorage: '256GB', imageKey: 'iphone' },
  { brand: 'Apple', name: 'iPhone 13', category: 'phone', defaultRam: '4GB', defaultStorage: '128GB', imageKey: 'iphone' },
  { brand: 'Apple', name: 'iPhone 12', category: 'phone', defaultRam: '4GB', defaultStorage: '128GB', imageKey: 'iphone' },
  { brand: 'Apple', name: 'iPhone 11', category: 'phone', defaultRam: '4GB', defaultStorage: '128GB', imageKey: 'iphone' },

  // Samsung
  { brand: 'Samsung', name: 'Galaxy S26 Ultra', category: 'phone', defaultRam: '12GB', defaultStorage: '256GB', imageKey: 'samsung' },
  { brand: 'Samsung', name: 'Galaxy S26+', category: 'phone', defaultRam: '12GB', defaultStorage: '256GB', imageKey: 'samsung' },
  { brand: 'Samsung', name: 'Galaxy S26', category: 'phone', defaultRam: '12GB', defaultStorage: '128GB', imageKey: 'samsung' },
  { brand: 'Samsung', name: 'Galaxy S25 Ultra', category: 'phone', defaultRam: '12GB', defaultStorage: '256GB', imageKey: 'samsung' },
  { brand: 'Samsung', name: 'Galaxy S25+', category: 'phone', defaultRam: '12GB', defaultStorage: '256GB', imageKey: 'samsung' },
  { brand: 'Samsung', name: 'Galaxy S25', category: 'phone', defaultRam: '12GB', defaultStorage: '128GB', imageKey: 'samsung' },
  { brand: 'Samsung', name: 'Galaxy S24 Ultra', category: 'phone', defaultRam: '12GB', defaultStorage: '256GB', imageKey: 'samsung' },
  { brand: 'Samsung', name: 'Galaxy S24 FE', category: 'phone', defaultRam: '8GB', defaultStorage: '256GB', imageKey: 'samsung' },
  { brand: 'Samsung', name: 'Galaxy S23 Ultra', category: 'phone', defaultRam: '12GB', defaultStorage: '256GB', imageKey: 'samsung' },
  { brand: 'Samsung', name: 'Galaxy Z Fold 7', category: 'phone', defaultRam: '12GB', defaultStorage: '256GB', imageKey: 'samsung' },
  { brand: 'Samsung', name: 'Galaxy Z Flip 7', category: 'phone', defaultRam: '12GB', defaultStorage: '256GB', imageKey: 'samsung' },
  { brand: 'Samsung', name: 'Galaxy Z Fold 6', category: 'phone', defaultRam: '12GB', defaultStorage: '256GB', imageKey: 'samsung' },
  { brand: 'Samsung', name: 'Galaxy Z Flip 6', category: 'phone', defaultRam: '12GB', defaultStorage: '256GB', imageKey: 'samsung' },
  { brand: 'Samsung', name: 'Galaxy A56 5G', category: 'phone', defaultRam: '8GB', defaultStorage: '256GB', imageKey: 'samsung' },
  { brand: 'Samsung', name: 'Galaxy A55 5G', category: 'phone', defaultRam: '8GB', defaultStorage: '256GB', imageKey: 'samsung' },
  { brand: 'Samsung', name: 'Galaxy A36 5G', category: 'phone', defaultRam: '8GB', defaultStorage: '128GB', imageKey: 'samsung' },
  { brand: 'Samsung', name: 'Galaxy A35 5G', category: 'phone', defaultRam: '8GB', defaultStorage: '128GB', imageKey: 'samsung' },
  { brand: 'Samsung', name: 'Galaxy A26 5G', category: 'phone', defaultRam: '6GB', defaultStorage: '128GB', imageKey: 'samsung' },
  { brand: 'Samsung', name: 'Galaxy A16', category: 'phone', defaultRam: '4GB', defaultStorage: '128GB', imageKey: 'samsung' },
  { brand: 'Samsung', name: 'Galaxy A06', category: 'phone', defaultRam: '4GB', defaultStorage: '64GB', imageKey: 'samsung' },

  // Xiaomi / Redmi / POCO
  { brand: 'Xiaomi', name: 'Xiaomi 15 Ultra', category: 'phone', defaultRam: '16GB', defaultStorage: '512GB', imageKey: 'xiaomi' },
  { brand: 'Xiaomi', name: 'Xiaomi 15 Pro', category: 'phone', defaultRam: '12GB', defaultStorage: '256GB', imageKey: 'xiaomi' },
  { brand: 'Xiaomi', name: 'Xiaomi 15', category: 'phone', defaultRam: '12GB', defaultStorage: '256GB', imageKey: 'xiaomi' },
  { brand: 'Xiaomi', name: 'Xiaomi 14T Pro', category: 'phone', defaultRam: '12GB', defaultStorage: '512GB', imageKey: 'xiaomi' },
  { brand: 'Xiaomi', name: 'Xiaomi 14T', category: 'phone', defaultRam: '12GB', defaultStorage: '256GB', imageKey: 'xiaomi' },
  { brand: 'Xiaomi', name: 'Xiaomi 14 Ultra', category: 'phone', defaultRam: '16GB', defaultStorage: '512GB', imageKey: 'xiaomi' },
  { brand: 'Redmi', name: 'Redmi Note 14 Pro+ 5G', category: 'phone', defaultRam: '12GB', defaultStorage: '256GB', imageKey: 'xiaomi' },
  { brand: 'Redmi', name: 'Redmi Note 14 Pro', category: 'phone', defaultRam: '8GB', defaultStorage: '256GB', imageKey: 'xiaomi' },
  { brand: 'Redmi', name: 'Redmi Note 14', category: 'phone', defaultRam: '8GB', defaultStorage: '256GB', imageKey: 'xiaomi' },
  { brand: 'Redmi', name: 'Redmi Note 13 Pro', category: 'phone', defaultRam: '8GB', defaultStorage: '256GB', imageKey: 'xiaomi' },
  { brand: 'Redmi', name: 'Redmi Note 13', category: 'phone', defaultRam: '8GB', defaultStorage: '128GB', imageKey: 'xiaomi' },
  { brand: 'Redmi', name: 'Redmi 14C', category: 'phone', defaultRam: '6GB', defaultStorage: '128GB', imageKey: 'xiaomi' },
  { brand: 'Redmi', name: 'Redmi 13C', category: 'phone', defaultRam: '6GB', defaultStorage: '128GB', imageKey: 'xiaomi' },
  { brand: 'Redmi', name: 'Redmi A3', category: 'phone', defaultRam: '4GB', defaultStorage: '128GB', imageKey: 'xiaomi' },
  { brand: 'POCO', name: 'POCO X7 Pro', category: 'phone', defaultRam: '12GB', defaultStorage: '256GB', imageKey: 'xiaomi' },
  { brand: 'POCO', name: 'POCO X7', category: 'phone', defaultRam: '8GB', defaultStorage: '256GB', imageKey: 'xiaomi' },
  { brand: 'POCO', name: 'POCO X6 Pro', category: 'phone', defaultRam: '12GB', defaultStorage: '256GB', imageKey: 'xiaomi' },
  { brand: 'POCO', name: 'POCO F6 Pro', category: 'phone', defaultRam: '12GB', defaultStorage: '512GB', imageKey: 'xiaomi' },
  { brand: 'POCO', name: 'POCO M6 Pro', category: 'phone', defaultRam: '8GB', defaultStorage: '256GB', imageKey: 'xiaomi' },

  // OPPO
  { brand: 'OPPO', name: 'Find X8 Pro', category: 'phone', defaultRam: '16GB', defaultStorage: '512GB', imageKey: 'oppo' },
  { brand: 'OPPO', name: 'Reno 13 Pro 5G', category: 'phone', defaultRam: '12GB', defaultStorage: '512GB', imageKey: 'oppo' },
  { brand: 'OPPO', name: 'Reno 13 5G', category: 'phone', defaultRam: '12GB', defaultStorage: '256GB', imageKey: 'oppo' },
  { brand: 'OPPO', name: 'Reno 12 Pro 5G', category: 'phone', defaultRam: '12GB', defaultStorage: '256GB', imageKey: 'oppo' },
  { brand: 'OPPO', name: 'Reno 12 5G', category: 'phone', defaultRam: '12GB', defaultStorage: '256GB', imageKey: 'oppo' },
  { brand: 'OPPO', name: 'Reno 12 F', category: 'phone', defaultRam: '8GB', defaultStorage: '256GB', imageKey: 'oppo' },
  { brand: 'OPPO', name: 'Reno 11 5G', category: 'phone', defaultRam: '8GB', defaultStorage: '256GB', imageKey: 'oppo' },
  { brand: 'OPPO', name: 'OPPO A60', category: 'phone', defaultRam: '8GB', defaultStorage: '256GB', imageKey: 'oppo' },
  { brand: 'OPPO', name: 'OPPO A3 Pro', category: 'phone', defaultRam: '8GB', defaultStorage: '256GB', imageKey: 'oppo' },
  { brand: 'OPPO', name: 'OPPO A3x', category: 'phone', defaultRam: '4GB', defaultStorage: '128GB', imageKey: 'oppo' },

  // vivo
  { brand: 'vivo', name: 'vivo X200 Pro', category: 'phone', defaultRam: '16GB', defaultStorage: '512GB', imageKey: 'oppo' },
  { brand: 'vivo', name: 'vivo V40 Pro', category: 'phone', defaultRam: '12GB', defaultStorage: '512GB', imageKey: 'oppo' },
  { brand: 'vivo', name: 'vivo V40', category: 'phone', defaultRam: '12GB', defaultStorage: '256GB', imageKey: 'oppo' },
  { brand: 'vivo', name: 'vivo V30', category: 'phone', defaultRam: '12GB', defaultStorage: '256GB', imageKey: 'oppo' },
  { brand: 'vivo', name: 'vivo Y28', category: 'phone', defaultRam: '8GB', defaultStorage: '256GB', imageKey: 'oppo' },
  { brand: 'vivo', name: 'vivo Y19s', category: 'phone', defaultRam: '6GB', defaultStorage: '128GB', imageKey: 'oppo' },
  { brand: 'vivo', name: 'vivo Y03', category: 'phone', defaultRam: '4GB', defaultStorage: '64GB', imageKey: 'oppo' },

  // realme
  { brand: 'realme', name: 'realme GT 6', category: 'phone', defaultRam: '12GB', defaultStorage: '256GB', imageKey: 'oppo' },
  { brand: 'realme', name: 'realme 13 Pro+', category: 'phone', defaultRam: '12GB', defaultStorage: '256GB', imageKey: 'oppo' },
  { brand: 'realme', name: 'realme 13 5G', category: 'phone', defaultRam: '8GB', defaultStorage: '256GB', imageKey: 'oppo' },
  { brand: 'realme', name: 'realme 12', category: 'phone', defaultRam: '8GB', defaultStorage: '256GB', imageKey: 'oppo' },
  { brand: 'realme', name: 'realme C67', category: 'phone', defaultRam: '8GB', defaultStorage: '128GB', imageKey: 'oppo' },
  { brand: 'realme', name: 'realme C63', category: 'phone', defaultRam: '6GB', defaultStorage: '128GB', imageKey: 'oppo' },

  // Honor / Huawei / Infinix / Tecno / OnePlus / Google
  { brand: 'Honor', name: 'Honor Magic7 Pro', category: 'phone', defaultRam: '12GB', defaultStorage: '512GB', imageKey: 'samsung' },
  { brand: 'Honor', name: 'Honor 200 Pro', category: 'phone', defaultRam: '12GB', defaultStorage: '512GB', imageKey: 'samsung' },
  { brand: 'Honor', name: 'Honor X9c', category: 'phone', defaultRam: '12GB', defaultStorage: '256GB', imageKey: 'samsung' },
  { brand: 'Honor', name: 'Honor X7c', category: 'phone', defaultRam: '8GB', defaultStorage: '256GB', imageKey: 'samsung' },
  { brand: 'Huawei', name: 'Huawei Pura 70 Ultra', category: 'phone', defaultRam: '16GB', defaultStorage: '512GB', imageKey: 'samsung' },
  { brand: 'Huawei', name: 'Huawei Nova 13', category: 'phone', defaultRam: '12GB', defaultStorage: '256GB', imageKey: 'samsung' },
  { brand: 'OnePlus', name: 'OnePlus 13', category: 'phone', defaultRam: '12GB', defaultStorage: '256GB', imageKey: 'samsung' },
  { brand: 'OnePlus', name: 'OnePlus 12', category: 'phone', defaultRam: '12GB', defaultStorage: '256GB', imageKey: 'samsung' },
  { brand: 'OnePlus', name: 'OnePlus Nord 4', category: 'phone', defaultRam: '12GB', defaultStorage: '256GB', imageKey: 'samsung' },
  { brand: 'Infinix', name: 'Infinix Note 40 Pro', category: 'phone', defaultRam: '8GB', defaultStorage: '256GB', imageKey: 'xiaomi' },
  { brand: 'Infinix', name: 'Infinix Hot 50 Pro+', category: 'phone', defaultRam: '8GB', defaultStorage: '256GB', imageKey: 'xiaomi' },
  { brand: 'Tecno', name: 'Tecno Camon 30', category: 'phone', defaultRam: '8GB', defaultStorage: '256GB', imageKey: 'xiaomi' },
  { brand: 'Tecno', name: 'Tecno Spark 30 Pro', category: 'phone', defaultRam: '8GB', defaultStorage: '128GB', imageKey: 'xiaomi' },
  { brand: 'Google', name: 'Pixel 9 Pro XL', category: 'phone', defaultRam: '16GB', defaultStorage: '256GB', imageKey: 'samsung' },
  { brand: 'Google', name: 'Pixel 9 Pro', category: 'phone', defaultRam: '16GB', defaultStorage: '128GB', imageKey: 'samsung' },
  { brand: 'Google', name: 'Pixel 9', category: 'phone', defaultRam: '12GB', defaultStorage: '128GB', imageKey: 'samsung' },

  // Tablets
  { brand: 'Apple', name: 'iPad Pro 13" (M4)', category: 'tablet', defaultRam: '8GB', defaultStorage: '256GB', imageKey: 'iphone' },
  { brand: 'Apple', name: 'iPad Pro 11" (M4)', category: 'tablet', defaultRam: '8GB', defaultStorage: '256GB', imageKey: 'iphone' },
  { brand: 'Apple', name: 'iPad Air 11" (M2)', category: 'tablet', defaultRam: '8GB', defaultStorage: '128GB', imageKey: 'iphone' },
  { brand: 'Apple', name: 'iPad 10th Gen', category: 'tablet', defaultRam: '4GB', defaultStorage: '64GB', imageKey: 'iphone' },
  { brand: 'Apple', name: 'iPad mini (A17 Pro)', category: 'tablet', defaultRam: '8GB', defaultStorage: '128GB', imageKey: 'iphone' },
  { brand: 'Samsung', name: 'Galaxy Tab S10 Ultra', category: 'tablet', defaultRam: '12GB', defaultStorage: '256GB', imageKey: 'samsung' },
  { brand: 'Samsung', name: 'Galaxy Tab S9 FE', category: 'tablet', defaultRam: '6GB', defaultStorage: '128GB', imageKey: 'samsung' },
  { brand: 'Samsung', name: 'Galaxy Tab A9+', category: 'tablet', defaultRam: '4GB', defaultStorage: '64GB', imageKey: 'samsung' },
  { brand: 'Xiaomi', name: 'Xiaomi Pad 7 Pro', category: 'tablet', defaultRam: '8GB', defaultStorage: '256GB', imageKey: 'xiaomi' },
  { brand: 'Xiaomi', name: 'Xiaomi Pad 6', category: 'tablet', defaultRam: '8GB', defaultStorage: '128GB', imageKey: 'xiaomi' },
  { brand: 'Redmi', name: 'Redmi Pad SE', category: 'tablet', defaultRam: '6GB', defaultStorage: '128GB', imageKey: 'xiaomi' },
  { brand: 'OPPO', name: 'OPPO Pad 3', category: 'tablet', defaultRam: '8GB', defaultStorage: '128GB', imageKey: 'oppo' },

  // Accessories
  { brand: 'Apple', name: 'AirPods Pro (2nd Gen)', category: 'accessory', defaultStorage: 'USB-C MagSafe', imageKey: 'accessory' },
  { brand: 'Apple', name: 'AirPods 4 (ANC)', category: 'accessory', defaultStorage: 'USB-C', imageKey: 'accessory' },
  { brand: 'Apple', name: 'Apple 20W USB-C Adapter', category: 'accessory', defaultStorage: '20W Original', imageKey: 'accessory' },
  { brand: 'Apple', name: 'USB-C Charge Cable (1m)', category: 'accessory', defaultStorage: '60W Braided', imageKey: 'accessory' },
  { brand: 'Apple', name: 'MagSafe Charger', category: 'accessory', defaultStorage: '25W Wireless', imageKey: 'accessory' },
  { brand: 'Samsung', name: 'Galaxy Buds3 Pro', category: 'accessory', defaultStorage: 'ANC Wireless', imageKey: 'accessory' },
  { brand: 'Samsung', name: 'Samsung 45W PD Adapter', category: 'accessory', defaultStorage: '45W Super Fast', imageKey: 'accessory' },
  { brand: 'Samsung', name: 'Samsung 25W Adapter', category: 'accessory', defaultStorage: '25W USB-C', imageKey: 'accessory' },
  { brand: 'Anker', name: 'Anker Nano II 65W GaN Charger', category: 'accessory', defaultStorage: '65W GaN USB-C', imageKey: 'accessory' },
  { brand: 'Anker', name: 'Anker PowerCore 20000mAh', category: 'accessory', defaultStorage: '20000mAh PD', imageKey: 'accessory' },
  { brand: 'Anker', name: 'Anker Soundcore Earbuds', category: 'accessory', defaultStorage: 'Bluetooth ANC', imageKey: 'accessory' },
  { brand: 'Baseus', name: 'Baseus 65W GaN Charger', category: 'accessory', defaultStorage: '65W 3-Port', imageKey: 'accessory' },
  { brand: 'Baseus', name: 'Baseus 100W USB-C Cable', category: 'accessory', defaultStorage: '100W / 2m', imageKey: 'accessory' },
  { brand: 'Baseus', name: 'Baseus Power Bank 10000mAh', category: 'accessory', defaultStorage: '10000mAh 20W', imageKey: 'accessory' },
  { brand: 'UGREEN', name: 'UGREEN Nexode 65W Charger', category: 'accessory', defaultStorage: '65W GaN', imageKey: 'accessory' },
  { brand: 'UGREEN', name: 'UGREEN USB-C to Lightning', category: 'accessory', defaultStorage: 'MFi / 1m', imageKey: 'accessory' },
  { brand: 'JBL', name: 'JBL Flip 6 Bluetooth Speaker', category: 'accessory', defaultStorage: 'IP67 Portable', imageKey: 'accessory' },
  { brand: 'Generic', name: 'Tempered Glass Screen Protector', category: 'accessory', defaultStorage: 'Full Glue 9H', imageKey: 'accessory' },
  { brand: 'Generic', name: 'MagSafe Silicone Case', category: 'accessory', defaultStorage: 'Shockproof', imageKey: 'accessory' },
  { brand: 'Generic', name: 'Clear Anti-Yellow Case', category: 'accessory', defaultStorage: 'TPU Soft Case', imageKey: 'accessory' },
];

export const CATALOG_RAM_OPTIONS = ['4GB', '6GB', '8GB', '12GB', '16GB', '24GB'];

export const CATALOG_STORAGE_OPTIONS = [
  '64GB',
  '128GB',
  '256GB',
  '512GB',
  '1TB',
  '20W',
  '25W',
  '30W',
  '45W',
  '65W GaN',
  '100W',
  '10000mAh',
  '20000mAh',
];

export const CATALOG_COLOR_OPTIONS = [
  'Black',
  'White',
  'Silver',
  'Gray',
  'Titanium Black',
  'Natural Titanium',
  'Desert Titanium',
  'White Titanium',
  'Blue',
  'Midnight',
  'Starlight',
  'Green',
  'Gold',
  'Purple',
  'Pink',
  'Coral',
  'Bronze',
  'Clear',
];

export function mergeUniqueOptions(primary: string[], secondary: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of [...primary, ...secondary]) {
    const clean = raw.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

export function getCatalogBrands(existingProducts: Product[] = []): string[] {
  const fromCatalog = CATALOG_MODELS.map((m) => m.brand);
  const fromProducts = existingProducts.map((p) => p.brand);
  return mergeUniqueOptions(fromProducts, fromCatalog);
}

export function getCatalogModelsGrouped(
  existingProducts: Product[] = [],
  categoryFilter?: ProductCategory,
  brandFilter?: string,
): Array<{ brand: string; items: CatalogModelPreset[] }> {
  const normBrand = brandFilter?.trim().toLowerCase() || '';
  const seen = new Set<string>();
  const combined: CatalogModelPreset[] = [];

  for (const p of existingProducts) {
    if (categoryFilter && p.category !== categoryFilter) continue;
    if (normBrand && p.brand.trim().toLowerCase() !== normBrand) continue;
    const key = `${p.brand.trim().toLowerCase()}::${p.name.trim().toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    combined.push({
      brand: p.brand,
      name: p.name,
      category: p.category,
      defaultRam: p.ram || undefined,
      defaultStorage: p.storage || undefined,
      imageKey: p.imageKey,
    });
  }

  for (const m of CATALOG_MODELS) {
    if (categoryFilter && m.category !== categoryFilter) continue;
    if (normBrand && m.brand.trim().toLowerCase() !== normBrand) continue;
    const key = `${m.brand.trim().toLowerCase()}::${m.name.trim().toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    combined.push(m);
  }

  const groupMap = new Map<string, CatalogModelPreset[]>();
  for (const item of combined) {
    const existing = groupMap.get(item.brand) ?? [];
    existing.push(item);
    groupMap.set(item.brand, existing);
  }

  return Array.from(groupMap.entries()).map(([brand, items]) => ({ brand, items }));
}

export function suggestImageKeyForBrand(
  brand: string,
  category: ProductCategory,
): ProductImageKey {
  if (category === 'accessory') return 'accessory';
  const b = brand.trim().toLowerCase();
  if (b.includes('apple') || b.includes('iphone') || b.includes('ipad')) return 'iphone';
  if (b.includes('samsung') || b.includes('honor') || b.includes('huawei') || b.includes('google') || b.includes('oneplus')) {
    return 'samsung';
  }
  if (b.includes('xiaomi') || b.includes('redmi') || b.includes('poco') || b.includes('infinix') || b.includes('tecno')) {
    return 'xiaomi';
  }
  if (b.includes('oppo') || b.includes('vivo') || b.includes('realme')) return 'oppo';
  return 'iphone';
}

export function buildSkuSuggestion(brand: string, name: string, storage?: string): string {
  const brandCode = brand.replace(/[^a-zA-Z0-9]/g, '').slice(0, 2).toUpperCase() || 'WM';
  const nameTokens = name
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const shortName = nameTokens
    .slice(0, 3)
    .map((tok) => (/^\d+$/.test(tok) ? tok : tok.slice(0, 2).toUpperCase()))
    .join('');
  const storageCode = (storage ?? '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .replace(/GB$/i, '')
    .slice(0, 4)
    .toUpperCase();
  return [brandCode, shortName || 'ITEM', storageCode].filter(Boolean).join('-');
}
