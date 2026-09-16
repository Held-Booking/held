import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { expireStaleHolds } from "@/lib/hold-sweep";
import { runBookingAutomations } from "@/lib/remind";
import { securityLog } from "@/lib/security/log";
import { isServiceRoleConfigured } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

function authorized(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const header = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  const left = Buffer.from(header);
  const right = Buffer.from(expected);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export async function GET(request: NextRequest) {
  if (!authorized(request)) {
    securityLog("cron_unauthorized", { path: "/api/cron/reminders" }, "warn");
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  if (!isServiceRoleConfigured()) {
    return NextResponse.json({ error: "Service role missing." }, { status: 503 });
  }

  try {
    const holds = await expireStaleHolds();
    const result = await runBookingAutomations();
    securityLog("cron_reminders_ok", {
      reminders: Number((result as { reminders?: number }).reminders ?? 0),
      holdsExpired: holds.expired,
    });
    return NextResponse.json({ ok: true, holdsExpired: holds.expired, ...result });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not send reminders.";
    securityLog("cron_reminders_fail", { message }, "error");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
