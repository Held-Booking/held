"use client";

import { useState, useTransition } from "react";
import { saveClientNotes } from "@/app/dashboard/actions";

export function ClientNotesForm({
  id,
  notes,
}: {
  id: string;
  notes: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="mt-3 space-y-2"
      action={(formData) => {
        setError(null);
        setSaved(false);
        startTransition(async () => {
          const result = await saveClientNotes(formData);
          if (result?.error) setError(result.error);
          else setSaved(true);
        });
      }}
    >
      <input type="hidden" name="id" value={id} />
      <label className="block text-sm text-dim">
        Notes
        <textarea
          name="notes"
          rows={2}
          maxLength={2000}
          defaultValue={notes}
          placeholder="Preferences, allergies, how they found you"
          className="mt-1.5 w-full rounded-xl bg-void px-3 py-2 text-sm text-paper outline-none ring-1 ring-transparent transition focus:ring-signal/35 placeholder:text-dim/60"
        />
      </label>
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="min-h-9 rounded-full bg-paper px-3 text-sm text-void disabled:opacity-40"
        >
          {pending ? "Saving..." : "Save notes"}
        </button>
        {error ? <p className="text-sm text-dim">{error}</p> : null}
        {saved && !error ? <p className="text-sm text-dim">Saved.</p> : null}
      </div>
    </form>
  );
}
