/** Display formatting helpers. Swedish-style grouping, SEK base currency. */

export function fmtSEK(v: number | null | undefined, opts?: { decimals?: number }): string {
  if (v == null || Number.isNaN(v)) return "—";
  const d = opts?.decimals ?? 0;
  return (
    v.toLocaleString("sv-SE", { minimumFractionDigits: d, maximumFractionDigits: d }) + " kr"
  );
}

export function fmtNum(v: number | null | undefined, decimals = 0): string {
  if (v == null || Number.isNaN(v)) return "—";
  return v.toLocaleString("sv-SE", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function fmtPct(v: number | null | undefined, decimals = 1): string {
  if (v == null || Number.isNaN(v)) return "—";
  return (v * 100).toFixed(decimals) + "%";
}

/** A KPI value stored as a fraction (0.183) vs. an already-percent number (18.3). */
export function fmtMaybePct(v: number, asFraction: boolean, decimals = 1): string {
  return asFraction ? fmtPct(v, decimals) : v.toFixed(decimals) + "%";
}

export function fmtDate(d: Date | string | null | undefined): string {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  if (Number.isNaN(date.getTime())) return typeof d === "string" ? d : "—";
  return date.toLocaleDateString("sv-SE", { year: "numeric", month: "short", day: "numeric" });
}

export function fmtDateTime(d: Date | string | null | undefined): string {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("sv-SE", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function classForGL(v: number | null | undefined): string {
  if (v == null || Number.isNaN(v)) return "text-muted";
  return v >= 0 ? "text-posfg" : "text-negfg";
}

export function signPct(v: number | null | undefined, decimals = 1): string {
  if (v == null || Number.isNaN(v)) return "—";
  const s = (v * 100).toFixed(decimals) + "%";
  return v >= 0 ? "+" + s : s;
}

export function signSEK(v: number | null | undefined): string {
  if (v == null || Number.isNaN(v)) return "—";
  const s = fmtSEK(Math.abs(v));
  return v >= 0 ? "+" + s : "−" + s;
}
