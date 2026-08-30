"use client";

import { useState, useTransition } from "react";
import {
  addCategory,
  moveCategory,
  removeCategory,
  updateCategory,
} from "@/app/dashboard/actions";

export type CategoryRow = {
  id: string;
  name: string;
  icon: string;
};

const field =
  "mt-1.5 min-h-12 w-full rounded-xl border border-line bg-void px-3 text-base text-paper placeholder:text-dim/60";

export function CategoryEditor({ initial }: { initial: CategoryRow[] }) {
  const [error, setError] = useState<string | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [editing, setEditing] = useState<CategoryRow | null>(null);
  const [pending, startTransition] = useTransition();

  function run(
    action: (formData: FormData) => Promise<{ error: string | null }>,
    formData: FormData,
    after?: () => void,
  ) {
    setError(null);
    startTransition(async () => {
      const result = await action(formData);
      if (result?.error) setError(result.error);
      else after?.();
    });
  }

  return (
    <section className="mt-12">
      <p className="text-[10px] uppercase tracking-[0.32em] text-signal">
        categories
      </p>
      <h2 className="mt-3 font-display text-2xl sm:text-3xl">Categories</h2>
      <p className="mx-auto mt-3 max-w-lg text-sm text-dim md:mx-0">
        Group packages on your public page. Sites, sessions, or visits. Optional.
      </p>

      {error ? (
        <p className="mt-6 rounded-xl border border-line bg-void-2 px-4 py-3 text-sm">
          {error}
        </p>
      ) : null}

      <ul className="mt-6 space-y-2">
        {initial.length === 0 ? (
          <li className="rounded-2xl border border-dashed border-line px-4 py-5 text-sm text-dim">
            No categories yet. Packages still show in one list.
          </li>
        ) : (
          initial.map((item, index) => (
            <li
              key={item.id}
              className="flex items-center gap-2 rounded-2xl border border-line bg-void-2 px-3 py-2.5"
            >
              <p className="min-w-0 flex-1 text-start text-[15px] font-medium">
                {item.icon ? (
                  <span className="me-2" aria-hidden>
                    {item.icon}
                  </span>
                ) : null}
                {item.name}
              </p>
              <form
                action={(formData) => run(moveCategory, formData)}
                className="shrink-0"
              >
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
              <form
                action={(formData) => run(moveCategory, formData)}
                className="shrink-0"
              >
                <input type="hidden" name="id" value={item.id} />
                <input type="hidden" name="dir" value="1" />
                <button
                  type="submit"
                  disabled={pending || index === initial.length - 1}
                  className="min-h-10 px-2 text-sm text-dim hover:text-paper disabled:opacity-30"
                >
                  Down
                </button>
              </form>
              <button
                type="button"
                className="shrink-0 px-2 text-sm text-dim hover:text-paper"
                onClick={() => {
                  setEditing(item);
                  setError(null);
                }}
              >
                Edit
              </button>
              <form
                action={(formData) => run(removeCategory, formData)}
                className="shrink-0"
              >
                <input type="hidden" name="id" value={item.id} />
                <button
                  type="submit"
                  disabled={pending}
                  className="min-h-10 px-2 text-sm text-dim hover:text-paper disabled:opacity-40"
                >
                  Remove
                </button>
              </form>
            </li>
          ))
        )}
      </ul>

      <form
        key={formKey + (editing?.id ?? "new")}
        className="mt-6 space-y-3 rounded-2xl border border-line bg-void-2 p-4 text-start"
        action={(formData) =>
          run(editing ? updateCategory : addCategory, formData, () => {
            setFormKey((n) => n + 1);
            setEditing(null);
          })
        }
      >
        {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
        <div className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-3">
          <label className="text-sm text-dim">
            Icon
            <input
              name="icon"
              maxLength={8}
              defaultValue={editing?.icon ?? ""}
              placeholder="✂️"
              className={`${field} px-2 text-center`}
            />
          </label>
          <label className="text-sm text-dim">
            Name
            <input
              name="name"
              required
              minLength={2}
              maxLength={40}
              defaultValue={editing?.name ?? ""}
              placeholder="Sites, photo, visits"
              className={field}
            />
          </label>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          {editing ? (
            <button
              type="button"
              className="min-h-12 flex-1 rounded-full border border-line text-sm"
              onClick={() => {
                setEditing(null);
                setFormKey((n) => n + 1);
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
              : editing
                ? "Save category"
                : "Add category"}
          </button>
        </div>
      </form>
    </section>
  );
}
