"use client";

import { useState } from "react";
import {
  MAX_INTAKE_FIELDS,
  type IntakeField,
  type IntakeType,
} from "@/lib/intake";

const fieldClass =
  "mt-1.5 min-h-12 w-full rounded-xl border border-line bg-void px-3 text-base text-paper placeholder:text-dim/60";

export function IntakeFieldsEditor({ initial }: { initial: IntakeField[] }) {
  const [fields, setFields] = useState<IntakeField[]>(initial);

  function add() {
    if (fields.length >= MAX_INTAKE_FIELDS) return;
    setFields((list) => [
      ...list,
      {
        id: crypto.randomUUID(),
        label: "",
        type: "text",
        required: true,
        options: [],
      },
    ]);
  }

  function patch(id: string, next: Partial<IntakeField>) {
    setFields((list) =>
      list.map((item) => (item.id === id ? { ...item, ...next } : item)),
    );
  }

  function setType(id: string, type: IntakeType) {
    setFields((list) =>
      list.map((item) => {
        if (item.id !== id) return item;
        if (type === "choice") {
          return {
            ...item,
            type,
            options: item.options.length >= 2 ? item.options : ["", ""],
          };
        }
        return { ...item, type, options: [] };
      }),
    );
  }

  return (
    <div className="space-y-3">
      <input type="hidden" name="intakeFields" value={JSON.stringify(fields)} />
      <p className="text-sm text-dim">Questions before they pay</p>
      <p className="text-xs leading-5 text-dim">
        Ask up to 8 things. Address, hair type, or what to cover. Shown on the
        booking page before the deposit.
      </p>
      {fields.map((item, index) => (
        <div
          key={item.id}
          className="space-y-3 rounded-2xl border border-line bg-void p-3"
        >
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs uppercase tracking-[0.16em] text-dim">
              Question {index + 1}
            </p>
            <button
              type="button"
              className="text-sm text-dim hover:text-paper"
              onClick={() =>
                setFields((list) => list.filter((row) => row.id !== item.id))
              }
            >
              Remove
            </button>
          </div>
          <label className="block text-sm text-dim">
            Label
            <input
              value={item.label}
              onChange={(e) => patch(item.id, { label: e.target.value })}
              maxLength={80}
              placeholder="Your address"
              className={fieldClass}
            />
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block text-sm text-dim">
              Type
              <select
                value={item.type}
                onChange={(e) => setType(item.id, e.target.value as IntakeType)}
                className={fieldClass}
              >
                <option value="text">Short answer</option>
                <option value="textarea">Longer answer</option>
                <option value="choice">Choice</option>
              </select>
            </label>
            <label className="flex items-end gap-2 pb-3 text-sm text-dim">
              <input
                type="checkbox"
                checked={item.required}
                onChange={(e) =>
                  patch(item.id, { required: e.target.checked })
                }
                className="size-4 rounded border-line"
              />
              Required
            </label>
          </div>
          {item.type === "choice" ? (
            <label className="block text-sm text-dim">
              Options, one per line
              <textarea
                value={item.options.join("\n")}
                onChange={(e) =>
                  patch(item.id, {
                    options: e.target.value.split("\n").slice(0, 8),
                  })
                }
                rows={4}
                placeholder={"Home\nStudio"}
                className={`${fieldClass} min-h-[6.5rem] py-3`}
              />
            </label>
          ) : null}
        </div>
      ))}
      {fields.length < MAX_INTAKE_FIELDS ? (
        <button
          type="button"
          onClick={add}
          className="text-sm text-signal"
        >
          Add a question
        </button>
      ) : null}
    </div>
  );
}
