"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import {
  addPackage,
  removePackage,
  updatePackage,
} from "@/app/dashboard/actions";
import { IntakeFieldsEditor } from "@/components/dashboard/IntakeFieldsEditor";
import { DashPageHeader } from "@/components/dashboard/DashPageHeader";
import { CURRENCIES } from "@/lib/gateways";
import type { IntakeField } from "@/lib/intake";
import type { ListingKind } from "@/lib/listing-kind";
import type { MeetingKind } from "@/lib/meeting-kind";
import { meetingPlace } from "@/lib/meeting-kind";
import {
  PACKAGE_TEMPLATES,
  packageTemplateSeed,
  type PackageTemplateId,
  type PackageTemplateSeed,
} from "@/lib/package-templates";
import {
  isRepeating,
  type RepeatKind,
  repeatPhrase,
} from "@/lib/series-kind";
import { formatDuration } from "@/lib/schedule";
import type { ProTerms } from "@/lib/terms";
import { formatMoney } from "@/lib/utils";

export type PackageRow = {
  id: string;
  name: string;
  durationMin: number;
  price: number;
  depositPercent: number;
  depositShortLeadPercent: number | null;
  shortLeadDays: number | null;
  depositReturningPercent: number | null;
  depositPeakPercent: number | null;
  note: string;
  location: string;
  sessionCount: number;
  categoryId: string | null;
  listingKind: ListingKind;
  intake: IntakeField[];
  meetingKind: MeetingKind | null;
  repeatKind: RepeatKind | null;
  repeatCount: number;
};

export type PackageCategory = {
  id: string;
  name: string;
  icon: string;
};

const field =
  "mt-1.5 min-h-12 w-full rounded-xl border border-line bg-void px-3 text-base text-paper placeholder:text-dim/60";

export function PackageEditor({
  initial,
  categories = [],
  currency = "NGN",
  googleOn = false,
  zoomOn = false,
  growth = false,
  terms,
}: {
  initial: PackageRow[];
  categories?: PackageCategory[];
  currency?: string;
  googleOn?: boolean;
  zoomOn?: boolean;
  growth?: boolean;
  terms: ProTerms;
}) {
  const [error, setError] = useState<string | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [editing, setEditing] = useState<PackageRow | null>(null);
  const [seed, setSeed] = useState<PackageTemplateSeed | null>(null);
  const [pending, startTransition] = useTransition();
  const [durationMin, setDurationMin] = useState(60);
  const [currencyCode, setCurrencyCode] = useState(currency);
  const [virtual, setVirtual] = useState(false);
  const [repeating, setRepeating] = useState(false);
  const [listingKind, setListingKind] = useState<ListingKind>("appointment");
  const draft = editing ?? seed;

  useEffect(() => {
    setCurrencyCode(currency);
  }, [currency]);

  function resetForm() {
    setFormKey((n) => n + 1);
    setDurationMin(60);
    setEditing(null);
    setSeed(null);
    setVirtual(false);
    setRepeating(false);
    setListingKind("appointment");
  }

  function pickTemplate(id: PackageTemplateId) {
    const meta = PACKAGE_TEMPLATES.find((item) => item.id === id);
    if (meta?.growth && !growth) return;
    const next = packageTemplateSeed(id, growth);
    setSeed(next);
    setEditing(null);
    setDurationMin(next.durationMin);
    setVirtual(next.virtual);
    setRepeating(next.repeating);
    setListingKind(next.listingKind);
    setFormKey((n) => n + 1);
    document.getElementById("new-package")?.scrollIntoView({ behavior: "smooth" });
  }

  return (
    <div>
      <DashPageHeader
        title={terms.packages}
        description="Name it how you sell it. Mark each as an appointment (timed slot) or a service (deliverable with a booked date). Clients see those lists on your page."
        actions={
          <>
            <Link
              href="/dashboard/settings?panel=hours"
              className="inline-flex min-h-10 w-full items-center justify-center rounded-xl border border-line px-4 text-sm sm:w-auto"
            >
              Manage hours
            </Link>
            <a
              href="#new-package"
              className="inline-flex min-h-10 w-full items-center justify-center rounded-xl bg-paper px-4 text-sm font-medium text-void sm:w-auto"
            >
              {terms.create}
            </a>
          </>
        }
      />

      {error ? (
        <p className="mt-6 rounded-xl border border-line bg-void-2 px-4 py-3 text-sm">
          {error}
        </p>
      ) : null}

      <ul className="mt-8 space-y-3">
        {initial.length === 0 ? (
          <li className="held-shell rounded-2xl border border-line/60 px-4 py-6 text-sm text-dim">
            <p>
              No {terms.packages.toLowerCase()} yet. Add the first one below.
            </p>
            <p className="mt-2 text-xs font-medium text-signal">
              Use a template or start from scratch in the form below.
            </p>
          </li>
        ) : (
          initial.map((item) => (
            <li
              key={item.id}
              className="rounded-2xl border border-line bg-void-2 p-4 text-start"
            >
              <div className="flex items-start justify-between gap-3">
                <p className="min-w-0 text-[15px] font-medium leading-snug">
                  {item.name}
                </p>
                <div className="flex shrink-0 items-center gap-3">
                  <button
                    type="button"
                    className="text-sm text-dim hover:text-paper"
                    onClick={() => {
                      setSeed(null);
                      setEditing(item);
                      setDurationMin(item.durationMin);
                      setListingKind(item.listingKind);
                      setVirtual(Boolean(item.meetingKind));
                      setRepeating(
                        isRepeating(item.repeatKind, item.repeatCount),
                      );
                      setFormKey((n) => n + 1);
                      setError(null);
                    }}
                  >
                    Edit
                  </button>
                  <form
                    action={(formData) => {
                      setError(null);
                      startTransition(async () => {
                        const result = await removePackage(formData);
                        if (result?.error) setError(result.error);
                      });
                    }}
                  >
                    <input type="hidden" name="id" value={item.id} />
                    <button
                      type="submit"
                      className="text-sm text-dim hover:text-paper"
                    >
                      Remove
                    </button>
                  </form>
                </div>
              </div>
              <p className="mt-1 text-sm leading-5 text-dim">
                {item.listingKind === "service" ? "Service" : "Appointment"}
                <span className="px-1.5 text-dim/50">·</span>
                {(() => {
                  const cat = categories.find((c) => c.id === item.categoryId);
                  if (!cat) return null;
                  return (
                    <>
                      {cat.icon ? `${cat.icon} ` : ""}
                      {cat.name}
                      <span className="px-1.5 text-dim/50">·</span>
                    </>
                  );
                })()}
                {formatDuration(item.durationMin)}
                {item.sessionCount > 1 ? (
                  <>
                    <span className="px-1.5 text-dim/50">·</span>
                    {item.sessionCount} {terms.visits.toLowerCase()}
                  </>
                ) : null}
                {isRepeating(item.repeatKind, item.repeatCount) ? (
                  <>
                    <span className="px-1.5 text-dim/50">·</span>
                    {repeatPhrase(item.repeatKind)} · {item.repeatCount} visits
                  </>
                ) : null}
                <span className="px-1.5 text-dim/50">·</span>
                {item.depositPercent}% down
                {meetingPlace(item.meetingKind, item.location) ? (
                  <>
                    <span className="px-1.5 text-dim/50">·</span>
                    {meetingPlace(item.meetingKind, item.location)}
                  </>
                ) : null}
              </p>
              {item.note ? (
                <p className="mt-1 text-sm leading-5 text-dim">{item.note}</p>
              ) : null}
              {item.intake.length > 0 ? (
                <p className="mt-1 text-sm leading-5 text-dim">
                  {item.intake.length === 1
                    ? "Asks 1 question"
                    : `Asks ${item.intake.length} questions`}
                </p>
              ) : null}
              <p className="mt-3 text-lg font-semibold tabular-nums tracking-tight">
                {formatMoney(item.price, currencyCode)}
              </p>
            </li>
          ))
        )}
      </ul>

      {!editing ? (
        <div className="mt-10">
          <p className="text-sm font-medium">Start from a template</p>
          <p className="mt-1 text-sm text-dim">
            Pick a shape, then edit the details.
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {PACKAGE_TEMPLATES.map((item) => {
              const locked = Boolean(item.growth && !growth);
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={locked}
                  onClick={() => pickTemplate(item.id)}
                  className="rounded-2xl border border-line bg-void px-4 py-3 text-start disabled:opacity-40"
                >
                  <span className="block text-sm font-medium text-paper">
                    {item.title}
                    {locked ? " · Pro" : ""}
                  </span>
                  <span className="mt-0.5 block text-xs text-dim">{item.hint}</span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      <form
        id="new-package"
        key={formKey + (editing?.id ?? seed?.name ?? "new")}
        className="mt-10 space-y-4 overflow-hidden rounded-2xl border border-line bg-void-2 p-5 text-start sm:p-6"
        action={(formData) => {
          setError(null);
          startTransition(async () => {
            const result = editing
              ? await updatePackage(formData)
              : await addPackage(formData);
            if (result?.error) setError(result.error);
            else resetForm();
          });
        }}
      >
        <p className="text-sm font-medium">
          {editing ? `Edit ${terms.package.toLowerCase()}` : terms.create}
        </p>
        {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
        <fieldset className="space-y-2">
          <legend className="text-sm text-dim">Listing type</legend>
          <p className="text-xs text-dim">
            Appointments are timed slots. Services are deliverables or jobs with
            a booked date. Same deposit flow either way.
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {(
              [
                {
                  id: "appointment" as const,
                  title: "Appointment",
                  hint: "Lessons, consults, cuts — a clock slot.",
                },
                {
                  id: "service" as const,
                  title: "Service",
                  hint: "Shoots, builds, fittings — a date for the work.",
                },
              ] as const
            ).map((option) => {
              const on = listingKind === option.id;
              return (
                <label
                  key={option.id}
                  className={`cursor-pointer rounded-xl border px-3 py-3 ${
                    on
                      ? "border-signal/50 bg-signal/10"
                      : "border-line bg-void"
                  }`}
                >
                  <input
                    type="radio"
                    name="listingKind"
                    value={option.id}
                    checked={on}
                    onChange={() => setListingKind(option.id)}
                    className="sr-only"
                  />
                  <span className="block text-sm font-medium text-paper">
                    {option.title}
                  </span>
                  <span className="mt-0.5 block text-xs text-dim">
                    {option.hint}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
        <label className="block text-sm text-dim">
          Name
          <input
            name="name"
            required
            minLength={2}
            defaultValue={draft?.name ?? ""}
            placeholder="Site build, cut, lesson, visit"
            className={field}
          />
        </label>
        <label className="block text-sm text-dim">
          Note (optional)
          <input
            name="note"
            maxLength={280}
            defaultValue={draft?.note ?? ""}
            placeholder="What they get"
            className={field}
          />
        </label>
        <label className="block text-sm text-dim">
          Place (optional)
          <input
            name="location"
            maxLength={120}
            defaultValue={draft?.location ?? ""}
            placeholder="Studio, Zoom, or a street"
            className={field}
          />
        </label>
        {growth ? (
          <>
            <label className="flex items-center gap-3 text-sm text-paper">
              <input
                type="checkbox"
                name="virtual"
                value="1"
                checked={virtual}
                onChange={(event) => setVirtual(event.target.checked)}
                className="size-4 accent-signal"
              />
              This is a video call
            </label>
            {virtual ? (
              <label className="block text-sm text-dim">
                Call on
                <select
                  name="meetingKind"
                  defaultValue={editing?.meetingKind ?? "meet"}
                  className={field}
                >
                  <option value="meet">Google Meet</option>
                  <option value="zoom">Zoom</option>
                </select>
              </label>
            ) : null}
            {virtual ? (
              <p className="text-sm text-dim">
                Held makes a join link when they pay.
                {!googleOn ? " Connect Google in Settings for Meet." : ""}
                {!zoomOn ? " Connect Zoom in Settings for Zoom." : ""}
              </p>
            ) : null}
          </>
        ) : null}
        {categories.length > 0 ? (
          <label className="block text-sm text-dim">
            Category
            <select
              name="categoryId"
              defaultValue={editing?.categoryId ?? ""}
              className={field}
            >
              <option value="">No category</option>
              {categories.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.icon ? `${item.icon} ` : ""}
                  {item.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {growth ? (
          <>
            <label className="flex items-center gap-3 text-sm text-paper">
              <input
                type="checkbox"
                name="repeating"
                value="1"
                checked={repeating}
                onChange={(event) => setRepeating(event.target.checked)}
                className="size-4 accent-signal"
              />
              This repeats
            </label>
            {repeating ? (
              <>
                <label className="block text-sm text-dim">
                  How often
                  <select
                    name="repeatKind"
                    defaultValue={draft?.repeatKind ?? "weekly"}
                    className={field}
                  >
                    <option value="weekly">Every week</option>
                    <option value="biweekly">Every 2 weeks</option>
                    <option value="monthly">Every month</option>
                    <option value="daily">Every day</option>
                  </select>
                </label>
                <label className="block text-sm text-dim">
                  How many visits
                  <input
                    name="repeatCount"
                    type="number"
                    min={2}
                    max={12}
                    step={1}
                    required
                    inputMode="numeric"
                    defaultValue={
                      isRepeating(draft?.repeatKind, draft?.repeatCount ?? 1)
                        ? draft?.repeatCount
                        : 4
                    }
                    className={field}
                  />
                  <span className="mt-1 block text-xs">
                    They pick the first time. Held books the rest at that same clock
                    time, skipping closed or taken days. They pay the deposit for
                    every visit now.
                  </span>
                </label>
              </>
            ) : (
              <label className="block text-sm text-dim">
                Sessions in this package
                <input
                  name="sessionCount"
                  type="number"
                  min={1}
                  max={99}
                  step={1}
                  required
                  inputMode="numeric"
                  defaultValue={draft?.sessionCount ?? 1}
                  className={field}
                />
                <span className="mt-1 block text-xs">
                  1 is a single visit. 5 lets the client book four more after they pay.
                </span>
              </label>
            )}
          </>
        ) : (
          <p className="text-sm text-dim">
            Repeating visits, session packs, Zoom, and Meet are on{" "}
            <Link href="/dashboard/billing" className="text-signal">
              Pro
            </Link>
            . Existing packs stay as they are.
          </p>
        )}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_5.75rem]">
          <label className="min-w-0 text-sm text-dim">
            Minutes
            <input
              name="durationMin"
              type="number"
              min={5}
              max={24 * 60}
              step={5}
              required
              value={durationMin}
              onChange={(e) => setDurationMin(Number(e.target.value))}
              className={field}
            />
            <span className="mt-1 block text-xs">
              {formatDuration(durationMin || 0)}
            </span>
          </label>
          <label className="min-w-0 text-sm text-dim">
            Currency
            <select
              name="currency"
              value={currencyCode}
              onChange={(e) => setCurrencyCode(e.target.value)}
              aria-label="Currency"
              className={`${field} px-1 text-center text-sm font-semibold`}
            >
              {CURRENCIES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.id}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[5.75rem_minmax(0,1fr)]">
          <label className="min-w-0 text-sm text-dim">
            Deposit %
            <input
              name="depositPercent"
              type="number"
              min={1}
              max={100}
              step={1}
              required
              inputMode="numeric"
              defaultValue={draft?.depositPercent ?? 30}
              className={`${field} px-2 text-center`}
            />
          </label>
          <label className="min-w-0 text-sm text-dim">
            Price
            <input
              name="price"
              type="number"
              min={0}
              step="0.01"
              required
              inputMode="decimal"
              defaultValue={draft?.price ?? ""}
              placeholder="0.00"
              className={`${field} px-3 tabular-nums`}
            />
          </label>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <label className="min-w-0 text-sm text-dim">
            Short-lead %
            <input
              name="depositShortLeadPercent"
              type="number"
              min={1}
              max={100}
              step={1}
              inputMode="numeric"
              defaultValue={editing?.depositShortLeadPercent ?? ""}
              placeholder="—"
              className={`${field} px-2 text-center`}
            />
          </label>
          <label className="min-w-0 text-sm text-dim">
            Lead days
            <input
              name="shortLeadDays"
              type="number"
              min={1}
              max={30}
              step={1}
              inputMode="numeric"
              defaultValue={editing?.shortLeadDays ?? ""}
              placeholder="2"
              className={`${field} px-2 text-center`}
            />
          </label>
          <label className="min-w-0 text-sm text-dim">
            Returning %
            <input
              name="depositReturningPercent"
              type="number"
              min={1}
              max={100}
              step={1}
              inputMode="numeric"
              defaultValue={editing?.depositReturningPercent ?? ""}
              placeholder="—"
              className={`${field} px-2 text-center`}
            />
          </label>
          <label className="min-w-0 text-sm text-dim">
            Peak %
            <input
              name="depositPeakPercent"
              type="number"
              min={1}
              max={100}
              step={1}
              inputMode="numeric"
              defaultValue={editing?.depositPeakPercent ?? ""}
              placeholder="—"
              className={`${field} px-2 text-center`}
            />
          </label>
        </div>
        <IntakeFieldsEditor
          key={formKey + (editing?.id ?? seed?.name ?? "new")}
          initial={draft?.intake ?? []}
        />
        <p className="text-xs leading-5 text-dim">
          Currency defaults to your country. Checkout charges this currency.
          Deposit is 1 to 100. Optional overrides: short-lead (within lead days),
          returning clients, and weekend peak. Leave blank to keep the base %.
        </p>
        <div className="flex flex-col gap-3 sm:flex-row">
          {editing ? (
            <button
              type="button"
              className="min-h-12 flex-1 rounded-full border border-line text-sm"
              onClick={resetForm}
            >
              Cancel
            </button>
          ) : null}
          <button
            type="submit"
            disabled={pending}
            className="min-h-12 flex-1 rounded-full bg-paper text-sm font-medium text-void disabled:opacity-40"
          >
            {pending ? "Saving..." : editing ? "Save package" : "Add package"}
          </button>
        </div>
      </form>
    </div>
  );
}
