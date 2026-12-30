"use client";

import { useState } from "react";
import {
  bioCopy,
  chatToBookCopy,
  firstReplyCopy,
  igBioCopy,
  packageDeepLinkCopy,
  statusCopy,
} from "@/lib/copy-draft";

type Draft = { id: string; label: string; hint: string; text: string };

export function CopyDraft({
  name,
  pageUrl,
  packages = [],
}: {
  name: string;
  pageUrl: string;
  packages?: Array<{ id: string; name: string }>;
}) {
  const [copied, setCopied] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);

  const primary: Draft[] = [
    {
      id: "ig",
      label: "Instagram bio",
      hint: "Paste under your handle",
      text: igBioCopy({ pageUrl }),
    },
    {
      id: "bio",
      label: "WhatsApp bio",
      hint: "Put your booking link in About",
      text: bioCopy({ pageUrl }),
    },
    {
      id: "reply",
      label: "First reply",
      hint: "When someone asks if you are free",
      text: firstReplyCopy({ name, pageUrl }),
    },
  ];

  const more: Draft[] = [
    {
      id: "page",
      label: "Send the page first",
      hint: "When you open the chat",
      text: chatToBookCopy({ name, pageUrl }),
    },
    {
      id: "status",
      label: "WhatsApp status",
      hint: "Short line for Status",
      text: statusCopy({ name, pageUrl }),
    },
    ...packages.slice(0, 4).map((item) => ({
      id: `pkg-${item.id}`,
      label: item.name,
      hint: "Opens this package on your page",
      text: packageDeepLinkCopy({
        name,
        pageUrl,
        packageName: item.name,
        packageId: item.id,
      }),
    })),
  ];

  async function copyText(id: string, text: string) {
    await navigator.clipboard.writeText(text);
    setCopied(id);
    window.setTimeout(() => setCopied(null), 1600);
  }

  return (
    <section className="mt-8">
      <div className="px-1">
        <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-dim">
          Share your page
        </p>
        <p className="mt-1 text-sm text-dim">
          Copy a short line, paste it, done. Edit if you want.
        </p>
      </div>

      <ul className="mt-4 space-y-2.5">
        {primary.map((item) => (
          <DraftCard
            key={item.id}
            item={item}
            copied={copied === item.id}
            onCopy={() => void copyText(item.id, item.text)}
          />
        ))}
      </ul>

      <div className="mt-3">
        <button
          type="button"
          className="text-sm text-signal hover:underline"
          aria-expanded={moreOpen}
          onClick={() => setMoreOpen((v) => !v)}
        >
          {moreOpen ? "Hide more drafts" : "More reply drafts"}
        </button>
        {moreOpen ? (
          <ul className="mt-3 space-y-2.5">
            {more.map((item) => (
              <DraftCard
                key={item.id}
                item={item}
                copied={copied === item.id}
                onCopy={() => void copyText(item.id, item.text)}
              />
            ))}
          </ul>
        ) : null}
      </div>
    </section>
  );
}

function DraftCard({
  item,
  copied,
  onCopy,
}: {
  item: Draft;
  copied: boolean;
  onCopy: () => void;
}) {
  return (
    <li className="rounded-2xl border border-line bg-void-2 px-4 py-3.5 sm:px-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-paper">{item.label}</p>
          <p className="mt-0.5 text-xs text-dim">{item.hint}</p>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-dim">
            {item.text}
          </p>
        </div>
        <button
          type="button"
          className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-xl bg-paper px-4 text-sm font-medium text-void hover:opacity-90"
          onClick={onCopy}
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </li>
  );
}
