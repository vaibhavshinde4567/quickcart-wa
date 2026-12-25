import { describe, expect, it } from "vitest";
import { createWhatsAppUrl, decodeCatalog, encodeCatalog, formatRupees, type ShopCatalog } from "./catalog";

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
    const encoded = encodeCatalog(sample);
    expect(decodeCatalog(encoded)).toEqual(sample);
  });

  it("rejects malformed or unsupported catalog data", () => {
    expect(decodeCatalog("not-a-catalog")).toBeNull();
    expect(decodeCatalog("")).toBeNull();
  });

  it("rejects catalogs with an invalid WhatsApp number", () => {
    const invalid = encodeCatalog({ ...sample, whatsapp: "123" });
    expect(decodeCatalog(invalid)).toBeNull();
  });

  it("formats prices in Indian rupees", () => {
    expect(formatRupees(12550)).toContain("125.5");
  });

  it("creates a WhatsApp Click to Chat URL", () => {
    const url = createWhatsAppUrl(sample.whatsapp, "Hello from QuickCart");
    expect(url).toContain("https://wa.me/919876543210?text=");
    expect(url).toContain("Hello%20from%20QuickCart");
  });
});
