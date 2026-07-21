"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/** Triggers an on-demand live price refresh, then re-renders the server data. */
export function RefreshButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function refresh() {
    setLoading(true);
    setMsg(null);
    try {
      const res = await fetch("/api/prices/refresh", { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Refresh failed");
      setMsg(
        json.provider === "manual"
          ? "Manual mode — set PRICE_API_PROVIDER to fetch live prices"
          : `Updated ${json.updated ?? 0} · ${json.failed ?? 0} failed`,
      );
      router.refresh();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Refresh failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col items-end">
      <button
        onClick={refresh}
        disabled={loading}
        className="rounded-lg border border-headerblue px-3 py-1.5 text-sm font-medium text-headerblue hover:bg-datablue disabled:opacity-60"
      >
        {loading ? "Refreshing…" : "Refresh prices"}
      </button>
      {msg ? <span className="mt-1 max-w-[200px] text-[10px] text-muted">{msg}</span> : null}
    </div>
  );
}
