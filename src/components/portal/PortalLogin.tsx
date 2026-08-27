"use client";

import { useState } from "react";
import { BookBar } from "@/components/booking/BookBar";
import type { Locale, Messages } from "@/lib/i18n";

const field =
  "mt-1.5 min-h-12 w-full rounded-xl border border-line bg-void px-4 text-base text-paper placeholder:text-dim/60";

export function PortalLogin({
  lang,
  copy,
  note,
}: {
  lang: Locale;
  copy: Messages["portal"];
  note?: string | null;
}) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(note ?? null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/portal/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Could not send the link.");
        return;
      }
      setSent(true);
    } catch {
      setError("Could not send the link.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="relative min-h-dvh bg-void px-4 pb-16 held-below-nav">
      <BookBar lang={lang} />
      <div className="mx-auto w-full max-w-lg text-start">
        <h1 className="font-display text-3xl sm:text-4xl">{copy.yours}</h1>
        <p className="mt-3 text-sm text-dim sm:text-base">{copy.body}</p>
        {sent ? (
          <p className="mt-8 rounded-2xl border border-line bg-void-2 px-4 py-6 text-sm">
            {copy.sent}
          </p>
        ) : (
          <form onSubmit={submit} className="mt-8 space-y-4 text-start">
            <label className="block text-sm text-dim">
              {copy.email}
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@email.com"
                className={field}
              />
            </label>
            {error ? (
              <p className="rounded-xl border border-line bg-void-2 px-4 py-3 text-sm">
                {error}
              </p>
            ) : null}
            <button
              type="submit"
              disabled={busy}
              className="min-h-12 w-full rounded-full bg-paper text-sm font-medium text-void disabled:opacity-40"
            >
              {busy ? copy.sending : copy.send}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
