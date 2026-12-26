import { supabase } from "../components/SellerAuthGate";
import type { Product } from "./catalog";
import type { CustomerDetails } from "./checkout";
import { stableProductUuid } from "./cloud-store";

export type OrderStatus = "new" | "confirmed" | "preparing" | "ready" | "completed" | "cancelled";
export type OrderItem = { product_id: string; name: string; price_paise: number; quantity: number };
export type SellerOrder = {
  id: string;
  customer_name: string;
  delivery_address: string | null;
  instructions: string | null;
  items: OrderItem[];
  total_paise: number;
  status: OrderStatus;
  created_at: string;
  updated_at: string;
};

export async function publishShopForOrders(userId: string): Promise<string> {
  const { data: shop, error } = await supabase.from("shops").select("id").eq("owner_id", userId).maybeSingle();
  if (error) throw error;
  if (!shop?.id) throw new Error("Save your shop details to your QuickCart account first.");
  const { error: publishError } = await supabase.from("shops")
    .update({ is_published: true, updated_at: new Date().toISOString() }).eq("id", shop.id);
  if (publishError) throw publishError;
  return shop.id as string;
}

export async function createOrderRequest(shopId: string, products: Product[], quantities: Record<string, number>, customer: CustomerDetails, totalPaise: number): Promise<void> {
  const items: OrderItem[] = products.filter(p => Number.isInteger(quantities[p.id]) && quantities[p.id] > 0)
    .map(p => ({ product_id: p.id, name: p.name, price_paise: p.pricePaise, quantity: quantities[p.id] }));
  if (!items.length || !customer.name || !Number.isSafeInteger(totalPaise) || totalPaise <= 0) throw new Error("Add an item and enter your name before placing the order.");
  const { error } = await supabase.from("orders").insert({
    shop_id: shopId, customer_name: customer.name, delivery_address: customer.address || null,
    instructions: customer.instructions || null, items, total_paise: totalPaise,
  });
  if (error) throw error;
}

export async function loadSellerOrders(userId: string): Promise<SellerOrder[]> {
  const { data: shop, error: shopError } = await supabase.from("shops").select("id").eq("owner_id", userId).maybeSingle();
  if (shopError) throw shopError;
  if (!shop?.id) return [];
  const { data, error } = await supabase.from("orders")
    .select("id, customer_name, delivery_address, instructions, items, total_paise, status, created_at, updated_at")
    .eq("shop_id", shop.id).order("created_at", { ascending: false }).limit(100);
  if (error) throw error;
  return (data || []) as SellerOrder[];
}

export async function updateSellerOrderStatus(orderId: string, status: OrderStatus): Promise<void> {
  const { error } = await supabase.from("orders")
    .update({ status, updated_at: new Date().toISOString() }).eq("id", orderId);
  if (error) throw error;
}
