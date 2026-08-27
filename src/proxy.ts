import { NextResponse, type NextRequest } from "next/server";

function hasAuthCookie(request: NextRequest) {
  return request.cookies
    .getAll()
    .some(
      (cookie) =>
        cookie.name.startsWith("sb-") && cookie.name.includes("auth-token"),
    );
}

export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;

  if (request.method !== "GET" || request.headers.has("next-action")) {
    return NextResponse.next();
  }

  const gated = path.startsWith("/dashboard") || path === "/onboarding";
  if (gated && !hasAuthCookie(request)) {
    const login = new URL("/login", request.url);
    login.searchParams.set("next", path);
    return NextResponse.redirect(login);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*", "/onboarding"],
};
