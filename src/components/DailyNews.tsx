import { prisma } from "@/lib/prisma";
import { Card, CardHeader, CardBody } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { fmtDate, fmtDateTime } from "@/lib/format";

/**
 * Daily News — rendered at the bottom of the Dashboard. Groups the most recent
 * material items by company/market, newest first, each linking out to the
 * original source. If the feed returned nothing material, it says so rather
 * than inventing items.
 */
export async function DailyNews() {
  const provider = process.env.NEWS_API_PROVIDER || "none";

  // Most recent fetch batch.
  const latest = await prisma.newsItem.findFirst({ orderBy: { fetchedAt: "desc" } });
  const since = latest ? new Date(latest.fetchedAt.getTime() - 1000 * 60 * 60 * 18) : null;

  const items = since
    ? await prisma.newsItem.findMany({
        where: { fetchedAt: { gte: since }, material: true },
        orderBy: [{ publishedAt: "desc" }, { fetchedAt: "desc" }],
        take: 120,
      })
    : [];

  // Group by ticker (company) or tag (market/sector).
  const groups = new Map<string, typeof items>();
  for (const it of items) {
    const key = it.ticker || it.tag || "Market";
    const arr = groups.get(key) ?? [];
    arr.push(it);
    groups.set(key, arr);
  }

  return (
    <Card>
      <CardHeader
        title="📰 Daily News"
        right={
          latest ? `Feed refreshed ${fmtDateTime(latest.fetchedAt)}` : "No feed yet"
        }
      />
      <CardBody>
        {items.length === 0 ? (
          <div className="text-sm text-muted">
            {provider === "none" ? (
              <>
                The daily-news feature is dormant. Set <code className="rounded bg-slate-100 px-1">NEWS_API_PROVIDER</code>{" "}
                (and a key) and enable the Vercel cron to populate this section. It will show only
                material, thesis-relevant items — never fabricated ones.
              </>
            ) : (
              "No material news in the latest run."
            )}
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {Array.from(groups.entries()).map(([key, group]) => (
              <div key={key}>
                <div className="mb-2 flex items-center gap-2">
                  <span className="text-sm font-semibold text-headerblue">{key}</span>
                  <Badge tone="gray">{group.length}</Badge>
                </div>
                <ul className="space-y-2">
                  {group.map((it) => (
                    <li key={it.id} className="rounded-lg border border-slate-100 p-2.5">
                      <a
                        href={it.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm font-medium text-subblue hover:underline"
                      >
                        {it.headline}
                      </a>
                      <div className="mt-0.5 text-xs text-muted">
                        {it.source} · {fmtDate(it.publishedAt)}
                        {it.tag ? <> · {it.tag}</> : null}
                      </div>
                      {it.summary ? (
                        <p className="mt-1 text-xs text-slate-600">{it.summary}</p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </CardBody>
    </Card>
  );
}
