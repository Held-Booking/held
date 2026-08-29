"use client";

import { useState } from "react";
import { MailMark, WhatsAppMark } from "@/components/brand/ToolMarks";

export function ShareBar({
  pageUrl,
  shareUrl,
  emailShare,
  viewHref,
  copyLabel,
  copiedLabel,
  shareLabel,
  emailLabel,
  viewLabel,
}: {
  pageUrl: string;
  shareUrl: string;
  emailShare: string;
  viewHref: string;
  copyLabel: string;
  copiedLabel: string;
  shareLabel: string;
  emailLabel: string;
  viewLabel: string;
}) {
  const [copied, setCopied] = useState(false);

  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <button
        type="button"
        className="inline-flex min-h-12 items-center justify-center rounded-[12px] bg-paper px-5 text-sm font-medium text-void"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(pageUrl);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1600);
          } catch {
            setCopied(false);
          }
        }}
      >
        {copied ? copiedLabel : copyLabel}
      </button>
      <a
        href={viewHref}
        className="inline-flex min-h-12 items-center justify-center rounded-[12px] border border-line px-5 text-sm"
      >
        {viewLabel}
      </a>
      <MarkLink href={shareUrl} label={shareLabel} external>
        <WhatsAppMark size={22} />
      </MarkLink>
      <MarkLink href={emailShare} label={emailLabel}>
        <MailMark size={22} />
      </MarkLink>
    </div>
  );
}

function MarkLink({
  href,
  label,
  children,
  external,
}: {
  href: string;
  label: string;
  children: React.ReactNode;
  external?: boolean;
}) {
  return (
    <a
      href={href}
      aria-label={label}
      title={label}
      {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
      className="inline-flex size-12 items-center justify-center overflow-hidden rounded-2xl border border-line bg-void-2 p-2.5 transition-colors hover:border-paper/20"
    >
      {children}
    </a>
  );
}
