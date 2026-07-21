import Link from "next/link";
import { notFound } from "next/navigation";
import { getCompany } from "@/lib/company";
import { getEnrichedHoldings } from "@/lib/portfolio";
import { Card, CardHeader, CardBody } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { KPITable } from "@/components/KPITable";
import { EventsGrid } from "@/components/EventsGrid";
import { InsiderTable } from "@/components/InsiderTable";
import { CompanyKpiBlocks } from "@/components/CompanyKpiBlocks";
import { ShortInterestBadge } from "@/components/ShortInterestBadge";
import { PriceBadge } from "@/components/PriceBadge";
import { fmtSEK, signSEK, signPct, classForGL } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function CompanyPage({ params }: { params: { ticker: string } }) {
  const ticker = decodeURIComponent(params.ticker);
  const c = await getCompany(ticker);
  if (!c) notFound();

  const holdings = await getEnrichedHoldings();
  const position = holdings.find((h) => h.ticker === c.ticker) ?? null;
  const isWatchlist = !position;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <Link href={isWatchlist ? "/watchlist" : "/"} className="text-xs text-subblue hover:underline">
          ← Back to {isWatchlist ? "Watchlist" : "Dashboard"}
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold text-headerblue">
            {c.ticker} <span className="font-normal text-slate-400">·</span>{" "}
            <span className="text-ink">{c.name}</span>
          </h1>
          {c.kind ? <Badge tone="info">{c.kind}</Badge> : null}
          {isWatchlist ? <Badge tone="neu">Watchlist</Badge> : <Badge tone="pos">Holding</Badge>}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
          {c.type ? <span>Type: {c.type}</span> : null}
          {c.listing ? <span>Listing: {c.listing}</span> : null}
          {c.platform ? <span>Platform: {c.platform}</span> : null}
          <ShortInterestBadge raw={c.shortInterest} source={c.shortInterestSource} />
        </div>
      </div>

      {/* Position summary (holdings only) */}
      {position ? (
        <Card>
          <CardHeader title="Position" right={<PriceBadge price={position.price} />} />
          <CardBody>
            <div className="grid grid-cols-2 gap-4 md:grid-cols-6">
              <Mini label="Shares" value={position.shares.toLocaleString("sv-SE")} />
              <Mini label="Avg cost" value={fmtSEK(position.avgCost, { decimals: 2 })} />
              <Mini
                label="Price"
                value={position.price ? fmtSEK(position.price.priceSEK, { decimals: 2 }) : "—"}
              />
              <Mini label="Market value" value={fmtSEK(position.marketValue)} />
              <Mini label="G/L" value={signSEK(position.unrealizedGL)} cls={classForGL(position.unrealizedGL)} />
              <Mini label="Return" value={signPct(position.returnPct)} cls={classForGL(position.returnPct)} />
            </div>
          </CardBody>
        </Card>
      ) : null}

      {/* Thesis */}
      {c.thesis ? (
        <Card>
          <CardHeader title="💡 Investment Thesis" />
          <CardBody>
            <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">
              {c.thesis.replace(/^💡\s*(INVESTMENT THESIS:)?\s*/i, "")}
            </p>
          </CardBody>
        </Card>
      ) : null}

      {/* KPI table */}
      {c.rows.length > 0 ? (
        <Card>
          <CardHeader
            title="Quarterly KPIs"
            right={c.latestQuarter ? `latest: ${c.latestQuarter}` : undefined}
          />
          <CardBody className="p-0">
            <div className="p-2">
              <KPITable columns={c.columns} rows={c.rows} specificLabel={c.specificLabel} />
            </div>
            {c.notes.length > 0 ? (
              <div className="space-y-1 border-t border-slate-100 px-4 py-3">
                {c.notes.map((n, i) => (
                  <p key={i} className="text-xs text-muted">
                    {n}
                  </p>
                ))}
              </div>
            ) : null}
          </CardBody>
        </Card>
      ) : (
        <Card>
          <CardBody>
            <p className="text-sm text-muted">
              ⏳ Analysis page shell — KPI history to be populated for {c.name}.
            </p>
          </CardBody>
        </Card>
      )}

      {/* Company-specific KPI blocks */}
      {c.companyKpiBlocks && c.companyKpiBlocks.length > 0 ? (
        <Card>
          <CardHeader title="📊 Company-specific KPIs" />
          <CardBody>
            <CompanyKpiBlocks blocks={c.companyKpiBlocks} />
          </CardBody>
        </Card>
      ) : null}

      {/* Events & catalysts */}
      {c.events ? (
        <Card>
          <CardHeader title="📅 Events & Catalysts" />
          <CardBody>
            <EventsGrid data={c.events} />
          </CardBody>
        </Card>
      ) : null}

      {/* Insider ownership */}
      {c.insider.transactions.length > 0 || c.insider.holdings.length > 0 || c.insider.netDevelopment ? (
        <Card>
          <CardHeader title="👤 Insider Ownership" />
          <CardBody>
            <InsiderTable
              title={c.insider.title}
              ownershipSummary={c.insider.ownershipSummary}
              holdings={c.insider.holdings}
              transactions={c.insider.transactions}
              netDevelopment={c.insider.netDevelopment}
              scope={c.insider.scope}
            />
          </CardBody>
        </Card>
      ) : null}
    </div>
  );
}

function Mini({ label, value, cls = "text-ink" }: { label: string; value: string; cls?: string }) {
  return (
    <div>
      <div className="text-xs uppercase tracking-wide text-muted">{label}</div>
      <div className={`mt-0.5 font-semibold ${cls}`}>{value}</div>
    </div>
  );
}
