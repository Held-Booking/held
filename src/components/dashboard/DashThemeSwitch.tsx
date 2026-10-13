"use client";

import { useEffect, useState, useTransition } from "react";
import { Desktop, Moon, Sun } from "@/components/brand/icons";
import { setTheme } from "@/app/theme/actions";
import { paintDashTheme, type DashTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

export function DashThemeSwitch({
  current,
  labels,
}: {
  current: DashTheme;
  labels: { theme: string; light: string; dark: string; system: string };
}) {
  const [selected, setSelected] = useState<DashTheme>(current);
  const [, startTransition] = useTransition();
  const options: Array<{ id: DashTheme; label: string; Icon: typeof Sun }> = [
    { id: "light", label: labels.light, Icon: Sun },
    { id: "dark", label: labels.dark, Icon: Moon },
    { id: "system", label: labels.system, Icon: Desktop },
  ];

  useEffect(() => {
    setSelected(current);
    paintDashTheme(current);
  }, [current]);

  useEffect(() => {
    paintDashTheme(selected);
    if (selected !== "system") return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => paintDashTheme("system");
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [selected]);

  function apply(next: DashTheme) {
    setSelected(next);
    paintDashTheme(next);
    startTransition(async () => {
      await setTheme(next);
    });
  }

  return (
    <div>
      <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.16em] text-dim">
        {labels.theme}
      </p>
      <div
        role="radiogroup"
        aria-label={labels.theme}
        className="inline-flex rounded-xl border border-line bg-void p-0.5"
      >
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={selected === option.id}
            aria-label={option.label}
            title={option.label}
            onClick={() => apply(option.id)}
            className={cn(
              "inline-flex size-9 items-center justify-center rounded-[10px] text-dim",
              selected === option.id && "bg-void-2 text-paper shadow-sm",
            )}
          >
            <option.Icon size={16} weight="regular" />
          </button>
        ))}
      </div>
    </div>
  );
}
