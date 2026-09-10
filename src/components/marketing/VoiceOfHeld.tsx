"use client";

import { Reveal } from "@/components/fx/Reveal";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { fill } from "@/lib/i18n";
import type { PublishedReview } from "@/lib/review-public";
import { cn } from "@/lib/utils";
import { Star } from "@/components/brand/icons";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";

const HOLD_MS = 8000;
const EASE = [0.22, 1, 0.36, 1] as const;
const WASH_COUNT = 6;

function whoLine(row: PublishedReview) {
  return [row.trade, row.city].filter(Boolean).join(" · ");
}

function ReviewStars({ rating, name }: { rating: number; name: string }) {
  const value = Math.min(5, Math.max(1, Math.round(rating)));
  return (
    <p
      className="mt-2 flex items-center gap-1.5 text-signal"
      aria-label={`${value} out of 5 stars from ${name}`}
    >
      <span className="flex items-center gap-0.5">
        {[1, 2, 3, 4, 5].map((star) => (
          <Star
            key={star}
            size={16}
            weight={star <= value ? "fill" : "duotone"}
            className={star <= value ? "text-signal" : "text-dim"}
          />
        ))}
      </span>
      <span className="text-xs tabular-nums text-dim">{value}/5</span>
    </p>
  );
}

function washIndex(row: PublishedReview) {
  const trade = row.trade.toLowerCase();
  if (/photo|video|film|creat/.test(trade)) return 0;
  if (/beauty|hair|barber|nail|spa/.test(trade)) return 1;
  if (/tutor|teach|coach|train|lesson/.test(trade)) return 2;
  if (/dj|music|event/.test(trade)) return 3;
  if (/design|web|tech|dev|consult/.test(trade)) return 4;
  if (/fit|gym|yoga/.test(trade)) return 5;
  let n = 0;
  for (const char of row.id) n = (n * 31 + char.charCodeAt(0)) >>> 0;
  return n % WASH_COUNT;
}

function offsetsFor(total: number, depth: number) {
  if (total < 2 || depth === 0) return [0];
  const left = Math.min(depth, Math.floor((total - 1) / 2));
  const right = Math.min(depth, total - 1 - left);
  const offsets: number[] = [];
  for (let distance = -left; distance <= right; distance += 1) offsets.push(distance);
  return offsets;
}

export function VoiceOfHeld({
  reviews,
  kicker = "from people who use Held",
  title = "Less chasing. More booked days.",
  bookWith = "Book with {name}",
}: {
  reviews: PublishedReview[];
  kicker?: string;
  title?: string;
  bookWith?: string;
}) {
  const reduce = useReducedMotion() === true;
  const [active, setActive] = useState(0);
  const [dir, setDir] = useState(1);
  const [paused, setPaused] = useState(false);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const rows = reviews;
  const total = rows.length;

  const go = (index: number) => {
    const next = (index + total) % total;
    if (next === active) return;
    let step = next - active;
    if (step > total / 2) step -= total;
    if (step < -total / 2) step += total;
    setDir(step >= 0 ? 1 : -1);
    setActive(next);
  };

  useEffect(() => {
    if (reduce || paused || total < 2) return;
    const id = window.setTimeout(() => {
      setDir(1);
      setActive((index) => (index + 1) % total);
    }, HOLD_MS);
    return () => window.clearTimeout(id);
  }, [active, paused, reduce, total]);

  if (total === 0) return null;

  const offsets = offsetsFor(total, 2);

  return (
    <section
      className="relative z-10 px-3 py-10 sm:px-4 lg:px-6 lg:py-16"
      aria-labelledby="held-voices-title"
    >
      <div className="voice-stage mx-auto max-w-6xl rounded-[1.75rem] px-3 py-10 sm:rounded-[2.5rem] sm:px-6 sm:py-14 lg:rounded-[2.75rem] lg:px-8">
        <Reveal>
          <p className="text-center text-[10px] font-medium uppercase tracking-[0.28em] text-signal">
            {kicker}
          </p>
          <h2
            id="held-voices-title"
            className="font-display mx-auto mt-3 max-w-xl text-center text-[clamp(1.7rem,4vw,2.85rem)] leading-[1.12] text-paper"
          >
            {title}
          </h2>
        </Reveal>

        <div
          className="mt-10 flex flex-col items-center sm:mt-12"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocusCapture={() => setPaused(true)}
          onBlurCapture={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
              setPaused(false);
            }
          }}
          onTouchStart={(event) => {
            touch.current = {
              x: event.touches[0]?.clientX ?? 0,
              y: event.touches[0]?.clientY ?? 0,
            };
          }}
          onTouchEnd={(event) => {
            if (!touch.current || total < 2) return;
            const point = event.changedTouches[0];
            const dx = (point?.clientX ?? 0) - touch.current.x;
            const dy = (point?.clientY ?? 0) - touch.current.y;
            touch.current = null;
            if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy)) return;
            go(active + (dx < 0 ? 1 : -1));
          }}
        >
          <div
            className="flex w-full items-center justify-center gap-0 outline-none"
            role="group"
            aria-roledescription="carousel"
            aria-label={title}
            tabIndex={total > 1 ? 0 : undefined}
            onKeyDown={(event) => {
              if (event.key === "ArrowRight") {
                event.preventDefault();
                go(active + 1);
              }
              if (event.key === "ArrowLeft") {
                event.preventDefault();
                go(active - 1);
              }
            }}
          >
            {offsets.map((distance) => {
              const index = (active + distance + total) % total;
              const row = rows[index]!;
              const far = Math.abs(distance) > 1;
              return (
                <div
                  key={`slot-${distance}`}
                  className={cn(
                    "items-center",
                    distance === 0
                      ? "flex min-w-0 flex-1 justify-center lg:flex-none"
                      : far
                        ? "hidden xl:flex"
                        : "hidden lg:flex",
                  )}
                >
                  {distance > 0 ? <Connector /> : null}
                  <StoryItem
                    row={row}
                    active={distance === 0}
                    far={far}
                    dir={dir}
                    reduce={reduce}
                    bookWith={bookWith}
                    onSelect={() => go(index)}
                  />
                  {distance < 0 ? <Connector /> : null}
                </div>
              );
            })}
          </div>

          {total > 1 ? (
            <div className="mt-8 flex items-center justify-center gap-2">
              {rows.map((row, index) => {
                const on = index === active;
                return (
                  <button
                    key={row.id}
                    type="button"
                    aria-label={`Show review from ${row.displayName}`}
                    aria-current={on ? "true" : undefined}
                    className={cn(
                      "h-2 rounded-full transition-[width,background-color] duration-500",
                      on ? "w-7 bg-signal" : "w-2 bg-paper/20 hover:bg-paper/40",
                    )}
                    onClick={() => go(index)}
                  />
                );
              })}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

function Connector() {
  return (
    <div className="flex w-5 shrink-0 items-center sm:w-8 lg:w-10" aria-hidden>
      <span className="h-px flex-1 bg-white/80" />
      <span className="h-1.5 w-1.5 rounded-full border border-white bg-white/30" />
      <span className="h-px flex-1 bg-white/80" />
    </div>
  );
}

function StoryItem({
  row,
  active,
  far,
  dir,
  reduce,
  bookWith,
  onSelect,
}: {
  row: PublishedReview;
  active: boolean;
  far: boolean;
  dir: number;
  reduce: boolean;
  bookWith: string;
  onSelect: () => void;
}) {
  const layout = reduce ? false : true;

  if (active) {
    return (
      <motion.article
        layout={layout}
        transition={{ layout: { duration: 0.7, ease: EASE } }}
        className="relative z-10 flex h-auto min-h-0 w-full max-w-[44rem] flex-col overflow-hidden rounded-[1.65rem] bg-void-2 p-1.5 shadow-[0_18px_50px_-28px_rgba(7,26,49,0.35)] sm:min-h-[20rem] sm:rounded-[2rem] sm:p-2"
        aria-live="polite"
      >
        <AnimatePresence mode="wait" initial={false} custom={dir}>
          <motion.div
            key={row.id}
            className="flex min-h-0 min-w-0 flex-1 flex-col-reverse sm:flex-row sm:items-stretch"
            custom={dir}
            initial={reduce ? false : { opacity: 0, x: dir * 28 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reduce ? undefined : { opacity: 0, x: dir * -24 }}
            transition={{ duration: 0.5, ease: EASE }}
          >
            <div className="flex min-w-0 flex-1 flex-col justify-between px-5 py-5 sm:px-8 sm:py-7">
              <blockquote className="min-w-0 text-pretty break-words text-[1.05rem] font-normal leading-relaxed tracking-normal text-paper sm:text-[1.25rem] sm:leading-snug">
                {row.body}
              </blockquote>
              <footer className="mt-6">
                <p className="text-sm font-medium tracking-tight text-paper">
                  {row.displayName}
                </p>
                <ReviewStars rating={row.rating} name={row.displayName} />
                {whoLine(row) ? (
                  <p className="mt-0.5 text-xs text-dim">{whoLine(row)}</p>
                ) : null}
                {row.pageHref ? (
                  <ButtonLink
                    href={row.pageHref}
                    variant="signal"
                    className="mt-4 min-h-11 w-full px-4 text-sm sm:w-auto"
                  >
                    {fill(bookWith, { name: row.displayName })}
                  </ButtonLink>
                ) : null}
              </footer>
            </div>
            <Portrait row={row} featured />
          </motion.div>
        </AnimatePresence>
      </motion.article>
    );
  }

  return (
    <motion.button
      type="button"
      layout={layout}
      transition={{ layout: { duration: 0.7, ease: EASE } }}
      aria-label={`Show review from ${row.displayName}`}
      onClick={onSelect}
      className={cn(
        "relative shrink-0 overflow-hidden rounded-[1.35rem] bg-void-2 p-1 shadow-[0_10px_28px_-18px_rgba(7,26,49,0.3)] sm:rounded-[1.6rem]",
        far
          ? "h-[11.5rem] w-[3.15rem] lg:h-[13rem] lg:w-[3.4rem]"
          : "h-[15.5rem] w-[3.65rem] sm:h-[17.5rem] sm:w-[4rem]",
      )}
    >
      <AnimatePresence mode="wait">
        <motion.div
          key={row.id}
          className="h-full w-full"
          initial={reduce ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={reduce ? undefined : { opacity: 0 }}
          transition={{ duration: 0.35 }}
        >
          <Portrait row={row} />
        </motion.div>
      </AnimatePresence>
    </motion.button>
  );
}

function Portrait({
  row,
  featured = false,
}: {
  row: PublishedReview;
  featured?: boolean;
}) {
  const [broken, setBroken] = useState(false);
  const letter = row.displayName.trim().charAt(0).toUpperCase() || "H";
  const photo = row.photo && !broken ? row.photo : null;

  return (
    <div
      className={cn(
        "relative overflow-hidden",
        featured
          ? "mx-auto mt-1 aspect-square w-[min(100%,12.5rem)] shrink-0 self-center rounded-[1.35rem] sm:mx-0 sm:mt-0 sm:aspect-auto sm:h-auto sm:min-h-[18rem] sm:w-[min(42%,16rem)] sm:self-stretch sm:rounded-[1.55rem]"
          : "h-full w-full rounded-[1.15rem] sm:rounded-[1.35rem]",
        `voice-wash-${washIndex(row)}`,
      )}
    >
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={photo}
          alt={featured ? row.displayName : ""}
          className="absolute inset-0 h-full w-full object-cover object-[center_22%] sm:object-center"
          onError={() => setBroken(true)}
        />
      ) : (
        <span
          className={cn(
            "pointer-events-none absolute inset-0 flex items-center justify-center font-display text-white/20",
            featured ? "text-[5.5rem] sm:text-[8.5rem]" : "text-[3.4rem]",
          )}
          aria-hidden
        >
          {letter}
        </span>
      )}
      {featured && (row.trade || row.city) ? (
        <div className="absolute inset-x-0 bottom-0 hidden bg-gradient-to-t from-black/55 to-transparent px-4 pb-4 pt-10 sm:block">
          {row.trade ? (
            <p className="text-sm font-medium text-white">{row.trade}</p>
          ) : null}
          {row.city ? (
            <p className="mt-0.5 text-xs text-white/70">{row.city}</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
