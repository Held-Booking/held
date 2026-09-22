import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * Held lockup from the agreed brand mark
 * (`public/brand/held-instagram-dp-*.png` → cropped transparent lockups).
 * Blue plate: "He" · then "ld" · blue period.
 */
export function BrandWordmark({
  className,
  markClassName: _markClassName,
  inverse = false,
  priority = false,
}: {
  className?: string;
  /** Kept for call-site compat; unused now that the mark is an image. */
  markClassName?: string;
  /** White "ld" lockup for dark surfaces. Default navy "ld" for cream UI. */
  inverse?: boolean;
  /** Load early for above-the-fold marks (header / hero). */
  priority?: boolean;
}) {
  void _markClassName;
  const src = inverse ? "/brand/held-lockup-inverse.png" : "/brand/held-lockup.png";

  return (
    <span
      className={cn(
        /* text-* on callers sets the em height; image scales with it */
        "inline-flex h-[1em] w-auto shrink-0 items-center leading-none",
        className,
      )}
      aria-label="Held"
    >
      <Image
        src={src}
        alt="Held"
        width={inverse ? 691 : 748}
        height={inverse ? 312 : 337}
        priority={priority}
        unoptimized
        className="h-full w-auto select-none object-contain object-left"
      />
    </span>
  );
}
