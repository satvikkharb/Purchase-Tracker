# Purchase Tracker (MVP 1)

Paste a product link, get a trackable check, price history graph, and buy alerts.

## Local dev
```
docker run -d --name purchase-tracker-db -e POSTGRES_PASSWORD=dev -e POSTGRES_DB=purchase_tracker -p 5433:5432 postgres:17
cp .env.example .env.local     # then edit
npx drizzle-kit push           # create tables
npm run dev
npx tsx scripts/test-rules.mts # alert-rule tests
```
Trigger a scheduled run by hand: `curl -H "Authorization: Bearer $CRON_SECRET" localhost:3000/api/cron/check`

## Deploy (Vercel Hobby + Supabase + GitHub Actions)
1. **Supabase**: create a project, then Project > Connect. Copy the *Transaction pooler* URI (port 6543) into
   `DATABASE_URL` and the *Session pooler* URI (port 5432) into `DIRECT_URL`. Run `npx drizzle-kit push` once
   (uses `DIRECT_URL`). Tables are created with RLS enabled and no policies, so Supabase's public API can't read them;
   the app connects server-side with the database password.
2. **Vercel**: import the repo, set `DATABASE_URL`, `APP_PASSWORD`, `SESSION_SECRET`, `CRON_SECRET`,
   `RESEND_API_KEY`, `ALERT_EMAIL_TO`, `ALERT_EMAIL_FROM`, `APP_URL`.
3. **GitHub Actions** (the scheduler; Hobby can't run 4 crons a day): add repo secrets `APP_URL` and `CRON_SECRET`.
   `.github/workflows/price-check.yml` calls `/api/cron/check` at 00:30, 06:30, 12:30, 18:30 UTC.
   GitHub may delay scheduled runs by several minutes; trigger manually from the Actions tab to test.

## Scraping
Price and stock always come from the store's page, never from the user. Tier 1 is a plain HTTP fetch
(JSON-LD, site selectors, meta tags). If that fails, tier 2 loads the page in headless Chromium
(`@sparticuz/chromium` on Vercel; locally run `npx playwright-core install chromium`).

## Alert rules
- **Buy**: in stock and price <= target. Re-alerts only if it falls further.
- **Milestone lows**: lowest since tracking began, or lowest in 7/21/30/90 days (needs history covering the window).
- **Drop %**: vs previous check; default per category, overridable per product.
- **Restock**, **tracking broken** (3 and 12 failed checks in a row).
- **Occasions**: within 30 days, reminders at 14/7/3/1 days; price within 10% of target counts as a buy.

## Known limits
- Sites with hard bot protection (H&M returned 403 even in headless Chromium) still report "can't track".
- Per-size availability isn't read; use the note field.
- A page that hides the price when out of stock counts as a failed check.
