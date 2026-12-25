const JSON_HEADERS = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };

async function signCloudinaryParams(params, secret) {
  const canonical = Object.keys(params).sort().map(key => key + "=" + params[key]).join("&") + secret;
  const digest = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(canonical));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/cloudinary-signature") {
      if (request.method !== "POST") {
        return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers: { ...JSON_HEADERS, Allow: "POST" } });
      }
      const origin = request.headers.get("Origin");
      if (origin !== url.origin) {
        return new Response(JSON.stringify({ error: "Origin not allowed" }), { status: 403, headers: JSON_HEADERS });
      }
      if (!request.headers.get("Content-Type")?.toLowerCase().startsWith("application/json")) {
        return new Response(JSON.stringify({ error: "Content type not allowed" }), { status: 415, headers: JSON_HEADERS });
      }
      const clientIp = request.headers.get("CF-Connecting-IP");
      if (!clientIp) {
        return new Response(JSON.stringify({ error: "Request could not be verified" }), { status: 403, headers: JSON_HEADERS });
      }
      if (!env.UPLOAD_RATE_LIMITER) {
        return new Response(JSON.stringify({ error: "Image uploads are temporarily unavailable" }), { status: 503, headers: JSON_HEADERS });
      }
      const rate = await env.UPLOAD_RATE_LIMITER.limit({ key: clientIp });
      if (!rate.success) {
        return new Response(JSON.stringify({ error: "Too many upload requests. Please wait a minute and try again." }), { status: 429, headers: { ...JSON_HEADERS, "Retry-After": "60" } });
      }
      if (!env.CLOUDINARY_CLOUD_NAME || !env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET) {
        return new Response(JSON.stringify({ error: "Image uploads are not configured" }), { status: 503, headers: JSON_HEADERS });
      }
      try {
        const timestamp = Math.floor(Date.now() / 1000);
        const params = { folder: "quickcart-products", timestamp };
        const signature = await signCloudinaryParams(params, env.CLOUDINARY_API_SECRET);
        return Response.json({
          cloudName: env.CLOUDINARY_CLOUD_NAME,
          apiKey: env.CLOUDINARY_API_KEY,
          timestamp,
          folder: params.folder,
          signature
        }, { headers: JSON_HEADERS });
      } catch (error) {
        console.error(JSON.stringify({ message: "Cloudinary signature generation failed", error: error instanceof Error ? error.message : "unknown" }));
        return new Response(JSON.stringify({ error: "Could not prepare image upload" }), { status: 500, headers: JSON_HEADERS });
      }
    }
    return env.ASSETS.fetch(request);
  }
};
