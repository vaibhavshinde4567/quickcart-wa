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

## Cloudflare Pages
Build command: `npm run build` · Output directory: `dist`.
