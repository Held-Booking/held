"use client";

import {
  ArrowSquareOut,
  CalendarBlank,
  Clock,
  CreditCard,
  GearSix,
  House,
  List,
  Package,
  SignOut,
  Storefront,
  UsersThree,
  X,
} from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { BrandWordmark } from "@/components/brand/BrandWordmark";
import type { Locale } from "@/lib/i18n";
import { paintDashTheme, type DashTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

export type DashLabels = {
  today: string;
  bookings: string;
  packages: string;
  storefront: string;
  hours: string;
  clients: string;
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
  { href: "/dashboard/clients", key: "clients" as const, Icon: UsersThree },
  { href: "/dashboard/services", key: "packages" as const, Icon: Package },
  { href: "/dashboard/settings?panel=hours", key: "hours" as const, Icon: Clock },
  { href: "/dashboard/storefront", key: "storefront" as const, Icon: Storefront },
];

export function DashboardShell({
  lang: _lang,
  labels,
  displayName,
  photoUrl,
  pageHref,
  theme,
  planName = null,
  railSlot = null,
  todoSlot = null,
  children,
}: {
  lang: Locale;
  labels: DashLabels;
  displayName: string;
  photoUrl?: string | null;
  pageHref: string;
  theme: DashTheme;
  /** Current commercial plan shown next to the account name. */
  planName?: "Free" | "Pro" | null;
  /** Server-streamed right rail (Suspense-friendly). */
  railSlot?: React.ReactNode;
  /** Remaining setup tasks, shown on every dashboard page except Today. */
  todoSlot?: React.ReactNode;
  children: React.ReactNode;
}) {
  void _lang;
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const closeMenu = () => setOpen(false);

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

  const mainNav = (
    <nav aria-label={labels.menu} className="flex flex-col gap-6">
      <div className="flex flex-col gap-0.5">
        {PRIMARY.map((item) => (
          <SideLink
            key={item.href}
            href={item.href}
            label={labels[item.key]}
            Icon={item.Icon}
            on={isOn(pathname, item.href, searchParams.get("panel"))}
            onNavigate={closeMenu}
          />
        ))}
      </div>
      <div className="flex flex-col gap-0.5">
        <p className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-dim/80">
          {labels.more}
        </p>
        <SideLink
          href="/dashboard/settings"
          label={labels.settings}
          Icon={GearSix}
          on={isOn(pathname, "/dashboard/settings", searchParams.get("panel"))}
          onNavigate={closeMenu}
        />
        <SideLink
          href="/dashboard/billing"
          label={labels.billing}
          Icon={CreditCard}
          on={pathname.startsWith("/dashboard/billing")}
          onNavigate={closeMenu}
        />
      </div>
    </nav>
  );

  const planBadge = planName ? (
    <Link
      href="/dashboard/billing"
      onClick={closeMenu}
      className={cn(
        "inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.08em]",
        planName === "Pro"
          ? "bg-signal/15 text-signal hover:bg-signal/25"
          : "bg-mist text-dim hover:bg-line/60",
      )}
      title="View plan and billing"
    >
      {planName}
    </Link>
  ) : null;

  const account = (
    <div className="space-y-2">
      <a
        href={pageHref}
        target="_blank"
        rel="noopener noreferrer"
        className="flex min-h-10 w-full items-center justify-between gap-2 rounded-lg border border-line bg-void px-2.5 text-sm text-paper transition-colors hover:border-signal/35 hover:bg-void-2"
      >
        <span className="truncate font-medium">{labels.view}</span>
        <ArrowSquareOut size={16} weight="regular" className="shrink-0 text-dim" />
      </a>
      <div className="flex min-w-0 items-center gap-2.5 rounded-lg px-1.5 py-1.5">
        <DashAvatar name={displayName} photoUrl={photoUrl} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium leading-5">{displayName}</p>
          {planBadge ? <div className="mt-1">{planBadge}</div> : null}
        </div>
      </div>
      <SignOutButton
        label={labels.logout}
        compact
        icon={<SignOut size={18} weight="regular" className="shrink-0" />}
      />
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
          <BrandWordmark className="text-[1.25rem] sm:text-[1.35rem]" />
        </Link>
        <div className="flex shrink-0 items-center gap-2">
          {planBadge}
          <button
            type="button"
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg text-paper hover:bg-void"
            aria-expanded={open}
            aria-controls={panelId}
            aria-label={open ? labels.close : labels.menu}
            onClick={() => setOpen(true)}
          >
            <List size={20} weight="regular" />
          </button>
        </div>
      </header>

      {open ? (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-paper/25 lg:hidden"
          aria-label={labels.close}
          onClick={() => setOpen(false)}
        />
      ) : null}

      <div
        id={panelId}
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-[min(17.5rem,88vw)] flex-col border-r border-line bg-void-2 pt-[env(safe-area-inset-top)] shadow-[8px_0_32px_-18px_rgba(7,26,49,0.28)] lg:hidden",
          open ? "translate-x-0" : "-translate-x-full",
        )}
        aria-hidden={!open}
        {...(!open ? { inert: true } : {})}
        style={{ transition: "transform 180ms ease" }}
      >
        <div className="flex min-h-14 shrink-0 items-center justify-between gap-2 border-b border-line px-3">
          <BrandWordmark className="text-[1.25rem]" />
          <button
            type="button"
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg text-paper hover:bg-void"
            aria-label={labels.close}
            tabIndex={open ? 0 : -1}
            onClick={() => setOpen(false)}
          >
            <X size={18} weight="regular" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-2.5 py-4">{mainNav}</div>
        <div className="border-t border-line px-2.5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {account}
        </div>
      </div>

      <aside className="hidden h-full w-[15.5rem] shrink-0 flex-col border-r border-line bg-void-2 lg:flex">
        <div className="flex h-14 shrink-0 items-center border-b border-line px-4">
          <Link href="/dashboard" className="inline-flex min-w-0">
            <BrandWordmark className="text-[1.35rem]" />
          </Link>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-2.5 py-4">{mainNav}</div>
        <div className="mt-auto border-t border-line px-2.5 py-3">{account}</div>
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
        <div className="min-h-0 min-w-0 flex-1 overflow-x-clip overflow-y-auto p-0 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:p-3 lg:p-4">
          <div className="mx-auto flex w-full min-w-0 max-w-[90rem] flex-col gap-3 sm:gap-4 lg:flex-row lg:items-start lg:gap-4">
            <div className="dash-stage dash-canvas min-w-0 flex-1 px-4 py-5 text-start sm:px-6 sm:py-6 lg:px-8 lg:py-7">
              {todoSlot}
              {children}
            </div>
            {railSlot}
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
        className="size-8 shrink-0 rounded-full object-cover ring-1 ring-line"
        onError={() => setBroken(true)}
      />
    );
  }
  return (
    <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-mist text-xs font-semibold text-paper ring-1 ring-line">
      {letter}
    </span>
  );
}

function SideLink({
  href,
  label,
  Icon,
  on,
  onNavigate,
}: {
  href: string;
  label: string;
  Icon: typeof House;
  on: boolean;
  onNavigate?: () => void;
}) {
  return (
    <Link
      href={href}
      prefetch={true}
      onClick={onNavigate}
      className={cn(
        "group relative flex min-h-10 min-w-0 items-center gap-2.5 rounded-lg px-2.5 text-sm transition-colors",
        on ? "bg-mist font-medium text-paper" : "text-dim hover:bg-void hover:text-paper",
      )}
    >
      <span
        className={cn(
          "absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-signal transition-opacity",
          on ? "opacity-100" : "opacity-0",
        )}
      />
      <Icon size={18} weight="regular" className="shrink-0" />
      <span className="truncate">{label}</span>
    </Link>
  );
}

function isOn(pathname: string, href: string, panel: string | null) {
  if (href === "/dashboard") return pathname === "/dashboard";
  if (href.startsWith("/dashboard/settings?panel=hours")) {
    return pathname.startsWith("/dashboard/settings") && panel === "hours";
  }
  if (href === "/dashboard/settings") {
    return pathname.startsWith("/dashboard/settings") && panel !== "hours";
  }
  return pathname.startsWith(href);
}
