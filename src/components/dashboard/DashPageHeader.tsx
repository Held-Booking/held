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
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <h1 className="min-w-0 break-words text-[1.25rem] font-medium leading-snug tracking-tight sm:font-display sm:text-3xl sm:leading-tight">
          {title}
        </h1>
        {actions ? (
          <div className="flex min-w-0 shrink-0 flex-wrap items-center gap-2">{actions}</div>
        ) : null}
      </div>
      {description ? (
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-dim sm:text-[15px]">
          {description}
        </p>
      ) : null}
      {tabs ? (
        <div className="mt-5 border-b border-line">
          <div
            className={cn(
              "-mb-px flex gap-1 overflow-x-auto",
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
    "inline-flex min-h-11 shrink-0 items-center gap-1.5 border-b-2 px-3 text-sm whitespace-nowrap",
    on
      ? "border-signal font-medium text-paper"
      : "border-transparent text-dim hover:text-paper",
  );
  const inner = (
    <>
      {label}
      {typeof count === "number" ? (
        <span className="text-xs text-dim">{count}</span>
      ) : null}
    </>
  );
  if (href) {
    return (
      <a href={href} className={className}>
        {inner}
      </a>
    );
  }
  return (
    <button type="button" className={className} onClick={onClick} aria-current={on ? "page" : undefined}>
      {inner}
    </button>
  );
}
