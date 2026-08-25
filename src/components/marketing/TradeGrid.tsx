"use client";

import { useState, type ReactNode } from "react";
import { Reveal } from "@/components/fx/Reveal";
import {
  BeautyMark,
  CreativeMark,
  LessonsMark,
  PersonMark,
  TechMark,
  TimeMark,
} from "@/components/brand/TradeMarks";
import type { Messages } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function TradeGrid({ copy }: { copy: Messages["home"] }) {
  const trades: Array<{
    title: string;
    body: string;
    well: string;
    card: string;
    mark: ReactNode;
  }> = [
    {
      title: copy.tradePhoto,
      body: copy.tradePhotoD,
      well: "trade-well-photo",
      card: "trade-card-photo",
      mark: <CreativeMark size={32} />,
    },
    {
      title: copy.tradeBeauty,
      body: copy.tradeBeautyD,
      well: "trade-well-beauty",
      card: "trade-card-beauty",
      mark: <BeautyMark size={32} />,
    },
    {
      title: copy.tradeTutor,
      body: copy.tradeTutorD,
      well: "trade-well-tutor",
      card: "trade-card-tutor",
      mark: <LessonsMark size={32} />,
    },
    {
      title: copy.tradeTech,
      body: copy.tradeTechD,
      well: "trade-well-tech",
      card: "trade-card-tech",
      mark: <TechMark size={32} />,
    },
    {
      title: copy.tradeBarber,
      body: copy.tradeBarberD,
      well: "trade-well-barber",
      card: "trade-card-barber",
      mark: <PersonMark size={32} />,
    },
    {
      title: copy.tradeFit,
      body: copy.tradeFitD,
      well: "trade-well-fit",
      card: "trade-card-fit",
      mark: <TimeMark size={32} />,
    },
  ];
  const [active, setActive] = useState(0);

  return (
    <section className="relative z-10 px-4 py-16 sm:px-6 lg:px-10 lg:py-24">
      <Reveal className="mx-auto max-w-6xl">
        <p className="text-[10px] font-medium uppercase tracking-[0.24em] text-signal">
          {copy.tradeKicker}
        </p>
        <h2 className="font-display mt-3 max-w-2xl text-[clamp(1.7rem,4vw,2.85rem)] leading-[1.12] text-paper">
          {copy.ifTheyBook}
        </h2>
        <div className="mt-10 flex flex-col gap-4 lg:h-[32rem] lg:flex-row lg:gap-2.5">
          {trades.map((trade, index) => {
            const on = active === index;
            return (
              <article
                key={trade.title}
                tabIndex={0}
                role="button"
                aria-pressed={on}
                onMouseEnter={() => setActive(index)}
                onFocus={() => setActive(index)}
                onClick={() => setActive(index)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    setActive(index);
                  }
                }}
                className={cn(
                  "held-card flex cursor-pointer overflow-hidden rounded-[1.5rem] outline-none sm:rounded-[1.75rem]",
                  trade.card,
                  "flex-row items-stretch gap-4 px-3.5 py-3.5 min-[420px]:gap-5 min-[420px]:px-4 min-[420px]:py-4",
                  "shadow-[0_12px_32px_-18px_rgba(7,26,49,0.28)] ring-1 ring-paper/[0.06]",
                  "lg:h-auto lg:min-h-0 lg:flex-col lg:items-stretch lg:gap-0 lg:px-0 lg:py-0",
                  "lg:shadow-none lg:ring-0",
                  "lg:transition-[flex,min-height] lg:duration-700 lg:ease-[cubic-bezier(0.22,1,0.36,1)]",
                  on
                    ? "ring-paper/10 lg:flex-[2.15] lg:ring-1"
                    : "lg:flex-[0.78]",
                )}
              >
                <div
                  className={cn(
                    "flex shrink-0 items-center justify-center rounded-[1.25rem] text-paper",
                    trade.well,
                    "h-[5.1rem] w-[5.1rem] min-[420px]:h-[5.6rem] min-[420px]:w-[5.6rem]",
                    "shadow-[inset_0_1px_0_rgba(255,255,255,0.7)] ring-1 ring-white/70",
                    "lg:hidden",
                  )}
                >
                  {trade.mark}
                </div>
                <div className="flex min-w-0 flex-1 flex-col justify-center px-0 py-0.5 lg:px-6 lg:pb-2 lg:pt-6">
                  <p className="text-[10px] font-medium uppercase tracking-[0.22em] text-signal lg:hidden">
                    {String(index + 1).padStart(2, "0")}
                  </p>
                  <h3
                    className={cn(
                      "font-semibold tracking-tight transition-all duration-500",
                      "text-[1.08rem] leading-snug min-[420px]:text-lg",
                      on ? "lg:text-xl" : "lg:text-[15px]",
                    )}
                  >
                    {trade.title}
                  </h3>
                  <p
                    className={cn(
                      "mt-1.5 text-[13px] leading-relaxed text-dim min-[420px]:text-sm lg:mt-2",
                      "lg:transition-[max-height,opacity] lg:duration-500 lg:ease-[cubic-bezier(0.22,1,0.36,1)]",
                      on
                        ? "lg:max-h-44 lg:opacity-100"
                        : "lg:max-h-0 lg:overflow-hidden lg:opacity-0",
                    )}
                  >
                    {trade.body}
                  </p>
                </div>
                <div
                  className={cn(
                    "relative mt-auto hidden lg:block",
                    trade.well,
                    on ? "min-h-[9rem] flex-1" : "h-[8.5rem]",
                  )}
                >
                  <div className="absolute inset-0 flex items-end justify-center pb-6 text-paper">
                    <span className={on ? "scale-125 transition-transform duration-500" : "scale-100 transition-transform duration-500"}>
                      {trade.mark}
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </Reveal>
    </section>
  );
}
