"use client";

import { useState } from "react";
import {
  bioCopy,
  chatToBookCopy,
  firstReplyCopy,
  statusCopy,
} from "@/lib/copy-draft";

export function CopyDraft({
  name,
  pageUrl,
}: {
  name: string;
  pageUrl: string;
}) {
  const [copied, setCopied] = useState<string | null>(null);
  const items = [
    {
      id: "hold",
      label: "When they ask if you are free",
      text: firstReplyCopy({ name, pageUrl }),
    },
    {
      id: "page",
      label: "When you send the page first",
      text: chatToBookCopy({ name, pageUrl }),
    },
    {
      id: "status",
      label: "WhatsApp status",
      text: statusCopy({ name, pageUrl }),
    },
    {
      id: "bio",
      label: "WhatsApp bio",
      text: bioCopy({ pageUrl }),
    },
  ];

  return (
    <section className="mt-8 overflow-hidden rounded-2xl border border-line bg-void-2">
      <div className="border-b border-line px-4 py-3 sm:px-5">
        <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-dim">
          Reply drafts
        </p>
        <p className="mt-1 text-sm text-dim">
          Short lines for WhatsApp. Edit before you send.
        </p>
      </div>
      <ul className="divide-y divide-line">
        {items.map((item) => (
          <li key={item.id} className="px-4 py-4 sm:px-5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-paper">{item.label}</p>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-dim">
                  {item.text}
                </p>
              </div>
              <button
                type="button"
                className="mt-1 inline-flex min-h-10 shrink-0 items-center justify-center rounded-xl border border-line px-3 text-sm text-paper hover:bg-void sm:mt-0"
                onClick={async () => {
                  await navigator.clipboard.writeText(item.text);
                  setCopied(item.id);
                  window.setTimeout(() => setCopied(null), 1600);
                }}
              >
                {copied === item.id ? "Copied" : "Copy"}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
