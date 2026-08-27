"use client";

import { HOLD_EXTEND_SHOW_MS, holdDeadline } from "@/lib/hold";
import { fill } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useEffect, useState } from "react";

function formatClock(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

export function HoldTimer({
  holdUntil,
  untilLabel,
  copy,
  extending,
  onExtend,
}: {
  holdUntil: string;
  untilLabel: string;
  copy: {
    holdUntil: string;
    holdExtend: string;
    holdExtendHint: string;
    holdExtending: string;
  };
  extending?: boolean;
  onExtend: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [holdUntil]);

  const remaining = holdDeadline(holdUntil) - now;
  const showExtend = remaining > 0 && remaining <= HOLD_EXTEND_SHOW_MS;
  const tone =
    remaining <= HOLD_EXTEND_SHOW_MS
      ? "red"
      : remaining <= 15 * 60 * 1000
        ? "amber"
        : "green";

  return (
    <div
      className={cn(
        "rounded-[1.35rem] border px-4 py-4 text-center",
        tone === "green" && "border-signal/30 bg-[#e8f1ff]",
        tone === "amber" && "border-[#d97706]/35 bg-[#fff6e8]",
        tone === "red" && "border-[#b42318]/35 bg-[#fdecea]",
      )}
      role="status"
      aria-live="polite"
    >
      <p
        className={cn(
          "font-display text-4xl leading-none tabular-nums",
          tone === "green" && "text-signal",
          tone === "amber" && "text-[#b54708]",
          tone === "red" && "text-[#b42318]",
        )}
      >
        {formatClock(remaining)}
      </p>
      <p className="mt-3 text-sm leading-relaxed text-dim">
        {fill(copy.holdUntil, { time: untilLabel })}
      </p>
      {showExtend ? (
        <div className="mt-4">
          <button
            type="button"
            onClick={onExtend}
            disabled={extending}
            className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-paper px-5 text-sm font-medium text-void disabled:opacity-40"
          >
            {extending ? copy.holdExtending : copy.holdExtend}
          </button>
          <p className="mt-2 text-xs text-dim">{copy.holdExtendHint}</p>
        </div>
      ) : null}
    </div>
  );
}
