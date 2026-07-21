import { prisma } from "@/lib/prisma";
import { getEnrichedHoldings, EnrichedHolding } from "@/lib/portfolio";
import { KpiColumn, KpiRow, parseColumns, parseRows, isPercentColumn } from "@/lib/kpi";

/**
 * Overview analytics — all computed live from the data layer. Fund positions
 * and loss-makers are excluded from valuation aggregates (where n/m). Estimates
 * are labelled; blanks stay blank rather than being guessed.
 */

export type TopPosition = { ticker: string; name: string; value: number; weight: number };

export type AggregateKPIs = {
  weightedPE: number | null;
  weightedEVEBIT: number | null;
  weightedROE: number | null;
  basisValue: number; // total market value of the direct-equity names included
  included: string[];
  excluded: { ticker: string; reason: string }[];
};

export type ValuationRow = {
  ticker: string;
  name: string;
  metricLabel: string;
  current: number | null;
  min: number | null;
  max: number | null;
  positionPct: number | null; // where current sits in its own trailing range (0..1)
  targetPrice: number | null;
  currentPrice: number | null;
  impliedUpside: number | null; // (target-current)/current
};

export type ScorecardRow = {
  ticker: string;
  name: string;
  metrics: { label: string; latest: string; trend: "improving" | "flat" | "deteriorating" | "n/a" }[];
  status: "on-track" | "mixed" | "watch" | "n/a";
};

export type FreshnessRow = {
  ticker: string;
  name: string;
  lastReport: string | null;
  latestQuarter: string | null;
  nextCatalyst: string | null;
};

type LoadedCompany = {
  ticker: string;
  name: string;
  type: string | null;
  columns: KpiColumn[];
  rows: KpiRow[];
  eventsFuturePositive: string | null;
};

async function loadCompanies(): Promise<Map<string, LoadedCompany>> {
  const cs = await prisma.company.findMany({
    include: { kpis: { orderBy: { order: "asc" } } },
  });
  const map = new Map<string, LoadedCompany>();
  for (const c of cs) {
    let eventsFuturePositive: string | null = null;
    if (c.eventsJson) {
      try {
        const ev = JSON.parse(c.eventsJson);
        eventsFuturePositive = ev?.positive?.future ?? ev?.neutral?.future ?? null;
      } catch {
        /* ignore */
      }
    }
    map.set(c.ticker, {
      ticker: c.ticker,
      name: c.name,
      type: c.type,
      columns: parseColumns(c.kpiColumnsJson),
      rows: parseRows(c.kpis),
      eventsFuturePositive,
    });
  }
  return map;
}

function findColumn(cols: KpiColumn[], test: (label: string) => boolean): KpiColumn | null {
  return cols.find((c) => test(c.label.toLowerCase())) ?? null;
}

/** Most recent quarter value for a column (skips year rows and blanks). */
function latestValue(rows: KpiRow[], col: KpiColumn | null): number | null {
  if (!col) return null;
  for (let i = rows.length - 1; i >= 0; i--) {
    const r = rows[i];
    if (r.isYear) continue;
    const v = r.values[col.col];
    if (typeof v === "number" && !Number.isNaN(v)) return v;
  }
  return null;
}

function seriesValues(rows: KpiRow[], col: KpiColumn | null): number[] {
  if (!col) return [];
  return rows
    .filter((r) => !r.isYear)
    .map((r) => r.values[col.col])
    .filter((v): v is number => typeof v === "number" && !Number.isNaN(v));
}

const FUND_TYPES = ["Fund", "Certificate"];

export async function getTopPositions(holdings: EnrichedHolding[], total: number, n = 5): Promise<TopPosition[]> {
  return holdings
    .filter((h) => (h.marketValue ?? 0) > 0)
    .sort((a, b) => (b.marketValue ?? 0) - (a.marketValue ?? 0))
    .slice(0, n)
    .map((h) => ({
      ticker: h.ticker,
      name: h.name,
      value: h.marketValue ?? 0,
      weight: total > 0 ? (h.marketValue ?? 0) / total : 0,
    }));
}

export function computeAggregateKPIs(
  holdings: EnrichedHolding[],
  companies: Map<string, LoadedCompany>,
): AggregateKPIs {
  let peW = 0, peV = 0, evW = 0, evV = 0, roeW = 0, roeV = 0;
  let basis = 0;
  const included: string[] = [];
  const excluded: { ticker: string; reason: string }[] = [];

  for (const h of holdings) {
    const c = companies.get(h.ticker);
    const w = h.marketValue ?? 0;
    if (!c || FUND_TYPES.includes(h.type || "") || w <= 0) {
      if (h.type && FUND_TYPES.includes(h.type)) excluded.push({ ticker: h.ticker, reason: "fund/certificate" });
      continue;
    }
    const peCol = findColumn(c.columns, (l) => l.includes("p/e"));
    const evCol = findColumn(c.columns, (l) => l.includes("ev/ebit"));
    const roeCol = findColumn(c.columns, (l) => l.includes("roe") || l.includes("nav return"));
    const pe = latestValue(c.rows, peCol);
    const ev = latestValue(c.rows, evCol);
    const roe = latestValue(c.rows, roeCol);

    basis += w;
    included.push(h.ticker);
    if (pe != null && pe > 0) { peW += w; peV += w * pe; }
    if (ev != null && ev > 0) { evW += w; evV += w * ev; }
    if (roe != null) {
      const roeScaled = Math.abs(roe) <= 1.5 ? roe : roe / 100; // normalise to fraction
      roeW += w; roeV += w * roeScaled;
    }
  }

  return {
    weightedPE: peW > 0 ? peV / peW : null,
    weightedEVEBIT: evW > 0 ? evV / evW : null,
    weightedROE: roeW > 0 ? roeV / roeW : null,
    basisValue: basis,
    included,
    excluded,
  };
}

export function computeValuation(
  holdings: EnrichedHolding[],
  companies: Map<string, LoadedCompany>,
  watchTargets: Map<string, { targetPrice: number | null; price: number | null }>,
): ValuationRow[] {
  const out: ValuationRow[] = [];
  for (const h of holdings) {
    const c = companies.get(h.ticker);
    if (!c || FUND_TYPES.includes(h.type || "")) continue;
    // Prefer P/E; fall back to EV/EBIT for names where P/E is n/m.
    let col = findColumn(c.columns, (l) => l.includes("p/e"));
    let label = "P/E";
    let series = seriesValues(c.rows, col).filter((v) => v > 0);
    if (series.length < 2) {
      col = findColumn(c.columns, (l) => l.includes("ev/ebit"));
      label = "EV/EBIT";
      series = seriesValues(c.rows, col).filter((v) => v > 0);
    }
    const current = latestValue(c.rows, col);
    const min = series.length ? Math.min(...series) : null;
    const max = series.length ? Math.max(...series) : null;
    const positionPct =
      current != null && min != null && max != null && max > min ? (current - min) / (max - min) : null;
    const t = watchTargets.get(h.ticker);
    out.push({
      ticker: h.ticker,
      name: h.name,
      metricLabel: label,
      current: current != null && current > 0 ? current : null,
      min,
      max,
      positionPct,
      targetPrice: t?.targetPrice ?? null,
      currentPrice: h.price?.priceSEK ?? null,
      impliedUpside:
        t?.targetPrice && h.price?.priceSEK ? (t.targetPrice - h.price.priceSEK) / h.price.priceSEK : null,
    });
  }
  return out;
}

function trend(series: number[]): "improving" | "flat" | "deteriorating" | "n/a" {
  if (series.length < 3) return "n/a";
  const recent = series.slice(-3);
  const delta = recent[2] - recent[0];
  const scale = Math.max(1e-9, Math.abs(recent[0]));
  const rel = delta / scale;
  if (rel > 0.03) return "improving";
  if (rel < -0.03) return "deteriorating";
  return "flat";
}

export function computeScorecard(
  holdings: EnrichedHolding[],
  companies: Map<string, LoadedCompany>,
): ScorecardRow[] {
  const out: ScorecardRow[] = [];
  for (const h of holdings) {
    const c = companies.get(h.ticker);
    if (!c || FUND_TYPES.includes(h.type || "")) continue;

    // Two thesis-relevant KPIs: top-line (Revenue/Rental/Op result/NAV) and a margin/quality metric.
    const revCol =
      findColumn(c.columns, (l) => l.includes("revenue")) ||
      findColumn(c.columns, (l) => l.includes("rental")) ||
      findColumn(c.columns, (l) => l.includes("op. result") || l.includes("mgmt. result")) ||
      findColumn(c.columns, (l) => l.includes("nav"));
    const marginCol =
      findColumn(c.columns, (l) => l.includes("ebit margin")) ||
      findColumn(c.columns, (l) => l.includes("net margin")) ||
      findColumn(c.columns, (l) => l.includes("roe")) ||
      findColumn(c.columns, (l) => l.includes("surplus"));

    const metrics: ScorecardRow["metrics"] = [];
    for (const col of [revCol, marginCol]) {
      if (!col) continue;
      const s = seriesValues(c.rows, col);
      const latest = s.length ? s[s.length - 1] : null;
      metrics.push({
        label: col.label,
        latest:
          latest == null
            ? "—"
            : isPercentColumn(col)
              ? (Math.abs(latest) <= 1.5 ? latest * 100 : latest).toFixed(1) + "%"
              : latest.toLocaleString("sv-SE", { maximumFractionDigits: 1 }),
        trend: trend(s),
      });
    }

    const trends = metrics.map((m) => m.trend);
    let status: ScorecardRow["status"] = "n/a";
    if (trends.length) {
      const deteriorating = trends.filter((t) => t === "deteriorating").length;
      const improving = trends.filter((t) => t === "improving").length;
      if (deteriorating >= 1 && improving === 0) status = "watch";
      else if (improving >= 1 && deteriorating === 0) status = "on-track";
      else status = "mixed";
    }
    out.push({ ticker: h.ticker, name: h.name, metrics, status });
  }
  return out;
}

export async function computeFreshness(companies: Map<string, LoadedCompany>): Promise<FreshnessRow[]> {
  const out: FreshnessRow[] = [];
  for (const c of companies.values()) {
    const dated = c.rows
      .filter((r) => !r.isYear && r.releaseDate)
      .map((r) => r.releaseDate as string)
      .sort();
    const quarters = c.rows.filter((r) => !r.isYear).map((r) => r.period);
    const nextCatalyst = c.eventsFuturePositive ? c.eventsFuturePositive.split("\n")[0].replace(/^↗\s*/, "") : null;
    out.push({
      ticker: c.ticker,
      name: c.name,
      lastReport: dated.length ? dated[dated.length - 1] : null,
      latestQuarter: quarters.length ? quarters[quarters.length - 1] : null,
      nextCatalyst,
    });
  }
  return out;
}

export type OverviewData = {
  concentration: {
    intro: string | null;
    directEquityNote: string | null;
    totalNote: string | null;
    blocks: { title: string; axis: string; rows: { category: string; value: string; pct: string }[] }[];
  } | null;
  macro: { driver: string; note: string; tickers: string[] }[];
  top: TopPosition[];
  aggregates: AggregateKPIs;
  valuation: ValuationRow[];
  scorecard: ScorecardRow[];
  freshness: FreshnessRow[];
  changelog: { id: string; date: Date; kind: string; summary: string; detail: string | null }[];
  totalValue: number;
};

export async function getOverviewData(): Promise<OverviewData> {
  const [holdings, companies, settingConc, settingMacro, changelog] = await Promise.all([
    getEnrichedHoldings(),
    loadCompanies(),
    prisma.setting.findUnique({ where: { key: "overview:concentration" } }),
    prisma.setting.findUnique({ where: { key: "macro:drivers" } }),
    prisma.changelog.findMany({ orderBy: { date: "desc" }, take: 30 }),
  ]);
  const watch = await prisma.watchlistItem.findMany();
  const watchTargets = new Map(
    watch.map((w) => [w.ticker, { targetPrice: w.targetPrice, price: null as number | null }]),
  );

  const totalValue = holdings.reduce((s, h) => s + (h.marketValue ?? 0), 0);

  return {
    concentration: settingConc ? JSON.parse(settingConc.valueJson) : null,
    macro: settingMacro ? JSON.parse(settingMacro.valueJson) : [],
    top: await getTopPositions(holdings, totalValue),
    aggregates: computeAggregateKPIs(holdings, companies),
    valuation: computeValuation(holdings, companies, watchTargets),
    scorecard: computeScorecard(holdings, companies),
    freshness: await computeFreshness(companies),
    changelog,
    totalValue,
  };
}
