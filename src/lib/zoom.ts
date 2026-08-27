import { publicAppUrl } from "@/lib/origin";
import { isZoomConfigured } from "@/lib/supabase/config";

const AUTH = "https://zoom.us/oauth/authorize";
const TOKEN = "https://zoom.us/oauth/token";
const API = "https://api.zoom.us/v2";

function zoomClientId() {
  return (process.env.ZOOM_CLIENT_ID ?? "").trim().replace(/^["']|["']$/g, "");
}

function zoomClientSecret() {
  return (process.env.ZOOM_CLIENT_SECRET ?? "")
    .trim()
    .replace(/^["']|["']$/g, "");
}

function basicAuth() {
  return Buffer.from(`${zoomClientId()}:${zoomClientSecret()}`).toString(
    "base64",
  );
}

export function zoomRedirectUri(origin?: string) {
  return `${(origin || publicAppUrl()).replace(/\/$/, "")}/api/zoom/callback`;
}

export function zoomConnectUrl(state?: string, origin?: string) {
  if (!isZoomConfigured()) return null;
  const params = new URLSearchParams({
    response_type: "code",
    client_id: zoomClientId(),
    redirect_uri: zoomRedirectUri(origin),
  });
  if (state) params.set("state", state);
  return `${AUTH}?${params.toString()}`;
}

async function tokenRequest(body: URLSearchParams) {
  const res = await fetch(TOKEN, {
    method: "POST",
    headers: {
      Authorization: `Basic ${basicAuth()}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
  });
  const json = (await res.json()) as {
    refresh_token?: string;
    access_token?: string;
    error?: string;
    reason?: string;
    error_description?: string;
  };
  if (!res.ok) {
    throw new Error(
      json.reason ?? json.error_description ?? json.error ?? "Zoom token failed.",
    );
  }
  return json;
}

export async function exchangeZoomCode(code: string, origin?: string) {
  const json = await tokenRequest(
    new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: zoomRedirectUri(origin),
    }),
  );
  if (!json.refresh_token) {
    throw new Error("Zoom did not return a refresh token.");
  }
  return json.refresh_token;
}

async function accessToken(refreshToken: string) {
  const json = await tokenRequest(
    new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    }),
  );
  if (!json.access_token) {
    throw new Error("Zoom access token failed.");
  }
  return json.access_token;
}

async function zoomFetch(
  refreshToken: string,
  path: string,
  init: RequestInit,
) {
  const token = await accessToken(refreshToken);
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  const text = await res.text();
  const json = text
    ? (JSON.parse(text) as Record<string, unknown>)
    : {};
  if (!res.ok && res.status !== 204) {
    const message =
      (typeof json.message === "string" && json.message) ||
      `Zoom ${res.status}`;
    throw new Error(message);
  }
  return { status: res.status, json };
}

export async function createZoomMeeting(input: {
  refreshToken: string;
  topic: string;
  start: string;
  durationMin: number;
}) {
  if (!isZoomConfigured()) return null;
  const { json } = await zoomFetch(input.refreshToken, "/users/me/meetings", {
    method: "POST",
    body: JSON.stringify({
      topic: input.topic.slice(0, 200),
      type: 2,
      start_time: new Date(input.start).toISOString().replace(/\.\d{3}Z$/, "Z"),
      duration: Math.max(1, Math.round(input.durationMin)),
      timezone: "UTC",
      settings: {
        join_before_host: true,
        waiting_room: false,
        approval_type: 2,
      },
    }),
  });
  const id = json.id != null ? String(json.id) : "";
  const joinUrl =
    (typeof json.join_url === "string" && json.join_url) ||
    (typeof json.start_url === "string" && json.start_url) ||
    "";
  if (!id || !joinUrl) return null;
  return {
    id,
    joinUrl,
    password: typeof json.password === "string" ? json.password : "",
  };
}

export async function updateZoomMeeting(input: {
  refreshToken: string;
  meetingId: string;
  start: string;
  durationMin: number;
}) {
  if (!isZoomConfigured()) return;
  await zoomFetch(
    input.refreshToken,
    `/meetings/${encodeURIComponent(input.meetingId)}`,
    {
      method: "PATCH",
      body: JSON.stringify({
        start_time: new Date(input.start)
          .toISOString()
          .replace(/\.\d{3}Z$/, "Z"),
        duration: Math.max(1, Math.round(input.durationMin)),
        timezone: "UTC",
      }),
    },
  );
}

export async function deleteZoomMeeting(input: {
  refreshToken: string;
  meetingId: string;
}) {
  if (!isZoomConfigured()) return;
  try {
    await zoomFetch(
      input.refreshToken,
      `/meetings/${encodeURIComponent(input.meetingId)}`,
      { method: "DELETE" },
    );
  } catch {
    // Zoom delete can fail without undoing cancel.
  }
}
