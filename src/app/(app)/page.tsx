import Link from "next/link";
import { getPortfolioSummary } from "@/lib/portfolio";
import { Card, CardHeader, CardBody } from "@/components/ui/Card";
import { PriceBadge } from "@/components/PriceBadge";
import { RefreshButton } from "@/components/RefreshButton";
import { DailyNews } from "@/components/DailyNews";
import { fmtSEK, fmtDateTime, signSEK, signPct, classForGL, fmtNum } from "@/lib/format";

export const dynamic = "force-dynamic";

const PLATFORM_ORDER = ["Montrose", "Avanza", "Lysa"];

export default async function DashboardPage() {
  const p = await getPortfolioSummary();

  const platforms = Array.from(new Set(p.holdings.map((h) => h.platform || "Other"))).sort(
    (a, b) => {
      const ia = PLATFORM_ORDER.indexOf(a);
      const ib = PLATFORM_ORDER.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    },
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-headerblue">KPI Dashboard</h1>
          <p className="text-sm text-muted">
            All figures computed live from the freshest prices. Update prices on the Holdings page.
          </p>
        </div>
        <div className="flex items-center gap-3 text-right">
          <div className="text-xs text-muted">
            Prices last updated
            <div className="font-medium text-slate-700">{fmtDateTime(p.pricesLastUpdated)}</div>
            {p.hasStale ? <div className="text-negfg">Some prices are stale</div> : null}
          </div>
          <RefreshButton />
        </div>
      </div>

      {/* Summary tiles */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="# Holdings" value={fmtNum(p.holdings.length)} />
        <Stat label="Total Value" value={fmtSEK(p.totalValue)} />
        <Stat label="Cost Basis" value={fmtSEK(p.totalCost)} />
        <Stat label="Unrealized G/L" value={signSEK(p.totalGL)} tone={p.totalGL} />
        <Stat label="Return" value={signPct(p.totalReturnPct)} tone={p.totalGL} />
      </div>

      {/* Holdings grouped by platform */}
      {platforms.map((platform) => {
        const rows = p.holdings.filter((h) => (h.platform || "Other") === platform);
        const subtotal = rows.reduce((s, h) => s + (h.marketValue ?? 0), 0);
        return (
          <Card key={platform}>
            <CardHeader title={`▶ ${platform}`} right={fmtSEK(subtotal)} />
            <CardBody className="p-0">
              <div className="scroll-x">
                <table className="w-full min-w-[820px] border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200">
                      <th className="th">Ticker</th>
                      <th className="th">Company</th>
                      <th className="th">Sector</th>
                      <th className="th text-right">Shares</th>
                      <th className="th text-right">Price</th>
                      <th className="th text-right">Market Value</th>
                      <th className="th text-right">G/L</th>
                      <th className="th text-right">Return</th>
                      <th className="th text-center">Src</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((h) => (
                      <tr key={h.id} className="border-b border-slate-100 hover:bg-datablue/40">
                        <td className="td font-semibold">
                          {h.hasCompanyPage ? (
                            <Link className="link" href={`/company/${encodeURIComponent(h.ticker)}`}>
                              {h.ticker}
                            </Link>
                          ) : (
                            h.ticker
                          )}
                        </td>
                        <td className="td">{h.name}</td>
                        <td className="td text-slate-600">{h.sector || "—"}</td>
                        <td className="td text-right">{fmtNum(h.shares, h.shares % 1 ? 2 : 0)}</td>
                        <td className="td text-right">
                          {h.price ? fmtSEK(h.price.priceSEK, { decimals: 2 }) : "—"}
                        </td>
                        <td className="td text-right font-medium">{fmtSEK(h.marketValue)}</td>
                        <td className={`td text-right ${classForGL(h.unrealizedGL)}`}>
                          {signSEK(h.unrealizedGL)}
                        </td>
                        <td className={`td text-right ${classForGL(h.returnPct)}`}>
                          {signPct(h.returnPct)}
                        </td>
                        <td className="td text-center">
                          <PriceBadge price={h.price} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardBody>
          </Card>
        );
      })}

      {/* Platform split */}
      <Card>
        <CardHeader title="▶ Platform Split" />
        <CardBody className="p-0">
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b border-slate-200">
                <th className="th">Platform</th>
                <th className="th text-right">Value</th>
                <th className="th text-right">% of total</th>
              </tr>
            </thead>
            <tbody>
              {p.byPlatform.map((r) => (
                <tr key={r.platform} className="border-b border-slate-100">
                  <td className="td font-medium">{r.platform}</td>
                  <td className="td text-right">{fmtSEK(r.value)}</td>
                  <td className="td text-right">{signPct(r.pct).replace("+", "")}</td>
                </tr>
              ))}
              <tr className="bg-slate-50 font-semibold">
                <td className="td">TOTAL</td>
                <td className="td text-right">{fmtSEK(p.totalValue)}</td>
                <td className="td text-right">100%</td>
              </tr>
            </tbody>
          </table>
        </CardBody>
      </Card>

      {/* Daily news */}
      <DailyNews />
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: number }) {
  const color = tone == null ? "text-headerblue" : tone >= 0 ? "text-posfg" : "text-negfg";
  return (
    <div className="card px-4 py-3">
      <div className="text-xs uppercase tracking-wide text-muted">{label}</div>
      <div className={`mt-1 text-lg font-bold ${color}`}>{value}</div>
    </div>
  );
}
