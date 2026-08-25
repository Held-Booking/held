import { CalendarGlyph, LinkShareIcon } from "@/components/brand/ProductIcons";
import { PaystackMark } from "@/components/brand/ToolMarks";
import type { Messages } from "@/lib/i18n";
import type { ReactNode } from "react";

export function WorksMarquee({
  copy,
  steps,
}: {
  copy: Messages["home"];
  steps: Array<{ t: string; d: string }>;
}) {
  const icons: ReactNode[] = [
    <LinkShareIcon key="link" size={20} />,
    <CalendarGlyph key="time" size={20} />,
    <PaystackMark key="pay" size={22} />,
  ];

  return (
    <section
      id="how"
      className="relative z-10 scroll-mt-28 px-3 py-10 pb-24 sm:px-4 lg:px-6 lg:py-16 lg:pb-16"
    >
      <div className="held-shell mx-auto max-w-6xl overflow-hidden rounded-[1.75rem] px-4 py-10 sm:rounded-[2.25rem] sm:px-8 sm:py-14 lg:rounded-[2.5rem] lg:px-12">
        <div className="text-center">
          <p className="text-[10px] font-medium uppercase tracking-[0.28em] text-signal">
            {copy.worksKicker}
          </p>
          <h2 className="font-display mx-auto mt-4 max-w-xl text-[clamp(1.55rem,4vw,2.55rem)] leading-[1.15] text-paper">
            {copy.chatNotBooking}
          </h2>
          <p className="mx-auto mt-3 max-w-lg text-sm text-dim sm:text-base">
            {copy.ifTheyBook}
          </p>
        </div>
        <ul className="mt-8 grid gap-3 sm:mt-10 sm:gap-4 md:grid-cols-3">
          {steps.map((step, i) => (
            <li
              key={step.t}
              className="held-card rounded-[1.5rem] px-5 py-6 text-start sm:px-6 sm:py-7"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-paper shadow-[0_1px_2px_rgba(7,26,49,0.08)] ring-1 ring-line">
                {icons[i]}
              </span>
              <h3 className="mt-4 text-lg font-semibold tracking-tight sm:text-xl">
                {step.t}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-dim">{step.d}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
