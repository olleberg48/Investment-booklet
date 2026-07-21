import { prisma } from "@/lib/prisma";

/**
 * Portfolio valuation — the single source of truth for market values, G/L,
 * returns, platform split and portfolio totals. Everything is COMPUTED here
 * from the freshest PriceQuote per ticker (converted to SEK via FxRate), never
 * read from a stored/stale field. Adding a holding row makes it appear
 * everywhere automatically.
 */

export type PriceInfo = {
  price: number; // native price as quoted
  currency: string;
  priceSEK: number; // converted to SEK
  source: string; // "live" | "manual"
  provider: string | null;
  asOf: Date;
  stale: boolean;
};

export type EnrichedHolding = {
  id: string;
  ticker: string;
  name: string;
  sector: string | null;
  country: string | null;
  platform: string | null;
  type: string | null;
  shares: number;
  avgCost: number;
  costBasis: number;
  hasCompanyPage: boolean;
  price: PriceInfo | null;
  marketValue: number | null; // SEK
  unrealizedGL: number | null; // SEK
  returnPct: number | null;
};

const BASE = process.env.BASE_CURRENCY || "SEK";

/** Latest quote per ticker (most recent asOf). */
export async function getLatestPrices(): Promise<Map<string, PriceInfo>> {
  const quotes = await prisma.priceQuote.findMany({ orderBy: { asOf: "desc" } });
  const fx = await getFxMap();
  const map = new Map<string, PriceInfo>();
  for (const q of quotes) {
    if (map.has(q.ticker)) continue; // first = newest
    const priceSEK = toBase(q.price, q.currency, fx);
    map.set(q.ticker, {
      price: q.price,
      currency: q.currency,
      priceSEK,
      source: q.source,
      provider: q.provider,
      asOf: q.asOf,
      stale: q.stale,
    });
  }
  return map;
}

export async function getFxMap(): Promise<Map<string, number>> {
  const rates = await prisma.fxRate.findMany();
  const map = new Map<string, number>();
  for (const r of rates) map.set(`${r.base}/${r.quote}`, r.rate);
  return map;
}

/** Convert a native price to the base currency (SEK). */
export function toBase(price: number, currency: string, fx: Map<string, number>): number {
  if (!currency || currency === BASE) return price;
  const direct = fx.get(`${currency}/${BASE}`);
  if (direct) return price * direct;
  const inverse = fx.get(`${BASE}/${currency}`);
  if (inverse) return price / inverse;
  return price; // no rate available — treat as base rather than blanking
}

export async function getEnrichedHoldings(): Promise<EnrichedHolding[]> {
  const holdings = await prisma.holding.findMany({
    orderBy: [{ order: "asc" }],
    include: { company: { select: { id: true } } },
  });
  const prices = await getLatestPrices();

  return holdings.map((h) => {
    const price = prices.get(h.ticker) ?? null;
    const marketValue = price ? price.priceSEK * h.shares : h.seedMarketVal ?? null;
    const costBasis = h.costBasis || h.avgCost * h.shares;
    const unrealizedGL = marketValue != null ? marketValue - costBasis : null;
    const returnPct =
      marketValue != null && costBasis > 0 ? (marketValue - costBasis) / costBasis : null;
    return {
      id: h.id,
      ticker: h.ticker,
      name: h.name,
      sector: h.sector,
      country: h.country,
      platform: h.platform,
      type: h.type,
      shares: h.shares,
      avgCost: h.avgCost,
      costBasis,
      hasCompanyPage: Boolean(h.company),
      price,
      marketValue,
      unrealizedGL,
      returnPct,
    };
  });
}

export type PlatformRow = { platform: string; value: number; cost: number; gl: number; pct: number };

export type PortfolioSummary = {
  holdings: EnrichedHolding[];
  totalValue: number;
  totalCost: number;
  totalGL: number;
  totalReturnPct: number;
  byPlatform: PlatformRow[];
  pricesLastUpdated: Date | null;
  hasStale: boolean;
};

export async function getPortfolioSummary(): Promise<PortfolioSummary> {
  const holdings = await getEnrichedHoldings();
  let totalValue = 0;
  let totalCost = 0;
  const platformMap = new Map<string, { value: number; cost: number; gl: number }>();
  let lastUpdated: Date | null = null;
  let hasStale = false;

  for (const h of holdings) {
    const mv = h.marketValue ?? 0;
    totalValue += mv;
    totalCost += h.costBasis;
    const key = h.platform || "Other";
    const p = platformMap.get(key) ?? { value: 0, cost: 0, gl: 0 };
    p.value += mv;
    p.cost += h.costBasis;
    p.gl += h.unrealizedGL ?? 0;
    platformMap.set(key, p);
    if (h.price) {
      if (!lastUpdated || h.price.asOf > lastUpdated) lastUpdated = h.price.asOf;
      if (h.price.stale) hasStale = true;
    }
  }

  const byPlatform: PlatformRow[] = Array.from(platformMap.entries())
    .map(([platform, v]) => ({
      platform,
      value: v.value,
      cost: v.cost,
      gl: v.gl,
      pct: totalValue > 0 ? v.value / totalValue : 0,
    }))
    .sort((a, b) => b.value - a.value);

  return {
    holdings,
    totalValue,
    totalCost,
    totalGL: totalValue - totalCost,
    totalReturnPct: totalCost > 0 ? (totalValue - totalCost) / totalCost : 0,
    byPlatform,
    pricesLastUpdated: lastUpdated,
    hasStale,
  };
}
