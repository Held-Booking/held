import Link from "next/link";
import { BRAND } from "@/lib/constants";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import type { Locale } from "@/lib/i18n";

export function BookBar({
  lang = "en",
  yours,
  mark = true,
}: {
  lang?: Locale;
  yours?: string;
  mark?: boolean;
}) {
  return (
    <header
      className="fixed inset-x-0 top-0 z-30 px-3"
      style={{ paddingTop: "max(0.55rem, env(safe-area-inset-top))" }}
    >
      <div className="glass-island mx-auto flex h-12 max-w-lg items-center justify-between rounded-full px-4">
        {mark ? (
          <p className="font-display text-lg tracking-tight text-paper">
            {BRAND.name}
            <span className="text-signal">.</span>
          </p>
        ) : (
          <span className="size-4" aria-hidden />
        )}
        <div className="flex items-center gap-2">
          {yours ? (
            <Link
              href="/me"
              rel="nofollow"
              className="text-sm text-dim hover:text-paper"
            >
              {yours}
            </Link>
          ) : null}
          <LanguageSwitcher current={lang} />
        </div>
      </div>
    </header>
  );
}
