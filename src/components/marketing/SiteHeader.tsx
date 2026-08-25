"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import {
  CalendarGlyph,
  HomeGlyph,
  PriceGlyph,
  UserGlyph,
} from "@/components/brand/ProductIcons";
import { BrandWordmark } from "@/components/brand/BrandWordmark";
import { WeekMark } from "@/components/brand/WeekMark";
import { DEMO_SLUG } from "@/lib/constants";
import type { Locale } from "@/lib/i18n";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { cn } from "@/lib/utils";

const PILL = {
  type: "spring" as const,
  stiffness: 240,
  damping: 30,
  mass: 0.85,
};

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SiteHeader({
  lang = "en",
  labels = {
    home: "Home",
    how: "How it works",
    demo: "Demo",
    pricing: "Pricing",
    login: "Log in",
    start: "Get started for free",
    language: "Language",
  },
}: {
  lang?: Locale;
  theme?: string;
  labels?: {
    home: string;
    how: string;
    demo: string;
    pricing: string;
    login: string;
    start: string;
    language: string;
  };
}) {
  const pathname = usePathname();
  const prefersReduce = useReducedMotion();
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  const reduce = hydrated && prefersReduce === true;
  const NAV = [
    { href: "/#how", label: labels.how },
    { href: "/pricing", label: labels.pricing },
    { href: `/book/${DEMO_SLUG}`, label: labels.demo },
  ];
  const DOCK = [
    { href: "/", label: labels.home, icon: IconHome },
    { href: `/book/${DEMO_SLUG}`, label: labels.demo, icon: IconDemo },
    { href: "/pricing", label: labels.pricing, icon: IconPrice },
    { href: "/login", label: labels.login, icon: IconLogin },
  ];

  return (
    <>
      <header
        suppressHydrationWarning
        className="pointer-events-none fixed inset-x-0 z-40"
        style={{ top: "var(--held-nav-shift)" }}
      >
        <div className="pointer-events-auto mx-auto w-full max-w-[112rem] px-3 sm:px-5 lg:px-8">
          <div className="held-nav flex h-14 items-center gap-2 rounded-full px-2.5 sm:h-[4.5rem] sm:gap-3 sm:px-4">
            <Link
              href="/"
              suppressHydrationWarning
              className="relative z-10 flex h-11 shrink-0 items-center gap-1.5 rounded-full px-1.5 text-paper sm:h-12 sm:gap-2 sm:px-2"
            >
              <BrandWordmark className="text-[1.15rem] sm:text-[1.4rem]" />
              <WeekMark className="h-[18px] w-[4.4rem] sm:h-[22px] sm:w-[5.4rem]" />
            </Link>

            <nav className="ml-1 hidden items-center gap-0.5 lg:flex">
              {NAV.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="inline-flex h-10 items-center rounded-full px-3 text-sm font-medium text-paper/80 hover:bg-void hover:text-paper"
                >
                  {item.label}
                </Link>
              ))}
            </nav>

            <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1.5">
              <LanguageSwitcher current={lang} />
              <Link
                href="/login"
                className="hidden h-10 min-h-10 items-center rounded-full px-3 text-sm font-medium text-paper md:inline-flex"
              >
                {labels.login}
              </Link>
              <ButtonLink
                href="/signup"
                className="!h-9 !min-h-9 shrink-0 whitespace-nowrap rounded-full px-2.5 text-[10px] font-medium min-[380px]:px-3 min-[380px]:text-[11px] sm:!h-11 sm:!min-h-11 sm:px-5 sm:text-sm"
              >
                {labels.start}
              </ButtonLink>
            </div>
          </div>
        </div>
      </header>

      {hydrated ? (
      <nav
        className="glass-island fixed inset-x-3 z-30 overflow-hidden rounded-full md:hidden"
        style={{
          bottom: "max(0.55rem, env(safe-area-inset-bottom))",
        }}
      >
        <div className="grid grid-cols-4 p-1">
          {DOCK.map((item) => {
            const on = isActive(pathname, item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "relative flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-full px-1 text-[11px] font-medium leading-none",
                  on ? "text-on-pill" : "text-dim",
                )}
              >
                {on ? (
                  <motion.span
                    layoutId="dock-pill"
                    className="glass-pill absolute inset-0 rounded-full"
                    transition={reduce ? { duration: 0 } : PILL}
                  />
                ) : null}
                <Icon />
                <span className="relative z-10">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
      ) : null}
    </>
  );
}

function IconHome() {
  return <HomeGlyph size={18} />;
}

function IconDemo() {
  return <CalendarGlyph size={18} />;
}

function IconPrice() {
  return <PriceGlyph size={18} />;
}

function IconLogin() {
  return <UserGlyph size={18} />;
}
