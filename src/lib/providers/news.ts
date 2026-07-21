/**
 * Configurable, swappable news-search provider. Chosen via NEWS_API_PROVIDER;
 * no vendor is hard-wired. Adapters:
 *   - "none":      feature dormant — returns nothing (never fabricates)
 *   - "newsapi":   newsapi.org /v2/everything
 *   - "tavily":    tavily.com search (well-suited to LLM summarisation)
 *   - "marketaux": marketaux.com news (ticker-aware)
 *
 * Each adapter returns REAL articles from the provider. Materiality filtering
 * and summarisation happen in lib/news.ts. If a provider returns nothing, the
 * feed shows "no material news" rather than inventing items.
 */
export type Article = {
  headline: string;
  url: string;
  source: string;
  publishedAt: string | null;
  summary: string | null;
};

export type NewsQuery = { ticker: string | null; scope: "company" | "market" | "sector"; tag: string; query: string };

async function newsapi(q: NewsQuery): Promise<Article[]> {
  const key = process.env.NEWS_API_KEY;
  if (!key) return [];
  const base = process.env.NEWS_API_BASE_URL || "https://newsapi.org";
  const from = new Date(Date.now() - 1000 * 60 * 60 * 36).toISOString().slice(0, 10);
  const url = `${base}/v2/everything?q=${encodeURIComponent(q.query)}&from=${from}&sortBy=publishedAt&language=en&pageSize=8&apiKey=${key}`;
  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return [];
    const json = await res.json();
    return (json?.articles || []).map((a: Record<string, unknown>) => ({
      headline: String(a.title ?? ""),
      url: String(a.url ?? ""),
      source: String((a.source as Record<string, unknown>)?.name ?? "news"),
      publishedAt: (a.publishedAt as string) ?? null,
      summary: (a.description as string) ?? null,
    }));
  } catch {
    return [];
  }
}

async function tavily(q: NewsQuery): Promise<Article[]> {
  const key = process.env.NEWS_API_KEY;
  if (!key) return [];
  const base = process.env.NEWS_API_BASE_URL || "https://api.tavily.com";
  try {
    const res = await fetch(`${base}/search`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      body: JSON.stringify({
        api_key: key,
        query: q.query,
        topic: "news",
        days: 2,
        max_results: 8,
        search_depth: "basic",
      }),
    });
    if (!res.ok) return [];
    const json = await res.json();
    return (json?.results || []).map((r: Record<string, unknown>) => ({
      headline: String(r.title ?? ""),
      url: String(r.url ?? ""),
      source: (() => {
        try {
          return new URL(String(r.url)).hostname.replace(/^www\./, "");
        } catch {
          return "web";
        }
      })(),
      publishedAt: (r.published_date as string) ?? null,
      summary: (r.content as string)?.slice(0, 240) ?? null,
    }));
  } catch {
    return [];
  }
}

async function marketaux(q: NewsQuery): Promise<Article[]> {
  const key = process.env.NEWS_API_KEY;
  if (!key) return [];
  const base = process.env.NEWS_API_BASE_URL || "https://api.marketaux.com";
  const params = new URLSearchParams({ api_token: key, language: "en", limit: "8" });
  if (q.ticker) params.set("search", q.query);
  else params.set("search", q.query);
  try {
    const res = await fetch(`${base}/v1/news/all?${params.toString()}`, { cache: "no-store" });
    if (!res.ok) return [];
    const json = await res.json();
    return (json?.data || []).map((a: Record<string, unknown>) => ({
      headline: String(a.title ?? ""),
      url: String(a.url ?? ""),
      source: String(a.source ?? "marketaux"),
      publishedAt: (a.published_at as string) ?? null,
      summary: (a.description as string) ?? null,
    }));
  } catch {
    return [];
  }
}

export async function searchNews(q: NewsQuery): Promise<Article[]> {
  const provider = (process.env.NEWS_API_PROVIDER || "none").toLowerCase();
  switch (provider) {
    case "newsapi":
      return newsapi(q);
    case "tavily":
      return tavily(q);
    case "marketaux":
      return marketaux(q);
    case "none":
    default:
      return [];
  }
}

export function newsProviderName(): string {
  return (process.env.NEWS_API_PROVIDER || "none").toLowerCase();
}
