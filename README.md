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
Seller catalog creation, compressed shareable storefront links, QR display, buyer cart, and WhatsApp order handoff.

## Privacy and payment limits
- Anyone with a storefront link can inspect its catalog data. Do not put passwords, payment secrets, or customer details in it.
- This static app does not receive or centrally track orders.
- UPI details/QR can help initiate payment but cannot verify payment completion.
- Seller drafts are currently held in the page state and are not yet saved between visits.

## Cloudflare Pages
Build command: `npm run build` · Output directory: `dist`.
