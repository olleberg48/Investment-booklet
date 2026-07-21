import { prisma } from "@/lib/prisma";
import { fetchPrices } from "@/lib/providers/price";
import { fetchFxRates } from "@/lib/providers/fx";

/**
 * Orchestrates a live price + FX refresh:
 *   1. Refresh FX rates (X/SEK) from the configured FX provider.
 *   2. Fetch live prices for all fetchable holdings + watchlist instruments.
 *   3. Store each as a new PriceQuote (source "live"). On failure, keep the last
 *      good price and mark the newest quote stale rather than blanking it.
 * Manual-only instruments (funds, the certificate) are untouched.
 */
export async function refreshPricesAndFx(): Promise<{
  provider: string;
  fxProvider: string;
  updated: number;
  failed: number;
  fxUpdated: number;
}> {
  // 1. FX
  const { rates, provider: fxProvider } = await fetchFxRates();
  let fxUpdated = 0;
  for (const r of rates) {
    await prisma.fxRate.upsert({
      where: { base_quote: { base: r.base, quote: r.quote } },
      update: { rate: r.rate, source: fxProvider, asOf: new Date() },
      create: { base: r.base, quote: r.quote, rate: r.rate, source: fxProvider },
    });
    fxUpdated++;
  }

  // 2. Which tickers to price (holdings + watchlist with a company/instrument)
  const [holdings, watch] = await Promise.all([
    prisma.holding.findMany({ select: { ticker: true } }),
    prisma.watchlistItem.findMany({ select: { ticker: true } }),
  ]);
  const tickers = Array.from(new Set([...holdings, ...watch].map((x) => x.ticker)));

  const { quotes, failed, provider } = await fetchPrices(tickers);

  // 3. Store live quotes
  let updated = 0;
  for (const q of quotes) {
    await prisma.priceQuote.create({
      data: {
        ticker: q.ticker,
        price: q.price,
        currency: q.currency,
        source: "live",
        provider,
        asOf: new Date(),
        stale: false,
      },
    });
    updated++;
  }

  // Mark failures stale: clone the last good quote with stale=true so the value
  // is preserved but flagged, rather than disappearing.
  for (const t of failed) {
    const last = await prisma.priceQuote.findFirst({
      where: { ticker: t },
      orderBy: { asOf: "desc" },
    });
    if (last && !last.stale) {
      await prisma.priceQuote.create({
        data: {
          ticker: t,
          price: last.price,
          currency: last.currency,
          source: last.source,
          provider: last.provider,
          asOf: new Date(),
          stale: true,
        },
      });
    }
  }

  if (updated > 0 || fxUpdated > 0) {
    await prisma.changelog.create({
      data: {
        kind: "price",
        summary: `Price refresh via ${provider}`,
        detail: `${updated} live quotes, ${failed.length} failed, ${fxUpdated} FX rates (${fxProvider}).`,
      },
    });
  }

  return { provider, fxProvider, updated, failed: failed.length, fxUpdated };
}
