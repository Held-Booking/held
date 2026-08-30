"use client";

import { Reveal } from "@/components/fx/Reveal";
import type { PublishedReview } from "@/lib/review-public";
import { cn } from "@/lib/utils";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useState } from "react";

const HOLD_MS = 6500;

function wrapDelta(index: number, active: number, total: number) {
  if (total < 2) return 0;
  let delta = index - active;
  const half = Math.floor(total / 2);
  if (delta > half) delta -= total;
  if (delta < -half) delta += total;
  return delta;
}

export function VoiceOfHeld({
  reviews,
  kicker = "from people who use Held",
  title = "Less chasing. More booked days.",
}: {
  reviews: PublishedReview[];
  kicker?: string;
  title?: string;
}) {
  const reduce = useReducedMotion() === true;
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const rows = reviews;
  const total = rows.length;

  useEffect(() => {
    if (reduce || paused || total < 2) return;
    const id = window.setTimeout(() => {
      setActive((index) => (index + 1) % total);
    }, HOLD_MS);
    return () => window.clearTimeout(id);
  }, [active, paused, reduce, total]);

  const pills = useMemo(() => {
    if (total < 2) return [];
    return rows
      .map((row, index) => ({ row, index, delta: wrapDelta(index, active, total) }))
      .filter((item) => item.delta !== 0 && Math.abs(item.delta) <= 2)
      .sort((a, b) => a.delta - b.delta);
  }, [active, rows, total]);

  if (total === 0) return null;

  const featured = rows[active] ?? rows[0];
  const leftPills = pills.filter((item) => item.delta < 0);
  const rightPills = pills.filter((item) => item.delta > 0);

  return (
    <section className="relative z-10 overflow-hidden px-3 py-14 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(90%_70%_at_50%_0%,var(--signal-dim),transparent_70%)]" />
      <Reveal className="relative mx-auto max-w-6xl">
        <p className="text-center text-[10px] uppercase tracking-[0.32em] text-signal">
          {kicker}
        </p>
        <h2 className="font-display mt-3 text-center text-[clamp(1.75rem,5vw,3.25rem)] leading-none tracking-tight">
          {title}
        </h2>

        <div
          className="mt-10 flex items-center justify-center gap-0 sm:mt-12"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocusCapture={() => setPaused(true)}
          onBlurCapture={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
              setPaused(false);
            }
          }}
        >
          <div className="hidden items-center md:flex">
            {leftPills.map((item, i) => (
              <span key={item.row.id} className="flex items-center">
                {i > 0 ? <Rail /> : null}
                <StoryPill
                  row={item.row}
                  far={Math.abs(item.delta) > 1}
                  onSelect={() => setActive(item.index)}
                />
                <Rail />
              </span>
            ))}
          </div>

          <article className="relative z-10 w-full max-w-[52rem] overflow-hidden rounded-[1.75rem] bg-void-2 sm:rounded-[2rem]">
            <AnimatePresence mode="wait">
              <motion.div
                key={featured.id}
                className="grid min-h-[16rem] md:grid-cols-[minmax(0,1.05fr)_minmax(14rem,0.9fr)] sm:min-h-[18rem]"
                initial={reduce ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduce ? undefined : { opacity: 0, y: -8 }}
                transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
              >
                <div className="flex flex-col justify-between px-6 py-7 text-start sm:px-8 sm:py-8">
                  {featured.trade ? (
                    <p className="font-display text-[clamp(1.35rem,3.2vw,2.1rem)] leading-[1.15] tracking-tight text-paper">
                      {featured.trade}
                    </p>
                  ) : (
                    <p className="text-[10px] uppercase tracking-[0.22em] text-signal">
                      a held date
                    </p>
                  )}
                  <p className="mt-5 text-[1.05rem] leading-relaxed text-paper sm:text-lg">
                    “{featured.body}”
                  </p>
                  <p className="mt-8 text-sm text-dim">
                    <span className="font-medium text-paper">{featured.displayName}</span>
                    {featured.city ? ` / ${featured.city}` : ""}
                  </p>
                </div>
                <Portrait row={featured} />
              </motion.div>
            </AnimatePresence>
          </article>

          <div className="hidden items-center md:flex">
            {rightPills.map((item, i) => (
              <span key={item.row.id} className="flex items-center">
                <Rail />
                <StoryPill
                  row={item.row}
                  far={Math.abs(item.delta) > 1}
                  onSelect={() => setActive(item.index)}
                />
                {i < rightPills.length - 1 ? <Rail /> : null}
              </span>
            ))}
          </div>
        </div>

        {total > 1 ? (
          <div className="mt-8 flex items-center justify-center gap-2">
            {rows.map((row, index) => (
              <button
                key={row.id}
                type="button"
                aria-label={`Show review from ${row.displayName}`}
                aria-current={index === active ? "true" : undefined}
                className={cn(
                  "h-2 rounded-full transition-all",
                  index === active ? "w-6 bg-signal" : "w-2 bg-line hover:bg-dim",
                )}
                onClick={() => setActive(index)}
              />
            ))}
          </div>
        ) : null}
      </Reveal>
    </section>
  );
}

function Rail() {
  return <span aria-hidden className="h-px w-6 shrink-0 bg-line sm:w-8" />;
}

function StoryPill({
  row,
  far,
  onSelect,
}: {
  row: PublishedReview;
  far?: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={`Show review from ${row.displayName}`}
      onClick={onSelect}
      className={cn(
        "relative shrink-0 overflow-hidden rounded-full bg-mist text-paper transition-transform hover:scale-[1.03]",
        far ? "h-28 w-11" : "h-40 w-14",
      )}
    >
      <span className="absolute inset-0 flex items-center justify-center font-display text-xl">
        {initials(row.displayName)}
      </span>
    </button>
  );
}

function Portrait({ row }: { row: PublishedReview }) {
  return (
    <div className="relative min-h-[12rem] bg-mist md:min-h-full">
      <span className="absolute inset-0 flex items-center justify-center font-display text-[6.5rem] leading-none text-paper/15">
        {initials(row.displayName)}
      </span>
      <div className="absolute inset-x-0 bottom-0 bg-paper/90 px-5 py-4 text-start text-void">
        <p className="text-sm font-medium">{row.displayName}</p>
        <p className="mt-0.5 text-xs text-void/70">
          {[row.trade, row.city].filter(Boolean).join(" · ") || "Held"}
        </p>
      </div>
    </div>
  );
}

function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "H"
  );
}
