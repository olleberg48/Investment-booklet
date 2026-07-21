import { prisma } from "@/lib/prisma";
import { parseColumns, parseRows, KpiRow, KpiColumn, EventsGridData } from "@/lib/kpi";

export type CompanyView = {
  id: string;
  ticker: string;
  name: string;
  kind: string | null;
  type: string | null;
  listing: string | null;
  platform: string | null;
  shortInterest: string | null;
  shortInterestSource: string | null;
  specificLabel: string | null;
  thesis: string | null;
  notes: string[];
  columns: KpiColumn[];
  rows: KpiRow[];
  events: EventsGridData | null;
  companyKpiBlocks: { title: string; rows: Record<string, string | number>[] }[] | null;
  insider: {
    title: string | null;
    ownershipSummary: string | null;
    netDevelopment: string | null;
    scope: string | null;
    holdings: { insider: string; role: string | null; shares: string | null; options: string | null; note: string | null }[];
    transactions: {
      date: string | null;
      person: string | null;
      type: string | null;
      shares: string | null;
      price: string | null;
      note: string | null;
      isTotal: boolean;
    }[];
  };
  lastReportDate: string | null;
  latestQuarter: string | null;
};

function safe<T>(json: string | null | undefined, fallback: T): T {
  if (!json) return fallback;
  try {
    return JSON.parse(json) as T;
  } catch {
    return fallback;
  }
}

export async function getCompany(ticker: string): Promise<CompanyView | null> {
  const c = await prisma.company.findUnique({
    where: { ticker },
    include: {
      kpis: { orderBy: { order: "asc" } },
      insiderHoldings: { orderBy: { order: "asc" } },
      insiderTxns: { orderBy: { order: "asc" } },
    },
  });
  if (!c) return null;

  const rows = parseRows(c.kpis);
  // Most recent actual report date across quarter rows.
  const dated = rows
    .filter((r) => !r.isYear && r.releaseDate)
    .map((r) => r.releaseDate as string)
    .sort();
  const quarters = rows.filter((r) => !r.isYear).map((r) => r.period);

  return {
    id: c.id,
    ticker: c.ticker,
    name: c.name,
    kind: c.kind,
    type: c.type,
    listing: c.listing,
    platform: c.platform,
    shortInterest: c.shortInterest,
    shortInterestSource: c.shortInterestSource,
    specificLabel: c.specificLabel,
    thesis: c.thesis,
    notes: safe<string[]>(c.notesJson, []),
    columns: parseColumns(c.kpiColumnsJson),
    rows,
    events: c.eventsJson ? safe<EventsGridData | null>(c.eventsJson, null) : null,
    companyKpiBlocks: c.companyKpiBlocksJson
      ? safe<{ title: string; rows: Record<string, string | number>[] }[]>(c.companyKpiBlocksJson, [])
      : null,
    insider: {
      title: c.insiderTitle,
      ownershipSummary: c.insiderOwnershipSummary,
      netDevelopment: c.insiderNetDevelopment,
      scope: c.insiderScope,
      holdings: c.insiderHoldings.map((h) => ({
        insider: h.insider,
        role: h.role,
        shares: h.shares,
        options: h.options,
        note: h.note,
      })),
      transactions: c.insiderTxns.map((t) => ({
        date: t.date,
        person: t.person,
        type: t.type,
        shares: t.shares,
        price: t.price,
        note: t.note,
        isTotal: t.isTotal,
      })),
    },
    lastReportDate: dated.length ? dated[dated.length - 1] : null,
    latestQuarter: quarters.length ? quarters[quarters.length - 1] : null,
  };
}

export async function getAllCompanyTickers(): Promise<string[]> {
  const cs = await prisma.company.findMany({ select: { ticker: true } });
  return cs.map((c) => c.ticker);
}
