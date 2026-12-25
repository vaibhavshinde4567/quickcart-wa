import { describe, expect, it } from "vitest";
import { isValidSellerDraft, type SellerDraft } from "./drafts";

const emptyDraft: SellerDraft = {
  shopName: "New shop",
  whatsapp: "",
  upiId: "",
  products: [],
  savedAt: Date.now()
};

describe("seller draft validation", () => {
  it("accepts an incomplete shop before its first product is added", () => {
    expect(isValidSellerDraft(emptyDraft)).toBe(true);
  });

  it("accepts a valid draft with products", () => {
    expect(isValidSellerDraft({
      ...emptyDraft,
      whatsapp: "9876543210",
      products: [{ id: "p1", name: "Soap", pricePaise: 3000 }]
    })).toBe(true);
  });

  it("rejects malformed or oversized draft fields", () => {
    expect(isValidSellerDraft({ ...emptyDraft, shopName: "x".repeat(81) })).toBe(false);
    expect(isValidSellerDraft({ ...emptyDraft, whatsapp: "12345678901" })).toBe(false);
    expect(isValidSellerDraft({ ...emptyDraft, products: [{ id: "p1", name: " ", pricePaise: 10 }] })).toBe(false);
    expect(isValidSellerDraft({ ...emptyDraft, savedAt: Number.NaN })).toBe(false);
    expect(isValidSellerDraft(null)).toBe(false);
  });
});
