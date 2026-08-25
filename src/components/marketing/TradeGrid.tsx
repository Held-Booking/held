"use client";

import Image from "next/image";
import { useState } from "react";
import { Reveal } from "@/components/fx/Reveal";
import type { Messages } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function TradeGrid({ copy }: { copy: Messages["home"] }) {
  const trades = [
    {
      src: "/images/work-creative.webp",
      title: copy.tradePhoto,
      body: copy.tradePhotoD,
      alt: "Cinema camera for creative work",
      well: "trade-well-photo",
    },
    {
      src: "/images/work-beauty.webp",
      title: copy.tradeBeauty,
      body: copy.tradeBeautyD,
      alt: "Makeup brush for care and beauty",
      well: "trade-well-beauty",
    },
    {
      src: "/images/work-lessons.webp",
      title: copy.tradeTutor,
      body: copy.tradeTutorD,
      alt: "Notebook and fountain pen for lessons and coaching",
      well: "trade-well-tutor",
    },
    {
      src: "/images/work-tech.webp",
      title: copy.tradeTech,
      body: copy.tradeTechD,
      alt: "Laptop for tech work",
      well: "trade-well-tech",
    },
    {
      src: "/images/work-person.webp",
      title: copy.tradeBarber,
      body: copy.tradeBarberD,
      alt: "Leather visit bag for work in person",
      well: "trade-well-barber",
    },
    {
      src: "/images/work-time.webp",
      title: copy.tradeFit,
      body: copy.tradeFitD,
      alt: "Watch for any other work sold by the hour",
      well: "trade-well-fit",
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
        <div className="mt-10 flex flex-col gap-3 lg:h-[32rem] lg:flex-row lg:gap-2.5">
          {trades.map((trade, index) => {
            const on = active === index;
            return (
              <article
                key={trade.src}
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
                  "held-card flex min-h-[20rem] cursor-pointer flex-col overflow-hidden rounded-[1.5rem] outline-none transition-[flex,min-height] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] sm:rounded-[1.75rem] lg:min-h-0",
                  on
                    ? "min-h-[28rem] ring-1 ring-paper/10 lg:flex-[2.15]"
                    : "lg:flex-[0.78]",
                )}
              >
                <div className="px-5 pb-2 pt-5 sm:px-6 sm:pt-6">
                  <h3
                    className={cn(
                      "font-semibold tracking-tight transition-all duration-500",
                      on ? "text-lg sm:text-xl" : "text-lg sm:text-xl lg:text-[15px]",
                    )}
                  >
                    {trade.title}
                  </h3>
                  <p
                    className={cn(
                      "mt-2 text-sm leading-relaxed text-dim transition-[max-height,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]",
                      on
                        ? "max-h-44 opacity-100"
                        : "max-h-44 opacity-100 lg:max-h-0 lg:overflow-hidden lg:opacity-0",
                    )}
                  >
                    {trade.body}
                  </p>
                </div>
                <div
                  className={cn(
                    "relative mt-auto",
                    trade.well,
                    on ? "min-h-[9rem] flex-1" : "h-[6.75rem] lg:h-[8.5rem]",
                  )}
                >
                  <div
                    className={cn(
                      "absolute inset-y-3",
                      on ? "inset-x-8 sm:inset-x-10" : "inset-x-6 lg:inset-x-3",
                    )}
                  >
                    <Image
                      src={trade.src}
                      alt={trade.alt}
                      fill
                      sizes="(min-width: 1024px) 28vw, 90vw"
                      className="object-contain object-bottom"
                      quality={90}
                    />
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
