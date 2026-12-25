# QuickCart WA

A free WhatsApp storefront and bill generator for small businesses in India, using Cloudflare Workers for a small signed image-upload endpoint.

## Stack

React + TypeScript + Vite, Tailwind CSS, LZ-String share links, WhatsApp Click to Chat, QRCode React, and Cloudflare Workers Static Assets.

## Deploy to Cloudflare Workers

The repository includes `wrangler.jsonc`, which publishes the Vite production build in `dist` as static assets.

In Cloudflare's Git-connected Workers setup, use:

- Build command: `npm run build`
- Deploy command: `npx wrangler deploy`
- Production branch: `main`

The build creates `dist` before Wrangler deploys it.

## Run locally

```bash
npm install
npm run dev
```

## Current milestone

Seller catalog creation and editing, IndexedDB draft persistence, compressed shareable storefront links, storefront QR, buyer cart, WhatsApp order handoff, UPI payment QR/intent links, optional gallery/camera product-photo uploads via Cloudinary (with automatic JPEG resizing), optional HTTPS image URLs, product categories, buyer search/filter/sorting, optional per-product stock tracking with out-of-stock and quantity-limit enforcement, downloadable order-estimate PDFs, and an installable offline app shell.

## Privacy and payment limits

- Anyone with a storefront link can inspect its catalog data. Do not put passwords, payment secrets, or customer details in it.
- This static app does not receive or centrally track orders. Stock quantities are seller-maintained estimates and are not automatically decremented by WhatsApp handoff; update stock after confirming an order.
- UPI details/QR can help initiate payment but cannot verify payment completion.
- The downloadable PDF is an order estimate, not a tax invoice or payment receipt.
- Seller drafts are saved in the browser's IndexedDB, with a LocalStorage fallback. Clearing browser data can erase them.
- Product photos can be selected from the gallery or captured with the camera. The browser resizes supported JPG, PNG, and WebP images to JPEG before uploading to Cloudinary; the storefront link contains only the resulting HTTPS image URL, not the image bytes.
- Cloudinary's Free plan currently includes 25 monthly credits and does not require a credit card. Credits are shared across storage, transformations, and image bandwidth; monitor usage in the Cloudinary console.
- To enable uploads, create a Cloudinary account and add these Worker secrets in Cloudflare → Workers & Pages → quickcart-wa-storefront → Settings → Variables and Secrets: `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`. Keep the API secret in Cloudflare Secrets; never commit it or paste it into chat. Uploads use a fixed `quickcart-products` folder and a server-generated signature.
- The signing endpoint is public because this app has no seller login. It only signs the fixed folder and timestamp parameters, but someone could still misuse the public upload flow and consume Cloudinary credits. Monitor usage and disable/remove the three secrets if suspicious activity appears.

## Tests

```bash
npm ci
npm audit --audit-level=moderate
npm run typecheck
npm test
npm run build
```

## Alternative: Cloudflare Pages

If you prefer Pages instead of Workers:

1. Open **Workers & Pages** in the Cloudflare dashboard.
2. Choose **Create application → Pages → Connect to Git**.
3. Select `vaibhavshinde4567/quickcart-wa` and the `main` branch.
4. Choose **Vite** as the framework preset.
5. Set the build command to `npm run build` and the output directory to `dist`.
6. Save and deploy. Cloudflare will provide a `*.pages.dev` address and rebuild when `main` changes.

Cloudflare Pages deployment is only a static fallback; the signed image-upload endpoint in `worker/index.js` requires Cloudflare Workers and the three Cloudinary secrets above.
