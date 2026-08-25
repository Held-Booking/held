export function PeopleIcon({ size = 18 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden fill="currentColor">
      <circle cx="9" cy="7.5" r="3.1" />
      <path d="M3.4 18.6c.4-3.1 2.7-5.1 5.6-5.1s5.2 2 5.6 5.1c.1.6-.4 1.1-1 1.1H4.4c-.6 0-1.1-.5-1-1.1Z" />
      <circle cx="16.4" cy="8.2" r="2.5" />
      <path d="M16.2 13.6c2.2 0 4.1 1.4 4.6 3.6.1.6-.3 1.1-.9 1.1h-3.7c.2-.5.3-1 .3-1.6 0-1.2-.3-2.2-.8-3.1.16 0 .33 0 .5 0Z" />
    </svg>
  );
}

export function GlobeIcon({ size = 18 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden fill="none">
      <circle cx="12" cy="12" r="8.25" stroke="currentColor" strokeWidth="1.8" />
      <ellipse cx="12" cy="12" rx="3.4" ry="8.25" stroke="currentColor" strokeWidth="1.8" />
      <path d="M4.2 12h15.6M5.4 8.2h13.2M5.4 15.8h13.2" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

export function CalendarGlyph({ size = 18 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden
      className="relative z-10"
      fill="currentColor"
    >
      <path d="M8 3.25a.75.75 0 0 1 .75.75v.75h6.5V4a.75.75 0 0 1 1.5 0v.75H18.5A2.75 2.75 0 0 1 21.25 7.5v11A2.75 2.75 0 0 1 18.5 21.25h-13A2.75 2.75 0 0 1 2.75 18.5v-11A2.75 2.75 0 0 1 5.5 4.75H7.25V4A.75.75 0 0 1 8 3.25ZM4.25 9.5v9A1.25 1.25 0 0 0 5.5 19.75h13A1.25 1.25 0 0 0 19.75 18.5v-9H4.25Z" />
      <rect x="7.1" y="12.15" width="3.1" height="3.1" rx="0.7" />
    </svg>
  );
}

export function ClockGlyph({ size = 18 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden fill="currentColor">
      <path d="M12 2.5A9.5 9.5 0 1 1 2.5 12 9.51 9.51 0 0 1 12 2.5Zm0 1.6A7.9 7.9 0 1 0 19.9 12 7.91 7.91 0 0 0 12 4.1Zm.7 3.4a.7.7 0 0 0-1.4 0v5.05c0 .24.12.46.32.59l3.2 2.12a.7.7 0 0 0 .76-1.18L12.7 12.3V7.5Z" />
    </svg>
  );
}

export function EnvelopeGlyph({ size = 16 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden fill="none">
      <rect
        x="2.6"
        y="4.4"
        width="18.8"
        height="15.2"
        rx="2.4"
        fill="currentColor"
      />
      <path
        fill="#fff"
        fillOpacity="0.22"
        d="M4.2 6.15 12 11.7l7.8-5.55v1.15L12.7 12.8a1.15 1.15 0 0 1-1.4 0L4.2 7.3V6.15Z"
      />
      <path
        d="M4.35 6.05 12 11.55 19.65 6.05"
        stroke="#fff"
        strokeOpacity="0.92"
        strokeWidth="1.55"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  );
}

export function LinkShareIcon({ size = 18 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden fill="currentColor">
      <path d="M9.4 14.6a.9.9 0 0 1 0-1.27l4.95-4.95a2.55 2.55 0 0 1 3.6 3.6l-1.98 1.98a.9.9 0 1 1-1.27-1.27l1.98-1.98a.75.75 0 1 0-1.06-1.06L10.67 14.6a.9.9 0 0 1-1.27 0Zm5.2-5.2a.9.9 0 0 1 0 1.27l-4.95 4.95a2.55 2.55 0 1 1-3.6-3.6l1.98-1.98a.9.9 0 1 1 1.27 1.27L7.32 13.3a.75.75 0 1 0 1.06 1.06l4.95-4.95a.9.9 0 0 1 1.27 0Z" />
    </svg>
  );
}

export function PickTimeIcon({ size = 18 }: { size?: number }) {
  return <CalendarGlyph size={size} />;
}

export function HoldDepositIcon({ size = 18 }: { size?: number }) {
  return <ClockGlyph size={size} />;
}

export function HomeGlyph({ size = 18 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden
      className="relative z-10"
      fill="currentColor"
    >
      <path d="M11.47 3.34a.9.9 0 0 1 1.06 0l7.6 6.15c.4.32.18.96-.33.96H18.5v7.3c0 .69-.56 1.25-1.25 1.25h-3.1v-4.6h-4.3v4.6H6.75c-.69 0-1.25-.56-1.25-1.25V10.45H4.2c-.51 0-.73-.64-.33-.96l7.6-6.15Z" />
    </svg>
  );
}

export function UserGlyph({ size = 18 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden
      className="relative z-10"
      fill="currentColor"
    >
      <circle cx="12" cy="8" r="3.4" />
      <path d="M5.4 18.7c.5-3.3 3.1-5.2 6.6-5.2s6.1 1.9 6.6 5.2c.1.6-.4 1.1-1 1.1H6.4c-.6 0-1.1-.5-1-1.1Z" />
    </svg>
  );
}

export function PriceGlyph({ size = 18 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden
      className="relative z-10"
      fill="currentColor"
    >
      <path d="M12 2.6A9.4 9.4 0 1 1 2.6 12 9.41 9.41 0 0 1 12 2.6Zm0 1.7A7.7 7.7 0 1 0 19.7 12 7.71 7.71 0 0 0 12 4.3Zm.15 3.05c-1.72 0-2.9.86-3.22 2.18a.7.7 0 0 0 1.35.37c.16-.66.8-1.05 1.87-1.05 1.02 0 1.7.4 1.7 1.12 0 .55-.32.86-1.58 1.16l-.7.16c-1.72.4-2.52 1.12-2.52 2.42 0 1.28.98 2.18 2.55 2.38v.78a.7.7 0 0 0 1.4 0v-.76c1.5-.22 2.68-1.08 2.9-2.48a.7.7 0 1 0-1.38-.22c-.14.82-.86 1.2-1.9 1.2-1.12 0-1.82-.42-1.82-1.16 0-.54.3-.86 1.58-1.16l.72-.17c1.7-.4 2.5-1.14 2.5-2.44 0-1.3-1.02-2.2-2.55-2.38v-.75a.7.7 0 0 0-1.4 0v.72c-.2.02-.4.04-.6.08Z" />
    </svg>
  );
}
