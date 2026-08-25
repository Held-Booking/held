import { GoogleCalendarMark, PaystackMark, WhatsAppMark } from "@/components/brand/ToolMarks";
import { Reveal } from "@/components/fx/Reveal";
import type { Messages } from "@/lib/i18n";
import type { ReactNode } from "react";

export function ToolsStrip({ copy }: { copy: Messages["home"] }) {
  const tools: Array<{ t: string; d: string; mark: ReactNode }> = [
    { t: copy.connectPaystack, d: copy.connectPaystackD, mark: <PaystackMark size={28} /> },
    { t: copy.connectWa, d: copy.connectWaD, mark: <WhatsAppMark /> },
    { t: copy.connectGoogle, d: copy.connectGoogleD, mark: <GoogleCalendarMark /> },
  ];

  return (
    <section className="relative z-10 px-4 py-14 sm:px-6 lg:px-10">
      <Reveal className="mx-auto max-w-6xl">
        <p className="text-center text-[10px] font-medium uppercase tracking-[0.24em] text-signal lg:text-start">
          {copy.connectKicker}
        </p>
        <ul className="mt-8 grid gap-4 md:grid-cols-3">
          {tools.map((tool) => (
            <li
              key={tool.t}
              className="held-card rounded-[1.5rem] px-5 py-6 text-center md:text-start"
            >
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-white shadow-[0_1px_2px_rgba(7,26,49,0.08)] ring-1 ring-line md:mx-0">
                {tool.mark}
              </span>
              <h3 className="mt-4 text-lg font-semibold tracking-tight">{tool.t}</h3>
              <p className="mt-2 text-sm leading-relaxed text-dim">{tool.d}</p>
            </li>
          ))}
        </ul>
      </Reveal>
    </section>
  );
}
