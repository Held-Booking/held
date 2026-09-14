import type { Messages } from "@/lib/i18n";
import { hasStorefrontBody, type Storefront } from "@/lib/storefront";
import { cn } from "@/lib/utils";

export function StorefrontBlocks({
  storefront,
  copy,
}: {
  storefront: Storefront;
  copy: Messages["book"];
}) {
  if (!hasStorefrontBody(storefront)) return null;

  return (
    <div className="mt-10 space-y-10 text-start sm:mt-12">
      {storefront.about ? (
        <section className="book-reveal">
          <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-signal">
            {copy.about}
          </p>
          <p className="mt-3 min-w-0 whitespace-pre-wrap break-words text-pretty text-sm leading-relaxed text-dim sm:text-[0.95rem]">
            {storefront.about}
          </p>
        </section>
      ) : null}

      {storefront.expectBody ? (
        <section className="book-reveal">
          <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-signal">
            {copy.expect}
          </p>
          <p className="mt-3 min-w-0 whitespace-pre-wrap break-words text-pretty text-sm leading-relaxed text-dim sm:text-[0.95rem]">
            {storefront.expectBody}
          </p>
        </section>
      ) : null}

      {storefront.portfolio && storefront.portfolio.length > 0 ? (
        <section className="book-reveal">
          <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-signal">
            {copy.portfolio}
          </p>
          <ul className="mt-4 grid grid-cols-2 gap-3 sm:gap-3.5">
            {storefront.portfolio.map((item, index) => (
              <li
                key={item.id ?? `${item.imageUrl}-${index}`}
                className="overflow-hidden rounded-2xl bg-mist"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={item.imageUrl}
                  alt={item.caption || "Portfolio"}
                  className="aspect-[4/5] w-full object-cover"
                  loading="lazy"
                />
                {item.caption ? (
                  <p className="px-3 py-2 text-xs text-dim">{item.caption}</p>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {(storefront.visitReviews?.length ?? 0) > 0 ||
      storefront.quotes.length > 0 ? (
        <section className="book-reveal">
          <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-signal">
            {copy.quotes}
          </p>
          <ul className="mt-4 space-y-3">
            {(storefront.visitReviews ?? []).map((item, index) => (
              <li
                key={`vr-${item.attribution}-${index}`}
                className="rounded-2xl bg-mist/80 px-4 py-3.5"
              >
                <p className="text-[0.8125rem] tracking-wide text-signal">
                  {"★".repeat(Math.max(1, Math.min(5, item.rating)))}
                </p>
                <p className="mt-2 min-w-0 text-pretty break-words text-[0.9375rem] leading-relaxed">
                  “{item.body}”
                </p>
                <p className="mt-2 text-sm text-dim">{item.attribution}</p>
              </li>
            ))}
            {storefront.quotes.map((item) => (
              <li
                key={`${item.attribution}-${item.quote.slice(0, 24)}`}
                className="rounded-2xl bg-mist/80 px-4 py-3.5"
              >
                <p className="min-w-0 text-pretty break-words text-[0.9375rem] leading-relaxed">
                  “{item.quote}”
                </p>
                <p className="mt-2 min-w-0 break-words text-sm text-dim">
                  {item.attribution}
                  {item.detail ? ` · ${item.detail}` : ""}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {storefront.cancelPolicy ? (
        <section className="book-reveal">
          <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-signal">
            {copy.policy}
          </p>
          <p className="mt-3 min-w-0 whitespace-pre-wrap break-words text-pretty text-sm leading-relaxed text-dim">
            {storefront.cancelPolicy}
          </p>
        </section>
      ) : null}

      {storefront.faqs.length > 0 ? (
        <section className="book-reveal">
          <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-signal">
            {copy.questions}
          </p>
          <div className="mt-3 divide-y divide-line/50">
            {storefront.faqs.map((item) => (
              <details key={item.q} className="group py-1">
                <summary
                  className={cn(
                    "flex cursor-pointer list-none items-center justify-between gap-3 py-3 text-start text-[15px] font-medium",
                    "marker:content-none [&::-webkit-details-marker]:hidden",
                  )}
                >
                  <span className="min-w-0 flex-1 break-words">{item.q}</span>
                  <span
                    aria-hidden
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-mist text-base leading-none text-signal transition-transform duration-200 group-open:rotate-45"
                  >
                    +
                  </span>
                </summary>
                <p className="min-w-0 pb-3.5 pr-10 text-pretty break-words text-sm leading-relaxed text-dim">
                  {item.a}
                </p>
              </details>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
