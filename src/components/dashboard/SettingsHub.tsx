"use client";

import {
  Bank,
  CalendarCheck,
  Clock,
  LockKey,
  Palette,
  UserCircle,
} from "@/components/brand/icons";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";
import { DashPageHeader } from "@/components/dashboard/DashPageHeader";
import { DashThemeSwitch } from "@/components/dashboard/DashThemeSwitch";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import type { Locale } from "@/lib/i18n";
import type { DashTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

export type SettingsPanel =
  | "account"
  | "hours"
  | "calendars"
  | "bank"
  | "login"
  | "appearance";

const PANELS: SettingsPanel[] = [
  "account",
  "hours",
  "calendars",
  "bank",
  "login",
  "appearance",
];

function isPanel(value: string | null | undefined): value is SettingsPanel {
  return Boolean(value && PANELS.includes(value as SettingsPanel));
}

export function SettingsHub({
  lang,
  theme,
  labels,
  account,
  hours,
  calendars,
  bank,
  login,
}: {
  lang: Locale;
  theme: DashTheme;
  labels: {
    settings: string;
    account: string;
    accountHint: string;
    hours: string;
    hoursHint: string;
    calendars: string;
    calendarsHint: string;
    bank: string;
    bankHint: string;
    login: string;
    loginHint: string;
    appearance: string;
    appearanceHint: string;
    settingsHint: string;
    theme: string;
    themeLight: string;
    themeDark: string;
    themeSystem: string;
    language: string;
  };
  account: React.ReactNode;
  hours: React.ReactNode;
  calendars: React.ReactNode;
  bank: React.ReactNode;
  login: React.ReactNode;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const panelParam = searchParams.get("panel");
  const panel = isPanel(panelParam) ? panelParam : "account";

  const open = useCallback(
    (next: SettingsPanel) => {
      router.replace(`/dashboard/settings?panel=${next}`, { scroll: false });
    },
    [router],
  );

  const cards = useMemo(
    () => [
      { id: "account" as const, title: labels.account, hint: labels.accountHint, Icon: UserCircle },
      { id: "hours" as const, title: labels.hours, hint: labels.hoursHint, Icon: Clock },
      { id: "calendars" as const, title: labels.calendars, hint: labels.calendarsHint, Icon: CalendarCheck },
      { id: "bank" as const, title: labels.bank, hint: labels.bankHint, Icon: Bank },
      { id: "login" as const, title: labels.login, hint: labels.loginHint, Icon: LockKey },
      { id: "appearance" as const, title: labels.appearance, hint: labels.appearanceHint, Icon: Palette },
    ],
    [labels],
  );

  const active = cards.find((card) => card.id === panel) ?? cards[0];
  const body =
    panel === "hours"
      ? hours
      : panel === "calendars"
        ? calendars
        : panel === "bank"
          ? bank
          : panel === "login"
            ? login
            : panel === "appearance"
              ? (
                  <div className="space-y-6">
                    <DashThemeSwitch
                      current={theme}
                      labels={{
                        theme: labels.theme,
                        light: labels.themeLight,
                        dark: labels.themeDark,
                        system: labels.themeSystem,
                      }}
                    />
                    <LanguageSwitcher
                      current={lang}
                      variant="field"
                      label={labels.language}
                      onChanged={() => router.refresh()}
                    />
                  </div>
                )
              : account;

  return (
    <div>
      <DashPageHeader title={labels.settings} description={labels.settingsHint} />

      <div className="mt-8 flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-8">
        <nav
          aria-label={labels.settings}
          className="flex gap-1 overflow-x-auto lg:w-56 lg:shrink-0 lg:flex-col lg:gap-0.5 lg:overflow-visible"
        >
          {cards.map((card) => {
            const on = card.id === active.id;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => open(card.id)}
                className={cn(
                  "flex min-h-10 shrink-0 items-center gap-2.5 rounded-lg px-3 text-sm transition-colors lg:w-full lg:px-2.5",
                  on
                    ? "bg-mist font-medium text-paper"
                    : "text-dim hover:bg-void hover:text-paper",
                )}
                aria-current={on ? "page" : undefined}
              >
                <card.Icon size={18} weight="regular" className="shrink-0" />
                <span className="truncate">{card.title}</span>
              </button>
            );
          })}
        </nav>

        <section className="min-w-0 flex-1 rounded-2xl border border-line bg-void p-4 sm:p-5 lg:p-6">
          <div className="border-b border-line pb-4">
            <h2 className="text-lg font-medium tracking-tight text-paper">{active.title}</h2>
            <p className="mt-1 text-sm leading-relaxed text-dim">{active.hint}</p>
          </div>
          <div className="mt-5">{body}</div>
        </section>
      </div>
    </div>
  );
}
