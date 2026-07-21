import Link from "next/link";
import { getOverviewData } from "@/lib/overview";
import { Card, CardHeader, CardBody } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { fmtSEK, fmtPct, signPct, fmtDate, fmtDateTime, classForGL } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function OverviewPage() {
  const d = await getOverviewData();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-headerblue">Portfolio Overview</h1>
        <p className="text-sm text-muted">
          Portfolio-level analytics — concentration, aggregate valuation, thesis health, freshness
          and shared-driver risk. Funds and loss-makers are excluded from valuation aggregates.
        </p>
      </div>

      {/* Top-5 positions */}
      <Card>
        <CardHeader title="① Top-5 Positions by Weight" />
        <CardBody className="p-0">
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b border-slate-200">
                <th className="th">Ticker</th>
                <th className="th">Name</th>
                <th className="th text-right">Value</th>
                <th className="th text-right">% of portfolio</th>
              </tr>
            </thead>
            <tbody>
              {d.top.map((t) => (
                <tr key={t.ticker} className="border-b border-slate-100">
                  <td className="td font-semibold">
                    <Link className="link" href={`/company/${encodeURIComponent(t.ticker)}`}>
                      {t.ticker}
                    </Link>
                  </td>
                  <td className="td">{t.name}</td>
                  <td className="td text-right">{fmtSEK(t.value)}</td>
                  <td className="td text-right">{fmtPct(t.weight)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="px-4 py-3 text-xs text-muted">
            Top-5 = {fmtPct(d.top.reduce((s, t) => s + t.weight, 0))} of the portfolio.
            {d.top[0] ? ` Largest single position: ${d.top[0].ticker} at ${fmtPct(d.top[0].weight)}.` : ""}
          </p>
        </CardBody>
      </Card>

      {/* Aggregate KPIs */}
      <Card>
        <CardHeader
          title="② Portfolio-weighted Aggregate KPIs"
          right={`direct equity · basis ${fmtSEK(d.aggregates.basisValue)}`}
        />
        <CardBody>
          <div className="grid grid-cols-3 gap-4">
            <Agg label="Blended P/E" value={d.aggregates.weightedPE?.toFixed(1) ?? "n/m"} />
            <Agg label="Blended EV/EBIT" value={d.aggregates.weightedEVEBIT?.toFixed(1) ?? "n/m"} />
            <Agg label="Blended RoE" value={d.aggregates.weightedROE != null ? fmtPct(d.aggregates.weightedROE) : "n/m"} />
          </div>
          <p className="mt-3 text-xs text-muted">
            Market-value weighted across {d.aggregates.included.length} direct-equity names using each
            company&apos;s latest reported quarter. Loss-makers (P/E ≤ 0) are skipped per metric;
            funds & certificates excluded.
          </p>
        </CardBody>
      </Card>

      {/* Valuation positioning */}
      <Card>
        <CardHeader title="③ Valuation vs. Own Trailing Range" />
        <CardBody className="p-0">
          <div className="scroll-x">
            <table className="w-full min-w-[820px] border-collapse">
              <thead>
                <tr className="border-b border-slate-200">
                  <th className="th">Ticker</th>
                  <th className="th">Metric</th>
                  <th className="th text-right">Current</th>
                  <th className="th text-right">Trailing low</th>
                  <th className="th text-right">Trailing high</th>
                  <th className="th">Position in range</th>
                  <th className="th text-right">Target (est.)</th>
                  <th className="th text-right">Implied</th>
                </tr>
              </thead>
              <tbody>
                {d.valuation.map((v) => (
                  <tr key={v.ticker} className="border-b border-slate-100">
                    <td className="td font-semibold">
                      <Link className="link" href={`/company/${encodeURIComponent(v.ticker)}`}>
                        {v.ticker}
                      </Link>
                    </td>
                    <td className="td text-slate-600">{v.metricLabel}</td>
                    <td className="td text-right">{v.current?.toFixed(1) ?? "n/m"}</td>
                    <td className="td text-right">{v.min?.toFixed(1) ?? "—"}</td>
                    <td className="td text-right">{v.max?.toFixed(1) ?? "—"}</td>
                    <td className="td">
                      <RangeBar pct={v.positionPct} />
                    </td>
                    <td className="td text-right">
                      {v.targetPrice != null ? fmtSEK(v.targetPrice, { decimals: 0 }) : "—"}
                    </td>
                    <td className={`td text-right ${classForGL(v.impliedUpside)}`}>
                      {v.impliedUpside != null ? signPct(v.impliedUpside) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="px-4 py-3 text-xs text-muted">
            Position-in-range shows where the current multiple sits between its own trailing low and
            high (left = cheap vs. history, right = expensive). Targets shown only where a fair-value
            estimate exists (watchlist) — labelled as estimates.
          </p>
        </CardBody>
      </Card>

      {/* Thesis scorecard */}
      <Card>
        <CardHeader title="④ Thesis Scorecard" />
        <CardBody className="p-0">
          <div className="scroll-x">
            <table className="w-full min-w-[760px] border-collapse">
              <thead>
                <tr className="border-b border-slate-200">
                  <th className="th">Ticker</th>
                  <th className="th">Thesis KPIs & trajectory (last 3 quarters)</th>
                  <th className="th text-center">Status</th>
                </tr>
              </thead>
              <tbody>
                {d.scorecard.map((s) => (
                  <tr key={s.ticker} className="border-b border-slate-100 align-top">
                    <td className="td font-semibold">
                      <Link className="link" href={`/company/${encodeURIComponent(s.ticker)}`}>
                        {s.ticker}
                      </Link>
                    </td>
                    <td className="td">
                      <div className="flex flex-wrap gap-2">
                        {s.metrics.length === 0 ? (
                          <span className="text-muted">—</span>
                        ) : (
                          s.metrics.map((m, i) => (
                            <span key={i} className="inline-flex items-center gap-1 text-xs">
                              <TrendIcon trend={m.trend} />
                              <span className="font-medium">{m.label}</span>
                              <span className="text-slate-500">{m.latest}</span>
                            </span>
                          ))
                        )}
                      </div>
                    </td>
                    <td className="td text-center">
                      <StatusBadge status={s.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardBody>
      </Card>

      {/* Freshness */}
      <Card>
        <CardHeader title="⑤ Freshness Stamps" />
        <CardBody className="p-0">
          <div className="scroll-x">
            <table className="w-full min-w-[760px] border-collapse">
              <thead>
                <tr className="border-b border-slate-200">
                  <th className="th">Ticker</th>
                  <th className="th">Latest quarter</th>
                  <th className="th">Last report</th>
                  <th className="th">Next known catalyst</th>
                </tr>
              </thead>
              <tbody>
                {d.freshness.map((f) => (
                  <tr key={f.ticker} className="border-b border-slate-100 align-top">
                    <td className="td font-semibold">
                      <Link className="link" href={`/company/${encodeURIComponent(f.ticker)}`}>
                        {f.ticker}
                      </Link>
                    </td>
                    <td className="td">{f.latestQuarter || "—"}</td>
                    <td className="td">{fmtDate(f.lastReport)}</td>
                    <td className="td text-xs text-slate-600">{f.nextCatalyst || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardBody>
      </Card>

      {/* Macro / shared-driver map */}
      <Card>
        <CardHeader title="⑥ Macro / Shared-driver Map" />
        <CardBody>
          <div className="grid gap-3 md:grid-cols-2">
            {d.macro.map((m) => (
              <div key={m.driver} className="rounded-lg border border-slate-200 p-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-headerblue">{m.driver}</span>
                  <Badge tone="gray">{m.tickers.length}</Badge>
                </div>
                <p className="mt-1 text-xs text-muted">{m.note}</p>
                <div className="mt-2 flex flex-wrap gap-1">
                  {m.tickers.map((t) => (
                    <Link
                      key={t}
                      href={`/company/${encodeURIComponent(t)}`}
                      className="rounded bg-datablue px-1.5 py-0.5 text-xs font-medium text-headerblue hover:bg-subblue hover:text-white"
                    >
                      {t}
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </CardBody>
      </Card>

      {/* Concentration (source-of-record from workbook) */}
      {d.concentration ? (
        <Card>
          <CardHeader title="⑦ Concentration" right={d.concentration.totalNote || undefined} />
          <CardBody className="space-y-4">
            {d.concentration.intro ? (
              <p className="text-xs text-muted">{d.concentration.intro}</p>
            ) : null}
            <div className="grid gap-6 md:grid-cols-2">
              {d.concentration.blocks.map((b, i) => (
                <div key={i}>
                  <div className="mb-2 text-sm font-semibold text-headerblue">{b.title}</div>
                  <table className="w-full border-collapse text-sm">
                    <tbody>
                      {b.rows.map((row, ri) => (
                        <tr key={ri} className="border-b border-slate-100">
                          <td className="px-2 py-1.5">{row.category}</td>
                          <td className="px-2 py-1.5 text-right tabular-nums">{row.value}</td>
                          <td className="px-2 py-1.5 text-right tabular-nums text-slate-500">{row.pct}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
            {d.concentration.directEquityNote ? (
              <p className="text-xs text-muted">{d.concentration.directEquityNote}</p>
            ) : null}
          </CardBody>
        </Card>
      ) : null}

      {/* Changelog */}
      <Card>
        <CardHeader title="⑧ Changelog" />
        <CardBody className="p-0">
          <ul className="divide-y divide-slate-100">
            {d.changelog.map((c) => (
              <li key={c.id} className="flex items-start gap-3 px-4 py-2.5">
                <Badge tone={c.kind === "price" ? "info" : c.kind === "news" ? "neu" : "gray"}>
                  {c.kind}
                </Badge>
                <div>
                  <div className="text-sm text-slate-700">{c.summary}</div>
                  {c.detail ? <div className="text-xs text-muted">{c.detail}</div> : null}
                  <div className="text-[10px] text-slate-400">{fmtDateTime(c.date)}</div>
                </div>
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>
    </div>
  );
}

function Agg({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-datablue/50 px-4 py-3 text-center">
      <div className="text-xs uppercase tracking-wide text-muted">{label}</div>
      <div className="mt-1 text-2xl font-bold text-headerblue">{value}</div>
    </div>
  );
}

function RangeBar({ pct }: { pct: number | null }) {
  if (pct == null) return <span className="text-xs text-muted">—</span>;
  const clamped = Math.max(0, Math.min(1, pct));
  const tone = clamped < 0.34 ? "bg-posfg" : clamped < 0.67 ? "bg-neufg" : "bg-negfg";
  return (
    <div className="relative h-2 w-28 rounded-full bg-slate-200">
      <div
        className={`absolute top-1/2 h-3 w-1 -translate-y-1/2 rounded ${tone}`}
        style={{ left: `calc(${clamped * 100}% - 2px)` }}
        title={`${Math.round(clamped * 100)}% of trailing range`}
      />
    </div>
  );
}

function TrendIcon({ trend }: { trend: "improving" | "flat" | "deteriorating" | "n/a" }) {
  if (trend === "improving") return <span className="text-posfg">↗</span>;
  if (trend === "deteriorating") return <span className="text-negfg">↘</span>;
  if (trend === "flat") return <span className="text-neufg">→</span>;
  return <span className="text-slate-400">·</span>;
}

function StatusBadge({ status }: { status: "on-track" | "mixed" | "watch" | "n/a" }) {
  const tone = status === "on-track" ? "pos" : status === "watch" ? "neg" : status === "mixed" ? "neu" : "gray";
  return <Badge tone={tone}>{status}</Badge>;
}
