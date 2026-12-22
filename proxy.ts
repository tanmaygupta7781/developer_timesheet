import { NextResponse, type NextRequest } from "next/server";

/**
 * Next.js 16 lightweight request gate (optimistic redirect only).
 * Real authorization & fresh role/status checks happen inside server/auth/index.ts.
 */
export function proxy(request: NextRequest) {
  const hasSessionCookie =
    request.cookies.has("authjs.session-token") ||
    request.cookies.has("__Secure-authjs.session-token");

  if (!hasSessionCookie) {
    const signInUrl = new URL("/sign-in", request.url);
    signInUrl.searchParams.set("callbackUrl", request.nextUrl.pathname);
    return NextResponse.redirect(signInUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/w/:path*"],
};
