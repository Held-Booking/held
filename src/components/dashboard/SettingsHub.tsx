"use client";

import {
  Bank,
  CalendarCheck,
  CaretRight,
  ChatCircleText,
  Clock,
  LockKey,
  Palette,
  UserCircle,
} from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { DashDialog } from "@/components/dashboard/DashDialog";
import { DashPageHeader } from "@/components/dashboard/DashPageHeader";
import { DashThemeSwitch } from "@/components/dashboard/DashThemeSwitch";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import type { Locale } from "@/lib/i18n";
import type { DashTheme } from "@/lib/theme";

export type SettingsPanel =
  | "account"
  | "hours"
  | "calendars"
  | "bank"
  | "login"
  | "appearance"
  | "review";

const PANELS: SettingsPanel[] = [
  "account",
  "hours",
  "calendars",
  "bank",
  "login",
  "appearance",
  "review",
];

function isPanel(value: string | null | undefined): value is SettingsPanel {
  return Boolean(value && PANELS.includes(value as SettingsPanel));
}

export function SettingsHub({
  lang,
  theme,
  initialPanel,
  labels,
  account,
  hours,
  calendars,
  bank,
  login,
  review,
}: {
  lang: Locale;
  theme: DashTheme;
  initialPanel?: string | null;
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
    review: string;
    reviewHint: string;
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
  review: React.ReactNode;
}) {
  const router = useRouter();
  const [panel, setPanel] = useState<SettingsPanel | null>(
    isPanel(initialPanel) ? initialPanel : null,
  );

  useEffect(() => {
    setPanel(isPanel(initialPanel) ? initialPanel : null);
  }, [initialPanel]);

  const open = useCallback(
    (next: SettingsPanel) => {
      setPanel(next);
      router.replace(`/dashboard/settings?panel=${next}`, { scroll: false });
    },
    [router],
  );

  const close = useCallback(() => {
    setPanel(null);
    router.replace("/dashboard/settings", { scroll: false });
  }, [router]);

  const cards = useMemo(
    () => [
      { id: "account" as const, title: labels.account, hint: labels.accountHint, Icon: UserCircle },
      { id: "hours" as const, title: labels.hours, hint: labels.hoursHint, Icon: Clock },
      { id: "calendars" as const, title: labels.calendars, hint: labels.calendarsHint, Icon: CalendarCheck },
      { id: "bank" as const, title: labels.bank, hint: labels.bankHint, Icon: Bank },
      { id: "login" as const, title: labels.login, hint: labels.loginHint, Icon: LockKey },
      { id: "review" as const, title: labels.review, hint: labels.reviewHint, Icon: ChatCircleText },
      { id: "appearance" as const, title: labels.appearance, hint: labels.appearanceHint, Icon: Palette },
    ],
    [labels],
  );

  const active = cards.find((card) => card.id === panel);
  const body =
    panel === "account"
      ? account
      : panel === "hours"
        ? hours
        : panel === "calendars"
          ? calendars
          : panel === "bank"
            ? bank
            : panel === "login"
              ? login
              : panel === "review"
                ? review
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
                      />
                    </div>
                  )
                : null;

  return (
    <div>
      <DashPageHeader
        title={labels.settings}
        description={labels.settingsHint}
      />
      <ul className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {cards.map((card) => (
          <li key={card.id}>
            <button
              type="button"
              onClick={() => open(card.id)}
              className="flex w-full min-w-0 items-start gap-3 rounded-2xl border border-line bg-void p-3 text-start hover:border-signal/40 hover:bg-void-2 sm:gap-3.5 sm:p-4"
            >
              <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-signal/12 text-signal">
                <card.Icon size={22} weight="duotone" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-paper">{card.title}</span>
                <span className="mt-0.5 block text-sm leading-5 text-dim">{card.hint}</span>
              </span>
              <CaretRight size={16} weight="bold" className="mt-1 shrink-0 text-dim" />
            </button>
          </li>
        ))}
      </ul>
      <DashDialog
        open={Boolean(panel)}
        title={active?.title ?? labels.settings}
        description={active?.hint}
        onClose={close}
        wide={panel === "hours" || panel === "account"}
      >
        {body}
      </DashDialog>
    </div>
  );
}
