import { NextRequest, NextResponse } from "next/server";
import { heldEmail } from "@/lib/email";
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

import { sanitizeEmail } from "@/lib/security/sanitize";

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

  const email = sanitizeEmail(body.email);
  if (!email) {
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
    const mail = heldEmail({
      subject: "Your Held bookings",
      preview: "A private link to every booking under this email. Valid for 7 days.",
      heading: "Access your bookings",
      intro: "Use the button below to open every booking associated with this email address. No password is required. This link is valid for 7 days.",
      cta: { label: "Open bookings", href: `${origin}/me/s/${token}` },
      note: "If you did not request this link, you can ignore this message.",
    });
    await sendMail({
      to: email,
      ...mail,
    });
  } catch {
    // Same response either way so the form cannot probe who has bookings.
  }

  return NextResponse.json({ ok: true });
}
