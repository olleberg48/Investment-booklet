# Investeringsbok

A private, single-user investment-research and portfolio-analysis web app — a
web port of the "Investeringsbok" Excel workbook. It renders holdings, a
watchlist, per-company quarterly KPIs, a 3×3 Events & Catalysts grid, insider
ownership, and portfolio-level analytics, all **dynamically from the data
layer** (add a row → it appears everywhere). Live prices with FX conversion to
SEK, a manual-price fallback, and a daily-news feed are built in behind
configurable providers.

> **Information, not advice.** The app presents bull and bear cases and flags
> counter-signals; it never produces buy/sell recommendations. Primary-source
> figures (company reports) are distinguished from estimates, which are labelled.
> Blank/unknown values render as "—", never a guess.

## Tech stack

- **Next.js 14 (App Router) + TypeScript + Tailwind CSS**, deployable on Vercel
- **SQLite via Prisma** for the data layer (swap the datasource for Postgres/Turso in production)
- **NextAuth (Auth.js)** credentials auth (email + bcrypt), single seeded admin
- **Recharts** available for charts; server components for data display
- Configurable, swappable providers for **live prices**, **FX**, and **news**
- **Vercel Cron** for the daily price refresh and the daily news feed

## Architecture at a glance

```
data/Investeringsbok_merged.xlsx   <- source workbook
scripts/extract_excel.py           -> data/seed.json   (faithful extraction, no fabrication)
prisma/seed.ts                     -> SQLite            (+ admin user, FX placeholders, settings)

src/lib/portfolio.ts   valuation - market value / G/L / return computed live from freshest PriceQuote + FxRate
src/lib/overview.ts    portfolio analytics (top-5, aggregate KPIs, valuation, scorecard, freshness, macro)
src/lib/company.ts     per-company page loader
src/lib/providers/*    price / fx / news adapters (chosen via env; no vendor hard-wired)
src/lib/refresh.ts     price+FX refresh orchestration
src/lib/news.ts        daily-news orchestration (materiality filter, dedupe, store)
```

Reusable components used everywhere: `KPITable`, `EventsGrid`, `InsiderTable`,
`PriceBadge`, `ShortInterestBadge`, `CompanyKpiBlocks`.

## Pages

- **Dashboard** (`/`) - holdings grouped by platform (Montrose / Avanza / Lysa),
  summary tiles, Platform Split, "prices last updated" + Refresh, and the Daily
  News section at the bottom.
- **Overview** (`/overview`) - Top-5 positions, portfolio-weighted aggregate KPIs
  (blended P/E, EV/EBIT, RoE across direct equity), valuation vs. own trailing
  range (+ implied upside where an estimate exists), thesis scorecard, freshness
  stamps, macro / shared-driver map, concentration, and a changelog.
- **Holdings** (`/holdings`) - sortable table + manual price entry (single or CSV).
- **Watchlist** (`/watchlist`) - tracked names with full analysis pages.
- **Company** (`/company/[ticker]`) - position summary, thesis, full quarterly KPI
  table (standard + company-specific columns), company-specific KPI blocks, the
  Events & Catalysts grid, and the insider section.

Everything except `/login` is locked behind authentication.

---

## Run locally

Prerequisites: **Node 18+** and **Python 3** (for the one-time Excel import).

```bash
# 1. Install
npm install
pip install openpyxl        # only needed to re-run the Excel extraction

# 2. Configure env
cp .env.example .env.local
#    - set NEXTAUTH_SECRET   (openssl rand -base64 32)
#    - set ADMIN_PASSWORD_HASH (see "Auth setup" below)

# 3. Create the DB schema
npm run db:push

# 4. (Optional) re-extract the workbook -> data/seed.json
npm run extract

# 5. Seed the database (companies, holdings, KPIs, insiders, admin user, ...)
npm run seed

# 6. Run
npm run dev            # http://localhost:3000
```

`npm run db:reset` wipes and reseeds in one step.

### Auth setup (create the admin user)

1. Generate a bcrypt hash for your password:
   ```bash
   npm run hash -- 'your-strong-password'
   ```
2. Put it in `.env.local` as `ADMIN_PASSWORD_HASH`.
   **Local `.env` files:** escape every `$` in the hash as `\$`
   (e.g. `\$2a\$12\$...`) - dotenv would otherwise expand it.
   **Vercel:** paste the raw hash (no escaping) into the dashboard.
3. Set `ADMIN_EMAIL` and `ADMIN_NAME`, then `npm run seed` (idempotent - safe to
   re-run to rotate the password).

If `ADMIN_PASSWORD_HASH` is unset, the seed falls back to the password
`changeme` and prints a warning - fine for first boot, not for production.

---

## Re-importing the Excel workbook

The workbook lives at `data/Investeringsbok_merged.xlsx`. To refresh from an
updated copy:

```bash
# replace data/Investeringsbok_merged.xlsx, then:
npm run extract      # xlsx  -> data/seed.json   (python3 scripts/extract_excel.py)
npm run seed         # seed.json -> database
```

The extractor is faithful: it preserves per-company KPI columns (bank ratios,
NAV metrics, deliveries, ...), footnotes/caveats, the thesis, the events grid,
and the full insider log. Company-specific columns are stored as metadata + a
value map, so no column is ever dropped.

**Adding a new holding / watchlist name** does not require code changes: add a
`Company` (with its KPI/events/insider rows) and a `Holding` or `WatchlistItem`,
and it renders across the Dashboard, Overview, and its own company page
automatically. Nothing is keyed by spreadsheet row/position.

---

## Live prices, FX, and manual upload

All three are **configurable via environment variables** - no vendor is
hard-wired. See `.env.example` for the full list.

### Prices (`PRICE_API_PROVIDER`)

| value        | behaviour                                                             |
|--------------|-----------------------------------------------------------------------|
| `manual`     | no external calls; prices come only from manual upload (default)      |
| `yahoo`      | free, unofficial Yahoo Finance quotes - best free Nordic coverage     |
| `eodhd`      | EOD Historical Data (`PRICE_API_KEY`) - good Nordic + global equities |
| `twelvedata` | Twelve Data (`PRICE_API_KEY`)                                         |

**Provider suggestion & limitations.** For a portfolio spanning Nasdaq
Stockholm / First North / Spotlight, US equities, and a Canadian listing, a paid
**EODHD** subscription gives the cleanest Nordic + North-American equity
coverage. Free **Yahoo** works for most `.ST` tickers but is rate-limited, has no
SLA, and may not resolve newer First North / Spotlight symbols. **No standard
equity API covers Swedish funds** (Avanza Global/Zero, Protean, Lysa) or the
**Virtune Bitcoin certificate** - those are marked manual-only in
`src/lib/instruments.ts` and use the manual upload. Ticker -> provider-symbol
mapping lives in that same file; adjust symbols there if a vendor differs.

### FX (`FX_API_PROVIDER`)

Portfolio base currency is SEK (`BASE_CURRENCY`). USD/EUR/RMB/CAD prices are
converted using the latest `FxRate`.

| value          | behaviour                          |
|----------------|------------------------------------|
| `frankfurter`  | free ECB rates, no key (default)   |
| `exchangerate` | exchangerate.host (`FX_API_KEY`)   |
| `manual`       | keep the last stored rate          |

The seed inserts clearly-flagged **placeholder** FX rates so nothing divides by a
missing rate before the first refresh; the first FX refresh overwrites them.

### Manual price upload

On **Holdings**, the "Manual price entry" card accepts a single price
(ticker + price + currency) or a CSV paste (`TICKER,price,currency` per line).
Manual prices are stored with `source: "manual"` and timestamped; the UI labels
manual vs. live and flags stale prices.

### Refresh

- **Refresh now** button on the Dashboard/Holdings -> `POST /api/prices/refresh`
  (session-protected).
- **Daily cron** -> `GET /api/cron/prices` (secured by `CRON_SECRET`). On a
  provider failure the last good price is kept and flagged **stale** rather than
  blanked. Market value, G/L, return, portfolio total, platform split, and
  valuation multiples all recompute from the freshest prices automatically.

---

## Daily news

A scheduled task (`GET /api/cron/news`, secured by `CRON_SECRET`) searches, for
each holding and watchlist company **and their sectors/markets**, for recent
material news via the configured provider, filters for materiality,
de-duplicates, and stores `headline / source / URL / published date / summary /
ticker-or-market`. The Dashboard renders the results grouped by company/market,
newest first, each linking out to the original source, with the last-refresh
timestamp.

`NEWS_API_PROVIDER`: `none` (dormant - shows "no material news", never
fabricates), `newsapi`, `tavily` (search API well-suited to LLM summarisation),
or `marketaux`. Set `NEWS_API_KEY` accordingly. Summaries are short and always
link out (copyright-respecting). If a search returns nothing material, the feed
says so rather than inventing items.

---

## Deploy to Vercel

1. Push this repo to GitHub and import it in Vercel.
2. **Database:** SQLite on Vercel is ephemeral. For production use a hosted
   libSQL/**Turso** database or Postgres - change the `datasource` provider in
   `prisma/schema.prisma` and set `DATABASE_URL` accordingly, then run
   `prisma db push` and `npm run seed` against it.
3. **Environment variables** (Project -> Settings -> Environment Variables):

   | Variable | Notes |
   |---|---|
   | `DATABASE_URL` | production DB URL |
   | `NEXTAUTH_SECRET` | `openssl rand -base64 32` |
   | `NEXTAUTH_URL` | your deployment URL |
   | `ADMIN_EMAIL` / `ADMIN_NAME` | admin identity |
   | `ADMIN_PASSWORD_HASH` | **raw** bcrypt hash (no `\$` escaping on Vercel) |
   | `CRON_SECRET` | `openssl rand -hex 32` - protects the cron endpoints |
   | `PRICE_API_PROVIDER` / `PRICE_API_KEY` / `PRICE_API_BASE_URL` | price provider |
   | `FX_API_PROVIDER` / `FX_API_KEY` / `BASE_CURRENCY` | FX provider |
   | `NEWS_API_PROVIDER` / `NEWS_API_KEY` / `NEWS_API_BASE_URL` | news provider |

4. **Cron** is declared in `vercel.json` (`/api/cron/prices` weekday mornings,
   `/api/cron/news` daily ~07:00 CE(S)T; schedules are UTC). Vercel automatically
   sends the `CRON_SECRET` as a bearer token to cron routes.
5. Deploy. `npm run build` runs `prisma generate` first.

---

## Data integrity notes

- Figures come from company quarterly/annual reports; analyst estimates (e.g.
  Montrose) are labelled as estimates, not treated as verified.
- Derived quarters and fiscal-year conventions are preserved from the workbook's
  own footnotes (shown under each KPI table).
- Country classification (used in the macro map) is metadata, not a financial
  figure; the concentration tables shown are the workbook's own source-of-record
  values.
- Valuation aggregates exclude funds/certificates and skip loss-makers (n/m).
