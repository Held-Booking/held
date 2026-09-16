"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { completeOnboarding } from "@/app/auth/actions";
import { SiteHeader } from "@/components/marketing/SiteHeader";
import { COUNTRIES } from "@/lib/gateways";
import type { Locale, Messages } from "@/lib/i18n";
import { slugify } from "@/lib/slug";
import { cn } from "@/lib/utils";

type Meet = "" | "meet" | "zoom";

export function OnboardingForm({
  defaultName = "",
  lang = "en",
  nav,
  copy,
}: {
  defaultName?: string;
  lang?: Locale;
  nav?: Messages["nav"];
  copy?: Messages["auth"];
}) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState(defaultName);
  const [meet, setMeet] = useState<Meet>("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [host, setHost] = useState("bookheld.app");
  const [timezone, setTimezone] = useState("Africa/Lagos");
  const [country, setCountry] = useState("NG");
  const slug = useMemo(() => slugify(name) || "yourname", [name]);
  const total = 3;

  useEffect(() => {
    setHost(window.location.host);
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Africa/Lagos";
    setTimezone(zone);
    const fromZone = COUNTRIES.find((item) => item.timezone === zone);
    if (fromZone) setCountry(fromZone.id);
  }, []);

  function submit(after: "" | "google") {
    setError(null);
    const formData = new FormData();
    formData.set("displayName", name);
    formData.set("slug", slugify(name));
    formData.set("timezone", timezone);
    formData.set("country", country);
    formData.set("seedStarter", "1");
    if (meet) formData.set("meetingKind", meet);
    if (after) formData.set("after", after);
    startTransition(async () => {
      const result = await completeOnboarding(formData);
      if (result?.error) setError(result.error);
    });
  }

  return (
    <main className="relative min-h-dvh bg-void px-4 pb-16 held-below-nav">
      <SiteHeader lang={lang} labels={nav} />
      <div className="mx-auto w-full max-w-md text-center lg:text-start">
        <p className="text-[10px] uppercase tracking-[0.28em] text-signal">
          {copy?.setup ?? "setup"} · {step + 1} / {total}
        </p>
        <div className="mt-3 flex gap-1.5" aria-hidden>
          {Array.from({ length: total }, (_, i) => (
            <span
              key={i}
              className={cn(
                "h-1 flex-1 rounded-full",
                i <= step ? "bg-signal" : "bg-line",
              )}
            />
          ))}
        </div>

        {error ? (
          <p className="mt-6 rounded-xl border border-line bg-void-2 px-4 py-3 text-sm">
            {error}
          </p>
        ) : null}

        {step === 0 ? (
          <>
            <h1 className="mt-6 font-display text-3xl sm:text-4xl">
              {copy?.namePage ?? "Name the page"}
            </h1>
            <p className="mt-3 text-sm text-dim sm:text-base">
              {copy?.nameBody ??
                "This is what clients see. You can change hours and packages next."}
            </p>
            <label className="mt-8 block text-start text-sm text-dim">
              {copy?.yourName ?? "Your name"}
              <input
                name="displayName"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                minLength={2}
                placeholder="Chinedu Okafor"
                className="mt-2 min-h-12 w-full rounded-xl border border-line bg-void-2 px-4 text-base text-paper placeholder:text-dim/60"
              />
            </label>
            <label className="mt-4 block text-start text-sm text-dim">
              Country
              <select
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="mt-2 min-h-12 w-full rounded-xl border border-line bg-void-2 px-4 text-base text-paper"
              >
                {COUNTRIES.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <p className="mt-4 rounded-xl border border-line bg-void-2 px-4 py-3 text-sm">
              <span className="text-dim">{copy?.yourLink ?? "Your link "}</span>
              <span className="text-signal">
                {host}/book/{slug}
              </span>
            </p>
            <p className="mt-3 text-start text-sm text-dim">
              {copy?.seedHint ??
                "We add a first package and weekday hours. Change them any time."}
            </p>
            <button
              type="button"
              disabled={slugify(name).length < 3}
              className="mt-8 min-h-12 w-full rounded-[12px] bg-paper text-sm font-medium text-void disabled:opacity-40"
              onClick={() => setStep(1)}
            >
              {copy?.stepNext ?? "Next"}
            </button>
          </>
        ) : null}

        {step === 1 ? (
          <>
            <h1 className="mt-6 font-display text-3xl sm:text-4xl">
              {copy?.meetTitle ?? "How do clients meet you?"}
            </h1>
            <p className="mt-3 text-sm text-dim sm:text-base">
              {copy?.meetBody ??
                "This sets the first package. You can add more in Packages."}
            </p>
            <div className="mt-8 grid gap-2.5">
              {(
                [
                  ["", copy?.meetInPerson ?? "In person"],
                  ["meet", copy?.meetGoogle ?? "Google Meet"],
                  ["zoom", copy?.meetZoom ?? "Zoom"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id || "in-person"}
                  type="button"
                  onClick={() => setMeet(id)}
                  className={cn(
                    "min-h-12 rounded-xl border px-4 text-start text-sm font-medium",
                    meet === id
                      ? "border-signal bg-void-2 text-paper"
                      : "border-line bg-void-2 text-dim",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="mt-8 flex gap-3">
              <button
                type="button"
                className="min-h-12 flex-1 rounded-[12px] border border-line text-sm"
                onClick={() => setStep(0)}
              >
                {copy?.stepBack ?? "Back"}
              </button>
              <button
                type="button"
                className="min-h-12 flex-1 rounded-[12px] bg-paper text-sm font-medium text-void"
                onClick={() => setStep(2)}
              >
                {copy?.stepNext ?? "Next"}
              </button>
            </div>
          </>
        ) : null}

        {step === 2 ? (
          <>
            <h1 className="mt-6 font-display text-3xl sm:text-4xl">
              {copy?.calTitle ?? "Put bookings on your calendar"}
            </h1>
            <p className="mt-3 text-sm text-dim sm:text-base">
              {copy?.calBody ??
                "Connect Google so paid bookings land there. Zoom is in Settings. You can skip this."}
            </p>
            <div className="mt-8 flex flex-col gap-2.5">
              <button
                type="button"
                disabled={pending}
                className="min-h-12 w-full rounded-[12px] bg-paper text-sm font-medium text-void disabled:opacity-40"
                onClick={() => submit("google")}
              >
                {pending
                  ? (copy?.saving ?? "Saving...")
                  : (copy?.calConnect ?? "Connect Google Calendar")}
              </button>
              <button
                type="button"
                disabled={pending}
                className="min-h-12 w-full rounded-[12px] border border-line text-sm disabled:opacity-40"
                onClick={() => submit("")}
              >
                {pending
                  ? (copy?.saving ?? "Saving...")
                  : (copy?.calSkip ?? "Skip for now")}
              </button>
            </div>
            <button
              type="button"
              className="mt-4 text-sm text-dim"
              onClick={() => setStep(1)}
            >
              {copy?.stepBack ?? "Back"}
            </button>
          </>
        ) : null}
      </div>
    </main>
  );
}
