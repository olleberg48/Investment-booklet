import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { Card, CardHeader, CardBody } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { fmtSEK } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function WatchlistPage() {
  const items = await prisma.watchlistItem.findMany({
    orderBy: { order: "asc" },
    include: { company: { select: { ticker: true } } },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-headerblue">Research / Watchlist</h1>
        <p className="text-sm text-muted">
          Tracked names with full analysis pages. Bull and bear cases only — information, not advice.
        </p>
      </div>

      {items.map((w) => (
        <Card key={w.id}>
          <CardHeader
            title={
              <span className="flex items-center gap-2">
                {w.company ? (
                  <Link className="link" href={`/company/${encodeURIComponent(w.ticker)}`}>
                    {w.ticker}
                  </Link>
                ) : (
                  w.ticker
                )}
                <span className="font-normal normal-case text-ink">· {w.name}</span>
              </span>
            }
            right={
              <span className="flex items-center gap-2">
                {w.status ? <Badge tone="neu">{w.status}</Badge> : null}
                {w.targetPrice != null ? <span>Target {fmtSEK(w.targetPrice, { decimals: 0 })}</span> : null}
              </span>
            }
          />
          <CardBody className="space-y-3">
            {w.sector ? <div className="text-xs uppercase tracking-wide text-muted">{w.sector}</div> : null}
            {w.whyInteresting ? (
              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-headerblue">
                  Why interesting
                </div>
                <p className="mt-1 text-sm leading-relaxed text-slate-700">{w.whyInteresting}</p>
              </div>
            ) : null}
            {w.notes ? (
              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-headerblue">
                  Notes & risks
                </div>
                <p className="mt-1 text-sm leading-relaxed text-slate-700">{w.notes}</p>
              </div>
            ) : null}
            {w.company ? (
              <Link
                className="inline-block text-sm text-subblue hover:underline"
                href={`/company/${encodeURIComponent(w.ticker)}`}
              >
                View full analysis (KPIs, events, insiders) →
              </Link>
            ) : null}
          </CardBody>
        </Card>
      ))}

      <p className="text-xs text-muted">
        To add a name: create a Company row (+ its KPI/events/insider data) and a WatchlistItem —
        it appears here and gets its own analysis page automatically.
      </p>
    </div>
  );
}
