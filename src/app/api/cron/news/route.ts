import { NextResponse } from "next/server";
import { hasCronSecret } from "@/lib/api";
import { runDailyNews } from "@/lib/news";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Daily news cron (Vercel Cron, ~07:00 Europe/Stockholm).
 * Secured with the CRON_SECRET bearer token — no user session.
 */
async function handle(req: Request) {
  if (!hasCronSecret(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const result = await runDailyNews();
    return NextResponse.json({ ok: true, ...result });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "News refresh failed" },
      { status: 500 },
    );
  }
}

export async function GET(req: Request) {
  return handle(req);
}
export async function POST(req: Request) {
  return handle(req);
}
