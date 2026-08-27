import { NextRequest, NextResponse } from "next/server";
import { originFromRequest } from "@/lib/origin";
import {
  PORTAL_COOKIE,
  PORTAL_TOKEN_RE,
  emailForPortalToken,
  portalCookieOptions,
} from "@/lib/portal";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> },
) {
  const origin = originFromRequest(request);
  const { token } = await params;
  const raw = String(token ?? "").trim().toLowerCase();
  if (!PORTAL_TOKEN_RE.test(raw)) {
    return NextResponse.redirect(new URL("/me?invalid=1", origin));
  }

  const email = await emailForPortalToken(raw);
  if (!email) {
    return NextResponse.redirect(new URL("/me?expired=1", origin));
  }

  const res = NextResponse.redirect(new URL("/me", origin));
  res.cookies.set(
    PORTAL_COOKIE,
    raw,
    portalCookieOptions(origin.startsWith("https")),
  );
  return res;
}
