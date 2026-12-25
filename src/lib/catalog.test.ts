import { describe, expect, it } from "vitest";
import { createWhatsAppUrl, decodeCatalog, encodeCatalog, formatRupees, isValidCatalog, type ShopCatalog } from "./catalog";

const sample: ShopCatalog = {
  version: 1,
  shopName: "Maya's Bakehouse",
  whatsapp: "9876543210",
  upiId: "maya@upi",
  products: [
    { id: "cake-1", name: "Chocolate cake", pricePaise: 12550, description: "Half kg" }
  ]
};

describe("catalog share links", () => {
  it("round-trips a valid catalog", () => {
    expect(decodeCatalog(encodeCatalog(sample))).toEqual(sample);
  });

  it("accepts a valid catalog and rejects malformed or unsupported data", () => {
    expect(isValidCatalog(sample)).toBe(true);
    expect(decodeCatalog("not-a-catalog")).toBeNull();
    expect(decodeCatalog("")).toBeNull();
    expect(decodeCatalog("x".repeat(7001))).toBeNull();
    expect(isValidCatalog({ ...sample, version: 2 })).toBe(false);
  });

  it("rejects invalid WhatsApp numbers and UPI IDs", () => {
    expect(isValidCatalog({ ...sample, whatsapp: "123" })).toBe(false);
    expect(isValidCatalog({ ...sample, upiId: "not-an-upi-id" })).toBe(false);
  });

  it("rejects blank, oversized, duplicate or malformed products", () => {
    expect(isValidCatalog({ ...sample, products: [{ ...sample.products[0], name: " " }] })).toBe(false);
    expect(isValidCatalog({ ...sample, products: [{ ...sample.products[0], name: "x".repeat(81) }] })).toBe(false);
    expect(isValidCatalog({ ...sample, products: [{ ...sample.products[0], description: "x".repeat(101) }] })).toBe(false);
    expect(isValidCatalog({ ...sample, products: [{ ...sample.products[0], pricePaise: -1 }] })).toBe(false);
    expect(isValidCatalog({ ...sample, products: [{ ...sample.products[0], pricePaise: Number.MAX_SAFE_INTEGER }] })).toBe(false);
    expect(isValidCatalog({ ...sample, products: [sample.products[0], sample.products[0]] })).toBe(false);
  });

  it("does not encode invalid catalogs", () => {
    expect(() => encodeCatalog({ ...sample, whatsapp: "123" })).toThrow("invalid");
  });

  it("formats prices in Indian rupees", () => {
    expect(formatRupees(12550)).toContain("125.5");
  });

  it("creates an encoded WhatsApp Click to Chat URL", () => {
    const url = createWhatsAppUrl(sample.whatsapp, "Hello from QuickCart");
    expect(url).toContain("https://wa.me/919876543210?text=");
    expect(url).toContain("Hello%20from%20QuickCart");
    expect(() => createWhatsAppUrl("123", "Hello")).toThrow("10-digit");
  });
});
