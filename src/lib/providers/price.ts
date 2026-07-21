import { instrumentFor } from "@/lib/instruments";

/**
 * Configurable, swappable price-provider layer. The provider is chosen via
 * PRICE_API_PROVIDER; no vendor is hard-wired. Built-in adapters:
 *   - "manual":     no external calls; prices come only from manual upload
 *   - "yahoo":      free, unofficial Yahoo Finance chart endpoint (best Nordic
 *                   coverage of the free options; rate-limited, no SLA)
 *   - "eodhd":      EOD Historical Data (needs PRICE_API_KEY)
 *   - "twelvedata": Twelve Data (needs PRICE_API_KEY)
 *
 * Add a paid vendor by implementing one function and mapping it below.
 */
export type Quote = { ticker: string; price: number; currency: string };
export type PriceResult = { quotes: Quote[]; failed: string[]; provider: string };

async function fetchYahoo(tickers: string[]): Promise<PriceResult> {
  const base = process.env.PRICE_API_BASE_URL || "https://query1.finance.yahoo.com";
  const quotes: Quote[] = [];
  const failed: string[] = [];
  for (const t of tickers) {
    const inst = instrumentFor(t);
    if (!inst.yahoo) {
      failed.push(t);
      continue;
    }
    try {
      const url = `${base}/v8/finance/chart/${encodeURIComponent(inst.yahoo)}?interval=1d&range=1d`;
      const res = await fetch(url, {
        headers: { "User-Agent": "Mozilla/5.0 (investeringsbok)" },
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const r = json?.chart?.result?.[0];
      const price = r?.meta?.regularMarketPrice;
      const currency = r?.meta?.currency || inst.currency;
      if (typeof price !== "number") throw new Error("no price");
      quotes.push({ ticker: t, price, currency });
    } catch {
      failed.push(t);
    }
  }
  return { quotes, failed, provider: "yahoo" };
}

async function fetchEodhd(tickers: string[]): Promise<PriceResult> {
  const key = process.env.PRICE_API_KEY;
  const base = process.env.PRICE_API_BASE_URL || "https://eodhd.com/api";
  const quotes: Quote[] = [];
  const failed: string[] = [];
  if (!key) return { quotes, failed: tickers, provider: "eodhd" };
  for (const t of tickers) {
    const inst = instrumentFor(t);
    const sym = inst.yahoo ? inst.yahoo.replace(".ST", ".ST") : null; // EODHD uses .ST too
    if (!sym) { failed.push(t); continue; }
    try {
      const res = await fetch(`${base}/real-time/${encodeURIComponent(sym)}?api_token=${key}&fmt=json`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const price = Number(json?.close);
      if (!price) throw new Error("no price");
      quotes.push({ ticker: t, price, currency: inst.currency });
    } catch {
      failed.push(t);
    }
  }
  return { quotes, failed, provider: "eodhd" };
}

async function fetchTwelveData(tickers: string[]): Promise<PriceResult> {
  const key = process.env.PRICE_API_KEY;
  const base = process.env.PRICE_API_BASE_URL || "https://api.twelvedata.com";
  const quotes: Quote[] = [];
  const failed: string[] = [];
  if (!key) return { quotes, failed: tickers, provider: "twelvedata" };
  for (const t of tickers) {
    const inst = instrumentFor(t);
    if (!inst.yahoo) { failed.push(t); continue; }
    try {
      const res = await fetch(
        `${base}/price?symbol=${encodeURIComponent(inst.yahoo)}&apikey=${key}`,
        { cache: "no-store" },
      );
      const json = await res.json();
      const price = Number(json?.price);
      if (!price) throw new Error("no price");
      quotes.push({ ticker: t, price, currency: inst.currency });
    } catch {
      failed.push(t);
    }
  }
  return { quotes, failed, provider: "twelvedata" };
}

/** Fetch live quotes for the given tickers using the configured provider. */
export async function fetchPrices(tickers: string[]): Promise<PriceResult> {
  const provider = (process.env.PRICE_API_PROVIDER || "manual").toLowerCase();
  // Only fetch instruments an equity API can cover.
  const fetchable = tickers.filter((t) => !instrumentFor(t).manualOnly);
  switch (provider) {
    case "yahoo":
      return fetchYahoo(fetchable);
    case "eodhd":
      return fetchEodhd(fetchable);
    case "twelvedata":
      return fetchTwelveData(fetchable);
    case "manual":
    default:
      return { quotes: [], failed: [], provider: "manual" };
  }
}
