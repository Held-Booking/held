import Link from "next/link";
import { formatWhen } from "@/lib/when";

export type HomeAgendaItem = {
  id: string;
  name: string;
  packageName: string;
  startsAt: string;
};

export function HomeAgenda({
  timezone,
  today,
  next,
  todayCount,
}: {
  timezone: string;
  today: HomeAgendaItem[];
  next: HomeAgendaItem | null;
  todayCount: number;
}) {
  const hasToday = today.length > 0;

  return (
    <section className="mt-8 overflow-hidden rounded-2xl border border-line bg-void-2">
      <div className="flex items-baseline justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-dim">
            Today
          </p>
          <p className="mt-1 text-sm text-dim">
            {todayCount > 0
              ? `${todayCount} confirmed`
              : "No confirmed bookings"}
          </p>
        </div>
        <Link
          href="/dashboard/bookings"
          className="text-sm text-signal hover:underline"
        >
          All bookings
        </Link>
      </div>

      {hasToday ? (
        <ul className="divide-y divide-line">
          {today.map((item) => (
            <li
              key={item.id}
              className="flex flex-col gap-1 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5"
            >
              <div className="min-w-0">
                <p className="truncate text-[15px] font-medium text-paper">
                  {item.name}
                </p>
                <p className="mt-0.5 truncate text-sm text-dim">
                  {item.packageName}
                </p>
              </div>
              <p className="shrink-0 text-sm tabular-nums text-dim">
                {formatWhen(item.startsAt, timezone)}
              </p>
            </li>
          ))}
        </ul>
      ) : next ? (
        <div className="px-4 py-4 sm:px-5">
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-dim">
            Next up
          </p>
          <div className="mt-2 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="truncate text-[15px] font-medium text-paper">
                {next.name}
              </p>
              <p className="mt-0.5 truncate text-sm text-dim">
                {next.packageName}
              </p>
            </div>
            <p className="shrink-0 text-sm tabular-nums text-dim">
              {formatWhen(next.startsAt, timezone)}
            </p>
          </div>
        </div>
      ) : (
        <div className="px-4 py-5 sm:px-5">
          <p className="text-sm text-dim">
            Nothing scheduled yet. Share your page when you are ready for the
            next booking.
          </p>
        </div>
      )}
    </section>
  );
}
