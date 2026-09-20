import { cn } from "@/lib/utils";

/**
 * Held lockup: [He]ld.
 * Blue plate holds "He"; "ld." completes the name (OnPlug-structure craft).
 */
export function BrandWordmark({
  className,
  markClassName,
  inverse = false,
}: {
  className?: string;
  /** Extra classes on the signal period (kept for call-site compat). */
  markClassName?: string;
  /** White "ld" for dark surfaces. Default navy "ld" for cream UI. */
  inverse?: boolean;
}) {
  return (
    <span
      className={cn(
        "font-mark inline-flex shrink-0 items-center gap-[0.06em] font-extrabold tracking-[-0.045em]",
        inverse ? "text-white" : "text-paper",
        className,
      )}
      aria-label="Held"
    >
      <span
        className={cn(
          "inline-flex items-center justify-center rounded-[0.34em] bg-signal",
          "px-[0.3em] pb-[0.14em] pt-[0.11em] leading-none",
          "text-[#071a31]",
        )}
      >
        He
      </span>
      <span className="leading-none">ld</span>
      <span className={cn("leading-none text-signal", markClassName)}>.</span>
    </span>
  );
}
