"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { BookBar } from "@/components/booking/BookBar";
import { StorefrontBlocks } from "@/components/booking/StorefrontBlocks";
import { HoldTimer } from "@/components/booking/HoldTimer";
import { SiteHeader } from "@/components/marketing/SiteHeader";
import { holdDeadline } from "@/lib/hold";
import { intakeReady } from "@/lib/intake";
import { isPeakSlot, resolveDeposit } from "@/lib/deposit-rules";
import { depositAmount } from "@/lib/money";
import { phoneLooksValid } from "@/lib/phone";
import { timeToMinutes } from "@/lib/schedule";
import { instantFromZoned } from "@/lib/timezone";
import type { TimeSlot } from "@/lib/slots";
import { PAYSTACK_COUNTRIES } from "@/lib/gateways";
import type { Locale, Messages } from "@/lib/i18n";
import { fill } from "@/lib/i18n";
import type { ListingKind } from "@/lib/listing-kind";
import { meetingPlace } from "@/lib/meeting-kind";
import { moneyLabel, type ClientQuote } from "@/lib/fx";
import { isRepeating, type RepeatKind } from "@/lib/series-kind";
import type { VendorPage } from "@/lib/vendor-page";
import { normalizeStorefront } from "@/lib/storefront";
import { cn, formatMoney } from "@/lib/utils";
import { whatsappUrl } from "@/lib/whatsapp";

type SeriesDate = { date: string; start: string; when: string };

function repeatCopy(kind: RepeatKind | null | undefined, copy: Messages["book"]) {
  if (kind === "daily") return copy.repeatsDaily;
  if (kind === "biweekly") return copy.repeatsBiweekly;
  if (kind === "monthly") return copy.repeatsMonthly;
  if (kind === "weekly") return copy.repeatsWeekly;
  return "";
}

const emptyPanel =
  "book-reveal mt-4 rounded-2xl bg-mist/70 px-4 py-6 text-sm leading-relaxed text-dim";

const choiceIdle =
  "bg-mist/70 text-paper transition-[background-color,color,box-shadow,transform] duration-200 hover:bg-mist";
const choiceOn =
  "bg-signal text-white shadow-[0_12px_28px_-16px_rgba(11,99,246,0.65)]";

export function BookingSurface({
  page,
  lang,
  copy,
  nav,
  initialPkg,
  initialDate,
  initialStart,
  initialQuote,
}: {
  page: VendorPage;
  lang: Locale;
  copy: Messages["book"];
  nav?: Messages["nav"];
  initialPkg?: string;
  initialDate?: string;
  initialStart?: string;
  initialQuote?: ClientQuote | null;
}) {
  const storefront = normalizeStorefront(page.storefront);
  const [pkg, setPkg] = useState(initialPkg || page.packages[0]?.id || "");
  const [mode, setMode] = useState<"all" | ListingKind>("all");
  const [cat, setCat] = useState("all");
  const [day, setDay] = useState(initialDate || page.days[0]?.id || "");
  const [slot, setSlot] = useState("");
  const [slots, setSlots] = useState<TimeSlot[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(
    Boolean((initialPkg || page.packages[0]) && (initialDate || page.days[0])),
  );
  const [slotsError, setSlotsError] = useState(false);
  const appliedStart = useRef(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [policyOk, setPolicyOk] = useState(!storefront.cancelPolicy);
  const [payError, setPayError] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);
  const [extending, setExtending] = useState(false);
  const [hold, setHold] = useState<{
    bookingId: string;
    holdToken: string;
    holdUntil: string;
  } | null>(null);
  const [slotsEpoch, setSlotsEpoch] = useState(0);
  const [series, setSeries] = useState<{
    dates: SeriesDate[];
    count: number;
    kind: RepeatKind;
  } | null>(null);
  const [seriesLoading, setSeriesLoading] = useState(false);
  const [seriesError, setSeriesError] = useState<string | null>(null);
  const [quote, setQuote] = useState<ClientQuote | null>(initialQuote ?? null);
  const [returningFor, setReturningFor] = useState<string | null>(null);
  const emailKey = email.trim().toLowerCase();
  const isReturning = Boolean(returningFor && returningFor === emailKey);
  const [step, setStep] = useState(() => {
    if (initialPkg && initialDate) return 3;
    if (initialPkg) return 2;
    return 1;
  });
  const totalSteps = 4;

  useEffect(() => {
    let live = true;
    fetch(`/api/client-quote?currency=${encodeURIComponent(page.currency)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (live && data) setQuote(data as ClientQuote);
      })
      .catch(() => {
        // Keep the server quote so prices stay in the studio currency.
      });
    return () => {
      live = false;
    };
  }, [page.currency]);

  const priceLabel = (amount: number) =>
    moneyLabel(amount, quote, formatMoney, page.currency);
  const studioLabel = (amount: number) => formatMoney(amount, page.currency);
  const depositsClosed = !page.paymentsOn;
  const closedCopy = page.isDemo
    ? copy.demoOnly
    : !page.planLive
      ? copy.pausedPlan
      : page.bankReady
        ? copy.notOpen
        : copy.needBank;
  const contactUrl = whatsappUrl(
    page.whatsapp,
    `Hi ${page.name}, I want to book on your Held page.`,
    page.country,
  );

  const selected = useMemo(
    () => page.packages.find((item) => item.id === pkg) ?? page.packages[0],
    [pkg, page.packages],
  );
  const hasModes = useMemo(() => {
    let appointments = 0;
    let services = 0;
    for (const item of page.packages) {
      if (item.listingKind === "service") services += 1;
      else appointments += 1;
    }
    return appointments > 0 && services > 0;
  }, [page.packages]);
  const listingTabs = useMemo(() => {
    if (!hasModes) return [];
    return [
      { id: "all" as const, label: copy.allPackages },
      { id: "appointment" as const, label: copy.appointments },
      { id: "service" as const, label: copy.services },
    ];
  }, [copy.allPackages, copy.appointments, copy.services, hasModes]);
  const modePackages = useMemo(() => {
    if (!hasModes || mode === "all") return page.packages;
    return page.packages.filter((item) => item.listingKind === mode);
  }, [hasModes, mode, page.packages]);
  const hasCats = page.categories.length > 0;
  const uncategorized = useMemo(
    () => modePackages.filter((item) => !item.categoryId),
    [modePackages],
  );
  const categoryTabs = useMemo(() => {
    if (!hasCats) return [];
    const used = new Set(
      modePackages
        .map((item) => item.categoryId)
        .filter((id): id is string => Boolean(id)),
    );
    const items = [
      { id: "all", label: copy.allPackages },
      ...page.categories
        .filter((item) => used.has(item.id))
        .map((item) => ({
          id: item.id,
          label: `${item.icon ? `${item.icon} ` : ""}${item.name}`,
        })),
    ];
    if (uncategorized.length) {
      items.push({ id: "other", label: copy.otherPackages });
    }
    return items.length > 1 ? items : [];
  }, [
    copy.allPackages,
    copy.otherPackages,
    hasCats,
    modePackages,
    page.categories,
    uncategorized.length,
  ]);
  const packageGroups = useMemo(() => {
    if (!hasCats || cat !== "all" || categoryTabs.length === 0) {
      const items =
        !hasCats || cat === "all" || categoryTabs.length === 0
          ? modePackages
          : cat === "other"
            ? uncategorized
            : modePackages.filter((item) => item.categoryId === cat);
      return [{ id: "flat", title: null as string | null, items }];
    }
    const blocks = page.categories
      .map((item) => ({
        id: item.id,
        title: `${item.icon ? `${item.icon} ` : ""}${item.name}`,
        items: modePackages.filter((pack) => pack.categoryId === item.id),
      }))
      .filter((block) => block.items.length > 0);
    if (uncategorized.length) {
      blocks.push({
        id: "other",
        title: copy.otherPackages,
        items: uncategorized,
      });
    }
    return blocks;
  }, [
    cat,
    categoryTabs.length,
    copy.otherPackages,
    hasCats,
    modePackages,
    page.categories,
    uncategorized,
  ]);

  useEffect(() => {
    const ids = packageGroups.flatMap((block) => block.items.map((item) => item.id));
    if (ids.length > 0 && !ids.includes(pkg)) setPkg(ids[0]);
  }, [packageGroups, pkg]);
  const dayLabel = page.days.find((item) => item.id === day)?.label ?? "";
  const slotLabel = slots.find((item) => item.start === slot)?.label ?? "";
  const repeating =
    page.growth && isRepeating(selected?.repeatKind, selected?.repeatCount ?? 1);
  const visitCount = repeating ? (series?.count ?? selected?.repeatCount ?? 1) : 1;
  const depositPreview = (() => {
    if (!selected) return { amount: 0, percent: 0 };
    if (!day || !slot) {
      return {
        amount: depositAmount(selected.price, selected.depositPercent) * visitCount,
        percent: selected.depositPercent,
      };
    }
    try {
      const startMin = timeToMinutes(slot);
      const startsAt = instantFromZoned(day, startMin, page.timezone);
      const hoursUntilStart =
        (startsAt.getTime() - Date.now()) / (60 * 60 * 1000);
      const resolved = resolveDeposit({
        priceCents: Math.round(selected.price * 100),
        depositPercent: selected.depositPercent,
        depositShortLeadPercent: selected.depositShortLeadPercent,
        shortLeadDays: selected.shortLeadDays,
        depositReturningPercent: selected.depositReturningPercent,
        depositPeakPercent: selected.depositPeakPercent,
        hoursUntilStart,
        isReturning,
        isPeak: isPeakSlot(startsAt, page.timezone),
      });
      return {
        amount: (resolved.cents / 100) * visitCount,
        percent: resolved.percent,
      };
    } catch {
      return {
        amount: depositAmount(selected.price, selected.depositPercent) * visitCount,
        percent: selected.depositPercent,
      };
    }
  })();
  const deposit = depositPreview.amount;
  const depositPercentShown = depositPreview.percent;
  const rest = selected
    ? Math.max(0, selected.price * visitCount - deposit)
    : 0;
  const canPay = Boolean(
    selected &&
      day &&
      slot &&
      name.trim().length >= 2 &&
      email.includes("@") &&
      phoneLooksValid(phone) &&
      intakeReady(selected.intake, answers) &&
      policyOk &&
      page.paymentsOn &&
      (!repeating || (series && series.dates.length > 0 && !seriesError)),
  );

  async function pay() {
    if (!selected || !canPay || paying) return;
    setPayError(null);
    setPaying(true);
    try {
      let current = hold;
      if (!current) {
        const res = await fetch("/api/checkout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            slug: page.slug,
            serviceId: selected.id,
            date: day,
            start: slot,
            name: name.trim(),
            email: email.trim(),
            phone: phone.trim(),
            intake: answers,
          }),
        });
        const data = (await res.json()) as {
          bookingId?: string;
          holdToken?: string;
          holdUntil?: string;
          error?: string;
        };
        if (!res.ok || !data.bookingId || !data.holdToken || !data.holdUntil) {
          setPayError(data.error ?? "Could not hold this time.");
          setPaying(false);
          return;
        }
        current = {
          bookingId: data.bookingId,
          holdToken: data.holdToken,
          holdUntil: data.holdUntil,
        };
        setHold(current);
      }

      const res = await fetch("/api/checkout/pay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId: current.bookingId,
          holdToken: current.holdToken,
        }),
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        if (res.status === 410) {
          await releaseHold();
          return;
        }
        setPayError(data.error ?? "Could not start payment.");
        setPaying(false);
        return;
      }
      window.location.href = data.url;
    } catch {
      setPayError("Could not start payment.");
      setPaying(false);
    }
  }

  async function extendHold() {
    if (!hold || extending) return;
    setExtending(true);
    setPayError(null);
    try {
      const res = await fetch(`/api/checkout/hold/${hold.bookingId}/extend`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ holdToken: hold.holdToken }),
      });
      const data = (await res.json()) as { holdUntil?: string; error?: string };
      if (!res.ok || !data.holdUntil) {
        if (res.status === 410) {
          await releaseHold();
          return;
        }
        setPayError(data.error ?? "Could not extend this hold.");
        return;
      }
      setHold({ ...hold, holdUntil: data.holdUntil });
    } catch {
      setPayError("Could not extend this hold.");
    } finally {
      setExtending(false);
    }
  }

  async function releaseHold() {
    const current = hold;
    setHold(null);
    setPaying(false);
    setExtending(false);
    setPayError(copy.holdEnded);
    setSlotsEpoch((n) => n + 1);
    if (current) {
      void fetch(`/api/checkout/hold/${current.bookingId}/release`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ holdToken: current.holdToken }),
      }).catch(() => undefined);
    }
  }

  useEffect(() => {
    setSlot("");
    if (!selected || !day) {
      setSlots([]);
      return;
    }

    let cancelled = false;
    setSlotsLoading(true);
    setSlotsError(false);

    fetch(
      `/api/availability?slug=${encodeURIComponent(page.slug)}&date=${day}&duration=${selected.durationMin}`,
    )
      .then(async (res) => {
        const data = (await res.json()) as { slots?: TimeSlot[]; error?: string };
        if (!res.ok) throw new Error(data.error || "slots");
        return data;
      })
      .then((data: { slots?: TimeSlot[] }) => {
        if (cancelled) return;
        const next = data.slots ?? [];
        setSlots(next);
        if (
          !appliedStart.current &&
          initialStart &&
          next.some((item) => item.start === initialStart)
        ) {
          appliedStart.current = true;
          setSlot(initialStart);
          setStep(4);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSlots([]);
          setSlotsError(true);
        }
      })
      .finally(() => {
        if (!cancelled) setSlotsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [page.slug, day, selected, slotsEpoch, initialStart]);

  useEffect(() => {
    if (
      !selected?.depositReturningPercent ||
      !day ||
      !slot ||
      !emailKey.includes("@")
    ) {
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({
        slug: page.slug,
        email: emailKey,
        serviceId: selected.id,
        date: day,
        start: slot,
      });
      fetch(`/api/deposit-preview?${params.toString()}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { isReturning?: boolean } | null) => {
          if (!cancelled) {
            setReturningFor(data?.isReturning ? emailKey : null);
          }
        })
        .catch(() => {
          if (!cancelled) setReturningFor(null);
        });
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    day,
    emailKey,
    page.slug,
    selected?.depositReturningPercent,
    selected?.id,
    slot,
  ]);

  useEffect(() => {
    if (hold) return;
    if (!selected || !day || !slot || !repeating) {
      setSeries(null);
      setSeriesError(null);
      setSeriesLoading(false);
      return;
    }
    let cancelled = false;
    setSeries(null);
    setSeriesLoading(true);
    setSeriesError(null);
    fetch(
      `/api/series/preview?slug=${encodeURIComponent(page.slug)}&serviceId=${encodeURIComponent(selected.id)}&date=${day}&start=${encodeURIComponent(slot)}`,
    )
      .then((res) => res.json())
      .then(
        (data: {
          dates?: SeriesDate[];
          count?: number;
          kind?: RepeatKind;
          repeating?: boolean;
          error?: string;
        }) => {
          if (cancelled) return;
          if (data.error || !data.dates?.length) {
            setSeries(null);
            setSeriesError(
              data.error ??
                fill(copy.seriesMiss, { count: selected.repeatCount }),
            );
            return;
          }
          setSeries({
            dates: data.dates,
            count: data.count ?? data.dates.length,
            kind: data.kind ?? selected.repeatKind ?? "weekly",
          });
        },
      )
      .catch(() => {
        if (!cancelled) {
          setSeries(null);
          setSeriesError(fill(copy.seriesMiss, { count: selected.repeatCount }));
        }
      })
      .finally(() => {
        if (!cancelled) setSeriesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [page.slug, selected, day, slot, repeating, hold, copy.seriesMiss]);

  useEffect(() => {
    if (!hold) return;
    if (paying) return;
    const left = holdDeadline(hold.holdUntil) - Date.now();
    if (left <= 0) {
      void releaseHold();
      return;
    }
    const id = window.setTimeout(() => {
      void releaseHold();
    }, left);
    return () => window.clearTimeout(id);
  }, [hold, paying]);

  const stepTitle =
    step === 1
      ? copy.choose
      : step === 2
        ? copy.pickDay
        : step === 3
          ? copy.pickTime
          : depositsClosed
            ? copy.closedTitle
            : copy.payReserve;

  const canContinue =
    step === 1
      ? Boolean(selected)
      : step === 2
        ? Boolean(day)
        : step === 3
          ? Boolean(slot)
          : false;

  function goBack() {
    if (hold || step <= 1) return;
    setStep((n) => Math.max(1, n - 1));
  }

  function goNext() {
    if (!canContinue || step >= totalSteps) return;
    setStep((n) => Math.min(totalSteps, n + 1));
  }

  const hasStorefront = Boolean(
    storefront.about ||
      storefront.expectBody ||
      storefront.cancelPolicy ||
      storefront.faqs.length ||
      storefront.portfolio.length ||
      storefront.quotes.length ||
      storefront.visitReviews.length,
  );

  return (
    <main className="book-page relative min-h-dvh overflow-x-hidden bg-void text-paper">
      {page.isDemo ? (
        <SiteHeader lang={lang} labels={nav} />
      ) : (
        <BookBar
          lang={lang}
          mark={page.showHeldMark}
          yours={page.growth ? copy.yours : undefined}
        />
      )}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[28rem] bg-[radial-gradient(ellipse_at_top,rgba(11,99,246,0.1),transparent_58%)]" />
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,transparent_0%,var(--void)_78%)]" />

      <div
        className={cn(
          "relative z-10 mx-auto w-full min-w-0 max-w-6xl px-4 held-below-nav sm:px-6 lg:px-8",
          page.isDemo
            ? "pb-[calc(6.75rem+env(safe-area-inset-bottom))] md:pb-16"
            : "pb-[calc(7rem+env(safe-area-inset-bottom))] md:pb-20",
        )}
      >
        <header className="book-reveal flex min-w-0 flex-col items-center gap-5 text-center sm:gap-6 lg:flex-row lg:items-end lg:gap-8 lg:text-start">
          {page.photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={page.photo}
              alt={page.name}
              className="h-24 w-24 shrink-0 rounded-[1.65rem] object-cover shadow-[0_20px_40px_-24px_rgba(11,99,246,0.5)] sm:h-28 sm:w-28"
            />
          ) : (
            <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-[1.65rem] bg-mist font-display text-3xl text-signal sm:h-28 sm:w-28 sm:text-4xl">
              {page.name.slice(0, 1).toUpperCase()}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-medium uppercase tracking-[0.26em] text-signal">
              {page.name}
            </p>
            {page.rating && page.rating.count > 0 ? (
              <p className="mt-2 inline-flex items-center gap-1.5 text-sm text-dim">
                <span className="font-medium text-paper" aria-hidden>
                  ★ {Math.round(page.rating.average * 10) / 10}
                </span>
                <span>
                  from {page.rating.count}{" "}
                  {page.rating.count === 1 ? "review" : "reviews"}
                </span>
              </p>
            ) : null}
            <h1 className="mt-2 max-w-full break-words font-display text-[clamp(1.75rem,4.5vw,2.85rem)] leading-[1.08] tracking-[-0.025em]">
              {storefront.heroLine || page.name}
            </h1>
            <p className="mt-3 max-w-2xl text-pretty break-words text-sm leading-relaxed text-dim sm:text-[0.95rem]">
              {page.blurb}
            </p>
          </div>
        </header>

        <div
          className={cn(
            "mt-10 grid gap-8 sm:mt-12 lg:gap-10",
            hasStorefront
              ? "lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.18fr)] lg:items-start"
              : "",
          )}
        >
          {hasStorefront ? (
            <aside className="min-w-0 lg:sticky lg:top-[5.25rem]">
              <StorefrontBlocks storefront={storefront} copy={copy} />
            </aside>
          ) : null}

          <section className="book-reveal min-w-0 rounded-[1.65rem] bg-[color-mix(in_srgb,var(--void-2)_88%,white)] p-5 shadow-[0_1px_2px_rgba(7,26,49,0.04),0_24px_48px_-36px_rgba(7,26,49,0.28)] ring-1 ring-line/50 sm:rounded-[1.85rem] sm:p-7">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-signal">
                  {fill(copy.stepOf, {
                    current: String(step),
                    total: String(totalSteps),
                  })}
                </p>
                <h2 className="mt-1.5 text-lg font-medium tracking-tight sm:text-xl">
                  {stepTitle}
                </h2>
              </div>
              {step > 1 ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    goBack();
                  }}
                  disabled={Boolean(hold)}
                  className="shrink-0 rounded-full border border-line/80 bg-void px-3.5 py-1.5 text-sm text-paper transition hover:border-paper/25 hover:bg-mist disabled:opacity-40"
                >
                  {copy.stepBack}
                </button>
              ) : null}
            </div>

            <div className="mt-4 flex gap-1.5" aria-hidden>
              {Array.from({ length: totalSteps }, (_, i) => (
                <span
                  key={i}
                  className={cn(
                    "h-0.5 flex-1 rounded-full transition-colors duration-300",
                    i < step ? "bg-signal" : "bg-line/80",
                  )}
                />
              ))}
            </div>

            {(step > 1 && selected) || (step > 2 && day) || (step > 3 && slot) ? (
              <div className="mt-4 flex flex-wrap gap-2 text-xs text-dim">
                {selected ? (
                  <button
                    type="button"
                    disabled={Boolean(hold)}
                    onClick={() => {
                      if (hold) return;
                      setStep(1);
                    }}
                    className="rounded-full bg-mist/90 px-3 py-1.5 transition hover:text-paper disabled:opacity-40"
                  >
                    {selected.name}
                  </button>
                ) : null}
                {step > 2 && dayLabel ? (
                  <button
                    type="button"
                    disabled={Boolean(hold)}
                    onClick={() => {
                      if (hold) return;
                      setStep(2);
                    }}
                    className="rounded-full bg-mist/90 px-3 py-1.5 transition hover:text-paper disabled:opacity-40"
                  >
                    {dayLabel}
                  </button>
                ) : null}
                {step > 3 && slotLabel ? (
                  <button
                    type="button"
                    disabled={Boolean(hold)}
                    onClick={() => {
                      if (hold) return;
                      setStep(3);
                    }}
                    className="rounded-full bg-mist/90 px-3 py-1.5 transition hover:text-paper disabled:opacity-40"
                  >
                    {slotLabel}
                  </button>
                ) : null}
              </div>
            ) : null}

            <div className="mt-6">
              {depositsClosed ? (
                <div className="mb-5 rounded-2xl bg-mist/80 px-4 py-3 text-sm leading-relaxed text-dim">
                  <p className="font-medium text-paper">{copy.depositsClosedBanner}</p>
                  <p className="mt-1">{closedCopy}</p>
                  {contactUrl ? (
                    <a
                      href={contactUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-2 inline-flex text-signal hover:underline"
                    >
                      {copy.messagePro}
                    </a>
                  ) : null}
                </div>
              ) : null}
              {step === 1 ? (
                <div>
                  {page.packages.length === 0 ? (
                    <p className={emptyPanel}>{copy.noPackages}</p>
                  ) : (
                    <>
                      {listingTabs.length > 0 ? (
                        <div className="-mx-1 mb-3 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                          {listingTabs.map((item) => {
                            const on = item.id === mode;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => {
                                  if (hold) return;
                                  setMode(item.id);
                                  setCat("all");
                                }}
                                className={cn(
                                  "min-h-10 shrink-0 rounded-full px-3.5 text-sm font-medium",
                                  on ? choiceOn : choiceIdle,
                                )}
                              >
                                {item.label}
                              </button>
                            );
                          })}
                        </div>
                      ) : null}
                      {categoryTabs.length > 0 ? (
                        <div className="-mx-1 mb-4 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                          {categoryTabs.map((item) => {
                            const on = item.id === cat;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => {
                                  if (hold) return;
                                  setCat(item.id);
                                }}
                                className={cn(
                                  "min-h-10 shrink-0 rounded-full px-3.5 text-sm",
                                  on ? choiceOn : choiceIdle,
                                )}
                              >
                                {item.label}
                              </button>
                            );
                          })}
                        </div>
                      ) : null}
                      <div className="grid gap-4 text-start">
                        {packageGroups.map((block) => (
                          <div key={block.id}>
                            {block.title ? (
                              <p className="mb-2 text-sm font-medium">{block.title}</p>
                            ) : null}
                            <div className="grid gap-2 sm:grid-cols-1">
                              {block.items.map((item) => {
                                const on = item.id === pkg;
                                return (
                                  <button
                                    key={item.id}
                                    type="button"
                                    onClick={() => {
                                      if (hold) return;
                                      setPkg(item.id);
                                      setStep(2);
                                    }}
                                    className={cn(
                                      "flex min-h-[3.75rem] flex-col gap-1 rounded-2xl px-4 py-3.5 text-start sm:flex-row sm:items-center sm:justify-between",
                                      on
                                        ? "bg-[#e8f1ff] text-paper shadow-[0_10px_28px_-18px_rgba(11,99,246,0.45)] ring-1 ring-signal/30"
                                        : cn(choiceIdle, "ring-1 ring-transparent"),
                                    )}
                                  >
                                    <span className="min-w-0">
                                      <span className="block text-[0.95rem] font-medium">
                                        {item.name}
                                      </span>
                                      <span className="mt-0.5 block text-sm text-dim">
                                        {item.detail}
                                        {page.growth && item.sessionCount > 1
                                          ? ` · ${fill(copy.sessions, { count: item.sessionCount })}`
                                          : ""}
                                        {page.growth &&
                                        isRepeating(item.repeatKind, item.repeatCount)
                                          ? ` · ${repeatCopy(item.repeatKind, copy)} · ${fill(copy.seriesVisits, { count: item.repeatCount })}`
                                          : ""}
                                        {meetingPlace(
                                          page.growth ? item.meetingKind : null,
                                          item.location,
                                        )
                                          ? ` · ${meetingPlace(page.growth ? item.meetingKind : null, item.location)}`
                                          : ""}
                                        {item.note ? ` · ${item.note}` : ""}
                                      </span>
                                    </span>
                                    <span className="shrink-0 font-display text-xl tracking-tight sm:text-lg">
                                      {priceLabel(item.price)}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              ) : null}

              {step === 2 ? (
                <div>
                  {page.days.length === 0 ? (
                    <p className={emptyPanel}>{copy.noDays}</p>
                  ) : (
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {page.days.map((item) => {
                        const on = item.id === day;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              if (hold) return;
                              setDay(item.id);
                              setStep(3);
                            }}
                            className={cn(
                              "min-h-14 rounded-2xl px-3 text-sm font-medium",
                              on ? choiceOn : choiceIdle,
                            )}
                          >
                            {item.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : null}

              {step === 3 ? (
                <div>
                  <p className="mb-3 text-xs text-dim">
                    {fill(copy.timesIn, { zone: page.timezone })}
                  </p>
                  {slotsLoading ? (
                    <p className={emptyPanel}>{copy.loading}</p>
                  ) : slotsError ? (
                    <p className={emptyPanel}>
                      {copy.timesFailed}
                      <button
                        type="button"
                        onClick={() => setSlotsEpoch((n) => n + 1)}
                        className="mt-2 block w-full text-paper/80 underline-offset-2 hover:underline"
                      >
                        {copy.timesRetry}
                      </button>
                    </p>
                  ) : slots.length === 0 ? (
                    <p className={emptyPanel}>
                      {copy.noTimes}
                      {page.days.length > 0 ? (
                        <button
                          type="button"
                          onClick={() => setStep(2)}
                          className="mt-2 block w-full text-paper/80 underline-offset-2 hover:underline"
                        >
                          {copy.pickDay}
                        </button>
                      ) : null}
                    </p>
                  ) : (
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                      {slots.map((item) => {
                        const on = item.start === slot;
                        return (
                          <button
                            key={item.start}
                            type="button"
                            onClick={() => {
                              if (hold) return;
                              setSlot(item.start);
                              setStep(4);
                            }}
                            className={cn(
                              "min-h-12 rounded-xl px-1 text-sm font-medium",
                              on ? choiceOn : choiceIdle,
                            )}
                          >
                            {item.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : null}

              {step === 4 ? (
                <div>
                  {selected && day && slot ? (
                    <div className="space-y-3 text-start">
                      <div className="rounded-2xl bg-mist/80 px-5 py-5">
                        <p className="text-sm text-dim">
                          {selected.name} · {dayLabel} · {slotLabel}
                          {repeating
                            ? ` · ${repeatCopy(selected.repeatKind, copy)}`
                            : ""}
                        </p>
                        <p className="mt-2 font-display text-3xl leading-none tracking-[-0.02em] sm:text-4xl">
                          {priceLabel(deposit)}
                        </p>
                        {quote && quote.display !== quote.studio && quote.rates ? (
                          <p className="mt-2 text-xs text-dim">
                            {fill(copy.currencyNote, { currency: quote.display })}
                            {" · "}
                            {fill(copy.studioPrice, {
                              amount: studioLabel(deposit),
                            })}
                          </p>
                        ) : null}
                        {quote && quote.charge !== quote.display ? (
                          <p className="mt-1 text-xs text-dim">
                            {fill(copy.chargeIn, { currency: quote.charge })}
                          </p>
                        ) : null}
                        {isReturning && selected.depositReturningPercent != null ? (
                          <p className="mt-2 text-xs text-dim">{copy.returningNote}</p>
                        ) : null}
                        <p className="mt-3 text-sm text-dim">
                          {repeating
                            ? fill(copy.seriesNow, {
                                percent: depositPercentShown,
                                count: visitCount,
                                name: page.name,
                              })
                            : fill(copy.percentNow, {
                                percent: depositPercentShown,
                                name: page.name,
                              })}
                          {rest > 0
                            ? ` ${fill(copy.dueAt, {
                                rest: priceLabel(rest),
                              })}`
                            : ` ${copy.paidFull}`}
                        </p>
                        {repeating ? (
                          <div className="mt-3 text-sm text-dim">
                            <p className="font-medium text-paper">{copy.seriesDates}</p>
                            {seriesLoading ? (
                              <p className="mt-1">{copy.seriesLoad}</p>
                            ) : seriesError ? (
                              <p className="mt-1">{seriesError}</p>
                            ) : (
                              <ul className="mt-1 space-y-1">
                                {(series?.dates ?? []).map((item) => (
                                  <li key={`${item.date}-${item.start}`}>
                                    {item.when}
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        ) : null}
                        {meetingPlace(
                          page.growth ? selected.meetingKind : null,
                          selected.location,
                        ) ? (
                          <p className="mt-2 text-sm text-dim">
                            {meetingPlace(
                              page.growth ? selected.meetingKind : null,
                              selected.location,
                            )}
                          </p>
                        ) : null}
                      </div>
                      {hold ? (
                        <HoldTimer
                          holdUntil={hold.holdUntil}
                          untilLabel={new Date(hold.holdUntil).toLocaleTimeString(
                            lang,
                            {
                              timeZone: page.timezone,
                              hour: "numeric",
                              minute: "2-digit",
                            },
                          )}
                          copy={copy}
                          extending={extending}
                          onExtend={() => void extendHold()}
                        />
                      ) : null}
                      {page.paymentsOn ? (
                        <div className="space-y-3 rounded-2xl bg-mist/70 p-4">
                          <label className="block text-sm text-dim">
                            {copy.name}
                            <input
                              value={name}
                              onChange={(e) => setName(e.target.value)}
                              required
                              minLength={2}
                              disabled={Boolean(hold)}
                              placeholder="Chinedu Okafor"
                              className="mt-1.5 min-h-12 w-full rounded-xl bg-void px-4 text-base text-paper outline-none ring-1 ring-transparent transition focus:ring-signal/40 placeholder:text-dim/60"
                            />
                          </label>
                          <label className="block text-sm text-dim">
                            {copy.email}
                            <input
                              type="email"
                              value={email}
                              onChange={(e) => setEmail(e.target.value)}
                              required
                              disabled={Boolean(hold)}
                              placeholder="you@email.com"
                              className="mt-1.5 min-h-12 w-full rounded-xl bg-void px-4 text-base text-paper outline-none ring-1 ring-transparent transition focus:ring-signal/40 placeholder:text-dim/60"
                            />
                          </label>
                          <label className="block text-sm text-dim">
                            {copy.phone}
                            <input
                              type="tel"
                              value={phone}
                              onChange={(e) => setPhone(e.target.value)}
                              required
                              disabled={Boolean(hold)}
                              placeholder="08012345678"
                              className="mt-1.5 min-h-12 w-full rounded-xl bg-void px-4 text-base text-paper outline-none ring-1 ring-transparent transition focus:ring-signal/40 placeholder:text-dim/60"
                            />
                          </label>
                        </div>
                      ) : (
                        <p className={`${emptyPanel} text-center`}>
                          {page.isDemo ? (
                            <>
                              {copy.demoOnly}
                              <Link
                                href="/signup"
                                className="mt-3 block font-medium text-signal hover:text-paper"
                              >
                                {nav?.start ?? "Create your own page"}
                              </Link>
                            </>
                          ) : !page.planLive ? (
                            copy.pausedPlan
                          ) : page.bankReady ? (
                            copy.notOpen
                          ) : (
                            copy.needBank
                          )}
                        </p>
                      )}
                      {selected.intake.length > 0 ? (
                        <div className="space-y-3 rounded-2xl bg-mist/70 p-4">
                          <p className="text-sm font-medium text-paper">
                            {copy.details}
                          </p>
                          {selected.intake.map((item) => (
                            <label key={item.id} className="block text-sm text-dim">
                              {item.label}
                              {item.required ? "" : ` (${copy.optional})`}
                              {item.type === "choice" ? (
                                <select
                                  value={answers[item.id] ?? ""}
                                  onChange={(e) =>
                                    setAnswers((prev) => ({
                                      ...prev,
                                      [item.id]: e.target.value,
                                    }))
                                  }
                                  required={item.required}
                                  disabled={Boolean(hold)}
                                  className="mt-1.5 min-h-12 w-full rounded-xl bg-void px-4 text-base text-paper outline-none focus:ring-1 focus:ring-signal/40"
                                >
                                  <option value="">{copy.chooseOption}</option>
                                  {item.options.map((option) => (
                                    <option key={option} value={option}>
                                      {option}
                                    </option>
                                  ))}
                                </select>
                              ) : item.type === "textarea" ||
                                item.type === "address" ? (
                                <textarea
                                  value={answers[item.id] ?? ""}
                                  onChange={(e) =>
                                    setAnswers((prev) => ({
                                      ...prev,
                                      [item.id]: e.target.value,
                                    }))
                                  }
                                  required={item.required}
                                  disabled={Boolean(hold)}
                                  rows={item.type === "address" ? 3 : 4}
                                  maxLength={2000}
                                  placeholder={
                                    item.type === "address"
                                      ? "Street, city, postcode"
                                      : undefined
                                  }
                                  className="mt-1.5 min-h-[6.5rem] w-full rounded-xl bg-void px-4 py-3 text-base text-paper outline-none focus:ring-1 focus:ring-signal/40 placeholder:text-dim/60"
                                />
                              ) : item.type === "checkbox" ? (
                                <label className="mt-2 flex items-start gap-3 text-sm text-paper">
                                  <input
                                    type="checkbox"
                                    checked={answers[item.id] === "yes"}
                                    onChange={(e) =>
                                      setAnswers((prev) => ({
                                        ...prev,
                                        [item.id]: e.target.checked ? "yes" : "",
                                      }))
                                    }
                                    required={item.required}
                                    disabled={Boolean(hold)}
                                    className="mt-1 size-4 rounded accent-signal"
                                  />
                                  <span>{item.confirmText || item.label}</span>
                                </label>
                              ) : (
                                <input
                                  value={answers[item.id] ?? ""}
                                  onChange={(e) =>
                                    setAnswers((prev) => ({
                                      ...prev,
                                      [item.id]: e.target.value,
                                    }))
                                  }
                                  required={item.required}
                                  disabled={Boolean(hold)}
                                  maxLength={400}
                                  className="mt-1.5 min-h-12 w-full rounded-xl bg-void px-4 text-base text-paper outline-none focus:ring-1 focus:ring-signal/40 placeholder:text-dim/60"
                                />
                              )}
                            </label>
                          ))}
                        </div>
                      ) : null}
                      {storefront.cancelPolicy ? (
                        <div className="space-y-3 rounded-2xl bg-mist/70 p-4">
                          <p className="text-sm font-medium text-paper">{copy.policy}</p>
                          <p className="whitespace-pre-wrap text-sm leading-relaxed text-dim">
                            {storefront.cancelPolicy}
                          </p>
                          <label className="flex items-start gap-3 text-sm text-paper">
                            <input
                              type="checkbox"
                              checked={policyOk}
                              onChange={(e) => setPolicyOk(e.target.checked)}
                              disabled={Boolean(hold)}
                              className="mt-1 size-4 rounded accent-signal"
                            />
                            <span>{copy.policyAgree}</span>
                          </label>
                        </div>
                      ) : null}
                      {payError ? (
                        <p className="rounded-xl bg-mist px-4 py-3 text-center text-sm text-danger">
                          {payError}
                        </p>
                      ) : null}
                    </div>
                  ) : (
                    <p className={emptyPanel}>{copy.pickFirst}</p>
                  )}
                </div>
              ) : null}
            </div>

            {step < totalSteps ? (
              <div className="mt-7 flex justify-end border-t border-line/50 pt-5">
                <button
                  type="button"
                  onClick={goNext}
                  disabled={!canContinue}
                  className="inline-flex min-h-11 min-w-[8.5rem] items-center justify-center rounded-full bg-signal px-5 text-sm font-medium text-white transition hover:brightness-110 disabled:opacity-35"
                >
                  {copy.stepContinue}
                </button>
              </div>
            ) : null}
          </section>
        </div>
      </div>

      {page.paymentsOn && canPay && step === 4 ? (
        <div
          className="fixed inset-x-3 z-20 mx-auto max-w-5xl"
          style={{
            bottom: "max(0.75rem, env(safe-area-inset-bottom))",
          }}
        >
          <p className="mb-2 text-center text-xs text-dim">
            {PAYSTACK_COUNTRIES.has(page.country)
              ? copy.methods
              : copy.methodsCard}
          </p>
          <button
            type="button"
            onClick={pay}
            disabled={paying || extending}
            className="flex min-h-12 w-full items-center justify-center rounded-full bg-signal text-sm font-medium text-white disabled:opacity-40 md:min-h-14 md:text-base"
          >
            {paying
              ? hold
                ? copy.opening
                : copy.holding
              : fill(copy.payNow, {
                  amount: priceLabel(deposit),
                })}
          </button>
        </div>
      ) : null}
    </main>
  );
}
