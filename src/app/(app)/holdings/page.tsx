import { getEnrichedHoldings } from "@/lib/portfolio";
import { Card, CardHeader, CardBody } from "@/components/ui/Card";
import { RefreshButton } from "@/components/RefreshButton";
import { HoldingsTable } from "@/components/HoldingsTable";
import { ManualPriceForm } from "@/components/ManualPriceForm";

export const dynamic = "force-dynamic";

export default async function HoldingsPage() {
  const holdings = await getEnrichedHoldings();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-headerblue">Holdings</h1>
          <p className="text-sm text-muted">
            Sortable positions. Market value, G/L and return are computed from the freshest price.
          </p>
        </div>
        <RefreshButton />
      </div>

      <Card>
        <CardHeader title="All holdings" right={`${holdings.length} positions`} />
        <CardBody className="p-0">
          <HoldingsTable
            rows={holdings.map((h) => ({
              ticker: h.ticker,
              name: h.name,
              sector: h.sector,
              platform: h.platform,
              type: h.type,
              shares: h.shares,
              avgCost: h.avgCost,
              priceSEK: h.price?.priceSEK ?? null,
              priceSource: h.price?.source ?? null,
              priceStale: h.price?.stale ?? false,
              currency: h.price?.currency ?? "SEK",
              marketValue: h.marketValue,
              unrealizedGL: h.unrealizedGL,
              returnPct: h.returnPct,
              hasCompanyPage: h.hasCompanyPage,
            }))}
          />
        </CardBody>
      </Card>

      {/* Manual price upload */}
      <Card>
        <CardHeader title="✍️ Manual price entry" />
        <CardBody>
          <p className="mb-4 text-sm text-muted">
            For instruments a live API cannot cover (funds, the Bitcoin certificate) paste the
            latest values from your broker app. Enter native price and currency; the value is
            converted to SEK and clearly timestamped as manual. You can also paste multiple lines as
            CSV: <code className="rounded bg-slate-100 px-1">TICKER,price,currency</code>.
          </p>
          <ManualPriceForm tickers={holdings.map((h) => h.ticker)} />
        </CardBody>
      </Card>
    </div>
  );
}
