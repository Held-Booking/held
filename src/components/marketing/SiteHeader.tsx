"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { BrandWordmark } from "@/components/brand/BrandWordmark";
import { DEMO_SLUG } from "@/lib/constants";
import type { Locale } from "@/lib/i18n";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { cn } from "@/lib/utils";

export function SiteHeader({
  lang = "en",
  labels = {
    home: "Home",
    how: "How it works",
    demo: "Demo",
    pricing: "Pricing",
    login: "Log in",
    start: "Get started for free",
    startShort: "Get started",
    language: "Language",
    menu: "Menu",
    close: "Close",
  },
  sections = {
    product: "Product",
    company: "Company",
    about: "About Held",
    contact: "Contact",
    help: "Help",
    bookings: "Your bookings",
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
    startShort: string;
    language: string;
    menu: string;
    close: string;
  };
  sections?: {
    product: string;
    company: string;
    about: string;
    contact: string;
    help: string;
    bookings: string;
  };
}) {
  const pathname = usePathname();
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [productOpen, setProductOpen] = useState(false);
  const [companyOpen, setCompanyOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
    setProductOpen(false);
    setCompanyOpen(false);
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

  const desktop = [
    { href: "/#how", label: labels.how },
    { href: "/pricing", label: labels.pricing },
    { href: `/book/${DEMO_SLUG}`, label: labels.demo },
  ];
  const product = [
    { href: "/#how", label: labels.how },
    { href: `/book/${DEMO_SLUG}`, label: labels.demo },
  ];
  const company = [
    { href: "/about", label: sections.about },
    { href: "/contact", label: sections.contact },
    { href: "/help", label: sections.help },
  ];

  return (
    <>
      <header
        className={cn(
          "pointer-events-none fixed inset-x-0 z-40",
          open && "invisible",
        )}
        style={{ top: "var(--held-nav-shift)" }}
      >
        <div className="pointer-events-auto mx-auto w-full max-w-[112rem] px-3 sm:px-5 lg:px-8">
          <div className="held-nav flex h-14 items-center gap-2 rounded-[12px] px-2.5 sm:h-[4.5rem] sm:gap-3 sm:rounded-[14px] sm:px-4">
            <Link
              href="/"
              className="relative z-10 flex h-11 shrink-0 items-center rounded-full px-1.5 text-paper sm:h-12 sm:px-2"
            >
              <BrandWordmark className="text-[1.35rem] sm:text-[1.7rem]" />
            </Link>

            <nav className="ml-1 hidden items-center gap-0.5 lg:flex">
              {desktop.map((item) => (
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
                className="!hidden !h-11 !min-h-11 shrink-0 whitespace-nowrap rounded-full px-5 text-sm font-medium md:!inline-flex"
              >
                {labels.start}
              </ButtonLink>
              <button
                type="button"
                className="inline-flex size-10 items-center justify-center rounded-full text-paper hover:bg-void lg:hidden"
                aria-expanded={open}
                aria-controls={panelId}
                aria-label={open ? labels.close : labels.menu}
                onClick={() => setOpen(true)}
              >
                <MenuGlyph />
              </button>
            </div>
          </div>
        </div>
      </header>

      <div
        id={panelId}
        className={cn(
          "fixed inset-0 z-50 flex flex-col bg-void-2 lg:hidden",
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
        <div className="flex min-h-14 shrink-0 items-center gap-2 border-b border-line px-4 pt-[env(safe-area-inset-top)]">
          <Link href="/" className="flex h-11 min-w-0 items-center" onClick={() => setOpen(false)}>
            <BrandWordmark className="text-[1.35rem]" />
          </Link>
          <ButtonLink
            href="/signup"
            className="!ml-auto !h-9 !min-h-9 shrink-0 rounded-lg px-3 text-[13px] font-medium"
          >
            {labels.startShort}
          </ButtonLink>
          <button
            type="button"
            className="inline-flex size-10 items-center justify-center rounded-lg text-paper"
            aria-label={labels.close}
            tabIndex={open ? 0 : -1}
            onClick={() => setOpen(false)}
          >
            <CloseGlyph />
          </button>
        </div>

        <nav className="min-h-0 flex-1 overflow-y-auto px-5 pt-1">
          <AccordionRow
            label={sections.product}
            open={productOpen}
            onToggle={() => setProductOpen((value) => !value)}
          >
            {product.map((item) => (
              <DrawerLink key={item.href} href={item.href} label={item.label} nested />
            ))}
          </AccordionRow>
          <AccordionRow
            label={sections.company}
            open={companyOpen}
            onToggle={() => setCompanyOpen((value) => !value)}
          >
            {company.map((item) => (
              <DrawerLink key={item.href} href={item.href} label={item.label} nested />
            ))}
          </AccordionRow>
          <DrawerLink href="/pricing" label={labels.pricing} />
          <DrawerLink href="/me" label={sections.bookings} />
        </nav>

        <div className="shrink-0 border-t border-line bg-mist px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4">
          <LanguageSwitcher current={lang} className="mb-3 text-start" />
          <ButtonLink href="/login" variant="ghost" className="w-full rounded-xl">
            {labels.login}
          </ButtonLink>
          <ButtonLink href="/signup" className="mt-2.5 w-full rounded-xl">
            {labels.start}
          </ButtonLink>
        </div>
      </div>
    </>
  );
}

function AccordionRow({
  label,
  open,
  onToggle,
  children,
}: {
  label: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="border-b border-line">
      <button
        type="button"
        className="flex min-h-[3.35rem] w-full items-center justify-between gap-3 text-start text-[17px] font-medium text-paper"
        aria-expanded={open}
        onClick={onToggle}
      >
        {label}
        <ChevronDown open={open} />
      </button>
      {open ? <div className="pb-2">{children}</div> : null}
    </div>
  );
}

function DrawerLink({
  href,
  label,
  nested,
}: {
  href: string;
  label: string;
  nested?: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "flex items-center justify-between gap-3 text-paper",
        nested
          ? "min-h-12 border-t border-line pl-4 text-[15px]"
          : "min-h-[3.35rem] border-b border-line text-[17px] font-medium",
      )}
    >
      {label}
      <ArrowRight />
    </Link>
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

function ChevronDown({ open }: { open: boolean }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      aria-hidden
      className={cn("shrink-0 text-dim transition-transform", open && "rotate-180")}
    >
      <path
        d="M3 5.5 L8 10.5 L13 5.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ArrowRight() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden className="shrink-0 text-dim">
      <path
        d="M3 8h9.5 M9 4.5 L13.5 8 L9 11.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
