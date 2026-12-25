# QuickCart WA

A free, zero-backend WhatsApp storefront and bill generator for small businesses in India.

## Stack
React + TypeScript + Vite, Tailwind CSS, LZ-String share links, WhatsApp Click to Chat, QRCode React, and Cloudflare Pages.

## Run locally
```bash
npm install
npm run dev
```

## Current milestone
Seller catalog creation and editing, IndexedDB draft persistence, compressed shareable storefront links, storefront QR, buyer cart, WhatsApp order handoff, UPI payment QR/intent links, downloadable order-estimate PDFs, and an installable offline app shell.

## Privacy and payment limits
- Anyone with a storefront link can inspect its catalog data. Do not put passwords, payment secrets, or customer details in it.
- This static app does not receive or centrally track orders.
- UPI details/QR can help initiate payment but cannot verify payment completion.
- The downloadable PDF is an order estimate, not a tax invoice or payment receipt.
- Seller drafts are saved in the browser's IndexedDB, with a LocalStorage fallback. Clearing browser data can erase them.

## Tests
```bash
npm test
npm run typecheck
npm run build
```

## Deploy to Cloudflare Pages
1. Sign in to the Cloudflare dashboard and open **Workers & Pages**.
2. Choose **Create application → Pages → Connect to Git**.
3. Select `vaibhavshinde4567/quickcart-wa` and the `main` branch.
4. Choose **Vite** as the framework preset.
5. Set the build command to `npm run build` and the output directory to `dist`.
6. Save and deploy. Cloudflare will provide a `*.pages.dev` address and rebuild when `main` changes.

No API keys or server environment variables are required for the current static app.
