import { describe, expect, it, vi } from "vitest";
import worker from "./index.js";

const endpoint = "https://quickcart-wa-storefront.universe00065.workers.dev/api/cloudinary-signature";

function makeEnv(rateAllowed = true) {
  return {
    CLOUDINARY_CLOUD_NAME: "test-cloud",
    CLOUDINARY_API_KEY: "test-key",
    CLOUDINARY_API_SECRET: "test-secret",
    UPLOAD_RATE_LIMITER: {
      limit: vi.fn().mockResolvedValue({ success: rateAllowed })
    },
    ASSETS: { fetch: vi.fn() }
  };
}

function makeRequest(overrides = {}) {
  return new Request(endpoint, {
    method: "POST",
    headers: {
      Origin: new URL(endpoint).origin,
      "Content-Type": "application/json",
      "CF-Connecting-IP": "203.0.113.10",
      ...overrides
    },
    body: "{}"
  });
}

describe("Cloudinary signature endpoint protection", () => {
  it("returns a signed upload payload for a valid same-origin request", async () => {
    const env = makeEnv();
    const response = await worker.fetch(makeRequest(), env);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.cloudName).toBe("test-cloud");
    expect(body.apiKey).toBe("test-key");
    expect(body.folder).toBe("quickcart-products");
    expect(body.signature).toMatch(/^[a-f0-9]{40}$/);
    expect(env.UPLOAD_RATE_LIMITER.limit).toHaveBeenCalledWith({ key: "203.0.113.10" });
  });

  it("rejects requests without the expected origin", async () => {
    const env = makeEnv();
    const response = await worker.fetch(makeRequest({ Origin: "https://example.com" }), env);

    expect(response.status).toBe(403);
    expect(env.UPLOAD_RATE_LIMITER.limit).not.toHaveBeenCalled();
  });

  it("rejects requests with no origin", async () => {
    const env = makeEnv();
    const response = await worker.fetch(makeRequest({ Origin: "" }), env);

    expect(response.status).toBe(403);
    expect(env.UPLOAD_RATE_LIMITER.limit).not.toHaveBeenCalled();
  });

  it("rejects non-JSON requests", async () => {
    const env = makeEnv();
    const response = await worker.fetch(makeRequest({ "Content-Type": "text/plain" }), env);

    expect(response.status).toBe(415);
    expect(env.UPLOAD_RATE_LIMITER.limit).not.toHaveBeenCalled();
  });

  it("returns 503 when the rate limiter binding is missing", async () => {
    const env = makeEnv();
    delete env.UPLOAD_RATE_LIMITER;
    const response = await worker.fetch(makeRequest(), env);

    expect(response.status).toBe(503);
  });

  it("returns 429 when the rate limiter blocks a request", async () => {
    const env = makeEnv(false);
    const response = await worker.fetch(makeRequest(), env);

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("60");
  });

  it("rejects methods other than POST", async () => {
    const env = makeEnv();
    const response = await worker.fetch(new Request(endpoint, { method: "GET" }), env);

    expect(response.status).toBe(405);
    expect(env.UPLOAD_RATE_LIMITER.limit).not.toHaveBeenCalled();
  });
});
