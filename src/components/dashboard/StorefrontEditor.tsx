"use client";

import { useState, useTransition } from "react";
import {
  addFaq,
  addQuote,
  moveFaq,
  moveQuote,
  removeFaq,
  removeQuote,
  saveAbout,
  saveCancelPolicy,
  saveExpectBody,
  saveHeroLine,
  updateFaq,
  updateQuote,
} from "@/app/dashboard/actions";
import { DashPageHeader } from "@/components/dashboard/DashPageHeader";
import {
  ABOUT_MAX,
  ATTRIBUTION_MAX,
  CANCEL_POLICY_MAX,
  EXPECT_MAX,
  FAQ_A_MAX,
  FAQ_Q_MAX,
  HERO_LINE_MAX,
  MAX_FAQS,
  MAX_QUOTES,
  QUOTE_DETAIL_MAX,
  QUOTE_MAX,
} from "@/lib/storefront";

export type QuoteRow = {
  id: string;
  quote: string;
  attribution: string;
  detail: string;
};

export type FaqRow = {
  id: string;
  q: string;
  a: string;
};

const field =
  "mt-1.5 min-h-12 w-full rounded-xl border border-line bg-void px-3 text-base text-paper placeholder:text-dim/60";
const area =
  "mt-1.5 w-full rounded-xl border border-line bg-void px-3 py-3 text-base text-paper placeholder:text-dim/60";

export function StorefrontEditor({
  heroLine,
  about,
  expectBody = "",
  cancelPolicy = "",
  quotes,
  faqs,
}: {
  heroLine: string;
  about: string;
  expectBody?: string;
  cancelPolicy?: string;
  quotes: QuoteRow[];
  faqs: FaqRow[];
}) {
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();
  const [quoteKey, setQuoteKey] = useState(0);
  const [faqKey, setFaqKey] = useState(0);
  const [editingQuote, setEditingQuote] = useState<QuoteRow | null>(null);
  const [editingFaq, setEditingFaq] = useState<FaqRow | null>(null);

  function run(
    action: (formData: FormData) => Promise<{ error: string | null }>,
    formData: FormData,
    after?: () => void,
  ) {
    setError(null);
    setSaved(false);
    startTransition(async () => {
      const result = await action(formData);
      if (result?.error) setError(result.error);
      else {
        setSaved(true);
        after?.();
      }
    });
  }

  return (
    <div>
      <DashPageHeader
        title="Your page"
        description="Write the words clients see above packages. Start with the line under your name, then About."
      />

      <ol className="mt-6 grid gap-2 rounded-2xl border border-line bg-void-2 p-4 text-sm text-dim sm:grid-cols-3">
        <li>
          <span className="font-medium text-paper">1 · Tagline</span>
          <span className="mt-0.5 block">One line under your name</span>
        </li>
        <li>
          <span className="font-medium text-paper">2 · About</span>
          <span className="mt-0.5 block">Short story above packages</span>
        </li>
        <li>
          <span className="font-medium text-paper">3 · Optional</span>
          <span className="mt-0.5 block">Expect, cancel policy, FAQ</span>
        </li>
      </ol>

      {error ? (
        <p className="mt-6 rounded-xl border border-line bg-void-2 px-4 py-3 text-sm">
          {error}
        </p>
      ) : null}
      {saved && !error ? (
        <p className="mt-6 text-sm text-dim">Saved.</p>
      ) : null}

      <form
        className="mt-8 space-y-3 rounded-2xl border border-line bg-void-2 p-4 text-start"
        action={(formData) => run(saveHeroLine, formData)}
      >
        <p className="text-sm font-medium">1 · Line under your name</p>
        <label className="block text-sm text-dim">
          Optional tagline clients see first
          <input
            name="heroLine"
            maxLength={HERO_LINE_MAX}
            defaultValue={heroLine}
            placeholder="Sites and brand calls on weekdays."
            className={field}
          />
        </label>
        <button
          type="submit"
          disabled={pending}
          className="min-h-12 w-full rounded-full bg-paper text-sm font-medium text-void disabled:opacity-40"
        >
          {pending ? "Saving..." : "Save line"}
        </button>
      </form>

      <form
        className="mt-6 space-y-3 rounded-2xl bg-mist/60 p-4 text-start"
        action={(formData) => run(saveAbout, formData)}
      >
        <p className="text-sm font-medium">2 · About</p>
        <label className="block text-sm text-dim">
          A short story. Shown above packages.
          <textarea
            name="about"
            maxLength={ABOUT_MAX}
            rows={5}
            defaultValue={about}
            placeholder="I design sites in Lagos. Calls on weekdays. Deposits hold the hour."
            className={area}
          />
        </label>
        <button
          type="submit"
          disabled={pending}
          className="min-h-12 w-full rounded-full bg-paper text-sm font-medium text-void disabled:opacity-40"
        >
          {pending ? "Saving..." : "Save about"}
        </button>
      </form>

      <form
        className="mt-6 space-y-3 rounded-2xl bg-mist/60 p-4 text-start"
        action={(formData) => run(saveExpectBody, formData)}
      >
        <p className="text-sm font-medium">What to expect</p>
        <label className="block text-sm text-dim">
          How the visit works. Builds trust before they pay.
          <textarea
            name="expectBody"
            maxLength={EXPECT_MAX}
            rows={4}
            defaultValue={expectBody}
            placeholder="Bring references. Sessions start on time. Location is sent after the deposit."
            className={area}
          />
        </label>
        <button
          type="submit"
          disabled={pending}
          className="min-h-12 w-full rounded-full bg-paper text-sm font-medium text-void disabled:opacity-40"
        >
          {pending ? "Saving..." : "Save what to expect"}
        </button>
      </form>

      <form
        className="mt-6 space-y-3 rounded-2xl bg-mist/60 p-4 text-start"
        action={(formData) => run(saveCancelPolicy, formData)}
      >
        <p className="text-sm font-medium">Cancellation policy</p>
        <label className="block text-sm text-dim">
          Shown before pay. Clients must acknowledge it.
          <textarea
            name="cancelPolicy"
            maxLength={CANCEL_POLICY_MAX}
            rows={4}
            defaultValue={cancelPolicy}
            placeholder="Move or cancel at least 24 hours ahead. Late cancels and no-shows keep the deposit."
            className={area}
          />
        </label>
        <button
          type="submit"
          disabled={pending}
          className="min-h-12 w-full rounded-full bg-paper text-sm font-medium text-void disabled:opacity-40"
        >
          {pending ? "Saving..." : "Save cancellation policy"}
        </button>
      </form>

      <section className="mt-10">
        <p className="text-sm font-medium">From clients</p>
        <p className="mt-1 text-sm text-dim">
          Up to {MAX_QUOTES}. Leave empty if you do not want quotes yet.
        </p>
        <ul className="mt-4 space-y-2">
          {quotes.length === 0 ? (
            <li className="rounded-2xl border border-dashed border-line px-4 py-5 text-sm text-dim">
              No quotes yet.
            </li>
          ) : (
            quotes.map((item, index) => (
              <li
                key={item.id}
                className="rounded-2xl border border-line bg-void-2 p-4 text-start"
              >
                <p className="text-[15px] leading-snug">“{item.quote}”</p>
                <p className="mt-2 text-sm text-dim">
                  {item.attribution}
                  {item.detail ? ` · ${item.detail}` : ""}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <form action={(formData) => run(moveQuote, formData)}>
                    <input type="hidden" name="id" value={item.id} />
                    <input type="hidden" name="dir" value="-1" />
                    <button
                      type="submit"
                      disabled={pending || index === 0}
                      className="min-h-10 px-2 text-sm text-dim hover:text-paper disabled:opacity-30"
                    >
                      Up
                    </button>
                  </form>
                  <form action={(formData) => run(moveQuote, formData)}>
                    <input type="hidden" name="id" value={item.id} />
                    <input type="hidden" name="dir" value="1" />
                    <button
                      type="submit"
                      disabled={pending || index === quotes.length - 1}
                      className="min-h-10 px-2 text-sm text-dim hover:text-paper disabled:opacity-30"
                    >
                      Down
                    </button>
                  </form>
                  <button
                    type="button"
                    className="min-h-10 px-2 text-sm text-dim hover:text-paper"
                    onClick={() => setEditingQuote(item)}
                  >
                    Edit
                  </button>
                  <form action={(formData) => run(removeQuote, formData)}>
                    <input type="hidden" name="id" value={item.id} />
                    <button
                      type="submit"
                      disabled={pending}
                      className="min-h-10 px-2 text-sm text-dim hover:text-paper disabled:opacity-40"
                    >
                      Remove
                    </button>
                  </form>
                </div>
              </li>
            ))
          )}
        </ul>
        <form
          key={`quote-${quoteKey}-${editingQuote?.id ?? "new"}`}
          className="mt-4 space-y-3 rounded-2xl border border-line bg-void-2 p-4 text-start"
          action={(formData) =>
            run(editingQuote ? updateQuote : addQuote, formData, () => {
              setQuoteKey((n) => n + 1);
              setEditingQuote(null);
            })
          }
        >
          {editingQuote ? (
            <input type="hidden" name="id" value={editingQuote.id} />
          ) : null}
          <label className="block text-sm text-dim">
            Quote
            <textarea
              name="quote"
              required
              minLength={8}
              maxLength={QUOTE_MAX}
              rows={3}
              defaultValue={editingQuote?.quote ?? ""}
              placeholder="What they said"
              className={area}
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm text-dim">
              Name
              <input
                name="attribution"
                required
                minLength={2}
                maxLength={ATTRIBUTION_MAX}
                defaultValue={editingQuote?.attribution ?? ""}
                placeholder="Chinedu Okafor"
                className={field}
              />
            </label>
            <label className="block text-sm text-dim">
              Note (optional)
              <input
                name="detail"
                maxLength={QUOTE_DETAIL_MAX}
                defaultValue={editingQuote?.detail ?? ""}
                placeholder="Founder, parent, student"
                className={field}
              />
            </label>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            {editingQuote ? (
              <button
                type="button"
                className="min-h-12 flex-1 rounded-full border border-line text-sm"
                onClick={() => {
                  setEditingQuote(null);
                  setQuoteKey((n) => n + 1);
                }}
              >
                Cancel
              </button>
            ) : null}
            <button
              type="submit"
              disabled={pending}
              className="min-h-12 flex-1 rounded-full bg-paper text-sm font-medium text-void disabled:opacity-40"
            >
              {pending
                ? "Saving..."
                : editingQuote
                  ? "Save quote"
                  : "Add quote"}
            </button>
          </div>
        </form>
      </section>

      <section className="mt-10">
        <p className="text-sm font-medium">Questions</p>
        <p className="mt-1 text-sm text-dim">
          Up to {MAX_FAQS}. Parking, duration, what to bring.
        </p>
        <ul className="mt-4 space-y-2">
          {faqs.length === 0 ? (
            <li className="rounded-2xl border border-dashed border-line px-4 py-5 text-sm text-dim">
              No questions yet.
            </li>
          ) : (
            faqs.map((item, index) => (
              <li
                key={item.id}
                className="rounded-2xl border border-line bg-void-2 p-4 text-start"
              >
                <p className="text-[15px] font-medium leading-snug">{item.q}</p>
                <p className="mt-1 text-sm leading-5 text-dim">{item.a}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <form action={(formData) => run(moveFaq, formData)}>
                    <input type="hidden" name="id" value={item.id} />
                    <input type="hidden" name="dir" value="-1" />
                    <button
                      type="submit"
                      disabled={pending || index === 0}
                      className="min-h-10 px-2 text-sm text-dim hover:text-paper disabled:opacity-30"
                    >
                      Up
                    </button>
                  </form>
                  <form action={(formData) => run(moveFaq, formData)}>
                    <input type="hidden" name="id" value={item.id} />
                    <input type="hidden" name="dir" value="1" />
                    <button
                      type="submit"
                      disabled={pending || index === faqs.length - 1}
                      className="min-h-10 px-2 text-sm text-dim hover:text-paper disabled:opacity-30"
                    >
                      Down
                    </button>
                  </form>
                  <button
                    type="button"
                    className="min-h-10 px-2 text-sm text-dim hover:text-paper"
                    onClick={() => setEditingFaq(item)}
                  >
                    Edit
                  </button>
                  <form action={(formData) => run(removeFaq, formData)}>
                    <input type="hidden" name="id" value={item.id} />
                    <button
                      type="submit"
                      disabled={pending}
                      className="min-h-10 px-2 text-sm text-dim hover:text-paper disabled:opacity-40"
                    >
                      Remove
                    </button>
                  </form>
                </div>
              </li>
            ))
          )}
        </ul>
        <form
          key={`faq-${faqKey}-${editingFaq?.id ?? "new"}`}
          className="mt-4 space-y-3 rounded-2xl border border-line bg-void-2 p-4 text-start"
          action={(formData) =>
            run(editingFaq ? updateFaq : addFaq, formData, () => {
              setFaqKey((n) => n + 1);
              setEditingFaq(null);
            })
          }
        >
          {editingFaq ? (
            <input type="hidden" name="id" value={editingFaq.id} />
          ) : null}
          <label className="block text-sm text-dim">
            Question
            <input
              name="question"
              required
              minLength={4}
              maxLength={FAQ_Q_MAX}
              defaultValue={editingFaq?.q ?? ""}
              placeholder="Do you come to the house?"
              className={field}
            />
          </label>
          <label className="block text-sm text-dim">
            Answer
            <textarea
              name="answer"
              required
              minLength={4}
              maxLength={FAQ_A_MAX}
              rows={3}
              defaultValue={editingFaq?.a ?? ""}
              placeholder="Yes, travel is included. The address is on the mail."
              className={area}
            />
          </label>
          <div className="flex flex-col gap-3 sm:flex-row">
            {editingFaq ? (
              <button
                type="button"
                className="min-h-12 flex-1 rounded-full border border-line text-sm"
                onClick={() => {
                  setEditingFaq(null);
                  setFaqKey((n) => n + 1);
                }}
              >
                Cancel
              </button>
            ) : null}
            <button
              type="submit"
              disabled={pending}
              className="min-h-12 flex-1 rounded-full bg-paper text-sm font-medium text-void disabled:opacity-40"
            >
              {pending
                ? "Saving..."
                : editingFaq
                  ? "Save question"
                  : "Add question"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
