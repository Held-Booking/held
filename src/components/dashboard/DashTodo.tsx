import { Circle } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import type { DashRailStep } from "@/lib/dashboard-rail";

export function DashTodo({
  steps,
  title,
  openLabel,
}: {
  steps: DashRailStep[];
  title: string;
  openLabel: string;
}) {
  const open = steps.filter((step) => !step.done);
  if (open.length === 0) return null;

  return (
    <section className="dash-card mt-6 overflow-hidden">
      <div className="flex items-baseline justify-between gap-3 border-b border-line px-4 py-3.5 sm:px-5">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-dim">
            {title}
          </p>
          <p className="mt-1 text-sm text-paper">
            {open.length} {open.length === 1 ? "item" : "items"} left
          </p>
        </div>
      </div>
      <ol className="divide-y divide-line">
        {open.map((step) => (
          <li key={step.href + step.label}>
            <Link
              href={step.href}
              className="flex min-h-12 items-center justify-between gap-3 px-4 py-3 hover:bg-void sm:px-5"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <Circle size={16} weight="regular" className="shrink-0 text-dim" />
                <span className="truncate text-sm text-paper">{step.label}</span>
              </span>
              <span className="shrink-0 text-sm text-signal">{openLabel}</span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
