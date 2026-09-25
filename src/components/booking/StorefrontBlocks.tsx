"use client";

import { useMemo, useState } from "react";
import type { Messages } from "@/lib/i18n";
import {
  hasStorefrontBody,
  normalizeStorefront,
  type Storefront,
} from "@/lib/storefront";
import { cn } from "@/lib/utils";

type TabId = "about" | "expect" | "questions" | "policy" | "portfolio" | "quotes";

export function StorefrontBlocks({
  storefront,
  copy,
}: {
  storefront: Storefront;
  copy: Messages["book"];
}) {
  const page = normalizeStorefront(storefront);
  const tabs = useMemo(() => {
    const items: Array<{ id: TabId; label: string }> = [];
    if (page.about) items.push({ id: "about", label: copy.about });
    if (page.expectBody) items.push({ id: "expect", label: copy.expect });
    if (page.faqs.length > 0) items.push({ id: "questions", label: copy.questions });
    if (page.cancelPolicy) items.push({ id: "policy", label: copy.policy });
    if (page.portfolio.length > 0) items.push({ id: "portfolio", label: copy.portfolio });
    if (page.visitReviews.length > 0 || page.quotes.length > 0) {
      items.push({ id: "quotes", label: copy.quotes });
    }
    return items;
  }, [copy, page]);

  const [tab, setTab] = useState<TabId | null>(tabs[0]?.id ?? null);

  if (!hasStorefrontBody(page) || tabs.length === 0) return null;

  const active = tabs.some((item) => item.id === tab) ? tab : tabs[0].id;

  return (
    <div className="book-reveal min-w-0">
      <div
        role="tablist"
        aria-label="About this professional"
        className="-mx-1 flex gap-0 overflow-x-auto border-b border-line/60 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {tabs.map((item) => {
          const on = item.id === active;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setTab(item.id)}
              className={cn(
                "relative shrink-0 px-3.5 py-3 text-[13px] tracking-tight transition-colors sm:px-4 sm:text-sm",
                on
                  ? "font-medium text-paper"
                  : "text-dim hover:text-paper",
              )}
            >
              {item.label}
              <span
                aria-hidden
                className={cn(
                  "absolute inset-x-3 -bottom-px h-px transition-colors sm:inset-x-4",
                  on ? "bg-signal" : "bg-transparent",
                )}
              />
            </button>
          );
        })}
      </div>

      <div role="tabpanel" className="pt-5">
        {active === "about" && page.about ? (
          <p className="min-w-0 whitespace-pre-wrap break-words text-pretty text-[0.9375rem] leading-[1.65] text-dim">
            {page.about}
          </p>
        ) : null}

        {active === "expect" && page.expectBody ? (
          <p className="min-w-0 whitespace-pre-wrap break-words text-pretty text-[0.9375rem] leading-[1.65] text-dim">
            {page.expectBody}
          </p>
        ) : null}

        {active === "policy" && page.cancelPolicy ? (
          <p className="min-w-0 whitespace-pre-wrap break-words text-pretty text-[0.9375rem] leading-[1.65] text-dim">
            {page.cancelPolicy}
          </p>
        ) : null}

        {active === "portfolio" && page.portfolio.length > 0 ? (
          <ul className="grid grid-cols-2 gap-2.5 sm:gap-3">
            {page.portfolio.map((item, index) => (
              <li
                key={item.id ?? `${item.imageUrl}-${index}`}
                className="overflow-hidden rounded-xl bg-mist ring-1 ring-line/40"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={item.imageUrl}
                  alt={item.caption || "Portfolio"}
                  className="aspect-[4/5] w-full object-cover"
                  loading="lazy"
                />
                {item.caption ? (
                  <p className="px-2.5 py-2 text-xs text-dim">{item.caption}</p>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}

        {active === "quotes" &&
        (page.visitReviews.length > 0 || page.quotes.length > 0) ? (
          <ul className="space-y-3">
            {page.visitReviews.map((item, index) => (
              <li
                key={`vr-${item.attribution}-${index}`}
                className="rounded-xl bg-mist/80 px-4 py-3.5 ring-1 ring-line/30"
              >
                <p className="text-[0.8125rem] tracking-wide text-signal">
                  {"★".repeat(Math.max(1, Math.min(5, item.rating)))}
                  <span className="ms-1.5 text-dim">
                    {item.rating} out of 5
                  </span>
                </p>
                <p className="mt-2 min-w-0 text-pretty break-words text-[0.9375rem] leading-relaxed">
                  “{item.body}”
                </p>
                <p className="mt-2 text-sm text-dim">{item.attribution}</p>
              </li>
            ))}
            {page.quotes.map((item) => (
              <li
                key={`${item.attribution}-${item.quote.slice(0, 24)}`}
                className="rounded-xl bg-mist/80 px-4 py-3.5 ring-1 ring-line/30"
              >
                <p className="min-w-0 text-pretty break-words text-[0.9375rem] leading-relaxed">
                  “{item.quote}”
                </p>
                <p className="mt-2 min-w-0 break-words text-sm text-dim">
                  {item.attribution}
                  {item.detail ? ` · ${item.detail}` : ""}
                </p>
              </li>
            ))}
          </ul>
        ) : null}

        {active === "questions" && page.faqs.length > 0 ? (
          <div className="divide-y divide-line/50">
            {page.faqs.map((item) => (
              <details key={item.q} className="group py-0.5">
                <summary
                  className={cn(
                    "flex cursor-pointer list-none items-center justify-between gap-3 py-3.5 text-start text-[15px] font-medium",
                    "marker:content-none [&::-webkit-details-marker]:hidden",
                  )}
                >
                  <span className="min-w-0 flex-1 break-words">{item.q}</span>
                  <span
                    aria-hidden
                    className="flex h-6 w-6 shrink-0 items-center justify-center text-lg leading-none text-dim transition-transform duration-200 group-open:rotate-45"
                  >
                    +
                  </span>
                </summary>
                <p className="min-w-0 pb-3.5 pr-8 text-pretty break-words text-sm leading-relaxed text-dim">
                  {item.a}
                </p>
              </details>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
