/** Shared types + helpers for company KPI tables and events. */

export type KpiColumn = {
  col: string; // spreadsheet column letter (B..R)
  label: string;
  unit: string | null;
  group: "standard" | "specific";
  key: string; // "releaseDate" or the column letter
};

export type KpiRow = {
  period: string;
  isYear: boolean;
  releaseDate: string | null;
  values: Record<string, number | string>;
};

export type EventsGridData = {
  positive: EventCell;
  neutral: EventCell;
  negative: EventCell;
};
export type EventCell = { past: string | null; present: string | null; future: string | null };

/** Percent-style KPI columns are stored as fractions (0.183) and shown as 18.3%. */
const PCT_HINTS = ["%", "margin", "roe", "return", "ratio", "cet1", "loss", "soliditet", "growth", "occupancy"];

export function isPercentColumn(c: KpiColumn): boolean {
  const u = (c.unit || "").toLowerCase();
  const l = (c.label || "").toLowerCase();
  if (u.includes("%")) return true;
  return PCT_HINTS.some((h) => l.includes(h)) && !l.includes("(x)");
}

export function formatKpiValue(v: number | string | undefined | null, c: KpiColumn): string {
  if (v == null || v === "") return "—";
  if (typeof v === "string") return v;
  if (isPercentColumn(c)) {
    // Values are stored as fractions in the workbook (e.g. 0.183 = 18.3%).
    // A handful of "%" columns were entered already-scaled; guard with a heuristic.
    const scaled = Math.abs(v) <= 1.5 ? v * 100 : v;
    return scaled.toFixed(1) + "%";
  }
  // Multiples and per-share values keep a decimal; large absolute numbers are grouped.
  const abs = Math.abs(v);
  if (abs !== 0 && abs < 100) {
    return v.toLocaleString("sv-SE", { maximumFractionDigits: 2 });
  }
  return v.toLocaleString("sv-SE", { maximumFractionDigits: 0 });
}

export function parseColumns(json: string): KpiColumn[] {
  try {
    return JSON.parse(json) as KpiColumn[];
  } catch {
    return [];
  }
}

export function parseRows(rows: { period: string; isYear: boolean; releaseDate: string | null; valuesJson: string }[]): KpiRow[] {
  return rows.map((r) => ({
    period: r.period,
    isYear: r.isYear,
    releaseDate: r.releaseDate,
    values: safeParse(r.valuesJson),
  }));
}

function safeParse(s: string): Record<string, number | string> {
  try {
    return JSON.parse(s);
  } catch {
    return {};
  }
}
