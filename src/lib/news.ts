import { prisma } from "@/lib/prisma";
import { searchNews, newsProviderName, NewsQuery, Article } from "@/lib/providers/news";

/**
 * Daily news orchestration. For each holding and watchlist company — and for
 * their markets/sectors — search recent news via the configured provider,
 * filter for materiality, de-duplicate, and store. Never fabricates: if the
 * search returns nothing material, nothing is stored and the Dashboard shows
 * "no material news".
 */

// Sector → market/theme queries so portfolio-wide sector news is captured too.
const SECTOR_QUERIES: Record<string, string> = {
  Technology: "Nordic technology sector",
  Financials: "Swedish banks consumer credit",
  Healthcare: "medtech regulation FDA Europe",
  Materials: "copper price LME mining",
  "Real Estate": "Nordic Baltic office real estate",
  "Consumer Discretionary": "Nordic consumer spending",
};

// Materiality: down-weight routine noise, up-weight thesis-relevant keywords.
const MATERIAL_KEYWORDS = [
  "report", "results", "quarter", "guidance", "profit", "loss", "acquisition",
  "order", "contract", "approval", "fda", "launch", "dividend", "buyback",
  "ceo", "downgrade", "upgrade", "target", "lawsuit", "regulator", "tax",
  "warning", "record", "growth", "margin", "layoff", "recall",
];

function isMaterial(a: Article): boolean {
  const hay = `${a.headline} ${a.summary ?? ""}`.toLowerCase();
  return MATERIAL_KEYWORDS.some((k) => hay.includes(k));
}

function buildQueries(
  companies: { ticker: string; name: string; sector: string | null }[],
): NewsQuery[] {
  const queries: NewsQuery[] = [];
  for (const c of companies) {
    queries.push({ ticker: c.ticker, scope: "company", tag: c.name, query: `${c.name} stock` });
  }
  // One query per distinct sector present.
  const sectors = Array.from(new Set(companies.map((c) => c.sector).filter(Boolean))) as string[];
  for (const s of sectors) {
    queries.push({ ticker: null, scope: "sector", tag: s, query: SECTOR_QUERIES[s] || `${s} sector news` });
  }
  return queries;
}

export async function runDailyNews(): Promise<{
  provider: string;
  queries: number;
  stored: number;
  material: number;
}> {
  const provider = newsProviderName();

  const [holdings, watch] = await Promise.all([
    prisma.holding.findMany({ select: { ticker: true, name: true, sector: true } }),
    prisma.watchlistItem.findMany({ select: { ticker: true, name: true, sector: true } }),
  ]);
  const companies = [...holdings, ...watch];
  const queries = buildQueries(companies);

  if (provider === "none") {
    return { provider, queries: queries.length, stored: 0, material: 0 };
  }

  let stored = 0;
  let material = 0;
  const seen = new Set<string>();

  for (const q of queries) {
    const articles = await searchNews(q);
    for (const a of articles) {
      if (!a.url || !a.headline) continue;
      if (seen.has(a.url)) continue;
      seen.add(a.url);
      const mat = isMaterial(a);
      if (!mat) continue; // only material items reach the feed
      material++;

      const publishedAt = a.publishedAt ? new Date(a.publishedAt) : null;
      try {
        await prisma.newsItem.upsert({
          where: { ticker_url: { ticker: q.ticker ?? "", url: a.url } },
          update: {
            headline: a.headline,
            summary: a.summary,
            source: a.source,
            publishedAt: publishedAt && !isNaN(publishedAt.getTime()) ? publishedAt : null,
            tag: q.tag,
            scope: q.scope,
            material: true,
            fetchedAt: new Date(),
          },
          create: {
            ticker: q.ticker ?? "",
            scope: q.scope,
            tag: q.tag,
            headline: a.headline,
            url: a.url,
            source: a.source,
            publishedAt: publishedAt && !isNaN(publishedAt.getTime()) ? publishedAt : null,
            summary: a.summary,
            material: true,
          },
        });
        stored++;
      } catch {
        /* ignore dup / constraint */
      }
    }
  }

  if (stored > 0) {
    await prisma.changelog.create({
      data: {
        kind: "news",
        summary: `Daily news refresh via ${provider}`,
        detail: `${stored} material items across ${queries.length} queries.`,
      },
    });
  }

  return { provider, queries: queries.length, stored, material };
}
