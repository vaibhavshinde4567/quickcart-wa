import { describe, expect, it } from "vitest";
import { createWhatsAppUrl, decodeCatalog, encodeCatalog, formatRupees, isValidCatalog, parseProductPrice, isValidImageUrl, sortProducts, type ShopCatalog } from "./catalog";

const sample: ShopCatalog = {
  version: 1,
  shopName: "Maya's Bakehouse",
  whatsapp: "9876543210",
  upiId: "maya@upi",
  products: [
    { id: "cake-1", name: "Chocolate cake", pricePaise: 12550, description: "Half kg" }
  ]
};

describe("product price input", () => {\n  it("accepts zero and valid rupee amounts", () => {\n    expect(parseProductPrice("0")).toBe(0);\n    expect(parseProductPrice("299.50")).toBe(299.5);\n  });\n\n  it("rejects blank, non-finite, negative and oversized prices", () => {\n    expect(parseProductPrice("")).toBeNull();\n    expect(parseProductPrice("   ")).toBeNull();\n    expect(parseProductPrice("abc")).toBeNull();\n    expect(parseProductPrice("-1")).toBeNull();\n    expect(parseProductPrice("10000000.01")).toBeNull();\n  });\n});\n\ndescribe("catalog product sorting", () => {
  const products = [
    { id: "b", name: "Banana", pricePaise: 200 },
    { id: "a", name: "Apple", pricePaise: 100 },
    { id: "c", name: "Cherry", pricePaise: 300 }
  ];
  it("sorts by price and name without mutating the original list", () => {
    expect(sortProducts(products, "price-low").map(p => p.id)).toEqual(["a", "b", "c"]);
    expect(sortProducts(products, "price-high").map(p => p.id)).toEqual(["c", "b", "a"]);
    expect(sortProducts(products, "name").map(p => p.id)).toEqual(["a", "b", "c"]);
    expect(sortProducts(products, "featured")).toEqual(products);
    expect(products.map(p => p.id)).toEqual(["b", "a", "c"]);
  });
});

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

  it("accepts safe HTTPS image URLs and rejects unsafe or malformed URLs", () => {
    expect(isValidImageUrl("https://images.example.com/cake.jpg")).toBe(true);
    expect(isValidImageUrl("http://images.example.com/cake.jpg")).toBe(false);
    expect(isValidImageUrl("javascript:alert(1)")).toBe(false);
    expect(isValidImageUrl("data:image/png;base64,abc")).toBe(false);
    expect(isValidImageUrl("https://user:pass@example.com/photo.jpg")).toBe(false);
    expect(isValidImageUrl("not a url")).toBe(false);
    expect(isValidCatalog({ ...sample, products: [{ ...sample.products[0], imageUrl: "http://bad.example/photo.jpg" }] })).toBe(false);
  });

  it("round-trips product categories and rejects unknown categories", () => {
    const categorized = { ...sample, products: [{ ...sample.products[0], category: "Food & Drinks" as const }] };
    expect(decodeCatalog(encodeCatalog(categorized))).toEqual(categorized);
    expect(isValidCatalog({ ...sample, products: [{ ...sample.products[0], category: "Unknown" }] })).toBe(false);
  });


  it("supports optional stock tracking and rejects invalid stock quantities", () => {
    expect(isValidCatalog(sample)).toBe(true);
    expect(isValidCatalog({ ...sample, products: [{ ...sample.products[0], stockQuantity: 0 }] })).toBe(true);
    expect(isValidCatalog({ ...sample, products: [{ ...sample.products[0], stockQuantity: 12 }] })).toBe(true);
    expect(isValidCatalog({ ...sample, products: [{ ...sample.products[0], stockQuantity: -1 }] })).toBe(false);
    expect(isValidCatalog({ ...sample, products: [{ ...sample.products[0], stockQuantity: 1.5 }] })).toBe(false);
    expect(isValidCatalog({ ...sample, products: [{ ...sample.products[0], stockQuantity: 1000000 }] })).toBe(false);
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
