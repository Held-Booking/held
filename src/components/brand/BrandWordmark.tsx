import { BRAND } from "@/lib/constants";
import { cn } from "@/lib/utils";

export function BrandWordmark({
  className,
  markClassName,
}: {
  className?: string;
  markClassName?: string;
}) {
  return (
    <span
      className={cn(
        "font-display font-semibold tracking-[-0.05em] text-paper",
        className,
      )}
    >
      {BRAND.name}
      <span className={cn("text-signal", markClassName)}>.</span>
    </span>
  );
}
