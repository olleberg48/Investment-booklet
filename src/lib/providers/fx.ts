/**
 * Configurable FX provider. Portfolio base currency is SEK. Adapters:
 *   - "frankfurter": free ECB rates, no key (default)
 *   - "exchangerate": exchangerate.host / apilayer (needs FX_API_KEY)
 *   - "manual":       keep the last stored rate (no external call)
 */
export type FxQuote = { base: string; quote: string; rate: number };

const NEEDED_BASES = ["USD", "EUR", "RMB", "CAD"];

async function fetchFrankfurter(): Promise<FxQuote[]> {
  const url = process.env.FX_API_BASE_URL || "https://api.frankfurter.app";
  const out: FxQuote[] = [];
  // Per-currency X -> SEK (how many SEK per 1 X). Frankfurter uses CNY, not RMB.
  for (const b of NEEDED_BASES) {
    const from = b === "RMB" ? "CNY" : b;
    try {
      const res = await fetch(`${url}/latest?from=${from}&to=SEK`, { cache: "no-store" });
      if (!res.ok) continue;
      const json = await res.json();
      const rate = json?.rates?.SEK;
      if (typeof rate === "number") out.push({ base: b, quote: "SEK", rate });
    } catch {
      /* skip */
    }
  }
  return out;
}

async function fetchExchangerate(): Promise<FxQuote[]> {
  const key = process.env.FX_API_KEY;
  const url = process.env.FX_API_BASE_URL || "https://api.exchangerate.host";
  const out: FxQuote[] = [];
  for (const b of NEEDED_BASES) {
    const from = b === "RMB" ? "CNY" : b;
    try {
      const q = key ? `&access_key=${key}` : "";
      const res = await fetch(`${url}/convert?from=${from}&to=SEK&amount=1${q}`, { cache: "no-store" });
      const json = await res.json();
      const rate = Number(json?.result);
      if (rate) out.push({ base: b, quote: "SEK", rate });
    } catch {
      /* skip */
    }
  }
  return out;
}

export async function fetchFxRates(): Promise<{ rates: FxQuote[]; provider: string }> {
  const provider = (process.env.FX_API_PROVIDER || "frankfurter").toLowerCase();
  switch (provider) {
    case "frankfurter":
      return { rates: await fetchFrankfurter(), provider };
    case "exchangerate":
      return { rates: await fetchExchangerate(), provider };
    case "manual":
    default:
      return { rates: [], provider: "manual" };
  }
}
