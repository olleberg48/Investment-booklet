import { NextResponse } from "next/server";
import { hasSession } from "@/lib/api";
import { refreshPricesAndFx } from "@/lib/refresh";

export const dynamic = "force-dynamic";

/** On-demand "refresh now" — session-protected. */
export async function POST() {
  if (!(await hasSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const result = await refreshPricesAndFx();
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Refresh failed" },
      { status: 500 },
    );
  }
}
