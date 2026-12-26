import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from "lz-string";

export const PRODUCT_CATEGORIES = ["General", "Food & Drinks", "Clothing", "Beauty", "Electronics", "Home", "Other"] as const;
export type ProductCategory = typeof PRODUCT_CATEGORIES[number];
export type Product = { id: string; name: string; pricePaise: number; description?: string; imageUrl?: string; category?: ProductCategory; stockQuantity?: number };

export function parseProductPrice(value: string): number | null {
  if (!value.trim()) return null;
  const price = Number(value);
  return Number.isFinite(price) && price >= 0 && price <= 10_000_000 ? price : null;
}

export function getMaxOrderQuantity(product: Product): number {
  return product.stockQuantity === undefined ? 99 : Math.min(99, product.stockQuantity);
}

export function isValidImageUrl(value: string): boolean {
  if (!value || value.length > 2048) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !!url.hostname && !url.username && !url.password;
  } catch {
    return false;
  }
}
export type ShopCatalog = { version: 1; shopName: string; whatsapp: string; upiId?: string; shopId?: string; products: Product[] };
export type ProductSort = "featured" | "price-low" | "price-high" | "name";
export function sortProducts(products: Product[], sort: ProductSort): Product[] {
  const copy = [...products];
  if (sort === "price-low") return copy.sort((a, b) => a.pricePaise - b.pricePaise || a.name.localeCompare(b.name));
  if (sort === "price-high") return copy.sort((a, b) => b.pricePaise - a.pricePaise || a.name.localeCompare(b.name));
  if (sort === "name") return copy.sort((a, b) => a.name.localeCompare(b.name));
  return copy;
}


const UPI_PATTERN = /^[A-Za-z0-9._-]+@[A-Za-z0-9.-]{2,}$/;
const MAX_PRODUCTS = 100;
const MAX_PRICE_PAISE = 1_000_000_000;
const MAX_SHARE_LENGTH = 7000;

export function isValidProduct(value: unknown): value is Product {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const p = value as Partial<Product>;
  return typeof p.id === "string" && p.id.length > 0 && p.id.length <= 100
    && typeof p.name === "string" && p.name.trim().length > 0 && p.name.length <= 80
    && Number.isSafeInteger(p.pricePaise) && (p.pricePaise as number) >= 0
    && (p.pricePaise as number) <= MAX_PRICE_PAISE
    && (p.description === undefined || (typeof p.description === "string" && p.description.length <= 100))
    && (p.imageUrl === undefined || (typeof p.imageUrl === "string" && isValidImageUrl(p.imageUrl)))
    && (p.category === undefined || (typeof p.category === "string" && (PRODUCT_CATEGORIES as readonly string[]).includes(p.category)))
    && (p.stockQuantity === undefined || (Number.isSafeInteger(p.stockQuantity) && p.stockQuantity >= 0 && p.stockQuantity <= 999999));
}

export function isValidProductList(value: unknown, allowEmpty = false): value is Product[] {
  if (!Array.isArray(value) || (!allowEmpty && value.length < 1) || value.length > MAX_PRODUCTS) return false;
  const ids = new Set<string>();
  for (const item of value) {
    if (!isValidProduct(item) || ids.has(item.id)) return false;
    ids.add(item.id);
  }
  return true;
}

export function isValidUpiId(value: string): boolean {
  return UPI_PATTERN.test(value);
}

export function isValidCatalog(value: unknown): value is ShopCatalog {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const c = value as Partial<ShopCatalog>;
  return c.version === 1
    && typeof c.shopName === "string" && c.shopName.trim().length >= 2 && c.shopName.length <= 80
    && typeof c.whatsapp === "string" && /^\d{10}$/.test(c.whatsapp)
    && (c.upiId === undefined || (typeof c.upiId === "string" && isValidUpiId(c.upiId)))
    && isValidProductList(c.products);
}

export function encodeCatalog(c: ShopCatalog): string {
  if (!isValidCatalog(c)) throw new Error("Shop details or product data are invalid.");
  const s = compressToEncodedURIComponent(JSON.stringify(c));
  if (s.length > MAX_SHARE_LENGTH) throw new Error("Catalog too large for a share link.");
  return s;
}

export function decodeCatalog(hash: string): ShopCatalog | null {
  try {
    const encoded = hash.replace(/^#/, "");
    if (!encoded || encoded.length > MAX_SHARE_LENGTH) return null;
    const raw = decompressFromEncodedURIComponent(encoded);
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    if (!isValidCatalog(value)) return null;
    return value;
  } catch {
    return null;
  }
}

export function formatRupees(p: number): string {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(p / 100);
}

export function createWhatsAppUrl(phone: string, message: string): string {
  if (!/^\d{10}$/.test(phone)) throw new Error("A valid 10-digit WhatsApp number is required.");
  return "https://wa.me/91" + phone + "?text=" + encodeURIComponent(message);
}
