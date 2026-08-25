import type { ReactNode } from "react";

function FlagFrame({
  children,
  title,
}: {
  children: ReactNode;
  title: string;
}) {
  return (
    <span
      className="inline-flex h-5 w-7 shrink-0 overflow-hidden rounded-[3px] ring-1 ring-black/10"
      title={title}
    >
      <svg viewBox="0 0 9 6" className="h-full w-full" aria-hidden>
        {children}
      </svg>
    </span>
  );
}

export function NationFlag({
  code,
}: {
  code: "NG" | "GH" | "KE" | "ZA" | "CI";
}) {
  if (code === "NG") {
    return (
      <FlagFrame title="Nigeria">
        <rect width="3" height="6" fill="#008751" />
        <rect x="3" width="3" height="6" fill="#fff" />
        <rect x="6" width="3" height="6" fill="#008751" />
      </FlagFrame>
    );
  }
  if (code === "GH") {
    return (
      <FlagFrame title="Ghana">
        <rect width="9" height="2" fill="#CE1126" />
        <rect y="2" width="9" height="2" fill="#FCD116" />
        <rect y="4" width="9" height="2" fill="#006B3F" />
        <path fill="#000" d="M4.5 2.15 5.05 3.7 3.7 2.75h1.6L4.5 4.3Z" />
      </FlagFrame>
    );
  }
  if (code === "KE") {
    return (
      <FlagFrame title="Kenya">
        <rect width="9" height="6" fill="#000" />
        <rect y="1.15" width="9" height=".35" fill="#fff" />
        <rect y="1.5" width="9" height="3" fill="#BB0000" />
        <rect y="4.5" width="9" height=".35" fill="#fff" />
        <rect y="4.85" width="9" height="1.15" fill="#006600" />
      </FlagFrame>
    );
  }
  if (code === "ZA") {
    return (
      <FlagFrame title="South Africa">
        <rect width="9" height="3" fill="#DE3831" />
        <rect y="3" width="9" height="3" fill="#002395" />
        <path fill="#fff" d="M0 0 4.2 3 0 6V0Z" />
        <path fill="#007A4D" d="M0 .55 3.6 3 0 5.45V.55Z" />
        <path fill="#FFB612" d="M0 1.15 2.9 3 0 4.85V1.15Z" />
        <path fill="#000" d="M0 1.7 2.2 3 0 4.3V1.7Z" />
      </FlagFrame>
    );
  }
  return (
    <FlagFrame title="Côte d’Ivoire">
      <rect width="3" height="6" fill="#F77F00" />
      <rect x="3" width="3" height="6" fill="#fff" />
      <rect x="6" width="3" height="6" fill="#009E60" />
    </FlagFrame>
  );
}
