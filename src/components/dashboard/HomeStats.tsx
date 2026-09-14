"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { ExportCsv } from "@/components/dashboard/ExportCsv";
import {
  rangeHref,
  statusLabel,
  takenInCents,
  type DashBooking,
  type DashPackage,
  type DashPoint,
  type DashRangeId,
  type DashSummary,
} from "@/lib/dashboard-stats";
import { cn, formatMoney } from "@/lib/utils";
import { formatWhen } from "@/lib/when";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const FILTERS: Array<{ id: DashRangeId; label: string }> = [
  { id: "this_month", label: "This month" },
  { id: "last_month", label: "Last month" },
  { id: "this_year", label: "This year" },
  { id: "last_6", label: "6 months" },
  { id: "last_12", label: "12 months" },
];

export function HomeStats({
  rangeId,
  fromId,
  toId,
  label,
  timezone,
  currency,
  todayCount,
  summary,
  csv,
  csvName,
}: {
  rangeId: DashRangeId;
  fromId: string;
  toId: string;
  label: string;
  timezone: string;
  currency: string;
  todayCount: number;
  summary: DashSummary;
  csv: string;
  csvName: string;
}) {
  const router = useRouter();
  const rate =
    summary.noShowRate == null
      ? "—"
      : `${Math.round(summary.noShowRate * 100)}%`;

  return (
    <section className="mt-8">
      <div className="flex flex-col gap-4 pb-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-dim">
            Overview
          </p>
          <h2 className="mt-1 text-lg font-medium tracking-tight lg:font-display lg:text-2xl">
            {label}
          </h2>
          {todayCount > 0 ? (
            <p className="mt-1 text-sm text-dim">{todayCount} confirmed today</p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="hidden rounded-xl border border-line bg-void p-0.5 sm:inline-flex">
            {FILTERS.map((item) => {
              const on = rangeId === item.id;
              return (
                <Link
                  key={item.id}
                  href={rangeHref(item.id)}
                  aria-current={on ? "page" : undefined}
                  className={cn(
                    "inline-flex min-h-9 items-center rounded-[10px] px-3 text-sm",
                    on ? "bg-void-2 font-medium text-paper shadow-sm" : "text-dim hover:text-paper",
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>
          <ExportCsv csv={csv} filename={csvName} />
        </div>
      </div>

      <div className="mt-4 sm:hidden">
        <label className="sr-only" htmlFor="board-range">
          Range
        </label>
        <select
          id="board-range"
          value={rangeId}
          onChange={(event) => router.push(rangeHref(event.target.value as DashRangeId))}
          className="min-h-11 w-full rounded-xl border border-line bg-void px-3 text-sm text-paper"
        >
          {FILTERS.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
          {rangeId === "custom" ? (
            <option value="custom">Custom</option>
          ) : null}
        </select>
      </div>

      <form
        action="/dashboard"
        method="get"
        className="mt-3 flex w-full flex-col items-stretch gap-2 sm:flex-row sm:flex-wrap sm:items-end"
      >
        <input type="hidden" name="range" value="custom" />
        <label className="text-start text-xs text-dim">
          From
          <input
            type="date"
            name="from"
            defaultValue={fromId}
            className="mt-1 block min-h-11 w-full rounded-xl border border-line bg-void px-3 text-sm text-paper sm:w-auto"
          />
        </label>
        <label className="text-start text-xs text-dim">
          To
          <input
            type="date"
            name="to"
            defaultValue={toId}
            className="mt-1 block min-h-11 w-full rounded-xl border border-line bg-void px-3 text-sm text-paper sm:w-auto"
          />
        </label>
        <button
          type="submit"
          className={cn(
            "min-h-11 rounded-xl px-4 text-sm",
            rangeId === "custom"
              ? "bg-paper text-void"
              : "border border-line text-dim",
          )}
        >
          Apply
        </button>
      </form>

      <p className="mt-4 text-xs text-dim">
        Taken in is deposits plus rest paid, by visit date. Pending stays off the count.
      </p>
      {summary.recoveredDepositCents > 0 ? (
        <p className="mt-2 text-sm text-dim">
          No-shows · deposits kept{" "}
          <span className="tabular-nums text-paper">
            {formatMoney(summary.recoveredDepositCents / 100, currency)}
          </span>
        </p>
      ) : null}

      <ul className="mt-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Card
          label="Taken in"
          value={formatMoney(summary.takenInCents / 100, currency)}
        />
        <Card
          label="Booked"
          value={String(summary.booked)}
          hint={`${summary.completed} complete`}
        />
        <Card
          label="Did not show"
          value={rate}
          hint={
            summary.noShow > 0
              ? `${summary.noShow} of ${summary.completed + summary.noShow} closed`
              : "None in this range"
          }
        />
        <Card label="Most booked" value={summary.topPackage ?? "—"} />
      </ul>

      <TrendChart points={summary.trend} currency={currency} />
      <PackageBars rows={summary.packages} />
      <Recent rows={summary.recent} timezone={timezone} currency={currency} />
    </section>
  );
}

function StatusBadge({ status }: { status: string }) {
  const label = statusLabel(status);
  const tone =
    status === "completed"
      ? "bg-signal/12 text-signal"
      : status === "no_show"
        ? "bg-paper/8 text-dim"
        : status === "pending"
          ? "border border-line text-dim"
          : "bg-mist text-paper";
  return (
    <span className={cn("inline-flex rounded-md px-2 py-0.5 text-[11px] font-medium", tone)}>
      {label}
    </span>
  );
}

function Card({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <li className="min-w-0 rounded-2xl bg-mist/70 p-3 sm:p-4 md:text-start">
      <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-dim">{label}</p>
      <p className="mt-2 break-words text-[1.05rem] font-medium leading-snug tabular-nums tracking-tight sm:text-[1.65rem] sm:leading-tight">
        {value}
      </p>
      {hint ? <p className="mt-1 break-words text-xs text-dim">{hint}</p> : null}
    </li>
  );
}

function axisMoney(cents: number, currency: string) {
  const amount = cents / 100;
  if (Math.abs(amount) >= 1000) {
    return `${formatMoney(amount / 1000, currency).replace(/\.00$/, "")}k`;
  }
  return formatMoney(amount, currency);
}

const axisTick = { fill: "var(--dim)", fontSize: 11 } as const;
const axisStroke = { stroke: "var(--line)" } as const;

function ChartTip({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-lg border border-line bg-void-2 px-3 py-2 text-xs text-paper">
      {children}
    </div>
  );
}

function TrendChart({
  points,
  currency,
}: {
  points: DashPoint[];
  currency: string;
}) {
  const total = points.reduce((sum, point) => sum + point.cents, 0);
  const empty = points.every((point) => point.cents === 0);

  return (
    <div className="mt-6 overflow-hidden rounded-2xl bg-mist/50 p-4 text-start sm:p-5">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[10px] uppercase tracking-[0.16em] text-dim">Taken in</p>
        <p className="text-xs tabular-nums text-dim">{formatMoney(total / 100, currency)}</p>
      </div>
      {empty ? (
        <p className="mt-6 text-center text-sm text-dim md:text-start">
          No paid visits in this range.
        </p>
      ) : (
        <div className="mt-4 h-64 w-full min-w-0" role="img" aria-label="Taken in over the range">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={points} margin={{ top: 8, right: 8, left: 4, bottom: 0 }}>
              <CartesianGrid stroke="var(--line)" vertical={false} />
              <XAxis
                dataKey="label"
                tick={axisTick}
                axisLine={axisStroke}
                tickLine={false}
                interval="preserveStartEnd"
                minTickGap={28}
              />
              <YAxis
                tick={axisTick}
                axisLine={false}
                tickLine={false}
                width={56}
                tickFormatter={(value: number) => axisMoney(value, currency)}
              />
              <Tooltip
                cursor={{ stroke: "var(--paper)", strokeOpacity: 0.2 }}
                content={({ active, payload }) => {
                  const row = payload?.[0]?.payload as DashPoint | undefined;
                  if (!active || !row) return null;
                  return (
                    <ChartTip>
                      <p className="font-medium">{row.label}</p>
                      <p className="mt-0.5 tabular-nums text-dim">
                        {formatMoney(row.cents / 100, currency)} · {row.count} booked
                      </p>
                    </ChartTip>
                  );
                }}
              />
              <Area
                type="monotone"
                dataKey="cents"
                stroke="var(--signal)"
                strokeWidth={2}
                fill="var(--signal)"
                fillOpacity={0.12}
                dot={false}
                activeDot={{ r: 4, fill: "var(--void-2)", stroke: "var(--signal)", strokeWidth: 2 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

function PackageBars({ rows }: { rows: DashPackage[] }) {
  return (
    <div className="mt-4 overflow-hidden rounded-2xl bg-mist/50 p-4 text-start sm:p-5">
      <p className="text-[10px] uppercase tracking-[0.16em] text-dim">By package</p>
      {rows.length === 0 ? (
        <p className="mt-4 text-center text-sm text-dim md:text-start">
          No packages booked in this range.
        </p>
      ) : (
        <div
          className="mt-4 w-full min-w-0"
          style={{ height: Math.max(220, rows.length * 44) }}
          role="img"
          aria-label="Bookings by package"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={rows}
              layout="vertical"
              margin={{ top: 4, right: 12, left: 4, bottom: 0 }}
            >
              <CartesianGrid stroke="var(--line)" horizontal={false} />
              <XAxis
                type="number"
                allowDecimals={false}
                tick={axisTick}
                axisLine={axisStroke}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="name"
                width={104}
                tick={axisTick}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: "var(--mist)" }}
                content={({ active, payload }) => {
                  const row = payload?.[0]?.payload as DashPackage | undefined;
                  if (!active || !row) return null;
                  return (
                    <ChartTip>
                      <p className="font-medium">{row.name}</p>
                      <p className="mt-0.5 tabular-nums text-dim">{row.count} booked</p>
                    </ChartTip>
                  );
                }}
              />
              <Bar dataKey="count" fill="var(--signal)" radius={[0, 4, 4, 0]} maxBarSize={22} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

function Recent({
  rows,
  timezone,
  currency,
}: {
  rows: DashBooking[];
  timezone: string;
  currency: string;
}) {
  return (
    <div className="mt-4 overflow-hidden rounded-2xl bg-mist/50 p-4 text-start sm:p-5">
      <div className="flex flex-col items-center gap-1 md:flex-row md:items-baseline md:justify-between">
        <h3 className="text-sm font-medium">Recent activity</h3>
        <Link href="/dashboard/bookings" className="text-sm text-signal">
          All bookings
        </Link>
      </div>
      {rows.length === 0 ? (
        <p className="mt-4 text-center text-sm text-dim md:text-start">No visits in this range.</p>
      ) : (
        <>
          <div className="mt-4 hidden overflow-x-auto md:block">
            <table className="w-full min-w-[36rem] text-start text-sm">
              <thead>
                <tr className="border-b border-line text-[10px] uppercase tracking-[0.14em] text-dim">
                  <th className="py-2 pr-3 font-medium">Client</th>
                  <th className="py-2 pr-3 font-medium">Package</th>
                  <th className="py-2 pr-3 font-medium">When</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 text-end font-medium">Taken in</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-b border-line last:border-0">
                    <td className="py-3 pr-3 font-medium">{row.name}</td>
                    <td className="py-3 pr-3 text-dim">{row.packageName}</td>
                    <td className="py-3 pr-3 text-dim">{formatWhen(row.startsAt, timezone)}</td>
                    <td className="py-3 pr-3">
                      <StatusBadge status={row.status} />
                    </td>
                    <td className="py-3 text-end tabular-nums">
                      {formatMoney(takenInCents(row) / 100, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="mt-4 space-y-2 md:hidden">
            {rows.map((row) => (
              <li
                key={row.id}
                className="rounded-2xl border border-line bg-void p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="min-w-0 break-words text-[15px] font-medium leading-snug">
                    {row.name}
                  </p>
                  <p className="shrink-0">
                    <StatusBadge status={row.status} />
                  </p>
                </div>
                <p className="mt-1 break-words text-sm leading-5 text-dim">
                  {row.packageName}
                  <span className="px-1.5 text-dim/50">·</span>
                  {formatWhen(row.startsAt, timezone)}
                </p>
                <p className="mt-2 text-sm font-semibold tabular-nums">
                  {formatMoney(takenInCents(row) / 100, currency)}
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
