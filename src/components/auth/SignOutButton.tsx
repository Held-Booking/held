"use client";

import { signOut } from "@/app/auth/actions";
import { cn } from "@/lib/utils";

export function SignOutButton({
  label = "Log out",
  compact = false,
  icon,
}: {
  label?: string;
  compact?: boolean;
  icon?: React.ReactNode;
}) {
  return (
    <form action={signOut}>
      <button
        type="submit"
        className={cn(
          compact
            ? "flex w-full min-h-10 items-center gap-2.5 rounded-xl px-2.5 text-start text-sm text-dim hover:bg-void hover:text-paper"
            : "w-full rounded-xl border border-line bg-void-2 px-3 py-2.5 text-center text-sm text-dim hover:bg-void hover:text-paper md:text-start",
        )}
      >
        {icon}
        {label}
      </button>
    </form>
  );
}
