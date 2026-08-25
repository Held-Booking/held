import { SiteChrome } from "@/components/marketing/SiteChrome";
import { Reveal } from "@/components/fx/Reveal";
import { Breadcrumbs } from "@/components/seo/Breadcrumbs";
import { CompanyStamp } from "@/components/legal/CompanyStamp";

export function LegalPage({
  kicker,
  title,
  path,
  children,
}: {
  kicker: string;
  title: string;
  path?: string;
  children: React.ReactNode;
}) {
  return (
    <SiteChrome>
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-4 pb-10 held-below-nav text-center sm:px-6 lg:text-start">
        <Reveal>
          {path ? <Breadcrumbs items={[{ name: title, path }]} /> : null}
          <p className={`${path ? "mt-6" : ""} text-[10px] uppercase tracking-[0.32em] text-signal`}>
            {kicker}
          </p>
          <h1 className="mt-3 font-display text-3xl sm:text-6xl">{title}</h1>
        </Reveal>
        <Reveal delay={0.06} className="held-shell mt-8 space-y-5 rounded-[1.75rem] px-5 py-8 text-sm leading-relaxed text-dim sm:rounded-[2.25rem] sm:px-10 sm:py-10 sm:text-base">
          {children}
          <CompanyStamp className="justify-center border-t border-line pt-5 text-center lg:justify-start lg:text-start" />
        </Reveal>
      </main>
    </SiteChrome>
  );
}
