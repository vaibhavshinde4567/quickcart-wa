# QuickCart WA

A free, zero-backend WhatsApp storefront and bill generator for small businesses in India.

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

Seller catalog creation and editing, IndexedDB draft persistence, compressed shareable storefront links, storefront QR, buyer cart, WhatsApp order handoff, UPI payment QR/intent links, optional HTTPS product-image URLs, product categories, buyer search/filter/sorting, optional per-product stock tracking with out-of-stock and quantity-limit enforcement, downloadable order-estimate PDFs, and an installable offline app shell.

## Privacy and payment limits

- Anyone with a storefront link can inspect its catalog data. Do not put passwords, payment secrets, or customer details in it.
- This static app does not receive or centrally track orders. Stock quantities are seller-maintained estimates and are not automatically decremented by WhatsApp handoff; update stock after confirming an order.
- UPI details/QR can help initiate payment but cannot verify payment completion.
- The downloadable PDF is an order estimate, not a tax invoice or payment receipt.
- Seller drafts are saved in the browser's IndexedDB, with a LocalStorage fallback. Clearing browser data can erase them.
- Product photos are optional HTTPS image URLs hosted by the seller or an image host; QuickCart does not upload or store image files. A linked image may stop working if its host removes it or blocks embedding.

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

No API keys or server environment variables are required for the current static app.
