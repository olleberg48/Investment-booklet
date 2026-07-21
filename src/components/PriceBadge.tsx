import { Badge } from "@/components/ui/Badge";
import { PriceInfo } from "@/lib/portfolio";
import { fmtDateTime } from "@/lib/format";

/**
 * Shows where a price came from and how fresh it is — used everywhere a price
 * is displayed. Distinguishes live vs manual, flags stale prices, and reveals
 * the native quote + FX-converted SEK value on hover.
 */
export function PriceBadge({ price }: { price: PriceInfo | null }) {
  if (!price) return <Badge tone="gray">no price</Badge>;
  const tone = price.stale ? "neg" : price.source === "live" ? "pos" : "info";
  const label = price.stale ? "stale" : price.source === "live" ? "live" : "manual";
  const native =
    price.currency !== "SEK"
      ? `${price.price.toLocaleString("sv-SE", { maximumFractionDigits: 2 })} ${price.currency}`
      : null;
  return (
    <Badge
      tone={tone}
      title={`${native ? native + " → " : ""}${price.priceSEK.toLocaleString("sv-SE", {
        maximumFractionDigits: 2,
      })} kr\n${price.provider || price.source} · ${fmtDateTime(price.asOf)}`}
    >
      {label}
    </Badge>
  );
}
