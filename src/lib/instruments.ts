/**
 * Per-instrument market-data configuration. Maps each ticker to a provider
 * symbol and its native trading currency, and marks which instruments a
 * standard equity API cannot cover (funds, the Bitcoin certificate) — those
 * fall back to manual price entry.
 *
 * `yahoo` is the symbol on Yahoo Finance (Nasdaq Stockholm = .ST suffix,
 * First North / Spotlight often .ST too, US tickers bare). Other providers can
 * reuse `yahoo` or override via their own mapping later.
 */
export type Instrument = {
  ticker: string;
  yahoo?: string; // undefined = not fetchable via equity API (manual only)
  currency: string; // native quote currency
  manualOnly?: boolean;
};

export const INSTRUMENTS: Record<string, Instrument> = {
  // Montrose — Swedish / Nordic equities (SEK)
  MIPS: { ticker: "MIPS", yahoo: "MIPS.ST", currency: "SEK" },
  BONEX: { ticker: "BONEX", yahoo: "BONEX.ST", currency: "SEK" },
  KAMBI: { ticker: "KAMBI", yahoo: "KAMBI.ST", currency: "SEK" },
  OVZON: { ticker: "OVZON", yahoo: "OVZON.ST", currency: "SEK" },
  ACAST: { ticker: "ACAST", yahoo: "ACAST.ST", currency: "SEK" },
  HACK: { ticker: "HACK", yahoo: "HACK.ST", currency: "SEK" },
  CHEF: { ticker: "CHEF", yahoo: "CHEF.ST", currency: "SEK" },
  EAST: { ticker: "EAST", yahoo: "EAST.ST", currency: "SEK" },
  NREST: { ticker: "NREST", yahoo: "NREST.ST", currency: "SEK" },
  "INVE A": { ticker: "INVE A", yahoo: "INVE-A.ST", currency: "SEK" },
  AVARDA: { ticker: "AVARDA", yahoo: "AVARDA.ST", currency: "SEK" },
  ABB: { ticker: "ABB", yahoo: "ABB.ST", currency: "SEK" },
  KINV: { ticker: "KINV", yahoo: "KINV-B.ST", currency: "SEK" },
  PLEJD: { ticker: "PLEJD", yahoo: "PLEJD.ST", currency: "SEK" },

  // US equities (USD) — need FX to SEK
  MSFT: { ticker: "MSFT", yahoo: "MSFT", currency: "USD" },
  GOOGL: { ticker: "GOOGL", yahoo: "GOOG", currency: "USD" },
  NIO: { ticker: "NIO", yahoo: "NIO", currency: "USD" },

  // Canadian listing — Lundin Mining also trades in SEK on Nasdaq Stockholm
  LUMI: { ticker: "LUMI", yahoo: "LUMI.ST", currency: "SEK" },

  // Manual-only: funds & the Bitcoin certificate (not on standard equity APIs)
  VIRBTC: { ticker: "VIRBTC", currency: "SEK", manualOnly: true },
  PROTAN: { ticker: "PROTAN", currency: "SEK", manualOnly: true },
  AVGLO: { ticker: "AVGLO", currency: "SEK", manualOnly: true },
  AVZERO: { ticker: "AVZERO", currency: "SEK", manualOnly: true },
  LYSA: { ticker: "LYSA", currency: "SEK", manualOnly: true },
};

export function instrumentFor(ticker: string): Instrument {
  return INSTRUMENTS[ticker] ?? { ticker, currency: "SEK", manualOnly: true };
}
