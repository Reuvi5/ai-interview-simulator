import { NextResponse, type NextRequest } from "next/server";

/**
 * A1: nothing beyond the landing page works signed out.
 *
 * This is a cheap, fast gate: it only looks for the presence of a session
 * cookie, so a request with no session is turned away with a redirect before
 * any page starts rendering. It deliberately does not verify the cookie -
 * every page and API route still resolves the real session and re-checks
 * ownership, so this can never grant access, only refuse it early.
 */
const SESSION_COOKIE = /^(__Secure-)?authjs\.session-token/;

export function middleware(request: NextRequest) {
  const signedIn = request.cookies.getAll().some((c) => SESSION_COOKIE.test(c.name));
  if (signedIn) return NextResponse.next();

  const url = request.nextUrl.clone();
  url.pathname = "/";
  url.search = "";
  return NextResponse.redirect(url, 307);
}

export const config = {
  matcher: [
    "/new/:path*",
    "/history/:path*",
    "/interview/:path*",
    "/report/:path*",
    "/team/:path*",
    "/consent/:path*",
  ],
};
