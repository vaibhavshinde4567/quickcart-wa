export const MAX_PRODUCT_IMAGE_BYTES = 8 * 1024 * 1024;
const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export function validateProductImageFile(file: Pick<File, "type" | "size">): string | null {
  if (!(ACCEPTED_IMAGE_TYPES as readonly string[]).includes(file.type)) {
    return "Choose a JPG, PNG or WebP image.";
  }
  if (file.size <= 0 || file.size > MAX_PRODUCT_IMAGE_BYTES) {
    return "Choose an image smaller than 8 MB.";
  }
  return null;
}

async function prepareImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Your browser could not prepare this image.");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(value => value ? resolve(value) : reject(new Error("Could not compress this image.")), "image/jpeg", 0.84);
    });
    if (blob.size > MAX_PRODUCT_IMAGE_BYTES) throw new Error("The compressed image is still too large. Choose a smaller photo.");
    return blob;
  } finally {
    bitmap.close();
  }
}

type UploadSignature = { cloudName: string; apiKey: string; timestamp: number; signature: string; folder: string };

export async function uploadProductImage(file: File): Promise<string> {
  const validationError = validateProductImageFile(file);
  if (validationError) throw new Error(validationError);
  const image = await prepareImage(file);
  const signatureResponse = await fetch("/api/cloudinary-signature", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
  const signatureData: unknown = await signatureResponse.json().catch(() => null);
  if (!signatureResponse.ok || !signatureData || typeof signatureData !== "object") {
    throw new Error("Image uploads are not configured yet. Please try again later.");
  }
  const signature = signatureData as UploadSignature;
  if (!signature.cloudName || !signature.apiKey || !signature.signature || !signature.timestamp || !signature.folder) {
    throw new Error("Image uploads are not configured yet. Please try again later.");
  }
  const form = new FormData();
  form.append("file", image, "quickcart-product.jpg");
  form.append("api_key", signature.apiKey);
  form.append("timestamp", String(signature.timestamp));
  form.append("folder", signature.folder);
  form.append("signature", signature.signature);
  const response = await fetch("https://api.cloudinary.com/v1_1/" + encodeURIComponent(signature.cloudName) + "/image/upload", { method: "POST", body: form });
  const result: unknown = await response.json().catch(() => null);
  if (!response.ok || !result || typeof result !== "object" || !("secure_url" in result) || typeof result.secure_url !== "string") {
    throw new Error("The image could not be uploaded. Check your connection and try again.");
  }
  const url = result.secure_url;
  if (!url.startsWith("https://res.cloudinary.com/") || url.length > 2048) {
    throw new Error("The image service returned an unexpected image URL.");
  }
  return url;
}
