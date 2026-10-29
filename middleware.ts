import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, readSession } from "@/lib/session";

/** Everything (pages, screenshots, tours, search index) needs a valid session, except the login page and its API. */
export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  // a broken/missing AUTH_SECRET must never take the site down with a 500 — treat as "not signed in"
  const user = await readSession(req.cookies.get(COOKIE)?.value).catch(() => null);

  if (pathname === "/login") {
    return user ? NextResponse.redirect(new URL("/", req.url)) : NextResponse.next();
  }
  if (pathname === "/api/auth/login" || pathname === "/logo.png") return NextResponse.next();
  if (user) return NextResponse.next();

  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const url = new URL("/login", req.url);
  if (pathname !== "/") url.searchParams.set("next", pathname + search);
  return NextResponse.redirect(url);
}

// Node.js runtime: the Edge runtime crashed with MIDDLEWARE_INVOCATION_FAILED on Vercel
export const config = { runtime: "nodejs", matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
