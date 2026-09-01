import type { Messages } from "@/lib/i18n";
import { hasStorefrontBody, type Storefront } from "@/lib/storefront";

export function StorefrontBlocks({
  storefront,
  copy,
}: {
  storefront: Storefront;
  copy: Messages["book"];
}) {
  if (!hasStorefrontBody(storefront)) return null;

  return (
    <div className="mt-9 space-y-8 text-start sm:mt-11">
      {storefront.about ? (
        <section>
          <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-signal">
            {copy.about}
          </p>
          <p className="mt-3 min-w-0 whitespace-pre-wrap break-words text-pretty text-sm leading-relaxed text-dim sm:text-base">
            {storefront.about}
          </p>
        </section>
      ) : null}

      {storefront.quotes.length > 0 ? (
        <section>
          <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-signal">
            {copy.quotes}
          </p>
          <ul className="mt-3 space-y-2.5">
            {storefront.quotes.map((item) => (
              <li
                key={`${item.attribution}-${item.quote.slice(0, 24)}`}
                className="min-w-0 rounded-[1.25rem] border border-line bg-void-2/80 px-4 py-3.5"
              >
                <p className="min-w-0 text-pretty break-words text-[0.9375rem] font-normal leading-relaxed sm:text-[15px] sm:leading-snug">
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

      {storefront.faqs.length > 0 ? (
        <section>
          <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-signal">
            {copy.questions}
          </p>
          <div className="mt-3 divide-y divide-line overflow-hidden rounded-[1.25rem] border border-line bg-void-2/80 px-4">
            {storefront.faqs.map((item) => (
              <details key={item.q} className="group">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-3.5 text-start text-[15px] font-medium marker:content-none [&::-webkit-details-marker]:hidden">
                  <span className="min-w-0 flex-1 break-words">{item.q}</span>
                  <span
                    aria-hidden
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-line text-base leading-none text-signal transition-transform duration-200 group-open:rotate-45"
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
