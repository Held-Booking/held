"use client";

import { useState } from "react";
import { Reveal } from "@/components/fx/Reveal";
import type { Messages } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function FeatureAccordion({ copy }: { copy: Messages["home"] }) {
  const items = [
    { q: copy.featLinkQ, a: copy.featLinkA },
    { q: copy.featHoursQ, a: copy.featHoursA },
    { q: copy.featPkgQ, a: copy.featPkgA },
    { q: copy.featWaQ, a: copy.featWaA },
    { q: copy.featCutQ, a: copy.featCutA },
  ];
  const [open, setOpen] = useState(0);

  return (
    <section className="relative z-10 px-3 py-10 sm:px-6 lg:px-10 lg:py-16">
      <Reveal className="held-shell mx-auto max-w-3xl overflow-hidden rounded-[1.75rem] px-4 py-8 sm:rounded-[2.25rem] sm:px-8 sm:py-10">
        <ul className="divide-y divide-line border-y border-line">
          {items.map((item, i) => {
            const on = open === i;
            return (
              <li key={item.q}>
                <button
                  type="button"
                  onClick={() => setOpen(i)}
                  aria-expanded={on}
                  className="flex w-full items-start justify-between gap-4 py-5 text-start"
                >
                  <span className="min-w-0">
                    <span
                      className={cn(
                        "block text-lg font-semibold tracking-tight sm:text-xl",
                        on ? "text-paper" : "text-dim",
                      )}
                    >
                      {item.q}
                    </span>
                    <span
                      className={cn(
                        "grid transition-[grid-template-rows] duration-300",
                        on ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
                      )}
                    >
                      <span className="overflow-hidden">
                        <span className="mt-2 block text-sm leading-relaxed text-dim sm:text-base">
                          {item.a}
                        </span>
                      </span>
                    </span>
                  </span>
                  <span
                    aria-hidden
                    className={cn(
                      "mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line text-lg leading-none text-signal",
                      on && "rotate-45",
                    )}
                  >
                    +
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </Reveal>
    </section>
  );
}
