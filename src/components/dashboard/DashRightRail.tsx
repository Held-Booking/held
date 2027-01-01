"use client";

import {
  ArrowSquareOut,
  CalendarBlank,
  CreditCard,
  Question,
} from "@phosphor-icons/react";
import Link from "next/link";
import { MailMark, WhatsAppMark } from "@/components/brand/ToolMarks";
import { CopyLink } from "@/components/dashboard/CopyLink";
import type { DashRailModel } from "@/lib/dashboard-rail";
import { cn } from "@/lib/utils";

export function DashRightRail({
  rail,
  className,
}: {
  rail: DashRailModel;
  className?: string;
}) {
  return (
    <aside className={cn("flex w-full min-w-0 flex-col gap-3", className)}>
      <section className="dash-card min-w-0 p-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-dim">
          {rail.yourPage}
        </p>
        <p className="mt-2 break-all text-[13px] leading-5 text-paper">{rail.pagePath}</p>
        <div className="mt-3 flex min-w-0 flex-col gap-2">
          <CopyLink
            value={rail.pageUrl}
            label={rail.copyLabel}
            copied={rail.copiedLabel}
            className="min-h-10 w-full rounded-xl px-3 text-sm sm:w-full"
          />
          <a
            href={rail.viewHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-line px-4 text-sm hover:bg-void"
          >
            <span className="truncate">{rail.viewLabel}</span>
            <ArrowSquareOut size={15} weight="regular" className="shrink-0" />
          </a>
          <div className="grid grid-cols-2 gap-2">
            <ShareMark href={rail.shareHref} label={rail.shareLabel} external>
              <WhatsAppMark size={22} />
            </ShareMark>
            <ShareMark href={rail.emailHref} label={rail.emailLabel} external>
              <MailMark size={22} />
            </ShareMark>
          </div>
        </div>
      </section>

      {rail.next ? (
        <section className="dash-card min-w-0 p-4">
          <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-dim">
            <CalendarBlank size={14} weight="regular" className="shrink-0" />
            {rail.nextLabel}
          </p>
          <p className="mt-2 break-words text-sm font-medium">{rail.next.name}</p>
          <p className="mt-1 break-words text-sm text-dim">{rail.next.detail}</p>
          <Link
            href="/dashboard/bookings"
            prefetch={true}
            className="mt-3 inline-flex text-sm text-signal"
          >
            {rail.open}
          </Link>
        </section>
      ) : null}

      {rail.planBody ? (
        <section
          className={cn(
            "dash-card min-w-0 p-4",
            rail.planUrgent && "dash-trial-alert",
          )}
        >
          <div className="flex min-w-0 items-center justify-between gap-2">
            <p className="flex min-w-0 items-center gap-2 text-sm font-medium">
              <CreditCard
                size={16}
                weight="regular"
                className={cn(
                  "shrink-0",
                  rail.planUrgent ? "text-[var(--danger)]" : "text-signal",
                )}
              />
              <span className={cn("min-w-0 truncate", rail.planUrgent && "dash-trial-title")}>
                {rail.planTitle}
              </span>
            </p>
            <span
              className={cn(
                "shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.08em]",
                rail.planName === "Pro"
                  ? "bg-signal/15 text-signal"
                  : "bg-mist text-dim",
              )}
            >
              {rail.planName}
            </span>
          </div>
          <p
            className={cn(
              "mt-2 text-sm leading-relaxed break-words",
              rail.planUrgent ? "dash-trial-copy" : "text-dim",
            )}
          >
            {rail.planBody}
          </p>
          <Link
            href={rail.upgradeHref}
            prefetch={true}
            className={cn(
              "mt-3 inline-flex min-h-10 w-full items-center justify-center rounded-xl px-3 text-sm sm:w-auto",
              rail.planUrgent
                ? "bg-[var(--danger)] font-medium text-white"
                : "border border-line hover:bg-void",
            )}
          >
            {rail.planCtaLabel}
          </Link>
        </section>
      ) : null}

      <Link
        href={rail.helpHref}
        prefetch={true}
        className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-3 text-sm text-dim hover:bg-void-2 hover:text-paper"
      >
        <Question size={16} weight="regular" />
        {rail.helpLabel}
      </Link>
    </aside>
  );
}

function ShareMark({
  href,
  label,
  children,
  external,
}: {
  href: string;
  label: string;
  children: React.ReactNode;
  external?: boolean;
}) {
  return (
    <a
      href={href}
      aria-label={label}
      title={label}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className="inline-flex min-h-10 min-w-0 items-center justify-center overflow-hidden rounded-xl border border-line bg-void p-2 hover:bg-void-2"
    >
      <span className="inline-flex size-6 shrink-0 items-center justify-center">{children}</span>
    </a>
  );
}
