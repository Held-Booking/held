"use client";

import { useState } from "react";

import { cn } from "@/lib/utils";

export function CopyLink({
  value,
  label = "Copy link",
  copied = "Copied",
  className,
}: {
  value: string;
  label?: string;
  copied?: string;
  className?: string;
}) {
  const [done, setDone] = useState(false);

  return (
    <button
      type="button"
      className={cn(
        "inline-flex min-h-12 w-full min-w-0 items-center justify-center rounded-full bg-paper px-4 text-sm font-medium text-void active:scale-[0.98] active:opacity-80 sm:w-auto sm:px-5",
        className,
      )}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setDone(true);
          window.setTimeout(() => setDone(false), 1600);
        } catch {
          setDone(false);
        }
      }}
    >
      {done ? copied : label}
    </button>
  );
}
