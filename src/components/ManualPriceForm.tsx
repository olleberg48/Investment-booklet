"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/**
 * Authenticated manual price entry. Single-instrument form or a CSV paste
 * (TICKER,price,currency per line). Stored as source="manual" and timestamped.
 */
export function ManualPriceForm({ tickers }: { tickers: string[] }) {
  const router = useRouter();
  const [ticker, setTicker] = useState(tickers[0] ?? "");
  const [price, setPrice] = useState("");
  const [currency, setCurrency] = useState("SEK");
  const [csv, setCsv] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(payload: unknown) {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/prices/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Failed");
      setMsg(`Saved ${json.saved} price${json.saved === 1 ? "" : "s"}.`);
      router.refresh();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit({ entries: [{ ticker, price: parseFloat(price), currency }] });
        }}
        className="space-y-3"
      >
        <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Single price</div>
        <div className="flex gap-2">
          <select
            value={ticker}
            onChange={(e) => setTicker(e.target.value)}
            className="flex-1 rounded-lg border border-slate-300 px-2 py-2 text-sm"
          >
            {tickers.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <input
            type="number"
            step="any"
            required
            placeholder="Price"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className="w-28 rounded-lg border border-slate-300 px-2 py-2 text-sm"
          />
          <select
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
            className="w-24 rounded-lg border border-slate-300 px-2 py-2 text-sm"
          >
            {["SEK", "USD", "EUR", "RMB", "CAD"].map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <button
          type="submit"
          disabled={busy}
          className="rounded-lg bg-headerblue px-4 py-2 text-sm font-semibold text-white hover:bg-subblue disabled:opacity-60"
        >
          Save price
        </button>
      </form>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          const entries = csv
            .split("\n")
            .map((l) => l.trim())
            .filter(Boolean)
            .map((l) => {
              const [t, pr, cur] = l.split(",").map((x) => x.trim());
              return { ticker: t, price: parseFloat(pr), currency: cur || "SEK" };
            })
            .filter((e) => e.ticker && !Number.isNaN(e.price));
          submit({ entries });
        }}
        className="space-y-3"
      >
        <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          CSV paste (TICKER,price,currency)
        </div>
        <textarea
          value={csv}
          onChange={(e) => setCsv(e.target.value)}
          rows={4}
          placeholder={"AVGLO,8630,SEK\nMSFT,510,USD"}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
        />
        <button
          type="submit"
          disabled={busy}
          className="rounded-lg border border-headerblue px-4 py-2 text-sm font-semibold text-headerblue hover:bg-datablue disabled:opacity-60"
        >
          Import CSV
        </button>
      </form>

      {msg ? <p className="md:col-span-2 text-sm text-posfg">{msg}</p> : null}
    </div>
  );
}
