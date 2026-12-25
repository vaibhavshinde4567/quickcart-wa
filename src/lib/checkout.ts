import { formatRupees, getMaxOrderQuantity, type Product, type ShopCatalog } from "./catalog";

export type Quantities = Record<string, number>;
export type CustomerDetails = { name: string; address?: string; instructions?: string };

export function normalizeCustomerDetails(details: CustomerDetails): CustomerDetails {
  return {
    name: details.name.trim().replace(/\\s+/g, " ").slice(0, 80),
    address: details.address?.trim().replace(/\\s+/g, " ").slice(0, 200) || undefined,
    instructions: details.instructions?.trim().replace(/\\s+/g, " ").slice(0, 160) || undefined,
  };
}

export function calculateOrderTotal(products: Product[], quantities: Quantities): number {
  return products.reduce((sum, product) => {
    const quantity = quantities[product.id] ?? 0;
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > getMaxOrderQuantity(product)) return sum;
    return sum + product.pricePaise * quantity;
  }, 0);
}

export function buildOrderMessage(shopName: string, products: Product[], quantities: Quantities, customer: CustomerDetails): string {
  const selected = products.filter(product => Number.isInteger(quantities[product.id]) && quantities[product.id] > 0 && quantities[product.id] <= getMaxOrderQuantity(product))
    .map(product => "- " + product.name + " x " + quantities[product.id] + " = " + formatRupees(product.pricePaise * quantities[product.id]));
  const details = normalizeCustomerDetails(customer);
  if (!selected.length || !details.name) return "";
  const total = calculateOrderTotal(products, quantities);
  const customerLines = ["Customer: " + details.name];
  if (details.address) customerLines.push("Delivery address: " + details.address);
  if (details.instructions) customerLines.push("Delivery instructions: " + details.instructions);
  return ["Hello " + shopName + "! I would like to place an order:", "", ...customerLines, "", ...selected, "", "Total: " + formatRupees(total), "Please confirm availability and delivery details."].join("\\n");
}

export function createUpiPaymentLink(catalog: ShopCatalog, totalPaise: number): string {
  if (!catalog.upiId || !Number.isSafeInteger(totalPaise) || totalPaise <= 0) return "";
  return "upi://pay?pa=" + encodeURIComponent(catalog.upiId)
    + "&pn=" + encodeURIComponent(catalog.shopName)
    + "&am=" + (totalPaise / 100).toFixed(2)
    + "&cu=INR&tn=" + encodeURIComponent("QuickCart order");
}
