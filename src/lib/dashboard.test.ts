import { describe, expect, it } from "vitest";
import { getCatalogStats } from "./dashboard";
import type { Product } from "./catalog";

const products: Product[] = [
  { id: "a", name: "Tea", pricePaise: 2500 },
  { id: "b", name: "Coffee", pricePaise: 7550 },
  { id: "c", name: "Cake", pricePaise: 10000 }
];

describe("seller dashboard catalog stats", () => {
  it("calculates product count, combined listed prices and average", () => {
    expect(getCatalogStats(products)).toEqual({
      productCount: 3,
      listedPriceTotalPaise: 20050,
      averagePricePaise: 6683
    });
  });

  it("returns zero values for an empty catalog", () => {
    expect(getCatalogStats([])).toEqual({
      productCount: 0,
      listedPriceTotalPaise: 0,
      averagePricePaise: 0
    });
  });
});
