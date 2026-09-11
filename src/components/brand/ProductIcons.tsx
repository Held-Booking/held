/** Stroke UI marks — same language as TradeMarks. Not for brand logos. */

type Glyph = { size?: number };

export function PeopleIcon({ size = 18 }: Glyph) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden fill="none">
      <circle cx="9" cy="8" r="2.6" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M4.2 18.2c.45-2.7 2.35-4.2 4.8-4.2s4.35 1.5 4.8 4.2"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <circle cx="16.4" cy="8.4" r="2.1" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M15.1 13.9c1.85.2 3.35 1.35 3.85 3.15"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function GlobeIcon({ size = 18 }: Glyph) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden fill="none">
      <circle cx="12" cy="12" r="8.25" stroke="currentColor" strokeWidth="1.8" />
      <ellipse cx="12" cy="12" rx="3.4" ry="8.25" stroke="currentColor" strokeWidth="1.8" />
      <path d="M4.2 12h15.6M5.4 8.2h13.2M5.4 15.8h13.2" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

export function CalendarGlyph({ size = 18 }: Glyph) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden fill="none" className="relative z-10">
      <rect x="3.5" y="5.5" width="17" height="15" rx="2.2" stroke="currentColor" strokeWidth="1.8" />
      <path d="M3.5 9.5h17" stroke="currentColor" strokeWidth="1.8" />
      <path d="M8 3.75v3M16 3.75v3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <rect x="7.2" y="12.2" width="3" height="3" rx="0.6" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

export function ClockGlyph({ size = 18 }: Glyph) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden fill="none">
      <circle cx="12" cy="12" r="8.25" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M12 7.75v4.6l3.2 2"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function EnvelopeGlyph({ size = 16 }: Glyph) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden fill="none">
      <rect x="3.25" y="5.25" width="17.5" height="13.5" rx="2.2" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M4.6 7.1 12 12.4 19.4 7.1"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function LinkShareIcon({ size = 18 }: Glyph) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden fill="none">
      <path
        d="M9.6 14.4 8.2 15.8a3.1 3.1 0 0 1-4.4-4.4l2.5-2.5a3.1 3.1 0 0 1 4.4 0"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M14.4 9.6 15.8 8.2a3.1 3.1 0 0 1 4.4 4.4l-2.5 2.5a3.1 3.1 0 0 1-4.4 0"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path d="M9.8 14.2 14.2 9.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function PickTimeIcon({ size = 18 }: Glyph) {
  return <CalendarGlyph size={size} />;
}

export function HoldDepositIcon({ size = 18 }: Glyph) {
  return <ClockGlyph size={size} />;
}

export function HomeGlyph({ size = 18 }: Glyph) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden fill="none" className="relative z-10">
      <path
        d="M4.5 10.8 12 4.6l7.5 6.2"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M6.5 9.9V19a1.2 1.2 0 0 0 1.2 1.2h8.6A1.2 1.2 0 0 0 17.5 19V9.9"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M10 20.2v-5.4h4v5.4" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
}

export function UserGlyph({ size = 18 }: Glyph) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden fill="none" className="relative z-10">
      <circle cx="12" cy="8" r="3.25" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M5.4 18.6c.55-3.15 2.95-4.9 6.6-4.9s6.05 1.75 6.6 4.9"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function PriceGlyph({ size = 18 }: Glyph) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden fill="none" className="relative z-10">
      <circle cx="12" cy="12" r="8.25" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M12 7.2v1.1M12 15.7v1.1M10 14.4c.35.7 1.05 1.1 2.05 1.1 1.2 0 2.05-.6 2.05-1.55S13.3 12.5 12 12.2c-1.25-.3-2.1-.75-2.1-1.7 0-.9.8-1.55 1.95-1.55 1 0 1.7.4 2.05 1.1"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
