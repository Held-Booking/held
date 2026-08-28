import { icsCalendar } from "@/lib/calendar";

const ICLOUD = "https://caldav.icloud.com/";

export type AppleCalDav = {
  user: string;
  password: string;
  calendarUrl: string;
};

function basicAuth(user: string, password: string) {
  return `Basic ${Buffer.from(`${user}:${password}`).toString("base64")}`;
}

function decodeXml(value: string) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function xmlHref(xml: string, tag: string) {
  const re = new RegExp(
    `<(?:[\\w.-]+:)?${tag}\\b[^>]*>[\\s\\S]*?<(?:[\\w.-]+:)?href\\b[^>]*>\\s*([^<]+?)\\s*<`,
    "i",
  );
  const match = xml.match(re);
  return match ? decodeXml(match[1].trim()) : null;
}

function resolveHref(base: string, href: string) {
  try {
    return new URL(href, base).toString();
  } catch {
    return href;
  }
}

function withSlash(url: string) {
  return url.endsWith("/") ? url : `${url}/`;
}

async function discoverPrincipal(
  user: string,
  password: string,
  principalXml: string,
) {
  const tries = [`${ICLOUD}.well-known/caldav`, ICLOUD];
  let last = {
    ok: false,
    status: 0,
    text: "",
    url: ICLOUD,
  };
  for (const url of tries) {
    const res = await dav(url, {
      user,
      password,
      method: "PROPFIND",
      depth: "0",
      body: principalXml,
    });
    last = res;
    if (res.status === 401 || res.status === 403) return res;
    if (xmlHref(res.text, "current-user-principal")) return res;
  }
  return last;
}

function eventHref(calendarUrl: string, bookingId: string) {
  return `${withSlash(calendarUrl)}held-${bookingId}.ics`;
}

async function dav(
  url: string,
  input: {
    user: string;
    password: string;
    method: string;
    depth?: string;
    body?: string;
    contentType?: string;
  },
) {
  const res = await fetch(url, {
    method: input.method,
    headers: {
      Authorization: basicAuth(input.user, input.password),
      Accept: "*/*",
      "User-Agent": "Held/1.0",
      ...(input.depth != null ? { Depth: input.depth } : {}),
      ...(input.body
        ? {
            "Content-Type":
              input.contentType ?? "application/xml; charset=utf-8",
          }
        : {}),
    },
    body: input.body,
    redirect: "follow",
  });
  const text = await res.text();
  return { ok: res.ok, status: res.status, text, url: res.url || url };
}

function calendarCandidates(xml: string, base: string) {
  const parts = xml.split(/<(?:[\w.-]+:)?response\b/i).slice(1);
  const out: Array<{ url: string; name: string; vevent: boolean }> = [];
  for (const part of parts) {
    const hrefMatch = part.match(/<(?:[\w.-]+:)?href\b[^>]*>\s*([^<]+)/i);
    if (!hrefMatch) continue;
    if (!/<(?:[\w.-]+:)?calendar\b/i.test(part)) continue;
    const url = resolveHref(base, decodeXml(hrefMatch[1].trim()));
    if (url.replace(/\/$/, "") === base.replace(/\/$/, "")) continue;
    const nameMatch = part.match(
      /<(?:[\w.-]+:)?displayname\b[^>]*>\s*([^<]*)/i,
    );
    const name = nameMatch ? decodeXml(nameMatch[1].trim()) : "";
    const vevent = /VEVENT/i.test(part) || !/VTODO/i.test(part);
    out.push({ url: withSlash(url), name, vevent });
  }
  return out;
}

function pickCalendar(
  rows: Array<{ url: string; name: string; vevent: boolean }>,
) {
  const writable = rows.filter((row) => row.vevent);
  const named = writable.find((row) =>
    /^(home|calendar|personal|calendrier|calendario)$/i.test(row.name),
  );
  return named ?? writable[0] ?? rows[0] ?? null;
}

export async function connectAppleCalendar(input: {
  user: string;
  password: string;
}) {
  const user = input.user.trim();
  const password = input.password.replace(/\s+/g, "");
  if (!user || !user.includes("@")) {
    return { error: "Add the Apple ID email." };
  }
  if (password.length < 8) {
    return { error: "Add an app password from appleid.apple.com." };
  }

  const principalXml = `<?xml version="1.0" encoding="UTF-8"?>
<d:propfind xmlns:d="DAV:">
  <d:prop><d:current-user-principal/></d:prop>
</d:propfind>`;

  const root = await discoverPrincipal(user, password, principalXml);
  if (root.status === 401 || root.status === 403) {
    return {
      error:
        "That Apple ID or app password did not work. Make an app password at appleid.apple.com. Turn on two-factor first, then create the password under App-Specific Passwords.",
    };
  }
  if (!root.ok && root.status !== 207) {
    return { error: "Apple Calendar did not accept that login." };
  }

  const principalHref = xmlHref(root.text, "current-user-principal");
  if (!principalHref) {
    return { error: "Apple Calendar did not return an account path." };
  }
  const principalUrl = resolveHref(root.url, principalHref);

  const homeXml = `<?xml version="1.0" encoding="UTF-8"?>
<d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">
  <d:prop><c:calendar-home-set/></d:prop>
</d:propfind>`;
  const home = await dav(principalUrl, {
    user,
    password,
    method: "PROPFIND",
    depth: "0",
    body: homeXml,
  });
  if (!home.ok && home.status !== 207) {
    return { error: "Apple Calendar did not return a calendar folder." };
  }
  const homeHref = xmlHref(home.text, "calendar-home-set");
  if (!homeHref) {
    return { error: "Apple Calendar did not return a calendar folder." };
  }
  const homeUrl = withSlash(resolveHref(home.url, homeHref));

  const listXml = `<?xml version="1.0" encoding="UTF-8"?>
<d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">
  <d:prop>
    <d:displayname/>
    <d:resourcetype/>
    <c:supported-calendar-component-set/>
  </d:prop>
</d:propfind>`;
  const list = await dav(homeUrl, {
    user,
    password,
    method: "PROPFIND",
    depth: "1",
    body: listXml,
  });
  if (!list.ok && list.status !== 207) {
    return { error: "Could not read calendars on that Apple ID." };
  }
  const chosen = pickCalendar(calendarCandidates(list.text, homeUrl));
  if (!chosen) {
    return { error: "No writable Apple Calendar was found on that account." };
  }

  return {
    error: null as string | null,
    creds: {
      user,
      password,
      calendarUrl: chosen.url,
    } satisfies AppleCalDav,
  };
}

export async function upsertAppleEvent(input: {
  user: string;
  password: string;
  calendarUrl: string;
  href?: string | null;
  bookingId: string;
  title: string;
  start: string;
  end: string;
  details?: string;
  location?: string | null;
}) {
  const href =
    input.href || eventHref(input.calendarUrl, input.bookingId);
  const body = icsCalendar({
    uid: `held-${input.bookingId}@bookheld.app`,
    title: input.title,
    start: new Date(input.start),
    end: new Date(input.end),
    details: input.details,
    location: input.location || undefined,
  });
  const put = await dav(href, {
    user: input.user,
    password: input.password,
    method: "PUT",
    body,
    contentType: "text/calendar; charset=utf-8",
  });
  if (!put.ok && put.status !== 204) {
    throw new Error(`Apple Calendar write ${put.status}`);
  }
  return href;
}

export async function deleteAppleEvent(input: {
  user: string;
  password: string;
  href: string;
}) {
  const res = await dav(input.href, {
    user: input.user,
    password: input.password,
    method: "DELETE",
  });
  if (!res.ok && res.status !== 404 && res.status !== 410) {
    throw new Error(`Apple Calendar delete ${res.status}`);
  }
}

export function appleCredsFrom(
  row?: {
    apple_caldav_user?: string | null;
    apple_caldav_password?: string | null;
    apple_caldav_url?: string | null;
  } | null,
): AppleCalDav | null {
  const user = row?.apple_caldav_user?.trim();
  const password = row?.apple_caldav_password?.replace(/\s+/g, "");
  const calendarUrl = row?.apple_caldav_url?.trim();
  if (!user || !password || !calendarUrl) return null;
  return { user, password, calendarUrl };
}
