import { withAuth } from "next-auth/middleware";

/**
 * Lock the entire app behind authentication. Everything is protected except:
 *  - /login (the sign-in screen)
 *  - /api/auth/* (NextAuth endpoints)
 *  - /api/cron/*  (secured separately with a CRON_SECRET bearer token)
 *  - Next.js internals and static assets
 * Unauthenticated requests are redirected to /login.
 */
export default withAuth({
  pages: { signIn: "/login" },
});

export const config = {
  matcher: [
    "/((?!login|api/auth|api/cron|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
