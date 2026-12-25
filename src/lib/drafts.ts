import { isValidProductList, type Product } from "./catalog";

export type SellerDraft = {
  shopName: string;
  whatsapp: string;
  upiId: string;
  products: Product[];
  savedAt: number;
};

const DB_NAME = "quickcart-wa";
const STORE_NAME = "seller-drafts";
const DRAFT_KEY = "current";
const draftKey = (userId?: string) => userId ? `seller:${userId}` : DRAFT_KEY;
const localDraftKey = (userId?: string) => userId ? `quickcart-wa-draft:${userId}` : "quickcart-wa-draft";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) return reject(new Error("IndexedDB unavailable"));
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function isValidSellerDraft(value: unknown): value is SellerDraft {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const d = value as Partial<SellerDraft>;
  return typeof d.shopName === "string" && d.shopName.length <= 80
    && typeof d.whatsapp === "string" && d.whatsapp.length <= 10
    && typeof d.upiId === "string" && d.upiId.length <= 100
    && isValidProductList(d.products, true)
    && typeof d.savedAt === "number" && Number.isFinite(d.savedAt);
}

export async function saveDraft(draft: SellerDraft, userId?: string): Promise<boolean> {
  let db: IDBDatabase | undefined;
  try {
    db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(draft, draftKey(userId));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    return true;
  } catch {
    try {
      localStorage.setItem(localDraftKey(userId), JSON.stringify(draft));
      return true;
    } catch {
      return false;
    }
  } finally {
    db?.close();
  }
}

export async function loadDraft(userId?: string): Promise<SellerDraft | null> {
  try {
    const db = await openDb();
    const result = await new Promise<SellerDraft | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, userId ? "readwrite" : "readonly");
      const store = tx.objectStore(STORE_NAME);
      const request = store.get(draftKey(userId));
      request.onsuccess = () => {
        const found = request.result as SellerDraft | undefined;
        if (found || !userId) { resolve(found); return; }
        const legacyRequest = store.get(DRAFT_KEY);
        legacyRequest.onsuccess = () => {
          const legacy = legacyRequest.result as SellerDraft | undefined;
          if (isValidSellerDraft(legacy)) store.put(legacy, draftKey(userId));
          resolve(legacy);
        };
        legacyRequest.onerror = () => reject(legacyRequest.error);
      };
      request.onerror = () => reject(request.error);
    });
    db.close();
    if (isValidSellerDraft(result)) return result;
  } catch {
    // Try the localStorage fallback below.
  }
  try {
    const raw = localStorage.getItem(localDraftKey(userId)) || (userId ? localStorage.getItem("quickcart-wa-draft") : null);
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const candidate = value as Partial<SellerDraft>;
    const normalized: SellerDraft = {
      shopName: typeof candidate.shopName === "string" ? candidate.shopName : "",
      whatsapp: typeof candidate.whatsapp === "string" ? candidate.whatsapp : "",
      upiId: typeof candidate.upiId === "string" ? candidate.upiId : "",
      products: Array.isArray(candidate.products) ? candidate.products : [],
      savedAt: typeof candidate.savedAt === "number" ? candidate.savedAt : Date.now()
    };
    return isValidSellerDraft(normalized) ? normalized : null;
  } catch { return null; }
}
