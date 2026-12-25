import { formatRupees, getMaxOrderQuantity, type Product, type ShopCatalog } from "./catalog";

export type Quantities = Record<string, number>;

export function calculateOrderTotal(products: Product[], quantities: Quantities): number {
  return products.reduce((sum, product) => {
    const quantity = quantities[product.id] ?? 0;
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > getMaxOrderQuantity(product)) return sum;
    return sum + product.pricePaise * quantity;
  }, 0);
}

export function buildOrderMessage(shopName: string, products: Product[], quantities: Quantities): string {
  const selected = products.filter(product => Number.isInteger(quantities[product.id]) && quantities[product.id] > 0 && quantities[product.id] <= getMaxOrderQuantity(product))
    .map(product => "- " + product.name + " x " + quantities[product.id] + " = " + formatRupees(product.pricePaise * quantities[product.id]));
  if (!selected.length) return "";
  const total = calculateOrderTotal(products, quantities);
  return ["Hello " + shopName + "! I would like to place an order:", "", ...selected, "", "Total: " + formatRupees(total), "Please confirm availability and delivery details."].join("\n");
}

export function createUpiPaymentLink(catalog: ShopCatalog, totalPaise: number): string {
  if (!catalog.upiId || !Number.isSafeInteger(totalPaise) || totalPaise <= 0) return "";
  return "upi://pay?pa=" + encodeURIComponent(catalog.upiId)
    + "&pn=" + encodeURIComponent(catalog.shopName)
    + "&am=" + (totalPaise / 100).toFixed(2)
    + "&cu=INR&tn=" + encodeURIComponent("QuickCart order");
}