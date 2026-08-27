"use client";

import Link from "next/link";
import {
  AppleCalendarMark,
  GoogleCalendarMark,
  GoogleCloudMark,
  GoogleMark,
  MailMark,
  PaystackMark,
  WhatsAppMark,
  ZoomMark,
} from "@/components/brand/ToolMarks";
import type { Messages } from "@/lib/i18n";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";

const HOLD_MS = 10_000;
const MOTION_S = 2.6;
const LOGO = 41;

export function ToolsStrip({ copy }: { copy: Messages["home"] }) {
  const tools: Array<{ name: string; mark: ReactNode }> = [
    { name: copy.connectPaystack, mark: <PaystackMark size={LOGO} /> },
    { name: copy.connectWa, mark: <WhatsAppMark size={LOGO} /> },
    { name: copy.connectGoogle, mark: <GoogleCalendarMark size={LOGO} /> },
    { name: copy.connectGoogleAccount, mark: <GoogleMark size={LOGO} /> },
    { name: copy.connectCloud, mark: <GoogleCloudMark size={LOGO} /> },
    { name: copy.connectMail, mark: <MailMark size={LOGO} /> },
    { name: copy.connectApple, mark: <AppleCalendarMark size={LOGO} /> },
    { name: copy.connectZoom, mark: <ZoomMark size={LOGO} /> },
  ];
  const reduce = useReducedMotion() === true;
  const stageRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [snap, setSnap] = useState(false);
  const [stepPx, setStepPx] = useState(0);
  const loop = !reduce && tools.length > 1;
  const slides = loop ? [...tools, ...tools] : tools;

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const measure = () => {
      const slide = stage.querySelector<HTMLElement>(".tools-slide");
      const rail = stage.querySelector<HTMLElement>(".tools-rail");
      if (!slide || !rail) return;
      const gap =
        Number.parseFloat(
          getComputedStyle(rail).columnGap || getComputedStyle(rail).gap,
        ) || 0;
      setStepPx(slide.getBoundingClientRect().width + gap);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [slides.length]);

  useEffect(() => {
    if (reduce || paused || tools.length < 2) return;
    if (loop && active === tools.length) {
      const id = window.setTimeout(() => {
        setSnap(true);
        setActive(0);
      }, MOTION_S * 1000);
      return () => window.clearTimeout(id);
    }
    const id = window.setTimeout(() => {
      setActive((index) => index + 1);
    }, HOLD_MS);
    return () => window.clearTimeout(id);
  }, [active, loop, paused, reduce, tools.length]);

  useEffect(() => {
    if (!snap) return;
    const id = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => setSnap(false));
    });
    return () => window.cancelAnimationFrame(id);
  }, [snap]);

  const motionX = {
    x: stepPx ? -active * stepPx : 0,
  };
  const motionT =
    reduce || snap
      ? { duration: 0 }
      : { duration: MOTION_S, ease: [0.33, 0.04, 0.18, 1] as const };

  return (
    <section id="tools" className="relative z-10 px-4 py-16 sm:px-6 lg:px-10 lg:py-24">
      <div className="mx-auto max-w-4xl text-center">
        <p className="text-[10px] font-medium uppercase tracking-[0.24em] text-signal">
          {copy.connectKicker}
        </p>
        <h2 className="mx-auto mt-4 max-w-2xl font-display text-3xl tracking-tight sm:text-4xl lg:text-[2.75rem]">
          {copy.connectTitle}
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-dim sm:text-base">
          {copy.connectBody}
        </p>
        <Link
          href="/how-it-works"
          className="mt-5 inline-flex items-center gap-1 text-sm font-medium text-signal hover:opacity-80"
        >
          {copy.connectCta}
          <span aria-hidden>→</span>
        </Link>
      </div>

      <div
        className="relative mx-auto mt-12 max-w-5xl"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocus={() => setPaused(true)}
        onBlur={() => setPaused(false)}
      >
        <div ref={stageRef} className="tools-stage">
          <motion.ul
            className="tools-rail"
            animate={motionX}
            transition={motionT}
            aria-label={copy.connectKicker}
          >
            {slides.map((tool, i) => (
              <li key={`${tool.name}-${i}`} className="tools-slide">
                <div className="tools-hit">
                  <span className="tools-blob" aria-hidden />
                  <span className="tools-logo">{tool.mark}</span>
                  <span className="sr-only">{tool.name}</span>
                </div>
              </li>
            ))}
          </motion.ul>
        </div>
      </div>
    </section>
  );
}
