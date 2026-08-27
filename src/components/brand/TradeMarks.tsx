type Mark = { size?: number };

function Well({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span
      className={
        className ??
        "flex h-full w-full items-center justify-center text-paper"
      }
    >
      {children}
    </span>
  );
}

export function CreativeMark({ size = 36 }: Mark) {
  return (
    <Well>
      <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden fill="none">
        <rect x="6" y="14" width="24" height="20" rx="3.5" stroke="currentColor" strokeWidth="2" />
        <path d="M30 20.5 41 14v20l-11-6.5V20.5Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
        <circle cx="18" cy="24" r="5" stroke="currentColor" strokeWidth="2" />
        <circle cx="18" cy="24" r="1.6" fill="currentColor" />
      </svg>
    </Well>
  );
}

export function BeautyMark({ size = 36 }: Mark) {
  return (
    <Well>
      <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden fill="none">
        <path
          d="M16 14c0-4 3.2-7 8-7s8 3 8 7c0 6-8 9-8 14"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <rect x="20.5" y="27" width="7" height="11" rx="3.5" stroke="currentColor" strokeWidth="2" />
        <path d="M22 16.5h4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </Well>
  );
}

export function LessonsMark({ size = 36 }: Mark) {
  return (
    <Well>
      <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden fill="none">
        <path
          d="M8 14.5 24 10l16 4.5V34L24 38.5 8 34V14.5Z"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path d="M24 10v28.5" stroke="currentColor" strokeWidth="2" />
        <path d="M16 20h6M16 25h6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    </Well>
  );
}

export function TechMark({ size = 36 }: Mark) {
  return (
    <Well>
      <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden fill="none">
        <rect x="8" y="11" width="32" height="20" rx="3" stroke="currentColor" strokeWidth="2" />
        <path d="M16 37h16M24 31v6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        <path d="M14 18h8M14 23h5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    </Well>
  );
}

export function PersonMark({ size = 36 }: Mark) {
  return (
    <Well>
      <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden fill="none">
        <path
          d="M24 22c-6.5 8.5-11 14.2-11 18.2 0 4.3 4.9 6.3 11 6.3s11-2 11-6.3c0-4-4.5-9.7-11-18.2Z"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <circle cx="24" cy="20" r="6.5" stroke="currentColor" strokeWidth="2" />
      </svg>
    </Well>
  );
}

export function TimeMark({ size = 36 }: Mark) {
  return (
    <Well>
      <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden fill="none">
        <circle cx="24" cy="24" r="14" stroke="currentColor" strokeWidth="2" />
        <path d="M24 16v9l6 3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </Well>
  );
}

export function DateMark({ size = 22 }: Mark) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden fill="currentColor">
      <path d="M8.05 2.45c.5 0 .9.4.9.9v.55h6.1V3.35c0-.5.4-.9.9-.9s.9.4.9.9v.55h1.2A2.75 2.75 0 0 1 20.8 6.65v1.7H3.2V6.65A2.75 2.75 0 0 1 5.95 3.9h1.2V3.35c0-.5.4-.9.9-.9Z" />
      <path d="M3.2 9.7v8.05A2.75 2.75 0 0 0 5.95 20.5h12.1a2.75 2.75 0 0 0 2.75-2.75V9.7H3.2Zm3.85 2.2c0-.36.29-.65.65-.65h2.15c.36 0 .65.29.65.65v2.15c0 .36-.29.65-.65.65H7.7a.65.65 0 0 1-.65-.65V11.9Zm4.55 0c0-.36.29-.65.65-.65h2.15c.36 0 .65.29.65.65v2.15c0 .36-.29.65-.65.65h-2.15a.65.65 0 0 1-.65-.65V11.9Z" />
    </svg>
  );
}

export function PayMark({ size = 22 }: Mark) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden fill="currentColor">
      <path d="M4.7 4.7A2.6 2.6 0 0 0 2.1 7.3v1.45h19.8V7.3A2.6 2.6 0 0 0 19.3 4.7H4.7Z" />
      <path d="M2.1 10.05v6.55A2.6 2.6 0 0 0 4.7 19.2h14.6a2.6 2.6 0 0 0 2.6-2.6v-6.55H2.1Zm2.65 2.45c0-.4.32-.72.72-.72h2.35c.4 0 .72.32.72.72v1.7c0 .4-.32.72-.72.72H5.47a.72.72 0 0 1-.72-.72v-1.7Zm4.95.2h3.9a.72.72 0 1 1 0 1.44H9.7a.72.72 0 1 1 0-1.44Zm5.55 0h2.35a.72.72 0 1 1 0 1.44h-2.35a.72.72 0 1 1 0-1.44Z" />
    </svg>
  );
}

export function ChatMark({ size = 22 }: Mark) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden fill="currentColor">
      <path
        fillRule="evenodd"
        d="M4.85 4.2A3.15 3.15 0 0 1 8 1.05h6.4A3.15 3.15 0 0 1 17.55 4.2v5.35A3.15 3.15 0 0 1 14.4 12.7H9.55l-3.85 2.55c-.58.38-1.35-.12-1.25-.8L4.7 12.2A3.15 3.15 0 0 1 4.85 4.2ZM8.15 6.1a.95.95 0 1 0 0 1.9.95.95 0 0 0 0-1.9Zm3.05 0a.95.95 0 1 0 0 1.9.95.95 0 0 0 0-1.9Zm3.05 0a.95.95 0 1 0 0 1.9.95.95 0 0 0 0-1.9Z"
      />
      <path d="M10.2 13.35h4.35A4.4 4.4 0 0 0 18.95 8.95V7.4A3.15 3.15 0 0 1 22 10.45v5.05a3.15 3.15 0 0 1-2.9 3.14l.1 1.85c.1.68-.67 1.18-1.25.8l-3.7-2.45h-2.15A3.15 3.15 0 0 1 8.95 15.7v-1.2c0-.64.52-1.15 1.15-1.15h.1Z" />
    </svg>
  );
}

export function HoursMark({ size = 22 }: Mark) {
  const ticks = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden fill="currentColor">
      <path
        fillRule="evenodd"
        d="M12 2.15a9.85 9.85 0 1 1 0 19.7 9.85 9.85 0 0 1 0-19.7Zm0 1.7a8.15 8.15 0 1 0 0 16.3 8.15 8.15 0 0 0 0-16.3Z"
      />
      {ticks.map((deg) => (
        <rect
          key={deg}
          x="11.28"
          y="3.55"
          width={deg % 90 === 0 ? 1.44 : 1.12}
          height={deg % 90 === 0 ? 1.9 : 1.25}
          rx="0.72"
          transform={`rotate(${deg} 12 12)`}
        />
      ))}
      <path d="M12 6.55c.48 0 .86.38.86.86v4.15l2.92 1.78a.86.86 0 1 1-.86 1.48l-3.35-2.04A.86.86 0 0 1 11.14 12V7.41c0-.48.38-.86.86-.86Z" />
      <circle cx="12" cy="12" r="1.15" />
    </svg>
  );
}
