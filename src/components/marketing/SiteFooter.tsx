import type { ReactNode } from "react";
import Link from "next/link";
import { CompanyStamp } from "@/components/legal/CompanyStamp";
import { BrandWordmark } from "@/components/brand/BrandWordmark";
import { WeekMark } from "@/components/brand/WeekMark";
import { BRAND, DEMO_SLUG, SOCIAL_PROFILES } from "@/lib/constants";
import type { Locale } from "@/lib/i18n";

type FooterLabels = {
  product: string;
  company: string;
  support: string;
  legal: string;
  pricing: string;
  terms: string;
  privacy: string;
  contact: string;
  about: string;
  help: string;
  how: string;
  security: string;
  demo: string;
  line: string;
  rights: string;
};

function FooterLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-9 items-center justify-center text-sm text-dim hover:text-paper lg:justify-start"
    >
      {label}
    </Link>
  );
}

function FooterGroup({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0 text-center lg:text-start">
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-paper">
        {title}
      </p>
      <nav className="mt-3 flex flex-col items-center gap-0.5 lg:items-start">{children}</nav>
    </div>
  );
}

export function SiteFooter({
  labels,
}: {
  lang?: Locale;
  labels: FooterLabels;
  theme?: string;
}) {
  const socials = SOCIAL_PROFILES.filter((item) => item.href);
  const year = new Date().getFullYear();

  return (
    <footer className="relative z-10 mt-auto px-3 pb-3 sm:px-4 lg:px-6">
      <div className="ink-panel mx-auto w-full max-w-[112rem] overflow-hidden rounded-xl px-5 py-10 sm:rounded-2xl sm:px-10 sm:py-12 lg:rounded-[1.25rem] lg:px-14 lg:py-14">
        <div className="flex flex-col items-center gap-10 text-center lg:flex-row lg:items-start lg:justify-between lg:gap-20 lg:text-start">
          <div className="max-w-sm">
            <Link
              href="/"
              className="inline-flex items-center justify-center gap-2 text-paper lg:justify-start"
            >
              <BrandWordmark className="text-[1.2rem] sm:text-[1.35rem]" />
              <WeekMark className="h-[18px] w-[4.4rem]" />
            </Link>
            <p className="mt-4 text-sm leading-relaxed text-dim">{labels.line}</p>
            {socials.length > 0 ? (
              <nav className="mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 lg:justify-start">
                {socials.map((item) => (
                  <a
                    key={item.label}
                    href={item.href}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-11 items-center text-sm text-dim hover:text-paper"
                  >
                    {item.label}
                  </a>
                ))}
              </nav>
            ) : null}
          </div>

          <div className="grid w-full grid-cols-1 justify-items-center gap-y-8 sm:grid-cols-2 sm:gap-x-8 lg:grid-cols-4 lg:min-w-[36rem] lg:flex-1 lg:justify-items-stretch lg:gap-x-10">
            <FooterGroup title={labels.product}>
              <FooterLink href="/how-it-works" label={labels.how} />
              <FooterLink href="/pricing" label={labels.pricing} />
              <FooterLink href={`/book/${DEMO_SLUG}`} label={labels.demo} />
            </FooterGroup>
            <FooterGroup title={labels.company}>
              <FooterLink href="/about" label={labels.about} />
              <FooterLink href="/contact" label={labels.contact} />
            </FooterGroup>
            <FooterGroup title={labels.support}>
              <FooterLink href="/help" label={labels.help} />
              <FooterLink href="/security" label={labels.security} />
            </FooterGroup>
            <FooterGroup title={labels.legal}>
              <FooterLink href="/terms" label={labels.terms} />
              <FooterLink href="/privacy" label={labels.privacy} />
            </FooterGroup>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center gap-3 border-t border-line pt-6 text-center lg:flex-row lg:items-center lg:justify-between lg:text-start">
          <CompanyStamp className="justify-center lg:justify-start" />
          <p className="shrink-0 text-xs text-dim">
            © {year} {BRAND.name}. {labels.rights}
          </p>
        </div>
      </div>
    </footer>
  );
}
