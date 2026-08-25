"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { NationFlag } from "@/components/brand/NationFlags";
import { GlobeIcon, PeopleIcon } from "@/components/brand/ProductIcons";
import { PaystackMark } from "@/components/brand/ToolMarks";
import { Reveal } from "@/components/fx/Reveal";
import type { Messages } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function SplitStory({ copy }: { copy: Messages["home"] }) {
  const items = [
    {
      title: copy.whoTitle,
      body: copy.whoBody,
      icon: "who" as const,
    },
    {
      title: copy.moneyTitle,
      body: copy.moneyBody,
      icon: "money" as const,
    },
    {
      title: copy.whereTitle,
      body: copy.whereBody,
      icon: "where" as const,
    },
  ];
  const [open, setOpen] = useState(0);
  const current = items[open] ?? items[0];

  return (
    <section className="relative z-10 px-3 py-10 sm:px-6 lg:px-10 lg:py-20">
      <Reveal className="held-shell mx-auto max-w-6xl overflow-hidden rounded-[1.75rem] px-4 py-8 sm:rounded-[2.25rem] sm:px-8 sm:py-12 lg:rounded-[2.75rem] lg:px-12 lg:py-14">
        <p className="flex items-center gap-2 text-sm font-semibold text-paper">
          <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-signal text-white">
            <PeopleIcon size={15} />
          </span>
          {copy.stageKicker}
        </p>
        <h2 className="font-display mt-4 max-w-xl text-[clamp(1.7rem,4vw,2.85rem)] leading-[1.12] text-paper">
          {copy.controlTitle}
        </h2>

        <div className="mt-8 grid items-stretch gap-8 lg:mt-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12">
          <ul className="divide-y divide-line border-y border-line">
            {items.map((item, i) => {
              const on = open === i;
              return (
                <li key={item.title}>
                  <button
                    type="button"
                    onClick={() => setOpen(i)}
                    aria-expanded={on}
                    className="flex w-full items-start gap-3 py-5 text-start sm:gap-4 sm:py-6"
                  >
                    <span
                      className={cn(
                        "mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                        on ? "bg-signal/10 text-signal" : "text-dim",
                      )}
                    >
                      <RowIcon id={item.icon} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span
                        className={cn(
                          "block text-[17px] font-semibold tracking-tight sm:text-xl",
                          on ? "text-paper" : "text-dim",
                        )}
                      >
                        {item.title}
                      </span>
                      <span
                        className={cn(
                          "grid transition-[grid-template-rows] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]",
                          on ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
                        )}
                      >
                        <span className="overflow-hidden">
                          <span className="mt-2 block text-sm leading-relaxed text-dim sm:text-base">
                            {item.body}
                          </span>
                        </span>
                      </span>
                    </span>
                    <span
                      aria-hidden
                      className={cn(
                        "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-sm",
                        on
                          ? "border-paper bg-paper text-void"
                          : "border-line text-dim",
                      )}
                    >
                      {on ? "↓" : "↗"}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          <div className="sched-visual flex min-h-[24rem] flex-col overflow-hidden rounded-[1.5rem] p-4 sm:min-h-[26rem] sm:rounded-[1.85rem] sm:p-5">
            <AnimatePresence mode="wait">
              <motion.div
                key={current.icon}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                className="flex min-h-0 flex-1 flex-col"
              >
                <PagePreview kind={current.icon} copy={copy} />
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </Reveal>
    </section>
  );
}

function PagePreview({
  kind,
  copy,
}: {
  kind: "who" | "money" | "where";
  copy: Messages["home"];
}) {
  if (kind === "money") {
    return (
      <div className="flex h-full min-h-0 flex-col justify-center overflow-hidden rounded-[1.15rem] bg-void-2 p-4 sm:p-5">
        <p className="flex items-center gap-2 text-sm font-semibold text-paper">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white ring-1 ring-line">
            <PaystackMark size={16} />
          </span>
          {copy.tabPay}
        </p>
        <p className="mt-4 text-xs text-dim">{copy.pkg}</p>
        <p className="mt-1 text-lg font-semibold text-paper">Session</p>
        <div className="mt-5 flex items-center justify-between rounded-2xl bg-paper px-4 py-3 text-void">
          <span className="text-[10px] font-medium uppercase tracking-[0.16em]">
            {copy.dueNow}
          </span>
          <span className="text-xl font-medium tracking-tight">30%</span>
        </div>
        <p className="mt-4 text-sm leading-relaxed text-dim">{copy.step3d}</p>
      </div>
    );
  }

  if (kind === "where") {
    return (
      <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-[1.15rem] bg-void-2 p-4 sm:p-5">
        <p className="flex items-center gap-2 text-sm font-semibold text-signal">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-signal/10">
            <GlobeIcon />
          </span>
          {copy.whereTitle}
        </p>
        <ul className="mt-4 min-h-0 flex-1 space-y-2 overflow-auto pr-0.5">
          {(
            [
              ["NG", "Nigeria"],
              ["GH", "Ghana"],
              ["KE", "Kenya"],
              ["ZA", "South Africa"],
              ["CI", "Côte d’Ivoire"],
            ] as const
          ).map(([code, name]) => (
            <li
              key={code}
              className="flex items-center gap-3 rounded-xl border border-line bg-void px-3 py-2 text-sm font-medium"
            >
              <NationFlag code={code} />
              {name}
            </li>
          ))}
        </ul>
      </div>
    );
  }

  const who = [
    copy.tradePhoto,
    copy.tradeBeauty,
    copy.tradeTutor,
    copy.tradeTech,
    copy.tradeBarber,
    copy.tradeFit,
  ];

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-[1.15rem] bg-void-2 p-4 sm:p-5">
      <p className="flex items-center gap-2 text-sm font-semibold text-signal">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-signal/10">
          <PeopleIcon />
        </span>
        {copy.featLinkQ}
      </p>
      <div className="mt-4 rounded-2xl border border-line bg-void px-4 py-3">
        <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-signal">
          bookheld.app
        </p>
        <p className="mt-1 truncate text-base font-medium">/book/kade</p>
      </div>
      <ul className="mt-3 min-h-0 flex-1 space-y-1.5 overflow-auto">
        {who.map((label) => (
          <li
            key={label}
            className="flex items-center gap-3 rounded-xl border border-line px-3 py-1.5 text-sm"
          >
            <span className="h-2 w-2 shrink-0 rounded-full bg-signal" />
            {label}
          </li>
        ))}
      </ul>
    </div>
  );
}

function RowIcon({ id }: { id: "who" | "money" | "where" }) {
  if (id === "money") return <PaystackMark size={16} />;
  if (id === "where") return <GlobeIcon />;
  return <PeopleIcon />;
}
