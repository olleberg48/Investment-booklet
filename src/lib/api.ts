import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

/** True if the request carries a valid user session. */
export async function hasSession(): Promise<boolean> {
  const session = await getServerSession(authOptions);
  return Boolean(session);
}

/**
 * Validate the CRON_SECRET bearer token for cron endpoints (which have no user
 * session). Accepts `Authorization: Bearer <secret>` or `?secret=` for manual
 * triggers. Returns true if authorised.
 */
export function hasCronSecret(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const auth = req.headers.get("authorization");
  if (auth === `Bearer ${secret}`) return true;
  const url = new URL(req.url);
  return url.searchParams.get("secret") === secret;
}
