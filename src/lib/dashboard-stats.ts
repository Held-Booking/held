import { addCalendarDays, addCalendarMonths, instantFromZoned, zonedParts } from "@/lib/timezone";

export const RANGE_IDS = [
  "this_month",
  "last_month",
  "this_year",
  "last_6",
  "last_12",
  "custom",
] as const;

export type DashRangeId = (typeof RANGE_IDS)[number];

export type DashQuery = {
  range?: string;
  from?: string;
  to?: string;
};

export type DashBooking = {
  id: string;
  name: string;
  email: string;
  phone: string;
  startsAt: string;
  status: string;
  depositCents: number;
  priceCents: number | null;
  restPaid: boolean;
  packageName: string;
  noShowOutcome?: string | null;
};

export type DashPoint = {
  id: string;
  label: string;
  cents: number;
  count: number;
};

export type DashPackage = {
  name: string;
  count: number;
  cents: number;
};

export type DashRange = {
  id: DashRangeId;
  fromId: string;
  toId: string;
  start: Date;
  end: Date;
  label: string;
};

export type DashSummary = {
  takenInCents: number;
  booked: number;
  completed: number;
  noShow: number;
  noShowRate: number | null;
  recoveredDepositCents: number;
  topPackage: string | null;
  trend: DashPoint[];
  packages: DashPackage[];
  recent: DashBooking[];
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const PAID = new Set(["confirmed", "completed", "no_show", "cancelled"]);

function monthStart(dateId: string) {
  return `${dateId.slice(0, 7)}-01`;
}

function monthLabel(dateId: string) {
  const month = Number(dateId.slice(5, 7));
  const year = dateId.slice(0, 4);
  return `${MONTHS[month - 1] ?? dateId.slice(5, 7)} ${year}`;
}

function dayLabel(dateId: string) {
  const month = Number(dateId.slice(5, 7));
  const day = Number(dateId.slice(8, 10));
  return `${MONTHS[month - 1] ?? dateId.slice(5, 7)} ${day}`;
}

function isDateId(raw: string | undefined): raw is string {
  if (!raw || !DATE_RE.test(raw)) return false;
  const [year, month, day] = raw.split("-").map(Number);
  const utc = Date.UTC(year, month - 1, day);
  const check = new Date(utc);
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  );
}

function daysInclusive(fromId: string, toId: string) {
  const [ay, am, ad] = fromId.split("-").map(Number);
  const [by, bm, bd] = toId.split("-").map(Number);
  return (
    Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86400000) +
    1
  );
}

function spanLabel(fromId: string, toId: string) {
  if (fromId === toId) return dayLabel(fromId);
  if (fromId.slice(0, 7) === toId.slice(0, 7)) {
    return `${dayLabel(fromId)} to ${Number(toId.slice(8, 10))}`;
  }
  return `${dayLabel(fromId)} to ${dayLabel(toId)}`;
}

export function parseDashRange(
  query: DashQuery,
  timezone: string,
  now = new Date(),
): DashRange {
  const today = zonedParts(now, timezone).dateId;
  const thisStart = monthStart(today);
  const nextStart = addCalendarMonths(thisStart, 1);
  const lastStart = addCalendarMonths(thisStart, -1);
  const yearStart = `${today.slice(0, 4)}-01-01`;
  const nextYear = `${Number(today.slice(0, 4)) + 1}-01-01`;
  const sixStart = addCalendarMonths(thisStart, -5);
  const twelveStart = addCalendarMonths(thisStart, -11);

  const id = (RANGE_IDS as readonly string[]).includes(query.range ?? "")
    ? (query.range as DashRangeId)
    : "this_month";
  let fromId = thisStart;
  let toExclusive = nextStart;
  let label = monthLabel(thisStart);

  if (id === "last_month") {
    fromId = lastStart;
    toExclusive = thisStart;
    label = monthLabel(lastStart);
  } else if (id === "this_year") {
    fromId = yearStart;
    toExclusive = nextYear;
    label = today.slice(0, 4);
  } else if (id === "last_6") {
    fromId = sixStart;
    toExclusive = nextStart;
    label = `${MONTHS[Number(sixStart.slice(5, 7)) - 1]} to ${monthLabel(thisStart)}`;
  } else if (id === "last_12") {
    fromId = twelveStart;
    toExclusive = nextStart;
    label = `${MONTHS[Number(twelveStart.slice(5, 7)) - 1]} ${twelveStart.slice(0, 4)} to ${monthLabel(thisStart)}`;
  } else if (id === "custom") {
    let from = isDateId(query.from) ? query.from : thisStart;
    let to = isDateId(query.to) ? query.to : today;
    if (from > to) {
      const swap = from;
      from = to;
      to = swap;
    }
    const maxEnd = addCalendarDays(from, 365);
    if (to > maxEnd) to = maxEnd;
    fromId = from;
    toExclusive = addCalendarDays(to, 1);
    label = spanLabel(from, to);
  }

  const toId = addCalendarDays(toExclusive, -1);
  return {
    id,
    fromId,
    toId,
    start: instantFromZoned(fromId, 0, timezone),
    end: instantFromZoned(toExclusive, 0, timezone),
    label,
  };
}

export function takenInCents(row: DashBooking) {
  if (!PAID.has(row.status)) return 0;
  let n = Math.max(0, row.depositCents);
  if (row.restPaid && row.priceCents != null && row.priceCents > row.depositCents) {
    n += row.priceCents - row.depositCents;
  }
  return n;
}

function bucketId(dateId: string, monthly: boolean) {
  return monthly ? dateId.slice(0, 7) : dateId;
}

function bucketLabel(id: string, monthly: boolean, sparse: boolean) {
  if (monthly) {
    const month = Number(id.slice(5, 7));
    return MONTHS[month - 1] ?? id;
  }
  if (sparse) return dayLabel(id);
  return String(Number(id.slice(8, 10)));
}

function fillBuckets(fromId: string, toId: string): { monthly: boolean; ids: string[] } {
  const span = daysInclusive(fromId, toId);
  const monthly = span > 45;
  const ids: string[] = [];
  if (monthly) {
    let cursor = monthStart(fromId);
    const last = monthStart(toId);
    while (cursor <= last) {
      ids.push(cursor.slice(0, 7));
      cursor = addCalendarMonths(cursor, 1);
    }
  } else {
    let cursor = fromId;
    while (cursor <= toId) {
      ids.push(cursor);
      cursor = addCalendarDays(cursor, 1);
    }
  }
  return { monthly, ids };
}

export function summarizeDash(
  rows: DashBooking[],
  range: DashRange,
  timezone: string,
): DashSummary {
  let takenInCentsTotal = 0;
  let booked = 0;
  let completed = 0;
  let noShow = 0;
  let recoveredDepositCents = 0;
  const byPack = new Map<string, DashPackage>();
  const { monthly, ids } = fillBuckets(range.fromId, range.toId);
  const trendMap = new Map<string, DashPoint>();
  const sparse = !monthly && ids.length <= 14;
  for (const id of ids) {
    trendMap.set(id, {
      id,
      label: bucketLabel(id, monthly, sparse),
      cents: 0,
      count: 0,
    });
  }

  const dated = [...rows].sort(
    (a, b) => new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime(),
  );

  for (const row of dated) {
    const cash = takenInCents(row);
    if (PAID.has(row.status)) {
      booked += 1;
      takenInCentsTotal += cash;
      const pack = byPack.get(row.packageName) ?? {
        name: row.packageName,
        count: 0,
        cents: 0,
      };
      pack.count += 1;
      pack.cents += cash;
      byPack.set(row.packageName, pack);
      const dateId = zonedParts(new Date(row.startsAt), timezone).dateId;
      const key = bucketId(dateId, monthly);
      const point = trendMap.get(key);
      if (point) {
        point.cents += cash;
        point.count += 1;
      }
    }
    if (row.status === "completed") completed += 1;
    if (row.status === "no_show") {
      noShow += 1;
      const outcome = row.noShowOutcome;
      if (!outcome || outcome === "forfeit") {
        recoveredDepositCents += Math.max(0, row.depositCents || 0);
      }
    }
  }

  const closed = completed + noShow;
  const packages = [...byPack.values()].sort(
    (a, b) => b.count - a.count || b.cents - a.cents,
  );

  return {
    takenInCents: takenInCentsTotal,
    booked,
    completed,
    noShow,
    noShowRate: closed > 0 ? noShow / closed : null,
    recoveredDepositCents,
    topPackage: packages[0]?.name ?? null,
    trend: ids.map((id) => trendMap.get(id)!),
    packages: packages.slice(0, 6),
    recent: dated.slice(0, 8),
  };
}

function csvCell(value: string) {
  if (/[",\n\r]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export function dashCsv(
  rows: DashBooking[],
  timezone: string,
  currency: string,
  formatWhen: (iso: string, timezone: string) => string,
  formatMoney: (amount: number, currency: string) => string,
) {
  const header = [
    "When",
    "Name",
    "Email",
    "Phone",
    "Package",
    "Status",
    "Taken in",
  ];
  const lines = [header.join(",")];
  const sorted = [...rows].sort(
    (a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime(),
  );
  for (const row of sorted) {
    lines.push(
      [
        csvCell(formatWhen(row.startsAt, timezone)),
        csvCell(row.name),
        csvCell(row.email),
        csvCell(row.phone),
        csvCell(row.packageName),
        csvCell(statusLabel(row.status)),
        csvCell(formatMoney(takenInCents(row) / 100, currency)),
      ].join(","),
    );
  }
  return `\uFEFF${lines.join("\n")}`;
}

export function statusLabel(status: string) {
  if (status === "no_show") return "Did not show";
  if (status === "completed") return "Complete";
  if (status === "pending") return "On the card page";
  if (status === "cancelled") return "Cancelled";
  return "Confirmed";
}

export function rangeHref(id: DashRangeId, fromId?: string, toId?: string) {
  if (id === "custom" && fromId && toId) {
    return `/dashboard?range=custom&from=${fromId}&to=${toId}`;
  }
  return `/dashboard?range=${id}`;
}
