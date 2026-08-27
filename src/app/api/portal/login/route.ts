import { NextRequest, NextResponse } from "next/server";
import { sendMail } from "@/lib/mail";
import { originFromRequest } from "@/lib/origin";
import {
  createPortalToken,
  emailHasBookings,
  recentlySentPortal,
} from "@/lib/portal";
import {
  isResendConfigured,
  isServiceRoleConfigured,
  isSupabaseConfigured,
} from "@/lib/supabase/config";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured() || !isServiceRoleConfigured()) {
    return NextResponse.json({ ok: true });
  }

  let body: { email?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }

  const email = String(body.email ?? "").trim().toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 254) {
    return NextResponse.json({ error: "Add a real email." }, { status: 400 });
  }

  const hasBookings = await emailHasBookings(email);
  if (!hasBookings || (await recentlySentPortal(email))) {
    return NextResponse.json({ ok: true });
  }

  const token = await createPortalToken(email);
  if (!token || !isResendConfigured()) {
    return NextResponse.json({ ok: true });
  }

  const origin = originFromRequest(request);
  try {
    await sendMail({
      to: email,
      subject: "Your Held bookings",
      text: [
        "Open this link to see every booking under this email.",
        "It works for 7 days. No password.",
        "",
        `${origin}/me/s/${token}`,
      ].join("\n"),
    });
  } catch {
    // Same response either way so the form cannot probe who has bookings.
  }

  return NextResponse.json({ ok: true });
}
