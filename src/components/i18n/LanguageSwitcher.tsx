"use client";

import { useId, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setLang } from "@/app/i18n/actions";
import {
  LOCALE_CODES,
  LOCALE_LABELS,
  LOCALES,
  type Locale,
} from "@/lib/i18n/config";
import { cn } from "@/lib/utils";

export function LanguageSwitcher({
  current,
  className = "",
  variant = "compact",
  label,
  onChanged,
}: {
  current: Locale;
  className?: string;
  variant?: "compact" | "field";
  label?: string;
  onChanged?: () => void;
}) {
  const id = useId();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <div className={className}>
      <label className={variant === "field" ? "block text-sm text-dim" : "sr-only"} htmlFor={id}>
        {label ?? "Language"}
      </label>
      <select
        id={id}
        name="lang"
        value={current}
        disabled={pending}
        title={LOCALE_LABELS[current]}
        suppressHydrationWarning
        onChange={(event) => {
          const lang = event.target.value;
          const formData = new FormData();
          formData.set("lang", lang);
          startTransition(async () => {
            await setLang(formData);
            onChanged?.();
            router.refresh();
          });
        }}
        className={cn(
          variant === "field"
            ? "mt-1.5 min-h-12 w-full rounded-xl border border-line bg-void px-3 text-base text-paper"
            : "min-h-9 min-w-[3.25rem] appearance-none rounded-[12px] border-0 bg-transparent px-2.5 text-center text-[11px] font-semibold tracking-[0.14em] text-paper",
          pending && "opacity-50",
        )}
      >
        {LOCALES.map((item) => (
          <option key={item} value={item}>
            {variant === "field" ? LOCALE_LABELS[item] : LOCALE_CODES[item]}
          </option>
        ))}
      </select>
    </div>
  );
}
