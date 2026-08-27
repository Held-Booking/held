"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { BrandWordmark } from "@/components/brand/BrandWordmark";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type Labels = {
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
};

export function DashboardShell({
  lang,
  labels,
  children,
}: {
  lang: Locale;
  labels: Labels;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const links = [
    { href: "/dashboard", label: labels.today },
    { href: "/dashboard/bookings", label: labels.bookings },
    { href: "/dashboard/services", label: labels.packages },
    { href: "/dashboard/storefront", label: labels.storefront },
    { href: "/dashboard/availability", label: labels.hours },
    { href: "/dashboard/billing", label: labels.billing },
    { href: "/dashboard/settings", label: labels.settings },
  ];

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

  return (
    <div className="flex min-h-dvh flex-1 flex-col overflow-x-clip bg-void md:flex-row">
      <header className="sticky top-0 z-50 flex h-14 items-center justify-between gap-3 border-b border-line bg-void-2 px-5 md:hidden">
        <Link href="/" className="inline-flex min-w-0 items-center">
          <BrandWordmark className="text-[1.4rem]" />
        </Link>
        <button
          type="button"
          className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg text-paper hover:bg-void"
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={open ? labels.close : labels.menu}
          onClick={() => setOpen(true)}
        >
          <MenuGlyph />
        </button>
      </header>

      <div
        id={panelId}
        className={cn(
          "fixed inset-0 z-50 flex flex-col bg-void-2 md:hidden",
          open ? "pointer-events-auto" : "pointer-events-none",
        )}
        aria-hidden={!open}
        {...(!open ? { inert: true } : {})}
        style={{
          transform: open ? "translateY(0)" : "translateY(-8px)",
          opacity: open ? 1 : 0,
          transition: "opacity 180ms ease, transform 180ms ease",
        }}
      >
        <div className="flex min-h-14 shrink-0 items-center justify-between gap-3 border-b border-line px-5 pt-[env(safe-area-inset-top)]">
          <Link href="/" className="inline-flex min-w-0 items-center">
            <BrandWordmark className="text-[1.4rem]" />
          </Link>
          <button
            type="button"
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg text-paper"
            aria-label={labels.close}
            tabIndex={open ? 0 : -1}
            onClick={() => setOpen(false)}
          >
            <CloseGlyph />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-4">
          <NavList links={links} pathname={pathname} rows />
        </div>
        <div className="shrink-0 space-y-3 border-t border-line bg-mist px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4">
          <LanguageSwitcher current={lang} className="text-center" />
          <SignOutButton label={labels.logout} />
        </div>
      </div>

      <aside className="hidden w-64 shrink-0 flex-col border-r border-line bg-void-2 px-5 py-6 md:flex">
        <Link href="/" className="inline-flex items-center">
          <BrandWordmark className="text-[1.5rem]" />
        </Link>
        <NavList links={links} pathname={pathname} className="mt-8" />
        <div className="mt-auto space-y-3 border-t border-line pt-4">
          <LanguageSwitcher current={lang} className="text-start" />
          <SignOutButton label={labels.logout} />
        </div>
      </aside>

      <div className="min-w-0 flex-1 overflow-x-clip px-5 py-7 sm:px-8 sm:py-8 lg:px-10">
        <div className="dash-canvas mx-auto w-full max-w-6xl text-center md:text-start">
          {children}
        </div>
      </div>
    </div>
  );
}

function NavList({
  links,
  pathname,
  className,
  rows,
}: {
  links: Array<{ href: string; label: string }>;
  pathname: string;
  className?: string;
  rows?: boolean;
}) {
  return (
    <nav className={cn("flex flex-col", rows && "border-t border-line", className)}>
      {links.map((link) => {
        const on =
          link.href === "/dashboard"
            ? pathname === "/dashboard"
            : pathname.startsWith(link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            prefetch={false}
            className={cn(
              "flex min-h-11 items-center px-3 text-[15px]",
              rows ? "border-b border-line" : "rounded-xl",
              on ? "bg-paper text-void" : "text-dim hover:bg-void hover:text-paper",
              rows && on && "bg-transparent font-medium text-paper",
            )}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}

function MenuGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
      <path
        d="M2.5 5h13 M2.5 9h13 M2.5 13h13"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

function CloseGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
      <path
        d="M2.5 2.5 L13.5 13.5 M13.5 2.5 L2.5 13.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}
