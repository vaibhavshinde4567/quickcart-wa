import type { Product } from "./catalog";

export type CatalogStats = {
  productCount: number;
  listedPriceTotalPaise: number;
  averagePricePaise: number;
};

export function getCatalogStats(products: Product[]): CatalogStats {
  const listedPriceTotalPaise = products.reduce((sum, product) => sum + product.pricePaise, 0);
  return {
    productCount: products.length,
    listedPriceTotalPaise,
    averagePricePaise: products.length ? Math.round(listedPriceTotalPaise / products.length) : 0
  };
}
