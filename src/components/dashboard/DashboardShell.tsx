"use client";

import {
  CalendarBlank,
  GearSix,
  House,
  List,
  Package,
  SignOut,
  Storefront,
  X,
} from "@/components/brand/icons";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { BrandWordmark } from "@/components/brand/BrandWordmark";
import { DashRightRail } from "@/components/dashboard/DashRightRail";
import type { DashRailModel } from "@/lib/dashboard-rail";
import type { Locale } from "@/lib/i18n";
import { paintDashTheme, type DashTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

export type DashLabels = {
  today: string;
  bookings: string;
  packages: string;
  storefront: string;
  hours: string;
  billing: string;
  settings: string;
  logout: string;
  menu: string;
  close: string;
  more: string;
  upgrade: string;
  view: string;
  theme: string;
  themeLight: string;
  themeDark: string;
  themeSystem: string;
};

const PRIMARY = [
  { href: "/dashboard", key: "today" as const, Icon: House },
  { href: "/dashboard/bookings", key: "bookings" as const, Icon: CalendarBlank },
  { href: "/dashboard/services", key: "packages" as const, Icon: Package },
  { href: "/dashboard/storefront", key: "storefront" as const, Icon: Storefront },
];

export function DashboardShell({
  lang: _lang,
  labels,
  displayName,
  photoUrl,
  pageHref: _pageHref,
  theme,
  rail,
  children,
}: {
  lang: Locale;
  labels: DashLabels;
  displayName: string;
  photoUrl?: string | null;
  pageHref: string;
  theme: DashTheme;
  rail: DashRailModel | null;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const panelId = useId();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    paintDashTheme(theme);
  }, [theme]);

  useEffect(() => {
    if (theme !== "system") return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => paintDashTheme("system");
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [theme]);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const nav = (
    <nav className="flex flex-col gap-0.5">
      {PRIMARY.map((item) => (
        <SideLink
          key={item.href}
          href={item.href}
          label={labels[item.key]}
          Icon={item.Icon}
          on={isOn(pathname, item.href)}
        />
      ))}
    </nav>
  );

  const footer = (
    <div className="space-y-0.5">
      <SideLink
        href="/dashboard/settings"
        label={labels.settings}
        Icon={GearSix}
        on={pathname.startsWith("/dashboard/settings")}
      />
      <SignOutButton label={labels.logout} compact icon={<SignOut size={18} weight="fill" />} />
    </div>
  );

  const identity = (
    <div className="flex min-w-0 items-center gap-2.5 px-2 py-2">
      <DashAvatar name={displayName} photoUrl={photoUrl} />
      <p className="min-w-0 flex-1 truncate text-sm font-medium">{displayName}</p>
    </div>
  );

  return (
    <div
      id="dash-app"
      data-theme={theme}
      data-theme-pref={theme}
      className="flex h-dvh min-h-0 flex-col overflow-hidden bg-void text-paper lg:flex-row"
    >
      <header className="flex min-h-14 shrink-0 items-center justify-between gap-3 border-b border-line bg-void-2 px-3 pt-[env(safe-area-inset-top)] sm:px-4 lg:hidden">
        <Link href="/dashboard" className="inline-flex min-w-0 items-center">
          <BrandWordmark className="truncate text-[1.25rem] sm:text-[1.35rem]" />
        </Link>
        <button
          type="button"
          className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl text-paper hover:bg-void"
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={open ? labels.close : labels.menu}
          onClick={() => setOpen(true)}
        >
          <List size={20} weight="bold" />
        </button>
      </header>

      {open ? (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-paper/20 lg:hidden"
          aria-label={labels.close}
          onClick={() => setOpen(false)}
        />
      ) : null}

      <div
        id={panelId}
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-[min(19.5rem,88vw)] flex-col border-r border-line bg-void-2 pt-[env(safe-area-inset-top)] shadow-[8px_0_32px_-18px_rgba(7,26,49,0.35)] lg:hidden",
          open ? "translate-x-0" : "-translate-x-full",
        )}
        aria-hidden={!open}
        {...(!open ? { inert: true } : {})}
        style={{ transition: "transform 180ms ease" }}
      >
        <div className="flex min-h-14 shrink-0 items-center justify-between gap-2 px-2 sm:px-3">
          <div className="min-w-0 flex-1">{identity}</div>
          <button
            type="button"
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl text-paper"
            aria-label={labels.close}
            tabIndex={open ? 0 : -1}
            onClick={() => setOpen(false)}
          >
            <X size={18} weight="bold" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-6">
          {nav}
        </div>
        <div className="border-t border-line px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {footer}
        </div>
      </div>

      <aside className="hidden h-full w-[15.75rem] shrink-0 flex-col border-r border-line bg-void-2 px-3 py-4 lg:flex">
        <Link href="/dashboard" className="mb-5 inline-flex px-2">
          <BrandWordmark className="text-[1.45rem]" />
        </Link>
        {identity}
        <div className="mt-4 min-h-0 flex-1 overflow-y-auto">{nav}</div>
        <div className="mt-auto border-t border-line pt-3">{footer}</div>
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
        <div className="min-h-0 min-w-0 flex-1 overflow-x-clip overflow-y-auto p-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-4 lg:p-5">
          <div className="mx-auto flex w-full min-w-0 max-w-[88rem] flex-col gap-3 sm:gap-4 lg:flex-row lg:items-start lg:gap-5">
            <div className="dash-stage dash-canvas min-w-0 flex-1 p-3 text-start sm:p-6 lg:p-7">
              {children}
            </div>
            {rail ? (
              <DashRightRail
                rail={rail}
                className="min-w-0 lg:sticky lg:top-0 lg:w-[18.5rem] lg:shrink-0"
              />
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

function DashAvatar({ name, photoUrl }: { name: string; photoUrl?: string | null }) {
  const [broken, setBroken] = useState(false);
  const letter = name.trim().slice(0, 1).toUpperCase() || "H";
  if (photoUrl && !broken) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photoUrl}
        alt=""
        className="size-8 shrink-0 rounded-full object-cover"
        onError={() => setBroken(true)}
      />
    );
  }
  return (
    <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-signal/15 text-xs font-semibold text-paper">
      {letter}
    </span>
  );
}

function SideLink({
  href,
  label,
  Icon,
  on,
}: {
  href: string;
  label: string;
  Icon: typeof House;
  on: boolean;
}) {
  return (
    <Link
      href={href}
      prefetch={false}
      className={cn(
        "flex min-h-10 min-w-0 items-center gap-2.5 rounded-xl px-2.5 text-sm",
        on ? "bg-signal/15 font-medium text-paper" : "text-dim hover:bg-void hover:text-paper",
      )}
    >
      <Icon size={18} weight="fill" className="shrink-0" />
      <span className="truncate">{label}</span>
    </Link>
  );
}

function isOn(pathname: string, href: string) {
  return href === "/dashboard" ? pathname === "/dashboard" : pathname.startsWith(href);
}
