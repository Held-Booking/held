"use client";

import { X } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

export function DashDialog({
  open,
  title,
  description,
  onClose,
  wide,
  children,
}: {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  wide?: boolean;
  children: React.ReactNode;
}) {
  const [host, setHost] = useState<HTMLElement | null>(null);

  useEffect(() => {
    setHost(document.getElementById("dash-app") ?? document.body);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open || !host) return null;

  return createPortal(
    <div className="dash-dialog fixed inset-0 z-[80] flex items-end justify-center p-0 sm:items-center sm:p-6">
      <button
        type="button"
        className="absolute inset-0 bg-paper/30 backdrop-blur-[2px]"
        aria-label="Close"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="dash-dialog-title"
        className={cn(
          "relative z-10 flex w-full min-w-0 flex-col overflow-hidden border border-line bg-void-2",
          "max-h-[min(92dvh,100%)] rounded-t-2xl pb-[env(safe-area-inset-bottom)]",
          "shadow-[0_32px_80px_-28px_rgba(7,26,49,0.45)]",
          "sm:max-h-[min(88dvh,52rem)] sm:rounded-3xl",
          wide ? "sm:max-w-3xl" : "sm:max-w-xl",
        )}
      >
        <header className="flex shrink-0 items-start gap-3 border-b border-line px-4 py-3.5 sm:px-5 sm:py-4">
          <div className="min-w-0 flex-1">
            <h2
              id="dash-dialog-title"
              className="font-display text-lg leading-snug tracking-tight sm:text-xl"
            >
              {title}
            </h2>
            {description ? (
              <p className="mt-1 text-sm leading-relaxed text-dim">{description}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl text-dim hover:bg-void hover:text-paper"
          >
            <X size={18} weight="bold" />
          </button>
        </header>
        <div className="min-h-0 min-w-0 flex-1 overflow-x-clip overflow-y-auto px-4 py-4 sm:px-5 sm:py-5">
          {children}
        </div>
      </div>
    </div>,
    host,
  );
}
