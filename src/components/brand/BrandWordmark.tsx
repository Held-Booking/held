import Image from "next/image";
import { cn } from "@/lib/utils";

const LOCKUP = {
  /** Navy "ld" for cream / light UI */
  light: { src: "/brand/held-lockup.png", width: 748, height: 337 },
  /** Light "ld" for dark UI (footer ink panel, dark dashboard) */
  dark: { src: "/brand/held-lockup-inverse.png", width: 691, height: 312 },
} as const;

/**
 * Held lockup from the agreed brand mark
 * (`public/brand/held-instagram-dp-*.png` → cropped transparent lockups).
 * Blue plate: "He" · then "ld" · blue period.
 *
 * By default both assets are in the DOM; CSS swaps to the light "ld" mark
 * inside `.ink-panel` and `#dash-app[data-theme="dark"]`.
 * Pass `inverse` to force the light-"ld" mark (always-dark surfaces).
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
  /** Force white/"ld" lockup. Prefer CSS auto-swap for themed shells. */
  inverse?: boolean;
  /** Load early for above-the-fold marks (header / hero). */
  priority?: boolean;
}) {
  void _markClassName;

  if (inverse) {
    return (
      <span
        className={cn(
          "inline-flex h-[1em] w-auto shrink-0 items-center leading-none",
          className,
        )}
        aria-label="Held"
      >
        <Image
          src={LOCKUP.dark.src}
          alt="Held"
          width={LOCKUP.dark.width}
          height={LOCKUP.dark.height}
          priority={priority}
          unoptimized
          className="h-full w-auto select-none object-contain object-left"
        />
      </span>
    );
  }

  return (
    <span
      className={cn(
        "held-wordmark inline-flex h-[1em] w-auto shrink-0 items-center leading-none",
        className,
      )}
      aria-label="Held"
    >
      <Image
        src={LOCKUP.light.src}
        alt="Held"
        width={LOCKUP.light.width}
        height={LOCKUP.light.height}
        priority={priority}
        unoptimized
        className="held-wordmark-on-light h-full w-auto select-none object-contain object-left"
      />
      <Image
        src={LOCKUP.dark.src}
        alt=""
        width={LOCKUP.dark.width}
        height={LOCKUP.dark.height}
        priority={priority}
        unoptimized
        aria-hidden
        className="held-wordmark-on-dark h-full w-auto select-none object-contain object-left"
      />
    </span>
  );
}
