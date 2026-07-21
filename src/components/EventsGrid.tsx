import { EventsGridData } from "@/lib/kpi";

/**
 * The 3×3 Events & Catalysts grid: Sentiment (Positive/Neutral/Negative) ×
 * Time (Past/Present/Future). Sentiment colours follow the workbook house
 * palette. Cell text uses the workbook's own ✓ / • / ✗ / ↗ markers.
 */
const rowsMeta = [
  { key: "positive", label: "▲ Positive", head: "bg-posbg text-posfg", cell: "bg-posbg/40" },
  { key: "neutral", label: "■ Neutral", head: "bg-neubg text-neufg", cell: "bg-neubg/40" },
  { key: "negative", label: "▼ Negative", head: "bg-negbg text-negfg", cell: "bg-negbg/40" },
] as const;

const cols = [
  { key: "past", label: "◀ Past" },
  { key: "present", label: "● Present" },
  { key: "future", label: "Future ▶" },
] as const;

export function EventsGrid({ data }: { data: EventsGridData }) {
  return (
    <div className="scroll-x">
      <table className="w-full min-w-[760px] table-fixed border-collapse">
        <colgroup>
          <col className="w-28" />
          <col />
          <col />
          <col />
        </colgroup>
        <thead>
          <tr>
            <th className="th" />
            {cols.map((c) => (
              <th key={c.key} className="th text-center text-headerblue">
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rowsMeta.map((rm) => {
            const cell = data[rm.key];
            return (
              <tr key={rm.key} className="align-top">
                <td className={`px-2 py-3 text-xs font-semibold ${rm.head}`}>{rm.label}</td>
                {cols.map((c) => (
                  <td
                    key={c.key}
                    className={`whitespace-pre-line border border-white p-3 text-xs leading-relaxed ${rm.cell}`}
                  >
                    {cell?.[c.key] || <span className="text-slate-400">—</span>}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
