import { NextRequest, NextResponse } from "next/server";
import { originFromRequest } from "@/lib/origin";
import { PORTAL_COOKIE, portalCookieOptions } from "@/lib/portal";

export async function POST(request: NextRequest) {
  const origin = originFromRequest(request);
  const res = NextResponse.redirect(new URL("/me", origin), 303);
  res.cookies.set(PORTAL_COOKIE, "", {
    ...portalCookieOptions(origin.startsWith("https")),
    maxAge: 0,
  });
  return res;
}
