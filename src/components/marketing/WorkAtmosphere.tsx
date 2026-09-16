import Image from "next/image";
import type { Messages } from "@/lib/i18n";

const SHOTS = [
  {
    src: "/images/work/beauty.webp",
    altKey: "workBeautyAlt" as const,
  },
  {
    src: "/images/work/photo.webp",
    altKey: "workPhotoAlt" as const,
  },
  {
    src: "/images/work/lesson.webp",
    altKey: "workLessonAlt" as const,
  },
];

/** Real-work atmosphere between trades and the rest of the page. */
export function WorkAtmosphere({ copy }: { copy: Messages["home"] }) {
  return (
    <section className="relative z-10 px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
      <div className="mx-auto max-w-6xl">
        <p className="text-[10px] font-medium uppercase tracking-[0.24em] text-signal">
          {copy.workKicker}
        </p>
        <h2 className="font-display mt-3 max-w-2xl text-[clamp(1.55rem,3.6vw,2.4rem)] leading-[1.14] text-paper">
          {copy.workTitle}
        </h2>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-dim sm:text-base">
          {copy.workBody}
        </p>

        <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
          {SHOTS.map((shot) => (
            <figure
              key={shot.src}
              className="relative aspect-[4/3] overflow-hidden rounded-[1.25rem] bg-mist sm:rounded-[1.5rem]"
            >
              <Image
                src={shot.src}
                alt={copy[shot.altKey]}
                fill
                sizes="(max-width: 640px) 100vw, 33vw"
                className="object-cover"
                priority={false}
              />
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-paper/25 via-transparent to-transparent"
              />
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
