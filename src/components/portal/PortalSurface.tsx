import Link from "next/link";
import { BookBar } from "@/components/booking/BookBar";
import { fill, type Locale, type Messages } from "@/lib/i18n";
import type { PortalBooking, PortalPack } from "@/lib/portal";

function statusLabel(status: string, copy: Messages["portal"]) {
  if (status === "pending") return copy.pending;
  if (status === "cancelled") return copy.cancelled;
  if (status === "confirmed") return copy.confirmed;
  return copy.closed;
}

function List({
  title,
  rows,
  copy,
}: {
  title: string;
  rows: PortalBooking[];
  copy: Messages["portal"];
}) {
  if (rows.length === 0) return null;
  return (
    <section className="mt-10 text-start">
      <h2 className="font-display text-xl lg:text-2xl">{title}</h2>
      <ul className="mt-4 space-y-2">
        {rows.map((row) => (
          <li
            key={row.id}
            className="rounded-2xl border border-line bg-void-2 p-4"
          >
            <p className="text-[15px] font-medium leading-snug">{row.packageName}</p>
            <p className="mt-1 text-sm leading-5 text-dim">
              {fill(copy.with, { name: row.vendor })}
              <span className="px-1.5 text-dim/50">·</span>
              {row.when}
            </p>
            <p className="mt-1 text-xs uppercase tracking-[0.16em] text-signal">
              {statusLabel(row.status, copy)}
            </p>
            {row.remaining === 1 ? (
              <p className="mt-1 text-sm text-signal">{copy.packLast}</p>
            ) : row.remaining != null && row.remaining > 0 ? (
              <p className="mt-1 text-sm text-dim">
                {fill(copy.sessions, { count: row.remaining })}
              </p>
            ) : null}
            {row.seriesCount && row.seriesCount > 1 && row.seriesIndex ? (
              <p className="mt-1 text-sm text-dim">
                {fill(copy.seriesOf, {
                  index: row.seriesIndex,
                  count: row.seriesCount,
                })}
              </p>
            ) : null}
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
              {row.manageHref ? (
                <Link href={row.manageHref} className="text-sm text-signal">
                  {copy.open}
                </Link>
              ) : null}
              {row.meetingUrl ? (
                <a
                  href={row.meetingUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-sm text-signal"
                >
                  {copy.join}
                </a>
              ) : null}
              <Link href={row.bookHref} className="text-sm text-signal">
                {copy.bookAgain}
              </Link>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function PortalSurface({
  lang,
  copy,
  bookings,
  packs,
  nowMs,
}: {
  lang: Locale;
  copy: Messages["portal"];
  bookings: PortalBooking[];
  packs: PortalPack[];
  nowMs: number;
}) {
  const upcoming: PortalBooking[] = [];
  const pending: PortalBooking[] = [];
  const past: PortalBooking[] = [];

  for (const row of bookings) {
    const start = new Date(row.startsAt).getTime();
    if (row.status === "pending") pending.push(row);
    else if (row.status === "confirmed" && start >= nowMs) upcoming.push(row);
    else past.push(row);
  }
  past.reverse();

  return (
    <main className="relative min-h-dvh bg-void px-4 pb-16 held-below-nav">
      <BookBar lang={lang} />
      <div className="mx-auto w-full max-w-lg text-start">
        <h1 className="font-display text-3xl sm:text-4xl">{copy.yours}</h1>
        {packs.length > 0 ? (
          <section className="mt-10 text-start">
            <h2 className="font-display text-xl lg:text-2xl">{copy.packs}</h2>
            <ul className="mt-4 space-y-2">
              {packs.map((pack) => (
                <li
                  key={pack.id}
                  className="rounded-2xl border border-line bg-void-2 p-4"
                >
                  <p className="text-[15px] font-medium leading-snug">
                    {pack.packageName}
                  </p>
                  <p className="mt-1 text-sm leading-5 text-dim">
                    {fill(copy.with, { name: pack.vendor })}
                    <span className="px-1.5 text-dim/50">·</span>
                    {fill(copy.packUsed, { used: pack.used, total: pack.total })}
                  </p>
                  {pack.last ? (
                    <p className="mt-1 text-sm text-signal">{copy.packLast}</p>
                  ) : pack.remaining > 0 ? (
                    <p className="mt-1 text-sm text-dim">
                      {fill(copy.sessions, { count: pack.remaining })}
                    </p>
                  ) : (
                    <p className="mt-1 text-sm text-dim">{copy.packNone}</p>
                  )}
                  <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
                    {pack.remaining > 0 ? (
                      <Link href={pack.bookHref} className="text-sm text-signal">
                        {copy.bookAgain}
                      </Link>
                    ) : null}
                    {pack.manageHref ? (
                      <Link href={pack.manageHref} className="text-sm text-signal">
                        {copy.open}
                      </Link>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {bookings.length === 0 && packs.length === 0 ? (
          <p className="mt-8 rounded-2xl border border-dashed border-line px-4 py-6 text-sm text-dim">
            {copy.empty}
          </p>
        ) : (
          <>
            <List title={copy.upcoming} rows={upcoming} copy={copy} />
            <List title={copy.pending} rows={pending} copy={copy} />
            <List title={copy.past} rows={past} copy={copy} />
          </>
        )}
        <form action="/api/portal/logout" method="post" className="mt-10">
          <button type="submit" className="text-sm text-dim hover:text-paper">
            {copy.signOut}
          </button>
        </form>
      </div>
    </main>
  );
}
