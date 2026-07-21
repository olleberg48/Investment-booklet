import { KpiColumn, KpiRow, formatKpiValue } from "@/lib/kpi";

/**
 * One KPI table for every company. Renders the standard financial columns
 * (Revenue…EV/EBIT) and the company-specific columns (bank ratios, deliveries,
 * NAV metrics, …) from column metadata — nothing is hard-coded per company.
 * Year (annual) rows are visually separated from quarters. Derived / blank
 * cells render as "—" rather than a guess.
 */
export function KPITable({
  columns,
  rows,
  specificLabel,
}: {
  columns: KpiColumn[];
  rows: KpiRow[];
  specificLabel?: string | null;
}) {
  const standard = columns.filter((c) => c.group === "standard" && c.key !== "releaseDate");
  const specific = columns.filter((c) => c.group === "specific" && c.key !== "releaseDate");
  const hasRelease = columns.some((c) => c.key === "releaseDate");

  return (
    <div className="scroll-x">
      <table className="w-full min-w-[900px] border-collapse">
        <thead>
          <tr className="border-b border-slate-200">
            <th className="th sticky left-0 bg-white">Quarter</th>
            {standard.map((c) => (
              <th key={c.col} className="th text-right">
                <div>{c.label}</div>
                {c.unit ? <div className="font-normal normal-case text-slate-400">{c.unit}</div> : null}
              </th>
            ))}
            {specific.length > 0 ? (
              <th className="th border-l-2 border-datablue text-right text-headerblue">
                {specificLabel || "Company-specific"}
              </th>
            ) : null}
            {specific.slice(1).map((c) => (
              <th key={c.col} className="th text-right">
                <div>{c.label}</div>
                {c.unit ? <div className="font-normal normal-case text-slate-400">{c.unit}</div> : null}
              </th>
            ))}
            {hasRelease ? <th className="th text-right">Release</th> : null}
          </tr>
          {specific.length > 0 ? (
            <tr className="border-b border-slate-100 text-[10px]">
              <th className="th sticky left-0 bg-white" />
              {standard.map((c) => (
                <th key={c.col} className="th" />
              ))}
              <th className="th border-l-2 border-datablue text-right font-normal normal-case text-slate-400">
                {specific[0]?.label}
                {specific[0]?.unit ? ` (${specific[0].unit})` : ""}
              </th>
              {specific.slice(1).map((c) => (
                <th key={c.col} className="th" />
              ))}
              {hasRelease ? <th className="th" /> : null}
            </tr>
          ) : null}
        </thead>
        <tbody>
          {rows.map((r) => {
            const yearRow = r.isYear;
            return (
              <tr
                key={r.period}
                className={
                  yearRow
                    ? "border-b border-slate-200 bg-slate-50 font-semibold text-headerblue"
                    : "border-b border-slate-100 hover:bg-datablue/40"
                }
              >
                <td className="td sticky left-0 bg-inherit font-medium">{r.period}</td>
                {standard.map((c) => (
                  <td key={c.col} className="td text-right">
                    {formatKpiValue(r.values[c.col], c)}
                  </td>
                ))}
                {specific.map((c, idx) => (
                  <td
                    key={c.col}
                    className={`td text-right ${idx === 0 ? "border-l-2 border-datablue" : ""}`}
                  >
                    {formatKpiValue(r.values[c.col], c)}
                  </td>
                ))}
                {hasRelease ? (
                  <td className="td text-right text-xs text-muted">{r.releaseDate || "—"}</td>
                ) : null}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
