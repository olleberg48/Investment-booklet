"use client";

import { useState } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { fmtSEK, fmtNum, signSEK, signPct, classForGL } from "@/lib/format";

export type Row = {
  ticker: string;
  name: string;
  sector: string | null;
  platform: string | null;
  type: string | null;
  shares: number;
  avgCost: number;
  priceSEK: number | null;
  priceSource: string | null;
  priceStale: boolean;
  currency: string;
  marketValue: number | null;
  unrealizedGL: number | null;
  returnPct: number | null;
  hasCompanyPage: boolean;
};

type SortKey = "ticker" | "platform" | "marketValue" | "unrealizedGL" | "returnPct";

export function HoldingsTable({ rows }: { rows: Row[] }) {
  const [sort, setSort] = useState<SortKey>("marketValue");
  const [dir, setDir] = useState<1 | -1>(-1);

  const sorted = [...rows].sort((a, b) => {
    let av: number | string;
    let bv: number | string;
    if (sort === "ticker" || sort === "platform") {
      av = (a[sort] || "") as string;
      bv = (b[sort] || "") as string;
      return av.localeCompare(bv) * dir;
    }
    av = (a[sort] ?? -Infinity) as number;
    bv = (b[sort] ?? -Infinity) as number;
    return (av - bv) * dir;
  });

  function toggle(key: SortKey) {
    if (sort === key) setDir((d) => (d === 1 ? -1 : 1));
    else {
      setSort(key);
      setDir(key === "ticker" || key === "platform" ? 1 : -1);
    }
  }

  const arrow = (key: SortKey) => (sort === key ? (dir === 1 ? " ▲" : " ▼") : "");

  return (
    <div className="scroll-x">
      <table className="w-full min-w-[900px] border-collapse">
        <thead>
          <tr className="border-b border-slate-200">
            <SortTh onClick={() => toggle("ticker")}>Ticker{arrow("ticker")}</SortTh>
            <th className="th">Company</th>
            <th className="th">Sector</th>
            <SortTh onClick={() => toggle("platform")}>Platform{arrow("platform")}</SortTh>
            <th className="th text-right">Shares</th>
            <th className="th text-right">Avg cost</th>
            <th className="th text-right">Price</th>
            <SortTh className="text-right" onClick={() => toggle("marketValue")}>
              Market value{arrow("marketValue")}
            </SortTh>
            <SortTh className="text-right" onClick={() => toggle("unrealizedGL")}>
              G/L{arrow("unrealizedGL")}
            </SortTh>
            <SortTh className="text-right" onClick={() => toggle("returnPct")}>
              Return{arrow("returnPct")}
            </SortTh>
          </tr>
        </thead>
        <tbody>
          {sorted.map((h) => (
            <tr key={h.ticker} className="border-b border-slate-100 hover:bg-datablue/40">
              <td className="td font-semibold">
                {h.hasCompanyPage ? (
                  <Link className="link" href={`/company/${encodeURIComponent(h.ticker)}`}>
                    {h.ticker}
                  </Link>
                ) : (
                  h.ticker
                )}
              </td>
              <td className="td">{h.name}</td>
              <td className="td text-slate-600">{h.sector || "—"}</td>
              <td className="td">{h.platform || "—"}</td>
              <td className="td text-right">{fmtNum(h.shares, h.shares % 1 ? 2 : 0)}</td>
              <td className="td text-right">{fmtSEK(h.avgCost, { decimals: 2 })}</td>
              <td className="td text-right">
                <span className="inline-flex items-center gap-1.5">
                  {h.priceSEK != null ? fmtSEK(h.priceSEK, { decimals: 2 }) : "—"}
                  {h.priceSource ? (
                    <Badge tone={h.priceStale ? "neg" : h.priceSource === "live" ? "pos" : "info"}>
                      {h.priceStale ? "stale" : h.priceSource}
                    </Badge>
                  ) : null}
                </span>
              </td>
              <td className="td text-right font-medium">{fmtSEK(h.marketValue)}</td>
              <td className={`td text-right ${classForGL(h.unrealizedGL)}`}>{signSEK(h.unrealizedGL)}</td>
              <td className={`td text-right ${classForGL(h.returnPct)}`}>{signPct(h.returnPct)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SortTh({
  children,
  onClick,
  className = "",
}: {
  children: React.ReactNode;
  onClick: () => void;
  className?: string;
}) {
  return (
    <th className={`th cursor-pointer select-none hover:text-headerblue ${className}`} onClick={onClick}>
      {children}
    </th>
  );
}
