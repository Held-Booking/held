"use client";

import {
  InstagramLogo,
  LinkedinLogo,
  XLogo,
  YoutubeLogo,
} from "@phosphor-icons/react";
import { visibleSocials, type SocialId } from "@/lib/constants";
import { cn } from "@/lib/utils";

const ICONS: Record<
  SocialId,
  typeof LinkedinLogo
> = {
  linkedin: LinkedinLogo,
  instagram: InstagramLogo,
  x: XLogo,
  youtube: YoutubeLogo,
};

export function SocialLinks({
  className,
  size = 28,
  muted = false,
}: {
  className?: string;
  size?: number;
  muted?: boolean;
}) {
  const items = visibleSocials();
  if (items.length === 0) return null;

  return (
    <nav
      aria-label="Held on social"
      className={cn("flex flex-wrap items-center gap-1.5", className)}
    >
      {items.map((item) => {
        const Icon = ICONS[item.id];
        return (
          <a
            key={item.id}
            href={item.href}
            target="_blank"
            rel="noreferrer"
            aria-label={item.label}
            title={item.label}
            className={cn(
              "inline-flex size-12 items-center justify-center rounded-full transition-colors",
              muted
                ? "text-dim hover:bg-void hover:text-paper"
                : "text-paper hover:bg-void-2 hover:text-signal",
            )}
          >
            <Icon size={size} weight="fill" />
          </a>
        );
      })}
    </nav>
  );
}
