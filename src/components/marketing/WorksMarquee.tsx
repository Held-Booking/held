"use client";

import { CalendarGlyph, ClockGlyph, LinkShareIcon } from "@/components/brand/ProductIcons";
import { PaystackMark } from "@/components/brand/ToolMarks";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { DEMO_SLUG } from "@/lib/constants";
import type { Messages } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";

const HOLD_MS = 10_000;
const MOTION_S = 2.6;
const WASH = ["works-wash-a", "works-wash-b", "works-wash-c"];

export function WorksMarquee({
  copy,
  steps,
}: {
  copy: Messages["home"];
  steps: Array<{ t: string; d: string }>;
}) {
  const icons: ReactNode[] = [
    <LinkShareIcon key="link" size={20} />,
    <CalendarGlyph key="time" size={20} />,
    <PaystackMark key="pay" size={22} />,
    <ClockGlyph key="work" size={20} />,
  ];
  const reduce = useReducedMotion() === true;
  const stageRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [snap, setSnap] = useState(false);
  const [stepPx, setStepPx] = useState(0);
  const loop = !reduce && steps.length > 1;
  const slides = loop ? [...steps, ...steps] : steps;
  const shown = active % steps.length;

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const measure = () => {
      const slide = stage.querySelector<HTMLElement>(".works-slide");
      const rail = stage.querySelector<HTMLElement>(".works-rail");
      if (!slide || !rail) return;
      const gap = Number.parseFloat(getComputedStyle(rail).columnGap || getComputedStyle(rail).gap) || 0;
      setStepPx(slide.getBoundingClientRect().width + gap);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [slides.length]);

  useEffect(() => {
    if (paused || steps.length < 2) return;
    if (loop && active === steps.length) {
      const id = window.setTimeout(() => {
        setSnap(true);
        setActive(0);
      }, MOTION_S * 1000);
      return () => window.clearTimeout(id);
    }
    const id = window.setTimeout(() => {
      setActive((index) => (loop ? index + 1 : (index + 1) % steps.length));
    }, HOLD_MS);
    return () => window.clearTimeout(id);
  }, [active, loop, paused, steps.length]);

  useEffect(() => {
    if (!snap) return;
    const id = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => setSnap(false));
    });
    return () => window.cancelAnimationFrame(id);
  }, [snap]);

  return (
    <section
      id="how"
      className="relative z-10 scroll-mt-28 px-3 py-10 pb-24 sm:px-4 lg:px-6 lg:py-16 lg:pb-16"
    >
      <div className="held-shell mx-auto max-w-6xl overflow-hidden rounded-[1.75rem] px-4 py-10 sm:rounded-[2.25rem] sm:px-8 sm:py-14 lg:rounded-[2.5rem] lg:px-12">
        <div className="text-center">
          <p className="text-[10px] font-medium uppercase tracking-[0.28em] text-signal">
            {copy.worksKicker}
          </p>
          <h2 className="font-display mx-auto mt-4 max-w-xl text-[clamp(1.55rem,4vw,2.55rem)] leading-[1.15] text-paper">
            {copy.chatNotBooking}
          </h2>
          <p className="mx-auto mt-3 max-w-lg text-sm text-dim sm:text-base">
            {copy.worksLead}
          </p>
        </div>

        <div
          className="relative mt-8 sm:mt-10"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocus={() => setPaused(true)}
          onBlur={() => setPaused(false)}
        >
          <div ref={stageRef} className="works-stage">
            <motion.ul
              className="works-rail"
              animate={{ x: stepPx ? -active * stepPx : 0 }}
              transition={
                reduce || snap
                  ? { duration: 0 }
                  : { duration: MOTION_S, ease: [0.33, 0.04, 0.18, 1] }
              }
            >
              {slides.map((step, i) => {
                const source = i % steps.length;
                const on = source === shown;
                return (
                  <li key={`${step.t}-${i}`} className="works-slide">
                    <article
                      className={cn(
                        "held-card relative h-full rounded-[1.5rem] px-5 py-6 text-start sm:px-6 sm:py-7",
                        on ? "z-[1] opacity-100" : "opacity-[0.55]",
                      )}
                    >
                      <div
                        className={cn(
                          "pointer-events-none absolute inset-0 rounded-[1.5rem]",
                          WASH[source % WASH.length],
                        )}
                      />
                      <header className="relative flex min-h-11 items-center gap-3">
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white text-paper shadow-[0_1px_2px_rgba(7,26,49,0.08)] ring-1 ring-line">
                          {icons[source]}
                        </span>
                        <h3 className="min-w-0 text-lg font-semibold tracking-tight sm:text-xl">
                          {step.t}
                        </h3>
                      </header>
                      <p className="relative mt-3 text-sm leading-relaxed text-dim">
                        {step.d}
                      </p>
                    </article>
                  </li>
                );
              })}
            </motion.ul>
          </div>
          <div className="mt-6 flex justify-center gap-2">
            {steps.map((step, i) => (
              <button
                key={step.t}
                type="button"
                aria-label={step.t}
                aria-current={i === shown ? "true" : undefined}
                onClick={() => setActive(i)}
                className={cn(
                  "h-1.5 rounded-full",
                  i === shown ? "w-7 bg-paper" : "w-1.5 bg-line",
                )}
              />
            ))}
          </div>
        </div>

        <div className="mt-10 text-center">
          <p className="font-display text-[clamp(1.35rem,3vw,1.85rem)] leading-tight text-paper">
            {copy.ctaLead}
          </p>
          <div className="mt-5 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <ButtonLink href="/signup" className="w-full sm:w-auto">
              {copy.getPage}
            </ButtonLink>
            <ButtonLink
              href={`/book/${DEMO_SLUG}`}
              variant="ghost"
              className="w-full sm:w-auto"
            >
              {copy.seeLive}
            </ButtonLink>
          </div>
        </div>
      </div>
    </section>
  );
}
