import { isGoogleConfigured } from "@/lib/supabase/config";
import { publicAppUrl } from "@/lib/origin";
import { zonedParts } from "@/lib/timezone";

const AUTH = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN = "https://oauth2.googleapis.com/token";
const CAL = "https://www.googleapis.com/calendar/v3";

function googleClientId() {
  return (process.env.GOOGLE_CLIENT_ID ?? "").trim().replace(/^["']|["']$/g, "");
}

function googleClientSecret() {
  return (process.env.GOOGLE_CLIENT_SECRET ?? "")
    .trim()
    .replace(/^["']|["']$/g, "");
}

export function googleRedirectUri(origin?: string) {
  return `${(origin || publicAppUrl()).replace(/\/$/, "")}/api/google/callback`;
}

export function googleConnectUrl(state?: string, origin?: string) {
  if (!isGoogleConfigured()) return null;
  const params = new URLSearchParams({
    client_id: googleClientId(),
    redirect_uri: googleRedirectUri(origin),
    response_type: "code",
    scope: "https://www.googleapis.com/auth/calendar.events",
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
  });
  if (state) params.set("state", state);
  return `${AUTH}?${params.toString()}`;
}

export async function exchangeGoogleCode(code: string, origin?: string) {
  const res = await fetch(TOKEN, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: googleClientId(),
      client_secret: googleClientSecret(),
      redirect_uri: googleRedirectUri(origin),
      grant_type: "authorization_code",
    }),
  });
  const json = (await res.json()) as {
    refresh_token?: string;
    access_token?: string;
    error?: string;
    error_description?: string;
  };
  if (!res.ok || !json.refresh_token) {
    throw new Error(
      json.error_description ?? json.error ?? "Google did not return a refresh token.",
    );
  }
  return json.refresh_token;
}

async function accessToken(refreshToken: string) {
  const res = await fetch(TOKEN, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: googleClientId(),
      client_secret: googleClientSecret(),
      grant_type: "refresh_token",
    }),
  });
  const json = (await res.json()) as {
    access_token?: string;
    error?: string;
    error_description?: string;
  };
  if (!json.access_token) {
    throw new Error(
      json.error_description ?? json.error ?? "Google access token failed.",
    );
  }
  return json.access_token;
}

function googleErrorMessage(json: unknown, status: number) {
  const err = (json as { error?: { message?: string } | string }).error;
  if (typeof err === "string" && err) return err;
  if (err && typeof err === "object" && err.message) return err.message;
  return `Google Calendar ${status}`;
}

export function isDeadGoogleAuth(message?: string | null) {
  const text = (message ?? "").toLowerCase();
  return (
    text.includes("invalid_grant") ||
    text.includes("invalid_token") ||
    text.includes("token has been expired or revoked") ||
    text.includes("unauthorized")
  );
}

function pad2(value: number) {
  return String(value).padStart(2, "0");
}

function googleDateTime(iso: string, timeZone: string) {
  const parts = zonedParts(new Date(iso), timeZone);
  return {
    dateTime: `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}T${pad2(parts.hour)}:${pad2(parts.minute)}:00`,
    timeZone,
  };
}

function meetUrlFromEvent(json: {
  hangoutLink?: string;
  conferenceData?: { entryPoints?: Array<{ entryPointType?: string; uri?: string }> };
}) {
  if (json.hangoutLink) return json.hangoutLink;
  const video = json.conferenceData?.entryPoints?.find(
    (item) => item.entryPointType === "video" && item.uri,
  );
  return video?.uri ?? null;
}

export async function upsertGoogleEvent(input: {
  refreshToken: string;
  calendarId?: string | null;
  eventId?: string | null;
  title: string;
  start: string;
  end: string;
  timeZone?: string | null;
  description?: string;
  location?: string | null;
  conference?: boolean;
}): Promise<{ id: string; hangoutLink: string | null; htmlLink: string | null } | null> {
  if (!isGoogleConfigured()) return null;
  const token = await accessToken(input.refreshToken);
  const calendarId = encodeURIComponent(input.calendarId || "primary");
  const timeZone = input.timeZone || "UTC";
  const body: Record<string, unknown> = {
    summary: input.title,
    description: input.description ?? "",
    start: googleDateTime(input.start, timeZone),
    end: googleDateTime(input.end, timeZone),
    status: "confirmed",
    transparency: "opaque",
    reminders: { useDefault: true },
  };
  if (input.location) body.location = input.location;
  if (input.conference) {
    body.conferenceData = {
      createRequest: {
        requestId: (input.eventId || `${input.title}-${input.start}`)
          .replace(/[^a-zA-Z0-9]/g, "")
          .slice(0, 32)
          .padEnd(8, "0"),
        conferenceSolutionKey: { type: "hangoutsMeet" },
      },
    };
  }
  const path = input.eventId
    ? `${CAL}/calendars/${calendarId}/events/${encodeURIComponent(input.eventId)}`
    : `${CAL}/calendars/${calendarId}/events`;
  const url = `${path}?conferenceDataVersion=1`;
  const res = await fetch(url, {
    method: input.eventId ? "PATCH" : "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as {
    id?: string;
    htmlLink?: string;
    hangoutLink?: string;
    conferenceData?: { entryPoints?: Array<{ entryPointType?: string; uri?: string }> };
  };
  if (!res.ok) {
    if (input.eventId && (res.status === 404 || res.status === 410)) {
      return upsertGoogleEvent({ ...input, eventId: null });
    }
    throw new Error(googleErrorMessage(json, res.status));
  }
  const id = json.id ?? input.eventId ?? "";
  if (!id) return null;
  return {
    id,
    hangoutLink: meetUrlFromEvent(json),
    htmlLink: json.htmlLink ?? null,
  };
}

export async function listGoogleBusyWindows(input: {
  refreshToken: string;
  calendarId?: string | null;
  timeMin: string;
  timeMax: string;
}): Promise<Array<{ startsAt: string; endsAt: string }>> {
  if (!isGoogleConfigured()) return [];
  const token = await accessToken(input.refreshToken);
  const calendarId = encodeURIComponent(input.calendarId || "primary");
  const params = new URLSearchParams({
    timeMin: input.timeMin,
    timeMax: input.timeMax,
    singleEvents: "true",
    maxResults: "250",
    orderBy: "startTime",
  });
  const res = await fetch(`${CAL}/calendars/${calendarId}/events?${params}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return [];
  const json = (await res.json()) as {
    items?: Array<{
      status?: string;
      transparency?: string;
      start?: { dateTime?: string; date?: string };
      end?: { dateTime?: string; date?: string };
    }>;
  };
  const windows: Array<{ startsAt: string; endsAt: string }> = [];
  for (const item of json.items ?? []) {
    if (item.status === "cancelled") continue;
    if (item.transparency === "transparent") continue;
    const startsAt = item.start?.dateTime;
    const endsAt = item.end?.dateTime;
    if (!startsAt || !endsAt) continue;
    windows.push({ startsAt, endsAt });
  }
  return windows;
}

export async function probeGoogleCalendar(refreshToken: string) {
  const token = await accessToken(refreshToken);
  const res = await fetch(
    `${CAL}/calendars/primary/events?maxResults=1&singleEvents=true`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (!res.ok) {
    const json = await res.json().catch(() => ({}));
    throw new Error(googleErrorMessage(json, res.status));
  }
  return true;
}

export async function getHeldCalendarEventLink(input: {
  refreshToken: string;
  calendarId?: string | null;
  eventId?: string | null;
}) {
  const token = await accessToken(input.refreshToken);
  const calendarId = encodeURIComponent(input.calendarId || "primary");
  if (input.eventId) {
    const res = await fetch(
      `${CAL}/calendars/${calendarId}/events/${encodeURIComponent(input.eventId)}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    if (res.ok) {
      const json = (await res.json()) as { htmlLink?: string };
      if (json.htmlLink) return json.htmlLink;
    }
  }
  const search = new URLSearchParams({
    q: "Booked on Held",
    maxResults: "5",
    orderBy: "updated",
    singleEvents: "true",
  });
  const res = await fetch(`${CAL}/calendars/${calendarId}/events?${search}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return null;
  const json = (await res.json()) as { items?: Array<{ htmlLink?: string }> };
  return json.items?.find((item) => item.htmlLink)?.htmlLink ?? null;
}

export async function deleteGoogleEvent(input: {
  refreshToken: string;
  calendarId?: string | null;
  eventId: string;
}) {
  if (!isGoogleConfigured()) return;
  const token = await accessToken(input.refreshToken);
  const calendarId = encodeURIComponent(input.calendarId || "primary");
  const res = await fetch(
    `${CAL}/calendars/${calendarId}/events/${encodeURIComponent(input.eventId)}`,
    { method: "DELETE", headers: { Authorization: `Bearer ${token}` } },
  );
  if (!res.ok && res.status !== 404 && res.status !== 410) {
    throw new Error(`Google Calendar delete ${res.status}`);
  }
}
