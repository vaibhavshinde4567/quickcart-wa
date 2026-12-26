import { isValidProductList, type Product } from "./catalog";
import { isValidSellerDraft, type SellerDraft } from "./drafts";
import { supabase } from "../components/SellerAuthGate";

type CloudShop = {
  id: string;
  shop_name: string;
  whatsapp: string;
  upi_id: string | null;
};

type CloudProduct = {
  id: string;
  name: string;
  price_paise: number | string;
  description: string | null;
  image_url: string | null;
  category: string | null;
  stock_quantity: number | null;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CATEGORIES = ["General", "Food & Drinks", "Clothing", "Beauty", "Electronics", "Home", "Other"];

function slugForShop(shopName: string, userId: string): string {
  const base = shopName.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 39) || "shop";
  return (base + "-" + userId.replace(/-/g, "").slice(-10)).slice(0, 50);
}

export function stableProductUuid(userId: string, productId: string): string {
  if (UUID_PATTERN.test(productId)) return productId;
  const input = userId + ":" + productId;
  const seeds = [2166136261, 2246822519, 3266489917, 668265263];
  const words = seeds.map((seed) => {
    let hash = seed;
    for (let i = 0; i < input.length; i++) hash = Math.imul(hash ^ input.charCodeAt(i), 16777619);
    return (hash >>> 0).toString(16).padStart(8, "0");
  });
  const hex = words.join("");
  return hex.slice(0, 8) + "-" + hex.slice(8, 12) + "-" + hex.slice(12, 16) + "-" + hex.slice(16, 20) + "-" + hex.slice(20, 32);
}

function mapCloudProduct(row: CloudProduct): Product | null {
  const pricePaise = Number(row.price_paise);
  if (!Number.isSafeInteger(pricePaise) || pricePaise < 0) return null;
  const product: Product = {
    id: row.id,
    name: row.name,
    pricePaise,
    description: row.description || undefined,
    imageUrl: row.image_url || undefined,
    category: CATEGORIES.includes(row.category || "") ? row.category as Product["category"] : "General",
    stockQuantity: row.stock_quantity === null ? undefined : row.stock_quantity,
  };
  return product;
}

export async function loadCloudDraft(userId: string): Promise<SellerDraft | null> {
  const { data: shop, error: shopError } = await supabase
    .from("shops")
    .select("id, shop_name, whatsapp, upi_id")
    .eq("owner_id", userId)
    .maybeSingle();
  if (shopError) throw shopError;
  if (!shop) return null;

  const { data: rows, error: productsError } = await supabase
    .from("products")
    .select("id, name, price_paise, description, image_url, category, stock_quantity")
    .eq("shop_id", (shop as CloudShop).id)
    .order("sort_order", { ascending: true });
  if (productsError) throw productsError;

  const products = ((rows || []) as CloudProduct[]).map(mapCloudProduct).filter((p): p is Product => p !== null);
  if (!isValidProductList(products, true)) throw new Error("The cloud catalog contains invalid product data.");

  const draft: SellerDraft = {
    shopName: (shop as CloudShop).shop_name,
    whatsapp: (shop as CloudShop).whatsapp,
    upiId: (shop as CloudShop).upi_id || "",
    products,
    savedAt: Date.now(),
  };
  return isValidSellerDraft(draft) ? draft : null;
}

export async function saveCloudDraft(userId: string, draft: SellerDraft): Promise<boolean> {
  if (draft.shopName.trim().length < 2 || !/^\d{10}$/.test(draft.whatsapp)) return false;

  const { data: shop, error: shopError } = await supabase
    .from("shops")
    .upsert({
      owner_id: userId,
      slug: slugForShop(draft.shopName, userId),
      shop_name: draft.shopName.trim(),
      whatsapp: draft.whatsapp,
      upi_id: draft.upiId.trim() || null,
      updated_at: new Date().toISOString(),
    }, { onConflict: "owner_id" })
    .select("id")
    .single();
  if (shopError) throw shopError;

  const shopId = shop.id as string;
  const rows = draft.products.map((product, index) => ({
    id: stableProductUuid(userId, product.id),
    shop_id: shopId,
    name: product.name.trim(),
    price_paise: product.pricePaise,
    description: product.description || null,
    image_url: product.imageUrl || null,
    category: product.category || "General",
    stock_quantity: product.stockQuantity ?? null,
    sort_order: index,
    updated_at: new Date().toISOString(),
  }));

  const { data: existingRows, error: existingRowsError } = await supabase
    .from("products")
    .select("id")
    .eq("shop_id", shopId);
  if (existingRowsError) throw existingRowsError;

  const existingIds = new Set((existingRows || []).map((row: { id: string }) => row.id));
  const newRows = rows.filter((row) => !existingIds.has(row.id));
  const existingProductRows = rows
    .filter((row) => existingIds.has(row.id))
    .map(({ stock_quantity: _stockQuantity, ...row }) => row);

  // Background draft sync must never overwrite stock changed by an order transaction.
  if (newRows.length) {
    const { error: insertError } = await supabase.from("products").upsert(newRows, { onConflict: "id" });
    if (insertError) throw insertError;
  }
  if (existingProductRows.length) {
    const { error: updateError } = await supabase.from("products").upsert(existingProductRows, { onConflict: "id" });
    if (updateError) throw updateError;
  }

  const { data: existing, error: existingError } = await supabase
    .from("products")
    .select("id")
    .eq("shop_id", shopId);
  if (existingError) throw existingError;

  const keepIds = new Set(rows.map((row) => row.id));
  const staleIds = (existing || []).map((row: { id: string }) => row.id).filter((id: string) => !keepIds.has(id));
  if (staleIds.length) {
    const { error: deleteError } = await supabase.from("products").delete().eq("shop_id", shopId).in("id", staleIds);
    if (deleteError) throw deleteError;
  }

  return true;
}


export async function updateCloudProductStock(userId: string, productId: string, stockQuantity: number | null): Promise<void> {
  if (stockQuantity !== null && (!Number.isSafeInteger(stockQuantity) || stockQuantity < 0 || stockQuantity > 999999)) {
    throw new Error("Enter a valid stock quantity.");
  }
  const { data: shop, error: shopError } = await supabase
    .from("shops")
    .select("id")
    .eq("owner_id", userId)
    .maybeSingle();
  if (shopError) throw shopError;
  if (!shop?.id) return;

  const { error } = await supabase
    .from("products")
    .update({ stock_quantity: stockQuantity, updated_at: new Date().toISOString() })
    .eq("id", stableProductUuid(userId, productId))
    .eq("shop_id", shop.id);
  if (error) throw new Error(error.message.includes("reserved") ? "Some units are reserved for pending orders. Stock cannot be reduced below the reserved quantity." : error.message);
}
