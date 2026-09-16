import Image from "next/image";
import type { Messages } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type WorkKey =
  | "workBeauty"
  | "workPhoto"
  | "workBarber"
  | "workFit"
  | "workMakeup"
  | "workLesson";

const SHOTS: Array<{
  src: string;
  key: WorkKey;
  titleKey: `${WorkKey}Title`;
  altKey: `${WorkKey}Alt`;
}> = [
  {
    src: "/images/work/beauty.webp",
    key: "workBeauty",
    titleKey: "workBeautyTitle",
    altKey: "workBeautyAlt",
  },
  {
    src: "/images/work/photo.webp",
    key: "workPhoto",
    titleKey: "workPhotoTitle",
    altKey: "workPhotoAlt",
  },
  {
    src: "/images/work/barber.webp",
    key: "workBarber",
    titleKey: "workBarberTitle",
    altKey: "workBarberAlt",
  },
  {
    src: "/images/work/fit.webp",
    key: "workFit",
    titleKey: "workFitTitle",
    altKey: "workFitAlt",
  },
  {
    src: "/images/work/makeup.webp",
    key: "workMakeup",
    titleKey: "workMakeupTitle",
    altKey: "workMakeupAlt",
  },
  {
    src: "/images/work/lesson.webp",
    key: "workLesson",
    titleKey: "workLessonTitle",
    altKey: "workLessonAlt",
  },
];

/** Real-work atmosphere — same expand-on-point rail as TradeGrid. */
export function WorkAtmosphere({ copy }: { copy: Messages["home"] }) {
  return (
    <section className="relative z-10 px-4 py-16 sm:px-6 lg:px-10 lg:py-24">
      <div className="mx-auto max-w-6xl">
        <p className="text-[10px] font-medium uppercase tracking-[0.24em] text-signal">
          {copy.workKicker}
        </p>
        <h2 className="font-display mt-3 max-w-2xl text-[clamp(1.7rem,4vw,2.85rem)] leading-[1.12] text-paper">
          {copy.workTitle}
        </h2>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-dim sm:text-base">
          {copy.workBody}
        </p>

        {/* Mobile: stacked full frames */}
        <div className="mt-10 flex flex-col gap-4 lg:hidden">
          {SHOTS.map((shot) => (
            <figure
              key={shot.src}
              className="relative aspect-[4/5] overflow-hidden rounded-[1.5rem] bg-mist shadow-[0_12px_32px_-18px_rgba(7,26,49,0.28)] ring-1 ring-paper/[0.06] sm:rounded-[1.75rem]"
            >
              <Image
                src={shot.src}
                alt={copy[shot.altKey]}
                fill
                sizes="100vw"
                className="object-cover"
                quality={90}
              />
              <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-paper/85 via-paper/35 to-transparent px-4 pb-4 pt-16">
                <p className="text-[10px] font-medium uppercase tracking-[0.22em] text-signal">
                  {copy[shot.titleKey]}
                </p>
              </figcaption>
            </figure>
          ))}
        </div>

        {/* Desktop: trade-rail expand on hover / focus / click */}
        <div className="trade-rail work-rail mt-10 hidden h-[32rem] lg:flex">
          {SHOTS.map((shot) => (
            <article
              key={shot.src}
              tabIndex={0}
              className={cn(
                "trade-pane work-pane held-card relative flex min-w-0 cursor-pointer flex-col overflow-hidden rounded-[1.75rem]",
                "outline-none ring-1 ring-transparent focus-visible:ring-paper/20",
              )}
            >
              <Image
                src={shot.src}
                alt={copy[shot.altKey]}
                fill
                sizes="(min-width: 1024px) 40vw, 100vw"
                className="object-cover"
                quality={92}
                priority={shot.key === "workBeauty"}
              />
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-paper/70 via-paper/10 to-transparent"
              />
              <div className="relative z-[1] mt-auto px-4 pb-5 pt-16">
                <h3 className="work-shot-title font-semibold leading-snug tracking-tight text-paper">
                  {copy[shot.titleKey]}
                </h3>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
