import { supabase } from "../components/SellerAuthGate";
import type { Product } from "./catalog";
import type { CustomerDetails } from "./checkout";

export type OrderStatus = "new" | "confirmed" | "preparing" | "packed" | "ready" | "out_for_delivery" | "completed" | "cancelled";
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
  delivery_latitude: number | null;
  delivery_longitude: number | null;
  stage_photos: Record<string,string>;
  payment_confirmed: boolean;
  paid_amount_paise: number | null;
  payment_method: "upi" | "cash" | "other" | null;
  paid_confirmed_at: string | null;
};

export type PaymentMethod = "upi" | "cash" | "other";

export async function publishShopForOrders(userId: string): Promise<string> {
  const { data: shop, error } = await supabase.from("shops").select("id").eq("owner_id", userId).maybeSingle();
  if (error) throw error;
  if (!shop?.id) throw new Error("Save your shop details to your QuickCart account first.");
  const { error: publishError } = await supabase.from("shops")
    .update({ is_published: true, updated_at: new Date().toISOString() }).eq("id", shop.id);
  if (publishError) throw publishError;
  return shop.id as string;
}

export async function createOrderRequest(shopId: string, products: Product[], quantities: Record<string, number>, customer: CustomerDetails, totalPaise: number, deliveryLatitude: number, deliveryLongitude: number): Promise<{ orderId: string; trackingUrl: string }> {
  const items: OrderItem[] = products.filter(p => Number.isInteger(quantities[p.id]) && quantities[p.id] > 0)
    .map(p => ({ product_id: p.id, name: p.name, price_paise: p.pricePaise, quantity: quantities[p.id] }));
  if (!items.length || !customer.name || !Number.isSafeInteger(totalPaise) || totalPaise <= 0) throw new Error("Add an item and enter your name before placing the order.");
  const { data, error } = await supabase.functions.invoke("order-tracking", {
    body: { action: "create", shopId, customer: { name: customer.name, address: customer.address || "", instructions: customer.instructions || "" }, items, totalPaise, deliveryLatitude, deliveryLongitude },
  });
  if (error || !data?.orderId || !data?.trackingToken) throw new Error(data?.error || error?.message || "Could not save your order.");
  const trackingUrl = new URL(window.location.pathname, window.location.origin);
  trackingUrl.searchParams.set("track", data.trackingToken);
  return { orderId: data.orderId as string, trackingUrl: trackingUrl.toString() };
}

export async function loadSellerOrders(userId: string): Promise<SellerOrder[]> {
  const { data: shop, error: shopError } = await supabase.from("shops").select("id").eq("owner_id", userId).maybeSingle();
  if (shopError) throw shopError;
  if (!shop?.id) return [];
  const { data, error } = await supabase.from("orders")
    .select("id, customer_name, delivery_address, instructions, items, total_paise, status, created_at, updated_at, delivery_latitude, delivery_longitude, stage_photos, payment_confirmed, paid_amount_paise, payment_method, paid_confirmed_at")
    .eq("shop_id", shop.id).order("created_at", { ascending: false }).limit(1000);
  if (error) throw error;
  return (data || []) as SellerOrder[];
}

export async function updateSellerOrderStatus(orderId: string, status: OrderStatus, photoKey?: string, photoUrl?: string): Promise<void> {
  const allowed: Record<OrderStatus, OrderStatus[]> = {
    new: ["confirmed", "cancelled"],
    confirmed: ["preparing", "cancelled"],
    preparing: ["packed", "cancelled"],
    packed: ["ready", "cancelled"],
    ready: ["out_for_delivery", "cancelled"],
    out_for_delivery: ["completed"],
    completed: [],
    cancelled: [],
  };
  const { data: current, error: readError } = await supabase.from("orders").select("status").eq("id", orderId).single();
  if (readError) throw readError;
  if (!allowed[current.status as OrderStatus]?.includes(status)) throw new Error("That order status change is not allowed. Refresh the order and try again.");
  const patch: Record<string,unknown> = { status };
  if (photoKey && photoUrl) {
    const { data: row, error: photoReadError } = await supabase.from("orders").select("stage_photos").eq("id",orderId).single();
    if (photoReadError) throw photoReadError;
    patch.stage_photos = { ...(row.stage_photos || {}), [photoKey]: photoUrl };
  }
  const { data, error } = await supabase.from("orders").update(patch).eq("id", orderId).eq("status", current.status).select("id").maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("This order was updated elsewhere. Refresh orders before trying again.");
}


export async function confirmSellerOrderPayment(orderId: string, totalPaise: number, method: PaymentMethod): Promise<{ paid_confirmed_at: string }> {
  if (!Number.isSafeInteger(totalPaise) || totalPaise <= 0) throw new Error("The order total is invalid.");
  const { data, error } = await supabase.from("orders")
    .update({ payment_confirmed: true, paid_amount_paise: totalPaise, payment_method: method })
    .eq("id", orderId)
    .eq("payment_confirmed", false)
    .select("id, paid_confirmed_at")
    .single();
  if (error) throw error;
  if (!data) throw new Error("Payment was already confirmed or this order is unavailable.");
  return { paid_confirmed_at: data.paid_confirmed_at as string };
}
