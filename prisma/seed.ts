/**
 * Seed the database from data/seed.json (produced by scripts/extract_excel.py)
 * plus the single admin user from environment variables.
 *
 * Idempotent: safe to re-run. Company analysis, holdings, watchlist, KPIs,
 * insiders and the transaction ledger are fully replaced from the workbook;
 * live/manual PriceQuotes accumulated at runtime are preserved.
 *
 * Run:  npm run seed        (or  npm run db:reset  to wipe + reseed)
 */
import { readFileSync } from "fs";
import { join } from "path";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { loadEnvConfig } from "@next/env";

// Load .env.local / .env exactly as Next.js does — preserves special chars like
// the "$" in bcrypt hashes (which shell `source` would corrupt).
loadEnvConfig(process.cwd());

const prisma = new PrismaClient();

type Json = Record<string, unknown>;

/**
 * Country classification metadata (NOT a financial figure). Mirrors the
 * classification used in the workbook's Overview country view: equities by
 * primary listing/exposure, funds by stated primary geography.
 */
const COUNTRY: Record<string, string> = {
  MSFT: "USA", GOOGL: "USA", NIO: "China", LUMI: "Canada",
  MIPS: "Sweden", BONEX: "Sweden", OVZON: "Sweden", ACAST: "Sweden",
  HACK: "Sweden", CHEF: "Sweden", NREST: "Sweden", "INVE A": "Sweden",
  AVARDA: "Sweden", EAST: "Sweden", KAMBI: "Nordic", ABB: "Nordic",
  VIRBTC: "n/a", AVGLO: "Global", AVZERO: "Sweden", PROTAN: "Nordic",
  LYSA: "Global", KINV: "Sweden", PLEJD: "Sweden",
};

/**
 * Shared-driver map for the Overview macro section. Groups holdings by the
 * common exogenous driver that moves them, so portfolio-wide risk
 * concentrations are visible.
 */
const MACRO_DRIVERS: { driver: string; note: string; tickers: string[] }[] = [
  { driver: "Copper / base-metals price", note: "Earnings swing directly with the LME copper price.", tickers: ["LUMI"] },
  { driver: "iGaming tax & regulation", note: "Rising gambling taxes squeeze operator customers and betting turnover.", tickers: ["KAMBI", "HACK"] },
  { driver: "Rates & consumer-credit cycle", note: "Funding cost and credit losses track the rate/consumer cycle.", tickers: ["AVARDA"] },
  { driver: "US mega-cap tech / AI capex", note: "Cloud demand and AI-driven capex cycle.", tickers: ["MSFT", "GOOGL"] },
  { driver: "Chinese EV demand & price war", note: "Deliveries and vehicle margin exposed to China EV pricing.", tickers: ["NIO"] },
  { driver: "Baltic/Polish office real estate & rates", note: "Property values and financing costs move with rates.", tickers: ["EAST"] },
  { driver: "Nordic consumer discretionary", note: "Consumer spend on meal-kits, catering and cycling gear.", tickers: ["CHEF", "NREST", "MIPS"] },
  { driver: "Digital advertising", note: "Podcast ad pricing / sell-through.", tickers: ["ACAST"] },
  { driver: "Medtech / FDA approvals", note: "Regulatory decisions gate US commercial ramp.", tickers: ["BONEX"] },
  { driver: "Defence & space budgets", note: "NATO/European defence spend and space-as-infrastructure.", tickers: ["OVZON", "NREST"] },
  { driver: "Bitcoin price", note: "Certificate tracks BTC.", tickers: ["VIRBTC"] },
  { driver: "Broad-market beta (funds & investment cos)", note: "Diversified index / NAV exposure — the portfolio ballast.", tickers: ["AVGLO", "AVZERO", "PROTAN", "LYSA", "INVE A", "KINV"] },
];

/** Placeholder FX rates, clearly flagged stale — overwritten on first FX refresh. */
const FX_PLACEHOLDER: { base: string; quote: string; rate: number }[] = [
  { base: "USD", quote: "SEK", rate: 9.6 },
  { base: "EUR", quote: "SEK", rate: 11.3 },
  { base: "RMB", quote: "SEK", rate: 1.33 },
  { base: "CAD", quote: "SEK", rate: 7.0 },
];

function parseDate(s: unknown): Date | null {
  if (typeof s !== "string") return null;
  const m = /^\d{4}-\d{2}-\d{2}$/.exec(s.trim());
  if (!m) return null;
  const d = new Date(s + "T00:00:00Z");
  return isNaN(d.getTime()) ? null : d;
}

async function main() {
  const data = JSON.parse(
    readFileSync(join(process.cwd(), "data", "seed.json"), "utf8"),
  ) as Json;

  // ---- Admin user -------------------------------------------------------
  const email = (process.env.ADMIN_EMAIL || "admin@example.com").toLowerCase();
  let hash = process.env.ADMIN_PASSWORD_HASH || "";
  if (!hash) {
    // Dev fallback so the login gate works out of the box; documented in README.
    hash = bcrypt.hashSync("changeme", 12);
    console.warn("⚠  ADMIN_PASSWORD_HASH not set — seeding dev password 'changeme'. Set it for production.");
  }
  await prisma.user.upsert({
    where: { email },
    update: { passwordHash: hash, name: process.env.ADMIN_NAME || "Admin" },
    create: { email, passwordHash: hash, name: process.env.ADMIN_NAME || "Admin", role: "admin" },
  });
  console.log(`✔ admin user: ${email}`);

  // ---- Companies (+ KPIs, insiders) ------------------------------------
  const companies = (data.companies as Json[]) || [];
  // Wipe company-scoped data for a clean reseed.
  await prisma.quarterlyKPI.deleteMany();
  await prisma.insiderHolding.deleteMany();
  await prisma.insiderTransaction.deleteMany();
  await prisma.company.deleteMany();

  for (const c of companies) {
    const ins = (c.insiders as Json) || {};
    const company = await prisma.company.create({
      data: {
        ticker: String(c.ticker),
        sheet: (c.sheet as string) ?? null,
        name: String(c.name ?? c.ticker),
        kind: (c.kind as string) ?? null,
        type: (c.type as string) ?? null,
        listing: (c.listing as string) ?? null,
        platform: (c.platform as string) ?? null,
        shortInterest: (c.shortInterest as string) ?? null,
        shortInterestSource: (c.shortInterestSource as string) ?? null,
        specificLabel: (c.specificLabel as string) ?? null,
        thesis: (c.thesis as string) ?? null,
        notesJson: JSON.stringify(c.notes ?? []),
        kpiColumnsJson: JSON.stringify(c.kpiColumns ?? []),
        eventsJson: c.events ? JSON.stringify(c.events) : null,
        companyKpiBlocksJson: c.companyKpiBlocks ? JSON.stringify(c.companyKpiBlocks) : null,
        insiderTitle: (ins.title as string) ?? null,
        insiderOwnershipSummary: (ins.ownershipSummary as string) ?? null,
        insiderNetDevelopment: (ins.netDevelopment as string) ?? null,
        insiderScope: (ins.scope as string) ?? null,
      },
    });

    const rows = (c.kpiRows as Json[]) || [];
    if (rows.length) {
      await prisma.quarterlyKPI.createMany({
        data: rows.map((r, i) => ({
          companyId: company.id,
          period: String(r.period),
          isYear: Boolean(r.isYear),
          releaseDate: (r.releaseDate as string) ?? null,
          valuesJson: JSON.stringify(r.values ?? {}),
          order: i,
        })),
      });
    }

    const holdingsRows = (ins.holdings as Json[]) || [];
    if (holdingsRows.length) {
      await prisma.insiderHolding.createMany({
        data: holdingsRows.map((h, i) => ({
          companyId: company.id,
          insider: String(h.insider ?? ""),
          role: (h.role as string) ?? null,
          shares: h.shares != null ? String(h.shares) : null,
          options: h.options != null ? String(h.options) : null,
          note: (h.note as string) ?? null,
          order: i,
        })),
      });
    }

    const txns = (ins.transactions as Json[]) || [];
    if (txns.length) {
      await prisma.insiderTransaction.createMany({
        data: txns.map((t, i) => ({
          companyId: company.id,
          date: t.date != null ? String(t.date) : null,
          person: (t.person as string) ?? null,
          type: (t.type as string) ?? null,
          shares: t.shares != null ? String(t.shares) : null,
          price: t.price != null ? String(t.price) : null,
          note: (t.note as string) ?? null,
          isTotal: Boolean(t.isTotal),
          order: i,
        })),
      });
    }
  }
  console.log(`✔ companies: ${companies.length}`);

  // ---- Holdings ---------------------------------------------------------
  const holdings = (data.holdings as Json[]) || [];
  await prisma.holding.deleteMany();
  for (let i = 0; i < holdings.length; i++) {
    const h = holdings[i];
    const ticker = String(h.ticker);
    const company = await prisma.company.findUnique({ where: { ticker } });
    await prisma.holding.create({
      data: {
        ticker,
        name: String(h.name ?? ticker),
        sector: (h.sector as string) ?? null,
        country: COUNTRY[ticker] ?? null,
        platform: (h.platform as string) ?? null,
        type: (h.type as string) ?? null,
        shares: Number(h.shares ?? 0),
        avgCost: Number(h.avgCost ?? 0),
        costBasis: Number(h.costBasis ?? 0),
        currency: "SEK",
        asOfDate: parseDate(h.asOfDate),
        seedPrice: h.currentPrice != null ? Number(h.currentPrice) : null,
        seedMarketVal: h.marketValue != null ? Number(h.marketValue) : null,
        order: i,
        companyId: company?.id ?? null,
      },
    });

    // Seed a manual PriceQuote (workbook snapshot, already in SEK) so valuations
    // compute immediately, before any live refresh.
    if (h.currentPrice != null) {
      await prisma.priceQuote.create({
        data: {
          ticker,
          price: Number(h.currentPrice),
          currency: "SEK",
          source: "manual",
          provider: "workbook-snapshot",
          asOf: parseDate(h.asOfDate) ?? new Date(),
          stale: false,
        },
      });
    }
  }
  console.log(`✔ holdings: ${holdings.length}`);

  // ---- Watchlist --------------------------------------------------------
  const watchlist = (data.watchlist as Json[]) || [];
  await prisma.watchlistItem.deleteMany();
  for (let i = 0; i < watchlist.length; i++) {
    const w = watchlist[i];
    const ticker = String(w.ticker);
    const company = await prisma.company.findUnique({ where: { ticker } });
    await prisma.watchlistItem.create({
      data: {
        ticker,
        name: String(w.name ?? ticker),
        sector: (w.sector as string) ?? null,
        whyInteresting: (w.whyInteresting as string) ?? null,
        targetPrice: w.targetPrice != null ? Number(w.targetPrice) : null,
        status: (w.status as string) ?? null,
        notes: (w.notes as string) ?? null,
        order: i,
        companyId: company?.id ?? null,
      },
    });
  }
  console.log(`✔ watchlist: ${watchlist.length}`);

  // ---- Transaction ledger ----------------------------------------------
  const txns = (data.transactions as Json[]) || [];
  await prisma.transaction.deleteMany();
  if (txns.length) {
    await prisma.transaction.createMany({
      data: txns.map((t) => ({
        date: String(t.date),
        ticker: String(t.ticker),
        company: (t.company as string) ?? null,
        action: String(t.action ?? ""),
        shares: Number(t.shares ?? 0),
        price: t.price != null ? Number(t.price) : null,
        total: t.total != null ? Number(t.total) : null,
        platform: (t.platform as string) ?? null,
        notes: (t.notes as string) ?? null,
      })),
    });
  }
  console.log(`✔ transactions: ${txns.length}`);

  // ---- FX placeholders --------------------------------------------------
  for (const fx of FX_PLACEHOLDER) {
    await prisma.fxRate.upsert({
      where: { base_quote: { base: fx.base, quote: fx.quote } },
      update: {}, // never clobber a real fetched rate
      create: { base: fx.base, quote: fx.quote, rate: fx.rate, source: "placeholder" },
    });
  }
  console.log(`✔ fx placeholders: ${FX_PLACEHOLDER.length}`);

  // ---- Settings (overview concentration, macro map, meta) --------------
  const setSetting = (key: string, value: unknown) =>
    prisma.setting.upsert({
      where: { key },
      update: { valueJson: JSON.stringify(value) },
      create: { key, valueJson: JSON.stringify(value) },
    });

  await setSetting("overview:concentration", data.overview ?? {});
  await setSetting("macro:drivers", MACRO_DRIVERS);
  await setSetting("meta", data.meta ?? {});
  console.log("✔ settings: overview, macro, meta");

  // ---- Changelog seed ---------------------------------------------------
  const existing = await prisma.changelog.count();
  if (existing === 0) {
    await prisma.changelog.create({
      data: {
        kind: "data",
        summary: `Initial import from ${((data.meta as Json)?.sourceFile as string) ?? "workbook"}`,
        detail: `Seeded ${companies.length} company pages, ${holdings.length} holdings, ${watchlist.length} watchlist names, ${txns.length} ledger transactions.`,
      },
    });
    console.log("✔ changelog: initial entry");
  }

  console.log("\nSeed complete.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
