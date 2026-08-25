"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useTransform,
} from "motion/react";
import {
  CalendarGlyph,
  ClockGlyph,
  EnvelopeGlyph,
} from "@/components/brand/ProductIcons";
import { PaystackMark } from "@/components/brand/ToolMarks";
import { GoogleSignup } from "@/components/marketing/GoogleSignup";
import { DateLock } from "@/components/marketing/DateLock";
import { DEMO_SLUG } from "@/lib/constants";
import type { Messages } from "@/lib/i18n";
import { cn, formatMoney } from "@/lib/utils";

type TabId = "date" | "pay" | "hours";

export function HeroStage({
  copy,
  days,
}: {
  copy: Messages["home"];
  days?: string[];
}) {
  const pinRef = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const clicked = useRef<number | null>(null);
  const clickAt = useRef(0);
  const [tab, setTab] = useState(0);
  const tabs: Array<{
    id: TabId;
    label: string;
    title: string;
    body: string;
  }> = [
    {
      id: "date",
      label: copy.tabDate,
      title: copy.stageTitle,
      body: copy.sub,
    },
    {
      id: "pay",
      label: copy.tabPay,
      title: copy.tabPay,
      body: copy.step3d,
    },
    {
      id: "hours",
      label: copy.tabHours,
      title: copy.tabHours,
      body: copy.hoursHint,
    },
  ];
  const active = tabs[tab] ?? tabs[0];

  const { scrollYProgress } = useScroll({
    target: pinRef,
    offset: ["start start", "end end"],
  });
  const scale = useTransform(
    scrollYProgress,
    [0, 0.28],
    reduce ? [1, 1] : [0.96, 1],
  );

  useMotionValueEvent(scrollYProgress, "change", (value) => {
    if (reduce) return;
    const next =
      value < 0.28
        ? 0
        : Math.min(2, Math.floor(((value - 0.28) / 0.72) * 3));
    if (clicked.current !== null) {
      if (Math.abs(value - clickAt.current) < 0.05) return;
      clicked.current = null;
    }
    setTab((prev) => (prev === next ? prev : next));
  });

  function selectTab(index: number) {
    setTab(index);
    clicked.current = index;
    clickAt.current = scrollYProgress.get();
  }

  return (
    <section ref={pinRef} className="relative z-10 lg:h-[200vh]">
      <div className="px-3 pt-[var(--held-nav-space)] sm:px-4 lg:sticky lg:top-[var(--held-nav-space)] lg:flex lg:h-[calc(100dvh-var(--held-nav-space))] lg:flex-col lg:px-6 lg:pt-0 lg:pb-3">
        <div className="held-shell mx-auto flex w-full max-w-6xl flex-col overflow-hidden rounded-[1.5rem] sm:rounded-[1.75rem] lg:max-h-full lg:rounded-[1.75rem]">
          <div className="shrink-0 px-4 pb-3 pt-6 text-center sm:px-8 sm:pt-7 lg:px-10 lg:pb-2 lg:pt-5">
            <p className="text-[11px] font-medium tracking-tight text-signal">
              {copy.eyebrow}
            </p>
            <h1 className="mx-auto mt-2 max-w-[16ch] text-[clamp(2rem,6.8vw,3.15rem)] font-medium leading-[1.06] tracking-[-0.045em] text-paper lg:text-[clamp(1.75rem,2.5vw,2.35rem)]">
              {copy.hold}{" "}
              <span className="text-signal">{copy.theDate}</span>
            </h1>
            <p className="mx-auto mt-2 max-w-md text-[15px] leading-snug text-dim sm:text-base lg:mt-2 lg:text-sm">
              {copy.sub}
            </p>
            <div className="mx-auto mt-4 flex w-full max-w-sm flex-col gap-2.5 sm:mt-5 sm:max-w-xl sm:flex-row sm:items-center sm:justify-center sm:gap-3 lg:mt-3.5">
              <GoogleSignup
                label={copy.google}
                after="/onboarding"
                className="h-11 min-h-11 w-full whitespace-nowrap sm:h-12 sm:min-h-12 sm:w-auto sm:min-w-[13.5rem] lg:h-11 lg:min-h-11"
              />
              <Link
                href="/signup"
                className="inline-flex h-11 w-full shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[16px] border border-line bg-void-2 px-4 text-sm font-medium text-paper hover:border-paper/25 sm:h-12 sm:w-auto sm:min-w-[13.5rem] sm:rounded-[18px] sm:px-5 lg:h-11"
              >
                <EnvelopeGlyph size={17} />
                {copy.email}
              </Link>
            </div>
            <p className="mt-2 text-xs text-dim">{copy.noCard}</p>
          </div>

          <div className="min-h-0 flex-1 px-3 pb-3 sm:px-5 lg:px-5 lg:pb-3">
            <motion.div style={{ scale }} className="origin-top">
              <div
                className={cn(
                  "product-stage overflow-hidden rounded-[1.25rem] p-3 sm:rounded-[1.5rem] sm:p-4 lg:p-3.5",
                  tab === 0 && "product-stage-date",
                  tab === 1 && "product-stage-pay",
                  tab === 2 && "product-stage-hours",
                )}
              >
                <div className="overflow-hidden rounded-[1.1rem] bg-void-2 shadow-[0_24px_50px_-28px_rgba(7,26,49,0.35)] sm:rounded-[1.25rem]">
                  <div
                    className="flex justify-end gap-1.5 px-3 pt-3 sm:px-4 sm:pt-3.5"
                    role="tablist"
                    aria-label={copy.stageKicker}
                  >
                    {tabs.map((item, index) => {
                      const on = tab === index;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          role="tab"
                          aria-selected={on}
                          aria-label={item.label}
                          onClick={() => selectTab(index)}
                          className={cn(
                            "flex h-8 w-8 items-center justify-center rounded-[10px] border transition-colors sm:h-9 sm:w-9 sm:rounded-[12px]",
                            on
                              ? "border-transparent bg-paper text-void"
                              : "border-line bg-void text-dim hover:border-paper/20 hover:text-paper",
                          )}
                        >
                          <TabIcon id={item.id} />
                        </button>
                      );
                    })}
                  </div>
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={active.id}
                      initial={reduce ? false : { opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reduce ? undefined : { opacity: 0, y: -8 }}
                      transition={{ duration: 0.28 }}
                      className="grid items-center gap-4 px-3 pb-3.5 pt-2 sm:px-5 sm:pb-4 lg:grid-cols-[0.78fr_1.22fr] lg:gap-6 lg:pb-3.5"
                    >
                      <div className="min-w-0 text-start">
                        <p className="flex items-center gap-2 text-sm font-semibold text-paper">
                          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-signal/10 text-signal">
                            <TabIcon id={active.id} />
                          </span>
                          {active.label}
                        </p>
                        <h2 className="font-display mt-2 text-[clamp(1.15rem,2.1vw,1.65rem)] leading-tight text-paper">
                          {active.title}
                        </h2>
                        <p className="mt-2 max-w-md text-sm leading-snug text-dim lg:line-clamp-2">
                          {active.body}
                        </p>
                        <Link
                          href={`/book/${DEMO_SLUG}`}
                          className="mt-3 inline-flex items-center gap-1 border-b border-line pb-0.5 text-sm font-medium text-paper hover:border-signal hover:text-signal"
                        >
                          {copy.seeBooking}
                          <span aria-hidden>→</span>
                        </Link>
                      </div>
                      <div className="min-w-0">
                      {active.id === "date" ? (
                        <DateLock
                          days={days}
                          compact
                          openLabel={copy.open}
                          packageLabel={copy.pkg}
                          dueLabel={copy.dueNow}
                          hint={copy.tapDate}
                        />
                      ) : null}
                      {active.id === "pay" ? (
                        <DepositPreview
                          dueLabel={copy.dueNow}
                          packageLabel={copy.pkg}
                          body={copy.step3d}
                        />
                      ) : null}
                      {active.id === "hours" ? (
                        <HoursPreview hint={copy.hoursHint} />
                      ) : null}
                      </div>
                    </motion.div>
                  </AnimatePresence>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  );
}

function TabIcon({ id }: { id: TabId }) {
  if (id === "pay") return <PaystackMark size={16} />;
  if (id === "hours") return <ClockGlyph size={16} />;
  return <CalendarGlyph size={16} />;
}

function DepositPreview({
  dueLabel,
  packageLabel,
  body,
}: {
  dueLabel: string;
  packageLabel: string;
  body: string;
}) {
  return (
    <div className="held-card rounded-[1.25rem] p-5 sm:p-6">
      <p className="text-xs text-dim">{packageLabel}</p>
      <p className="mt-1 text-lg font-semibold">Session</p>
      <div className="mt-5 flex items-center justify-between rounded-2xl bg-paper px-4 py-3 text-void">
        <span className="text-[10px] font-medium uppercase tracking-[0.16em]">
          {dueLabel}
        </span>
        <span className="font-display text-3xl">{formatMoney(4500, "NGN")}</span>
      </div>
      <p className="mt-4 text-sm leading-relaxed text-dim">{body}</p>
    </div>
  );
}

function HoursPreview({ hint }: { hint: string }) {
  const days = ["M", "T", "W", "T", "F", "S", "S"];
  const open = [false, false, false, false, false, true, true];
  return (
    <div className="held-card rounded-[1.25rem] p-5 sm:p-6">
      <div className="grid grid-cols-7 gap-2">
        {days.map((day, i) => (
          <div
            key={`${day}-${i}`}
            className={cn(
              "flex min-h-12 flex-col items-center justify-center rounded-xl border text-sm font-medium",
              open[i]
                ? "border-paper bg-paper text-void"
                : "border-line bg-void text-dim",
            )}
          >
            {day}
          </div>
        ))}
      </div>
      <p className="mt-4 text-center text-sm text-dim">{hint}</p>
    </div>
  );
}
