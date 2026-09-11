import Link from "next/link";
import { cn } from "@/lib/utils";

export function DashPageHeader({
  title,
  description,
  actions,
  tabs,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  tabs?: React.ReactNode;
}) {
  return (
    <header className="text-start">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="min-w-0 break-words text-[1.5rem] font-medium leading-tight tracking-tight text-paper sm:text-[1.75rem]">
            {title}
          </h1>
          {description ? (
            <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-dim sm:text-[15px]">
              {description}
            </p>
          ) : null}
        </div>
        {actions ? (
          <div className="flex min-w-0 shrink-0 flex-wrap items-center gap-2">{actions}</div>
        ) : null}
      </div>
      {tabs ? (
        <div className="mt-5 border-b border-line">
          <div
            className={cn(
              "-mb-px flex gap-0.5 overflow-x-auto",
              "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
            )}
          >
            {tabs}
          </div>
        </div>
      ) : null}
    </header>
  );
}

export function DashTab({
  label,
  on,
  onClick,
  href,
  count,
}: {
  label: string;
  on?: boolean;
  onClick?: () => void;
  href?: string;
  count?: number;
}) {
  const className = cn(
    "inline-flex min-h-10 shrink-0 items-center gap-1.5 border-b-2 px-3 text-sm whitespace-nowrap transition-colors",
    on
      ? "border-paper font-medium text-paper"
      : "border-transparent text-dim hover:text-paper",
  );
  const inner = (
    <>
      {label}
      {typeof count === "number" ? (
        <span
          className={cn(
            "rounded-full px-1.5 py-0.5 text-[11px] tabular-nums",
            on ? "bg-mist text-paper" : "bg-void text-dim",
          )}
        >
          {count}
        </span>
      ) : null}
    </>
  );
  if (href) {
    return (
      <Link href={href} prefetch className={className}>
        {inner}
      </Link>
    );
  }
  return (
    <button type="button" className={className} onClick={onClick} aria-current={on ? "page" : undefined}>
      {inner}
    </button>
  );
}
