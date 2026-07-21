import { NextResponse } from "next/server";
import { hasSession } from "@/lib/api";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

type Entry = { ticker: string; price: number; currency?: string };

/** Store manual prices (single or CSV batch) — session-protected. */
export async function POST(req: Request) {
  if (!(await hasSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  let body: { entries?: Entry[] };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const entries = (body.entries || []).filter(
    (e) => e && typeof e.ticker === "string" && typeof e.price === "number" && !Number.isNaN(e.price),
  );
  if (entries.length === 0) {
    return NextResponse.json({ error: "No valid entries" }, { status: 400 });
  }

  let saved = 0;
  for (const e of entries) {
    await prisma.priceQuote.create({
      data: {
        ticker: e.ticker.trim(),
        price: e.price,
        currency: (e.currency || "SEK").trim().toUpperCase(),
        source: "manual",
        provider: "manual-entry",
        asOf: new Date(),
        stale: false,
      },
    });
    saved++;
  }

  await prisma.changelog.create({
    data: {
      kind: "price",
      summary: `Manual price update (${saved})`,
      detail: entries.map((e) => `${e.ticker} ${e.price} ${e.currency || "SEK"}`).join(", "),
    },
  });

  return NextResponse.json({ saved });
}
