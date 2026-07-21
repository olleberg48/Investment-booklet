/**
 * Renders the freeform 📊 company-specific KPI sub-sections (e.g. Plejd's
 * installation-growth-by-region table, Avarda's Everyday Finance segment
 * margins). These vary per company, so cells are laid out by their original
 * spreadsheet column position to preserve alignment. Leading "▸"/"📊" prose
 * rows render as notes above their table.
 */
type Block = { title: string; rows: Record<string, string | number>[] };

const LETTERS = "ABCDEFGHIJKLMNOPQRSTU".split("");

export function CompanyKpiBlocks({ blocks }: { blocks: Block[] }) {
  return (
    <div className="space-y-5">
      {blocks.map((block, bi) => (
        <BlockView key={bi} block={block} />
      ))}
    </div>
  );
}

function BlockView({ block }: { block: Block }) {
  // Separate single-cell prose rows (only column A) from tabular rows.
  const notes: string[] = [];
  const tableRows: Record<string, string | number>[] = [];
  for (const r of block.rows) {
    const keys = Object.keys(r);
    if (keys.length === 1 && keys[0] === "A") {
      notes.push(String(r.A));
    } else {
      tableRows.push(r);
    }
  }

  const usedCols = LETTERS.filter((L) => tableRows.some((r) => r[L] != null));

  return (
    <div>
      {block.title ? (
        <div className="mb-1 text-sm font-semibold text-headerblue">
          {block.title.replace(/^📊\s*/, "")}
        </div>
      ) : null}
      {notes.map((n, i) => (
        <p key={i} className="mb-2 text-xs text-slate-600">
          {n.replace(/^▸\s*/, "")}
        </p>
      ))}
      {tableRows.length > 0 ? (
        <div className="scroll-x">
          <table className="min-w-[480px] border-collapse text-sm">
            <tbody>
              {tableRows.map((r, ri) => (
                <tr key={ri} className="border-b border-slate-100">
                  {usedCols.map((L) => (
                    <td key={L} className="px-3 py-1.5 tabular-nums text-slate-700">
                      {r[L] != null ? String(r[L]) : ""}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
