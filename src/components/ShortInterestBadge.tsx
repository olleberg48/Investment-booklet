import { Badge } from "@/components/ui/Badge";

/**
 * Parse the workbook short-interest string, e.g.
 *   "5.88% ↓ (falling)"  |  "11.39% ↑ (rising)"  |  "<0.5% (negligible)"
 * and flag thresholds: >5% notable, >10% high, >20% extreme. A rising trend is
 * a negative signal, a falling trend a positive one.
 */
export function ShortInterestBadge({ raw, source }: { raw?: string | null; source?: string | null }) {
  if (!raw) return null;
  const pctMatch = raw.match(/([\d.]+)\s*%/);
  const pct = pctMatch ? parseFloat(pctMatch[1]) : null;
  const rising = raw.includes("↑") || /rising/i.test(raw);
  const falling = raw.includes("↓") || /falling/i.test(raw);

  let flag = "";
  if (pct != null) {
    if (pct > 20) flag = "extreme";
    else if (pct > 10) flag = "high";
    else if (pct > 5) flag = "notable";
  }
  const tone = flag === "extreme" || flag === "high" ? "neg" : flag === "notable" ? "neu" : "gray";

  return (
    <span className="inline-flex items-center gap-1.5" title={source || undefined}>
      <span className="text-xs text-muted">Short interest</span>
      <Badge tone={tone}>{raw}</Badge>
      {flag ? (
        <span className="text-[10px] font-semibold uppercase text-slate-500">{flag}</span>
      ) : null}
      {rising ? (
        <span className="text-xs text-negfg" title="rising = negative signal">
          ↑
        </span>
      ) : falling ? (
        <span className="text-xs text-posfg" title="falling = positive signal">
          ↓
        </span>
      ) : null}
    </span>
  );
}
