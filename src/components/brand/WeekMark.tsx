import { cn } from "@/lib/utils";

const CY = 7;
const CENTER = 26;
const INNER = 5.7 * 1.12;
const STEP = 4.18 * 1.12;
const OPEN_X = [
  CENTER - INNER - STEP * 2,
  CENTER - INNER - STEP,
  CENTER - INNER,
  CENTER,
  CENTER + INNER,
  CENTER + INNER + STEP,
  CENTER + INNER + STEP * 2,
];

export function WeekMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 52 14"
      width="85"
      height="22"
      className={cn(
        "week-mark pointer-events-none h-[22px] w-[5.3rem] shrink-0 overflow-visible sm:h-[26px] sm:w-[6.6rem] md:h-7 md:w-[7.7rem]",
        className,
      )}
      aria-hidden
      focusable="false"
    >
      {OPEN_X.map((x, i) => (
        <circle
          key={x}
          cx={x}
          cy={CY}
          r={i === 3 ? 3.08 : 1.52}
          fill={i === 3 ? "#0b63f6" : "#9aa3b2"}
        />
      ))}
    </svg>
  );
}
