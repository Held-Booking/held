"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useState } from "react";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "motion/react";
import { PaystackMark, WhatsAppMark } from "@/components/brand/ToolMarks";
import {
  ChatMark,
  DateMark,
  HoursMark,
  PayMark,
} from "@/components/brand/TradeMarks";
import { DEMO_NAME, DEMO_SLUG, DEMO_TIMEZONE } from "@/lib/constants";
import type { Messages } from "@/lib/i18n";
import { depositAmount } from "@/lib/money";
import { weekdayOfDate } from "@/lib/timezone";
import { cn, formatMoney } from "@/lib/utils";

export type HeroTabId = "date" | "pay" | "hours" | "chat";

const PLAY_MS: Record<HeroTabId, number> = {
  date: 8200,
  pay: 7600,
  hours: 8000,
  chat: 7800,
};
const TIMES = ["09:00", "11:00", "15:00"] as const;
const PRICE = 15000;
const CURRENCY = "NGN";
const EASE = [0.22, 1, 0.36, 1] as const;
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;
const DOW = ["M", "T", "W", "T", "F", "S", "S"] as const;
const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

export function HeroDemo({
  copy,
  days,
}: {
  copy: Messages["home"];
  days: string[];
}) {
  const reduceMotion = useReducedMotion();
  const [live, setLive] = useState(false);
  const uid = useId();
  const [tab, setTab] = useState(0);
  const [paused, setPaused] = useState(false);
  const [pinned, setPinned] = useState(false);
  const reduce = live && reduceMotion === true;
  const tabs: Array<{
    id: HeroTabId;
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
      title: copy.step3,
      body: copy.step3d,
    },
    {
      id: "hours",
      label: copy.tabHours,
      title: copy.featHoursQ,
      body: copy.hoursHint,
    },
    {
      id: "chat",
      label: copy.tabChat,
      title: copy.featWaQ,
      body: copy.featWaA,
    },
  ];
  const active = tabs[tab] ?? tabs[0];
  const panelId = `${uid}-${active.id}`;

  useEffect(() => {
    setLive(true);
  }, []);

  useEffect(() => {
    if (reduce || paused || pinned) return;
    const id = window.setTimeout(() => {
      setTab((index) => (index + 1) % tabs.length);
    }, PLAY_MS[active.id]);
    return () => window.clearTimeout(id);
  }, [active.id, paused, pinned, reduce, tab, tabs.length]);

  function select(index: number, focus = false) {
    setPinned(true);
    setTab(index);
    if (!focus) return;
    const id = tabs[index]?.id;
    if (!id) return;
    window.requestAnimationFrame(() => {
      document.getElementById(`${uid}-tab-${id}`)?.focus();
    });
  }

  return (
    <div
      className="relative"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => {
        setPaused(false);
        setPinned(false);
      }}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setPaused(false);
          setPinned(false);
        }
      }}
    >
      <div
        className={cn(
          "overflow-hidden rounded-[1.5rem] shadow-[0_1px_2px_rgba(7,26,49,0.04),0_24px_48px_-28px_rgba(7,26,49,0.28)] sm:rounded-[1.75rem]",
          active.id === "date" && "product-stage-date",
          active.id === "pay" && "product-stage-pay",
          active.id === "hours" && "product-stage-hours",
          active.id === "chat" && "product-stage-chat",
        )}
      >
        <LayoutGroup id={`${uid}-tabs`}>
        <div
          className="relative z-20 flex justify-center gap-3 px-4 pt-5 sm:gap-3.5 sm:pt-6"
          role="tablist"
          aria-label={copy.stageKicker}
          onKeyDown={(event) => {
            const rtl = document.documentElement.dir === "rtl";
            if (event.key === "ArrowRight") {
              event.preventDefault();
              select((tab + (rtl ? -1 : 1) + tabs.length) % tabs.length, true);
            } else if (event.key === "ArrowLeft") {
              event.preventDefault();
              select((tab + (rtl ? 1 : -1) + tabs.length) % tabs.length, true);
            } else if (event.key === "Home") {
              event.preventDefault();
              select(0, true);
            } else if (event.key === "End") {
              event.preventDefault();
              select(tabs.length - 1, true);
            }
          }}
        >
          <span
            aria-hidden
            className="pointer-events-none absolute inset-x-0 bottom-0 z-0 h-[1.8rem] bg-void-2 sm:h-[1.95rem]"
          />
          {tabs.map((item, index) => {
            const on = tab === index;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                id={`${uid}-tab-${item.id}`}
                aria-selected={on}
                aria-controls={`${uid}-${item.id}`}
                tabIndex={on ? 0 : -1}
                aria-label={item.label}
                onClick={() => select(index)}
                className={cn(
                  "hero-tab relative z-10 flex size-[3.55rem] items-center justify-center rounded-[1rem] transition-[color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] sm:size-[3.85rem] sm:rounded-[1.1rem]",
                  on ? "hero-tab-on text-[#f4f6fb]" : "hero-tab-idle text-dim hover:text-paper",
                )}
              >
                {on ? (
                  reduce ? (
                    <span className="pointer-events-none absolute inset-0 rounded-[1rem] bg-ink sm:rounded-[1.1rem]" />
                  ) : (
                    <motion.span
                      layoutId={`${uid}-tab-ink`}
                      className="pointer-events-none absolute inset-0 rounded-[1rem] bg-ink sm:rounded-[1.1rem]"
                      transition={{ type: "spring", stiffness: 420, damping: 36 }}
                    />
                  )
                ) : null}
                <span className="relative z-10 flex items-center justify-center">
                  <TabIcon id={item.id} size={24} />
                </span>
              </button>
            );
          })}
        </div>
        </LayoutGroup>

        <div
          id={panelId}
          role="tabpanel"
          aria-labelledby={`${uid}-tab-${active.id}`}
          className="relative z-10 -mt-[1.8rem] overflow-hidden rounded-t-[1.35rem] bg-void-2 pt-[2.35rem] sm:-mt-[1.95rem] sm:rounded-t-[1.5rem] sm:pt-[2.5rem]"
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={active.id}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduce ? 0 : 0.55, ease: EASE }}
              className="grid items-stretch lg:grid-cols-[0.9fr_1.1fr]"
            >
              <div className="flex min-w-0 flex-col justify-center px-5 py-6 text-start sm:px-8 sm:py-8 lg:py-10">
                <p className="flex items-center gap-2.5 text-sm font-medium text-paper">
                  <span className="inline-flex size-9 items-center justify-center rounded-[0.8rem] bg-ink text-[#f4f6fb] shadow-[0_1px_2px_rgba(7,26,49,0.12)]">
                    <TabIcon id={active.id} size={18} />
                  </span>
                  {active.label}
                </p>
                <h2 className="font-display mt-3 max-w-[16ch] text-[clamp(1.4rem,2.5vw,1.95rem)] leading-[1.12] tracking-tight text-paper">
                  {active.title}
                </h2>
                <p className="mt-3 max-w-md text-sm leading-relaxed text-dim sm:text-[15px]">
                  {active.body}
                </p>
                <Link
                  href={`/book/${DEMO_SLUG}`}
                  className="mt-5 inline-flex w-fit items-center gap-1.5 text-sm font-medium text-signal hover:text-paper"
                >
                  {copy.seeDemo}
                  <span aria-hidden className="rtl:rotate-180">
                    →
                  </span>
                </Link>
              </div>
              <div className="min-w-0 px-4 pb-5 sm:px-6 sm:pb-6 lg:py-6 lg:pe-6 lg:ps-0">
                <div className="flex h-full min-h-[18rem] items-center justify-center rounded-[1.2rem] bg-mist p-3 sm:min-h-[20rem] sm:p-4">
                  {active.id === "date" ? (
                    <DateScene
                      days={days}
                      bookLabel={copy.sceneBook}
                      reduce={reduce}
                    />
                  ) : null}
                  {active.id === "pay" ? (
                    <PayScene
                      dueLabel={copy.dueNow}
                      packageLabel={copy.pkg}
                      reduce={reduce}
                    />
                  ) : null}
                  {active.id === "hours" ? (
                    <HoursScene closedLabel={copy.hoursClosed} reduce={reduce} />
                  ) : null}
                  {active.id === "chat" ? (
                    <ChatScene
                      paid={copy.chatPaid}
                      reply={copy.chatReply}
                      reduce={reduce}
                    />
                  ) : null}
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

function TabIcon({ id, size = 24 }: { id: HeroTabId; size?: number }) {
  if (id === "pay") return <PayMark size={size} />;
  if (id === "hours") return <HoursMark size={size} />;
  if (id === "chat") return <ChatMark size={size} />;
  return <DateMark size={size} />;
}

function DateScene({
  days,
  bookLabel,
  reduce,
}: {
  days: string[];
  bookLabel: string;
  reduce: boolean;
}) {
  const open = useMemo(() => new Set(days), [days]);
  const seed = days[0] ?? "2026-08-29";
  const next = days[1] ?? seed;
  const year = Number(seed.slice(0, 4));
  const month = Number(seed.slice(5, 7));
  const [picked, setPicked] = useState(reduce ? seed : "");
  const [slot, setSlot] = useState<(typeof TIMES)[number] | "">(reduce ? "15:00" : "");
  const [timesOn, setTimesOn] = useState(reduce);
  const cells = useMemo(() => monthCells(year, month), [year, month]);
  const label = `${MONTHS[month - 1] ?? ""} ${year}`;
  const pickedLabel = picked
    ? `${picked.slice(8, 10)} ${MONTHS[month - 1]?.slice(0, 3) ?? ""}`
    : "";

  useEffect(() => {
    if (reduce) {
      setPicked(seed);
      setTimesOn(true);
      setSlot("15:00");
      return;
    }
    setPicked("");
    setSlot("");
    setTimesOn(false);
    const t1 = window.setTimeout(() => setPicked(seed), 900);
    const t2 = window.setTimeout(() => setTimesOn(true), 2100);
    const t3 = window.setTimeout(() => setSlot("09:00"), 3000);
    const t4 = window.setTimeout(() => {
      setPicked(next);
      setSlot("");
    }, 4200);
    const t5 = window.setTimeout(() => setSlot("15:00"), 5400);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
      window.clearTimeout(t5);
    };
  }, [next, reduce, seed]);

  return (
    <div className="grid w-full max-w-md grid-cols-[1fr_7.25rem] gap-3 sm:grid-cols-[1fr_8.5rem] sm:gap-4">
      <div className="rounded-2xl bg-void-2 p-3 shadow-[0_1px_2px_rgba(7,26,49,0.04)] sm:p-3.5">
        <p className="text-center text-[13px] font-medium text-paper">{label}</p>
        <div className="mt-2.5 grid grid-cols-7 text-center text-[10px] font-medium text-dim">
          {DOW.map((day, index) => (
            <span key={`${day}-${index}`}>{day}</span>
          ))}
        </div>
        <div className="mt-1.5 grid grid-cols-7 gap-0.5">
          {cells.map((cell, index) => {
            if (!cell) return <span key={`e-${index}`} />;
            const id = `${year}-${String(month).padStart(2, "0")}-${String(cell).padStart(2, "0")}`;
            const can = open.has(id);
            const on = picked === id;
            return (
              <button
                key={id}
                type="button"
                disabled={!can}
                onClick={() => can && setPicked(id)}
                className={cn(
                  "flex aspect-square items-center justify-center rounded-full text-[12px] tabular-nums transition-colors duration-500",
                  on && "bg-signal font-medium text-white",
                  can && !on && "text-paper hover:bg-mist",
                  !can && "text-dim/35",
                )}
              >
                {cell}
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex flex-col justify-center gap-2">
        <p className="h-4 text-[11px] font-medium text-dim">{pickedLabel}</p>
        {TIMES.map((time, index) => {
          const on = slot === time;
          return (
            <motion.button
              key={time}
              type="button"
              onClick={() => setSlot(time)}
              initial={reduce ? false : { opacity: 0, y: 8 }}
              animate={
                timesOn
                  ? { opacity: 1, y: 0 }
                  : { opacity: 0, y: 8 }
              }
              transition={{ duration: 0.45, delay: reduce ? 0 : index * 0.12, ease: EASE }}
              className={cn(
                "flex min-h-10 items-center justify-between rounded-xl px-2.5 text-[13px] font-medium transition-colors duration-500",
                on ? "bg-signal text-white" : "bg-void-2 text-paper hover:bg-mist",
              )}
            >
              <span className="tabular-nums">{time}</span>
              {on ? <span className="text-[11px]">{bookLabel}</span> : null}
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}

function monthCells(year: number, month: number) {
  const firstId = `${year}-${String(month).padStart(2, "0")}-01`;
  const start = weekdayOfDate(firstId, DEMO_TIMEZONE);
  const mondayIndex = start === 0 ? 6 : start - 1;
  const count = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cells: Array<number | null> = Array.from({ length: mondayIndex }, () => null);
  for (let day = 1; day <= count; day += 1) cells.push(day);
  return cells;
}

function PayScene({
  dueLabel,
  packageLabel,
  reduce,
}: {
  dueLabel: string;
  packageLabel: string;
  reduce: boolean;
}) {
  const due = depositAmount(PRICE, 30);
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.55, ease: EASE }}
      className="w-full max-w-sm rounded-2xl bg-void-2 p-4 shadow-[0_1px_2px_rgba(7,26,49,0.04)] sm:p-5"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-signal">
            {DEMO_NAME}
          </p>
          <p className="mt-0.5 truncate text-xs text-dim">/book/{DEMO_SLUG}</p>
        </div>
        <span className="flex size-[22px] shrink-0 items-center justify-center">
          <PaystackMark size={22} />
        </span>
      </div>
      <motion.div
        initial={reduce ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: reduce ? 0 : 0.9, ease: EASE }}
        className="mt-5 flex items-start justify-between gap-3"
      >
        <div>
          <p className="text-xs text-dim">{packageLabel}</p>
          <p className="mt-0.5 text-lg font-medium">Session</p>
        </div>
        <p className="text-lg font-medium tabular-nums">{formatMoney(PRICE, CURRENCY)}</p>
      </motion.div>
      <motion.div
        initial={reduce ? false : { opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, delay: reduce ? 0 : 2.1, ease: EASE }}
        className="mt-4 flex items-center justify-between rounded-2xl bg-paper px-4 py-3 text-void"
      >
        <span className="text-[10px] font-medium uppercase tracking-[0.16em]">
          {dueLabel}
        </span>
        <span className="font-display text-2xl tabular-nums">
          {formatMoney(due, CURRENCY)}
        </span>
      </motion.div>
    </motion.div>
  );
}

function HoursScene({
  closedLabel,
  reduce,
}: {
  closedLabel: string;
  reduce: boolean;
}) {
  const [openUntil, setOpenUntil] = useState(reduce ? 7 : 0);
  useEffect(() => {
    if (reduce) {
      setOpenUntil(7);
      return;
    }
    setOpenUntil(0);
    const t1 = window.setTimeout(() => setOpenUntil(6), 1100);
    const t2 = window.setTimeout(() => setOpenUntil(7), 2800);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [reduce]);

  return (
    <div className="w-full max-w-sm rounded-2xl bg-void-2 p-3.5 shadow-[0_1px_2px_rgba(7,26,49,0.04)] sm:p-4">
      <ul className="space-y-1">
        {WEEK.map((d, index) => {
          const on = index >= 5 && index < openUntil;
          return (
            <li
              key={d}
              className="flex items-center justify-between rounded-xl px-3 py-2 text-sm"
            >
              <span className="min-w-10 font-medium text-paper">{d}</span>
              <span
                className={cn(
                  "rounded-full px-2.5 py-0.5 text-[12px] tabular-nums transition-colors duration-700",
                  on ? "bg-mist text-paper" : "text-dim",
                )}
              >
                {on ? "09:00 to 18:00" : closedLabel}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function ChatScene({
  paid,
  reply,
  reduce,
}: {
  paid: string;
  reply: string;
  reduce: boolean;
}) {
  return (
    <div className="flex w-full max-w-sm flex-col gap-3 px-1">
      <motion.div
        initial={reduce ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: reduce ? 0 : 0.45, ease: EASE }}
        className="self-start rounded-2xl rounded-es-md bg-void-2 px-4 py-3 shadow-[0_1px_2px_rgba(7,26,49,0.04)]"
      >
        <p className="flex items-center gap-2 text-[11px] font-medium text-dim">
          <span className="flex size-4 items-center justify-center overflow-hidden">
            <WhatsAppMark size={16} />
          </span>
          Held
        </p>
        <p className="mt-1 text-sm leading-snug text-paper">{paid}</p>
      </motion.div>
      <motion.div
        initial={reduce ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: reduce ? 0 : 2.4, ease: EASE }}
        className="self-end rounded-2xl rounded-ee-md bg-paper px-4 py-3 text-void"
      >
        <p className="text-sm leading-snug">{reply}</p>
      </motion.div>
    </div>
  );
}
