import type { ReactNode } from "react";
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

  return (
    <section className="relative z-10 px-4 py-16 sm:px-6 lg:px-10 lg:py-24">
      <div className="mx-auto max-w-6xl">
        <p className="text-[10px] font-medium uppercase tracking-[0.24em] text-signal">
          {copy.tradeKicker}
        </p>
        <h2 className="font-display mt-3 max-w-2xl text-[clamp(1.7rem,4vw,2.85rem)] leading-[1.12] text-paper">
          {copy.ifTheyBook}
        </h2>

        <div className="mt-10 flex flex-col gap-4 lg:hidden">
          {trades.map((trade, index) => (
            <article
              key={trade.title}
              className={cn(
                "held-card flex flex-row items-stretch gap-4 overflow-hidden rounded-[1.5rem] px-3.5 py-3.5",
                "min-[420px]:gap-5 min-[420px]:px-4 min-[420px]:py-4 sm:rounded-[1.75rem]",
                "shadow-[0_12px_32px_-18px_rgba(7,26,49,0.28)] ring-1 ring-paper/[0.06]",
                trade.card,
              )}
            >
              <div
                className={cn(
                  "flex h-[5.1rem] w-[5.1rem] shrink-0 items-center justify-center rounded-[1.25rem] text-paper",
                  "min-[420px]:h-[5.6rem] min-[420px]:w-[5.6rem]",
                  "shadow-[inset_0_1px_0_rgba(255,255,255,0.7)] ring-1 ring-white/70",
                  trade.well,
                )}
              >
                {trade.mark}
              </div>
              <div className="flex min-w-0 flex-1 flex-col justify-center py-0.5">
                <p className="text-[10px] font-medium uppercase tracking-[0.22em] text-signal">
                  {String(index + 1).padStart(2, "0")}
                </p>
                <h3 className="text-[1.08rem] font-semibold leading-snug tracking-tight min-[420px]:text-lg">
                  {trade.title}
                </h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-dim min-[420px]:text-sm">
                  {trade.body}
                </p>
              </div>
            </article>
          ))}
        </div>

        <div className="trade-rail mt-10 hidden h-[32rem] lg:flex">
          {trades.map((trade) => (
            <article
              key={trade.title}
              tabIndex={0}
              className="trade-pane held-card flex min-w-0 cursor-pointer flex-col overflow-hidden rounded-[1.75rem] outline-none ring-1 ring-transparent focus-visible:ring-paper/20"
            >
              <div className="flex min-h-0 flex-1 flex-col px-6 pb-2 pt-6">
                <h3 className="trade-title font-semibold leading-snug tracking-tight">
                  {trade.title}
                </h3>
                <p className="trade-body mt-2 overflow-hidden text-sm leading-relaxed text-dim">
                  {trade.body}
                </p>
              </div>
              <div className={cn("trade-well relative mt-auto", trade.well)}>
                <div className="absolute inset-0 flex items-end justify-center pb-6 text-paper">
                  <span className="trade-mark origin-bottom">{trade.mark}</span>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
