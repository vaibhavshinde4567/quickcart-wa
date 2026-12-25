import { describe, expect, it } from "vitest";
import { MAX_PRODUCT_IMAGE_BYTES, validateProductImageFile } from "./image-upload";

describe("product image upload validation", () => {
  it("accepts supported image formats within the size limit", () => {
    expect(validateProductImageFile({ type: "image/jpeg", size: 1024 })).toBeNull();
    expect(validateProductImageFile({ type: "image/png", size: MAX_PRODUCT_IMAGE_BYTES })).toBeNull();
    expect(validateProductImageFile({ type: "image/webp", size: 2048 })).toBeNull();
  });

  it("rejects unsupported formats and empty or oversized files", () => {
    expect(validateProductImageFile({ type: "image/gif", size: 1024 })).toContain("JPG, PNG or WebP");
    expect(validateProductImageFile({ type: "text/html", size: 1024 })).not.toBeNull();
    expect(validateProductImageFile({ type: "image/jpeg", size: 0 })).not.toBeNull();
    expect(validateProductImageFile({ type: "image/jpeg", size: MAX_PRODUCT_IMAGE_BYTES + 1 })).toContain("8 MB");
  });
});
