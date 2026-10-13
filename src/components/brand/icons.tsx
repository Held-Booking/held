import type { CSSProperties, ReactNode } from "react";

/**
 * Held's line-icon set. One consistent outline style across the whole app,
 * matching the profession marks in `TradeMarks.tsx` (currentColor stroke,
 * rounded joins, no fill). Brand/logo icons are intentionally NOT here — those
 * live in `SocialLinks.tsx` and `ToolMarks.tsx` and keep their own artwork.
 *
 * Components are drop-in compatible with the Phosphor call sites they replace:
 * they accept `size`, `className`, and a `weight` prop. `weight` is ignored
 * (these are outline-only) except on `Star`, where `weight="fill"` renders the
 * filled state used by star ratings.
 */

export type IconProps = {
  size?: number;
  className?: string;
  weight?: string;
  strokeWidth?: number;
  style?: CSSProperties;
};

function Icon({
  size = 24,
  className,
  strokeWidth = 1.75,
  style,
  children,
}: IconProps & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={style}
      aria-hidden
    >
      {children}
    </svg>
  );
}

export function House(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M3.5 11 12 4l8.5 7" />
      <path d="M5.75 9.5V19.5h12.5V9.5" />
      <path d="M10 19.5V14h4v5.5" />
    </Icon>
  );
}

export function CalendarBlank(p: IconProps) {
  return (
    <Icon {...p}>
      <rect x="3.5" y="5" width="17" height="15" rx="2.5" />
      <path d="M8 3.25V6.5M16 3.25V6.5M3.5 9.5H20.5" />
    </Icon>
  );
}

export function CalendarCheck(p: IconProps) {
  return (
    <Icon {...p}>
      <rect x="3.5" y="5" width="17" height="15" rx="2.5" />
      <path d="M8 3.25V6.5M16 3.25V6.5M3.5 9.5H20.5" />
      <path d="M9 14.6l2.2 2.2 4-4.3" />
    </Icon>
  );
}

export function Package(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M12 3 20 7.3v9.4L12 21l-8-4.3V7.3z" />
      <path d="M4 7.3 12 11.6l8-4.3" />
      <path d="M12 11.6V21" />
    </Icon>
  );
}

export function Storefront(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M4.5 9.7V19.5h15V9.7" />
      <path d="M3 9.5 4.4 4.75h15.2L21 9.5a2.25 2.25 0 0 1-4.5 0 2.25 2.25 0 0 1-4.5 0 2.25 2.25 0 0 1-4.5 0 2.25 2.25 0 0 1-4.5 0Z" />
      <path d="M9.75 19.5V14.5h4.5v5" />
    </Icon>
  );
}

export function GearSix(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M10.4 3.5h3.2l.5 2.3a6.9 6.9 0 0 1 1.9 1.1l2.2-.8 1.6 2.8-1.7 1.6a6.9 6.9 0 0 1 0 2.2l1.7 1.6-1.6 2.8-2.2-.8a6.9 6.9 0 0 1-1.9 1.1l-.5 2.3h-3.2l-.5-2.3a6.9 6.9 0 0 1-1.9-1.1l-2.2.8-1.6-2.8 1.7-1.6a6.9 6.9 0 0 1 0-2.2L4.2 8.9l1.6-2.8 2.2.8a6.9 6.9 0 0 1 1.9-1.1z" />
      <circle cx="12" cy="12" r="2.6" />
    </Icon>
  );
}

export function SignOut(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M14 7.5V5.5A1.5 1.5 0 0 0 12.5 4h-6A1.5 1.5 0 0 0 5 5.5v13A1.5 1.5 0 0 0 6.5 20h6a1.5 1.5 0 0 0 1.5-1.5v-2" />
      <path d="M9.5 12h10.5" />
      <path d="M17 8.5 20.5 12 17 15.5" />
    </Icon>
  );
}

export function List(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M4 7h16M4 12h16M4 17h16" />
    </Icon>
  );
}

export function X(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M6 6l12 12M18 6 6 18" />
    </Icon>
  );
}

export function Desktop(p: IconProps) {
  return (
    <Icon {...p}>
      <rect x="3.5" y="4.5" width="17" height="12" rx="2" />
      <path d="M9 20.5h6M12 16.5v4" />
    </Icon>
  );
}

export function Moon(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M20 13.4A8 8 0 1 1 10.6 4a6.2 6.2 0 0 0 9.4 9.4z" />
    </Icon>
  );
}

export function Sun(p: IconProps) {
  return (
    <Icon {...p}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2.5M12 19v2.5M4.3 4.3 6 6M18 18l1.7 1.7M2.5 12H5M19 12h2.5M4.3 19.7 6 18M18 6l1.7-1.7" />
    </Icon>
  );
}

export function Bank(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M4 9.5 12 4l8 5.5" />
      <path d="M3.5 9.5h17" />
      <path d="M6 9.8V17M10 9.8V17M14 9.8V17M18 9.8V17" />
      <path d="M3.5 20h17" />
    </Icon>
  );
}

export function CaretRight(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M9.5 6l6 6-6 6" />
    </Icon>
  );
}

export function Clock(p: IconProps) {
  return (
    <Icon {...p}>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 7.5V12l3 2" />
    </Icon>
  );
}

export function LockKey(p: IconProps) {
  return (
    <Icon {...p}>
      <rect x="5" y="10.5" width="14" height="9.5" rx="2.5" />
      <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
      <circle cx="12" cy="14.6" r="1" />
      <path d="M12 15.6v1.6" />
    </Icon>
  );
}

export function Palette(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M12 3.5a8.5 8.5 0 0 0 0 17c1.4 0 2.1-1 2.1-2 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.1 0-.9.7-1.6 1.6-1.6H16a4.5 4.5 0 0 0 4.5-4.5C20.5 6.4 16.7 3.5 12 3.5z" />
      <circle cx="7.7" cy="11" r="1" />
      <circle cx="11" cy="7.7" r="1" />
      <circle cx="15" cy="8.6" r="1" />
    </Icon>
  );
}

export function UserCircle(p: IconProps) {
  return (
    <Icon {...p}>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="10" r="3" />
      <path d="M6.5 18.4a6 6 0 0 1 11 0" />
    </Icon>
  );
}

export function ArrowSquareOut(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M18 13.5v5A1.5 1.5 0 0 1 16.5 20h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6h5" />
      <path d="M14 4h6v6" />
      <path d="M20 4l-9 9" />
    </Icon>
  );
}

export function CheckCircle(p: IconProps) {
  return (
    <Icon {...p}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M8.4 12.2l2.4 2.4 4.8-5" />
    </Icon>
  );
}

export function Circle(p: IconProps) {
  return (
    <Icon {...p}>
      <circle cx="12" cy="12" r="8.5" />
    </Icon>
  );
}

export function CreditCard(p: IconProps) {
  return (
    <Icon {...p}>
      <rect x="3" y="5.5" width="18" height="13" rx="2.5" />
      <path d="M3 9.75h18" />
      <path d="M6.5 14.5h3.5" />
    </Icon>
  );
}

export function Question(p: IconProps) {
  return (
    <Icon {...p}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M9.6 9.6a2.5 2.5 0 0 1 4.9.6c0 1.7-2.5 2-2.5 3.6" />
      <path d="M12 17.2h.01" />
    </Icon>
  );
}

export function VideoCamera(p: IconProps) {
  return (
    <Icon {...p}>
      <rect x="3" y="6.5" width="13" height="11" rx="2.5" />
      <path d="M16 10.5 21 7.5v9l-5-3z" />
    </Icon>
  );
}

export function Star({ weight, ...p }: IconProps) {
  const d =
    "M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z";
  if (weight === "fill") {
    return (
      <Icon {...p} weight={weight}>
        <path d={d} fill="currentColor" stroke="currentColor" />
      </Icon>
    );
  }
  return (
    <Icon {...p} weight={weight}>
      <path d={d} />
    </Icon>
  );
}
