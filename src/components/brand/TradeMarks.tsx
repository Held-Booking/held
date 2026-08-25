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
