import { upsertGoogleEvent } from "@/lib/google-calendar";
import {
  appleCredsFrom,
  deleteAppleEvent,
  upsertAppleEvent,
} from "@/lib/apple-calendar";
import {
  meetingMailLines,
  meetingPlace,
  parseMeetingKind,
  type MeetingKind,
} from "@/lib/meeting-kind";
import { planHasGrowth } from "@/lib/plan";
import { createAdminSupabase } from "@/lib/supabase/admin";
import {
  createZoomMeeting,
  deleteZoomMeeting,
  updateZoomMeeting,
} from "@/lib/zoom";

type Admin = ReturnType<typeof createAdminSupabase>;

function durationMin(start: string, end: string) {
  const ms = new Date(end).getTime() - new Date(start).getTime();
  return Math.max(1, Math.round(ms / 60000));
}

async function persistZoomRefresh(
  admin: Admin,
  vendorId: string,
  previous: string,
  next?: string,
) {
  if (!next || next === previous) return;
  await admin
    .from("profiles")
    .update({
      zoom_refresh_token: next,
      updated_at: new Date().toISOString(),
    })
    .eq("id", vendorId);
}

async function stampMeeting(
  admin: Admin,
  bookingId: string,
  patch: Record<string, unknown>,
) {
  const payload = { ...patch };
  const droppable = [
    "meeting_passcode",
    "zoom_meeting_id",
    "meeting_url",
    "apple_event_href",
  ];
  for (let attempt = 0; attempt <= droppable.length; attempt++) {
    const result = await admin.from("bookings").update(payload).eq("id", bookingId);
    if (!result.error) return;
    const lower = result.error.message.toLowerCase();
    const next =
      droppable.find((key) => key in payload && lower.includes(key)) ??
      droppable.find((key) => key in payload);
    if (!next) return;
    delete payload[next];
  }
}

export async function syncGoogleEvent(admin: Admin, bookingId: string) {
  const bookingSelects = [
    "id, vendor_id, starts_at, ends_at, google_event_id, apple_event_href, customer_name, customer_email, meeting_url, meeting_passcode, zoom_meeting_id, services(name, location, meeting_kind)",
    "id, vendor_id, starts_at, ends_at, google_event_id, customer_name, customer_email, meeting_url, meeting_passcode, zoom_meeting_id, services(name, location, meeting_kind)",
    "id, vendor_id, starts_at, ends_at, google_event_id, customer_name, customer_email, services(name, location)",
    "id, vendor_id, starts_at, ends_at, google_event_id, customer_name, customer_email, services(name)",
  ];
  let booking: Record<string, unknown> | null = null;
  for (const select of bookingSelects) {
    const result = await admin
      .from("bookings")
      .select(select)
      .eq("id", bookingId)
      .maybeSingle();
    if (!result.error) {
      booking = result.data as Record<string, unknown> | null;
      break;
    }
  }
  if (!booking) return;

  const profileSelects = [
    "display_name, google_refresh_token, google_calendar_id, timezone, zoom_refresh_token, apple_caldav_user, apple_caldav_password, apple_caldav_url, plan_status, plan_expires_at, plan_tier",
    "display_name, google_refresh_token, google_calendar_id, timezone, zoom_refresh_token, plan_status, plan_expires_at, plan_tier",
    "display_name, google_refresh_token, google_calendar_id, timezone, zoom_refresh_token, plan_status, plan_expires_at",
    "display_name, google_refresh_token, google_calendar_id, timezone, zoom_refresh_token",
    "display_name, google_refresh_token, google_calendar_id, timezone",
  ];
  let profile: Record<string, unknown> | null = null;
  for (const select of profileSelects) {
    const result = await admin
      .from("profiles")
      .select(select)
      .eq("id", booking.vendor_id)
      .maybeSingle();
    if (!result.error) {
      profile = result.data as Record<string, unknown> | null;
      break;
    }
  }
  if (!profile) return;
  const growth = planHasGrowth(profile);

  const service = booking.services as
    | { name?: string; location?: string | null; meeting_kind?: string | null }
    | { name?: string; location?: string | null; meeting_kind?: string | null }[]
    | null;
  const pack = Array.isArray(service) ? service[0] : service;
  const kind: MeetingKind | null = parseMeetingKind(pack?.meeting_kind);
  const title = `${pack?.name ?? "Booking"} · ${booking.customer_name ?? "Client"}`;
  const minutes = durationMin(
    booking.starts_at as string,
    booking.ends_at as string,
  );

  let meetingUrl = (booking.meeting_url as string | null) || "";
  let meetingPass = (booking.meeting_passcode as string | null) || "";
  let zoomId = (booking.zoom_meeting_id as string | null) || "";

  if (kind === "zoom" && profile.zoom_refresh_token) {
    try {
      const zoomToken = profile.zoom_refresh_token as string;
      if (zoomId) {
        const updated = await updateZoomMeeting({
          refreshToken: zoomToken,
          meetingId: zoomId,
          start: booking.starts_at as string,
          durationMin: minutes,
        });
        await persistZoomRefresh(
          admin,
          booking.vendor_id as string,
          zoomToken,
          updated?.refresh,
        );
      } else if (growth) {
        const created = await createZoomMeeting({
          refreshToken: zoomToken,
          topic: title,
          start: booking.starts_at as string,
          durationMin: minutes,
        });
        if (created) {
          zoomId = created.id;
          meetingUrl = created.joinUrl;
          meetingPass = created.password;
          await persistZoomRefresh(
            admin,
            booking.vendor_id as string,
            zoomToken,
            created.refresh,
          );
        }
      }
    } catch (err) {
      console.error("Zoom meeting failed", err);
    }
  }

  const apple = appleCredsFrom(profile);

  if (!profile.google_refresh_token && !apple) {
    if (meetingUrl || zoomId) {
      await stampMeeting(admin, bookingId, {
        meeting_url: meetingUrl || null,
        meeting_passcode: meetingPass || null,
        zoom_meeting_id: zoomId || null,
      });
    }
    return;
  }

  const place = meetingUrl || meetingPlace(kind, pack?.location);
  const extra = meetingMailLines(meetingUrl, meetingPass).join("\n");
  const description = [
    booking.customer_email
      ? `Booked on Held. ${booking.customer_email}`
      : "Booked on Held.",
    extra,
  ]
    .filter(Boolean)
    .join("\n")
    .trim();

  const patch: Record<string, unknown> = {};

  if (profile.google_refresh_token) {
    try {
      const event = await upsertGoogleEvent({
        refreshToken: profile.google_refresh_token as string,
        calendarId: profile.google_calendar_id as string | null,
        eventId: (booking.google_event_id as string) || null,
        title,
        start: booking.starts_at as string,
        end: booking.ends_at as string,
        timeZone: (profile.timezone as string) || "Africa/Lagos",
        description,
        location: place || null,
        conference: kind === "meet" && !meetingUrl && growth,
      });

      if (kind === "meet" && event?.hangoutLink) {
        meetingUrl = event.hangoutLink;
      }
      if (event?.id && event.id !== booking.google_event_id) {
        patch.google_event_id = event.id;
      }
    } catch (err) {
      console.error("Google calendar failed", err);
    }
  }

  if (apple) {
    try {
      const applePlace = meetingUrl || meetingPlace(kind, pack?.location);
      const appleExtra = meetingMailLines(meetingUrl, meetingPass).join("\n");
      const appleDesc = [
        booking.customer_email
          ? `Booked on Held. ${booking.customer_email}`
          : "Booked on Held.",
        appleExtra,
      ]
        .filter(Boolean)
        .join("\n")
        .trim();
      const href = await upsertAppleEvent({
        user: apple.user,
        password: apple.password,
        calendarUrl: apple.calendarUrl,
        href: (booking.apple_event_href as string | null) || null,
        bookingId,
        title,
        start: booking.starts_at as string,
        end: booking.ends_at as string,
        details: appleDesc,
        location: applePlace || null,
      });
      if (href && href !== booking.apple_event_href) {
        patch.apple_event_href = href;
      }
    } catch (err) {
      console.error("Apple calendar failed", err);
    }
  }
  if (meetingUrl && meetingUrl !== booking.meeting_url) {
    patch.meeting_url = meetingUrl;
  }
  if (meetingPass && meetingPass !== booking.meeting_passcode) {
    patch.meeting_passcode = meetingPass;
  }
  if (zoomId && zoomId !== booking.zoom_meeting_id) {
    patch.zoom_meeting_id = zoomId;
  }
  if (Object.keys(patch).length > 0) {
    await stampMeeting(admin, bookingId, patch);
  }
}

export async function removeBookingApple(admin: Admin, bookingId: string) {
  const selects = [
    "vendor_id, apple_event_href",
    "vendor_id",
  ];
  let booking: Record<string, unknown> | null = null;
  for (const select of selects) {
    const result = await admin
      .from("bookings")
      .select(select)
      .eq("id", bookingId)
      .maybeSingle();
    if (!result.error) {
      booking = result.data as Record<string, unknown> | null;
      break;
    }
  }
  const href = booking?.apple_event_href as string | null | undefined;
  if (!href) return;
  const { data: profile } = await admin
    .from("profiles")
    .select("apple_caldav_user, apple_caldav_password, apple_caldav_url")
    .eq("id", booking?.vendor_id)
    .maybeSingle();
  const apple = appleCredsFrom(profile);
  if (!apple) return;
  await deleteAppleEvent({
    user: apple.user,
    password: apple.password,
    href,
  });
}

export async function removeBookingMeeting(admin: Admin, bookingId: string) {
  const { data: booking } = await admin
    .from("bookings")
    .select("vendor_id, zoom_meeting_id")
    .eq("id", bookingId)
    .maybeSingle();
  if (!booking?.zoom_meeting_id) return;
  const { data: profile } = await admin
    .from("profiles")
    .select("zoom_refresh_token")
    .eq("id", booking.vendor_id)
    .maybeSingle();
  if (!profile?.zoom_refresh_token) return;
  const zoomToken = profile.zoom_refresh_token as string;
  const deleted = await deleteZoomMeeting({
    refreshToken: zoomToken,
    meetingId: booking.zoom_meeting_id as string,
  });
  await persistZoomRefresh(
    admin,
    booking.vendor_id as string,
    zoomToken,
    deleted?.refresh,
  );
}
