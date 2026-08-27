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
    <div className="mt-7 flex flex-wrap items-center justify-center gap-2.5 md:justify-start">
      <MarkLink href={shareUrl} label={shareLabel} external>
        <WhatsAppMark size={22} />
      </MarkLink>
      <MarkLink href={emailShare} label={emailLabel}>
        <MailMark size={22} />
      </MarkLink>
      <MarkLink href={viewHref} label={viewLabel}>
        <ViewMark />
      </MarkLink>
      <button
        type="button"
        aria-label={copied ? copiedLabel : copyLabel}
        title={copied ? copiedLabel : copyLabel}
        className="inline-flex size-12 items-center justify-center rounded-2xl bg-paper text-void transition-opacity hover:opacity-90"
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
        {copied ? <CheckMark /> : <CopyMark />}
      </button>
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

function ViewMark() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
      <rect x="3.5" y="5" width="13" height="14" rx="2" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="M14 9h4.5A1.5 1.5 0 0 1 20 10.5v8A1.5 1.5 0 0 1 18.5 20H10"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

function CopyMark() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <rect x="8" y="8" width="11" height="12" rx="2" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path d="M6 16V6.8A1.8 1.8 0 0 1 7.8 5H16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

function CheckMark() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        d="M5 12.5 9.5 17 19 7.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
