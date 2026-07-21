import { Badge } from "@/components/ui/Badge";

type Holding = { insider: string; role: string | null; shares: string | null; options: string | null; note: string | null };
type Txn = {
  date: string | null;
  person: string | null;
  type: string | null;
  shares: string | null;
  price: string | null;
  note: string | null;
  isTotal: boolean;
};

function typeTone(type: string | null): "pos" | "neg" | "neu" | "gray" {
  const t = (type || "").toUpperCase();
  if (t.includes("BUY")) return "pos";
  if (t.includes("SELL")) return "neg";
  if (t.includes("WARRANT") || t.includes("ALLOT")) return "neu";
  return "gray";
}

/**
 * Insider Ownership section: an optional current-ownership table, the recent
 * transaction log (buys green / sells red / warrants & allotments amber), and
 * the net-development assessment. Used identically on every company page.
 */
export function InsiderTable({
  title,
  ownershipSummary,
  holdings,
  transactions,
  netDevelopment,
  scope,
}: {
  title?: string | null;
  ownershipSummary?: string | null;
  holdings: Holding[];
  transactions: Txn[];
  netDevelopment?: string | null;
  scope?: string | null;
}) {
  const noteOnlyTxns = transactions.filter((t) => !t.date && !t.person && t.note);
  const realTxns = transactions.filter((t) => t.date || t.person);

  return (
    <div className="space-y-4">
      {ownershipSummary ? (
        <p className="text-sm text-slate-700">{ownershipSummary.replace(/^▸\s*/, "")}</p>
      ) : null}

      {holdings.length > 0 ? (
        <div className="scroll-x">
          <table className="w-full min-w-[640px] border-collapse">
            <thead>
              <tr className="border-b border-slate-200">
                <th className="th">Insider</th>
                <th className="th">Role</th>
                <th className="th text-right">Shares</th>
                <th className="th text-right">Options</th>
                <th className="th">Note</th>
              </tr>
            </thead>
            <tbody>
              {holdings.map((h, i) => (
                <tr key={i} className="border-b border-slate-100">
                  <td className="td font-medium">{h.insider}</td>
                  <td className="td text-slate-600">{h.role || "—"}</td>
                  <td className="td text-right">{h.shares || "—"}</td>
                  <td className="td text-right">{h.options || "—"}</td>
                  <td className="td text-xs text-slate-600">{h.note || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {realTxns.length > 0 ? (
        <div className="scroll-x">
          <table className="w-full min-w-[720px] border-collapse">
            <thead>
              <tr className="border-b border-slate-200">
                <th className="th">Date</th>
                <th className="th">Person</th>
                <th className="th">Type</th>
                <th className="th text-right">Shares</th>
                <th className="th text-right">Price</th>
                <th className="th">Value / note</th>
              </tr>
            </thead>
            <tbody>
              {realTxns.map((t, i) => (
                <tr
                  key={i}
                  className={`border-b border-slate-100 ${t.isTotal ? "bg-slate-50 font-semibold" : ""}`}
                >
                  <td className="td whitespace-nowrap">{t.date || "—"}</td>
                  <td className="td">{t.person || "—"}</td>
                  <td className="td">
                    {t.type ? <Badge tone={typeTone(t.type)}>{t.type}</Badge> : "—"}
                  </td>
                  <td className="td text-right">{t.shares || "—"}</td>
                  <td className="td text-right">{t.price || "—"}</td>
                  <td className="td text-xs text-slate-600">{t.note || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {noteOnlyTxns.map((t, i) => (
        <p key={i} className="rounded-md bg-slate-50 px-3 py-2 text-sm text-slate-600">
          {t.note}
        </p>
      ))}

      {netDevelopment ? (
        <div className="rounded-lg border border-slate-200 bg-datablue/30 p-3">
          <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-headerblue">
            Net development
          </div>
          <p className="whitespace-pre-line text-sm text-slate-700">{netDevelopment}</p>
        </div>
      ) : null}

      {scope ? <p className="text-xs text-muted">{scope}</p> : null}
    </div>
  );
}
