# Pho Kentish

Website and staff admin for **Pho Kentish** — Vietnamese street food in Kentish Town (formerly Pho Ta Vietnamese Street Food).

Public site structure mirrors [photarestaurants.com](https://www.photarestaurants.com/). Staff admin is ported from [Pho-ta-website](https://github.com/Duynguyen0106/Pho-ta-website).

## Features

- **Public site** — Home, menu, visit, reservations, FAQ, food safety, legal
- **Online booking** — Party size, time slots, seating preference
- **Staff admin** (`/admin`) — Bookings, menu, customers, closures, email hub, rota, settings, notifications, reports
- **Staff schedule** (`/staff/schedule`) — Employees download their rota with a personal token

## Quick start

```bash
npm install
npm run dev
```

- Site: http://localhost:3000
- Admin: http://localhost:3000/admin/login (default password `123456` unless `ADMIN_PASSWORD` is set)

## Production (Cloudflare Workers)

Hosting is **Cloudflare Workers + D1** via OpenNext. Do not deploy to Vercel.

```bash
# Apply D1 migrations (once)
npm run cf:migrate

# Build + deploy the Worker
npm run deploy
```

1. Copy `.env.example` values into Wrangler secrets / vars (`wrangler secret put …`)
2. Set a strong `ADMIN_PASSWORD`
3. Bind D1 database `phokentish-db` (see `wrangler.jsonc`)
4. Configure email (SMTP or Resend) and optional Twilio SMS
5. Set `CRON_SECRET` — reminders run daily at 09:00 UTC via the Worker cron trigger
6. Apply D1 migrations after pulling email hub changes (`npm run cf:migrate`)

Without D1, bookings cannot be stored durably on Cloudflare. Local JSON is for `npm run dev` only.

## Venue

- **Address:** 85 Willes Road, Kentish Town, London NW5 3DN
- **Phone:** 020 7428 9898
- **Email:** Phovagrill@gmail.com
- **Live:** https://phokentishtown.com
- **Admin:** https://phokentishtown.com/admin
- **Workers fallback:** https://phokentish.duydichdanh.workers.dev
