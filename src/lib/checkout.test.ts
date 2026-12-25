import { describe, expect, it } from "vitest";
import { buildOrderMessage, calculateOrderTotal, createUpiPaymentLink } from "./checkout";
import type { ShopCatalog } from "./catalog";

const catalog: ShopCatalog = { version: 1, shopName: "Maya Shop", whatsapp: "9876543210", upiId: "maya@upi", products: [{ id: "soap", name: "Soap", pricePaise: 3000 }, { id: "oil", name: "Hair oil", pricePaise: 12550 }] };

describe("customer checkout", () => {
  it("calculates totals using only valid selected quantities", () => {
    expect(calculateOrderTotal(catalog.products, { soap: 2, oil: 1 })).toBe(18550);
    expect(calculateOrderTotal(catalog.products, { soap: -1, oil: 1 })).toBe(12550);
    expect(calculateOrderTotal(catalog.products, { soap: 100 })).toBe(0);
  });
  it("does not calculate or message quantities above tracked stock", () => {
    const stocked = [{ id: "limited", name: "Limited item", pricePaise: 500, stockQuantity: 2 }];
    expect(calculateOrderTotal(stocked, { limited: 3 })).toBe(0);
    expect(calculateOrderTotal(stocked, { limited: 2 })).toBe(1000);
    expect(buildOrderMessage("Maya Shop", stocked, { limited: 3 })).toBe("");
    expect(buildOrderMessage("Maya Shop", stocked, { limited: 2 })).toContain("Limited item x 2");
  });
  it("allows legacy products with untracked stock to keep the existing quantity limit", () => {
    expect(calculateOrderTotal(catalog.products, { soap: 99 })).toBe(297000);
  });
  it("creates a readable WhatsApp order message", () => {
    const message = buildOrderMessage(catalog.shopName, catalog.products, { soap: 2 });
    expect(message).toContain("Hello Maya Shop!");
    expect(message).toContain("Soap x 2");
    expect(message).toContain("Total:");
    expect(message).not.toContain("Hair oil");
  });
  it("returns no WhatsApp message when the cart is empty", () => {
    expect(buildOrderMessage(catalog.shopName, catalog.products, {})).toBe("");
  });
  it("creates a correctly encoded UPI intent with the exact total", () => {
    const link = createUpiPaymentLink(catalog, 18550);
    expect(link).toContain("upi://pay?");
    expect(link).toContain("pa=maya%40upi");
    expect(link).toContain("am=185.50");
    expect(link).toContain("cu=INR");
  });
  it("does not create a payment link without UPI details or a positive total", () => {
    expect(createUpiPaymentLink({ ...catalog, upiId: undefined }, 100)).toBe("");
    expect(createUpiPaymentLink(catalog, 0)).toBe("");
  });
});