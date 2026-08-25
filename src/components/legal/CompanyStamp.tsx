import { CONTACT, heldWhatsappNumber } from "@/lib/constants";
import { whatsappUrl } from "@/lib/whatsapp";
import { cn } from "@/lib/utils";

export function CompanyStamp({ className = "" }: { className?: string }) {
  const wa = heldWhatsappNumber();
  const chat = wa ? whatsappUrl(wa, "Hi Held, I need help with my page.") : null;
  const parts = [
    { key: "name", node: <span className="text-paper">{CONTACT.legalName}</span> },
    { key: "rc", node: <span>RC {CONTACT.rcNumber}</span> },
    { key: "addr", node: <span>{CONTACT.addressShort}</span> },
    {
      key: "email",
      node: (
        <a href={`mailto:${CONTACT.email}`} className="text-signal">
          {CONTACT.email}
        </a>
      ),
    },
    ...(chat
      ? [
          {
            key: "wa",
            node: (
              <a href={chat} target="_blank" rel="noreferrer" className="text-signal">
                WhatsApp Held
              </a>
            ),
          },
        ]
      : []),
    { key: "hours", node: <span>{CONTACT.hours}</span> },
  ];

  return (
    <div
      className={cn(
        "flex flex-col items-center gap-1.5 text-xs leading-relaxed text-dim sm:flex-row sm:flex-wrap sm:items-center sm:gap-0",
        className,
      )}
    >
      {parts.map((part, i) => (
        <span key={part.key} className="inline-flex items-center">
          {i > 0 ? (
            <span className="mx-2 hidden text-dim/45 sm:inline" aria-hidden>
              ·
            </span>
          ) : null}
          {part.node}
        </span>
      ))}
    </div>
  );
}
