export function PaystackMark({ size = 22 }: { size?: number }) {
  return (
    <img
      src="/images/paystack-mark.png"
      alt=""
      width={size}
      height={size}
      className="h-full w-full object-contain"
      aria-hidden
      draggable={false}
    />
  );
}

export function WhatsAppMark({ size = 20 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className="h-full w-full" aria-hidden>
      <path
        fill="#25D366"
        d="M12.04 2a9.91 9.91 0 0 0-8.57 14.86L2 22l5.25-1.38A9.91 9.91 0 1 0 12.04 2m5.73 14.16c-.24.67-1.38 1.28-1.91 1.36-.49.08-1.1.1-1.77-.11-.41-.13-.93-.3-1.6-.59-2.82-1.22-4.65-4.06-4.8-4.25-.13-.19-1.15-1.53-1.15-2.92s.78-2.07 1.04-2.35c.26-.28.56-.35.75-.35h.55c.17 0 .4-.07.63.48.24.56.82 1.98.89 2.13.07.14.12.31.02.5-.1.19-.15.31-.29.47-.13.17-.29.37-.41.5-.13.14-.27.3-.12.58.16.28.7 1.16 1.51 1.88.1.05 1.87 1.71 3.3 2.14.22.12.4.1.55-.06.14-.16.62-.72.79-.97.16-.25.33-.2.55-.12.22.08 1.39.66 1.63.78.24.12.4.18.46.28.05.09.05.66-.19 1.32"
      />
    </svg>
  );
}

export function GoogleMark({ size = 22 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className="h-full w-full" aria-hidden>
      <path
        fill="#4285F4"
        d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.4c-.3 1.5-1.1 2.7-2.4 3.6v3h3.9c2.3-2.1 3.6-5.2 3.6-8.7Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.2 0 5.9-1.1 7.9-2.9l-3.9-3c-1.1.7-2.5 1.2-4 1.2-3.1 0-5.7-2.1-6.6-4.9H1.4v3.1C3.4 21.4 7.4 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.4 14.4c-.2-.7-.4-1.4-.4-2.4s.1-1.7.4-2.4V6.5H1.4C.5 8.3 0 10.1 0 12s.5 3.7 1.4 5.5l4-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4C17.9 1.1 15.2 0 12 0 7.4 0 3.4 2.6 1.4 6.5l4 3.1C6.3 6.8 8.9 4.8 12 4.8Z"
      />
    </svg>
  );
}

function LogoImg({ src, size }: { src: string; size: number }) {
  return (
    <img
      src={src}
      alt=""
      width={size}
      height={size}
      className="h-full w-full object-contain"
      aria-hidden
      draggable={false}
    />
  );
}

export function GoogleCalendarMark({ size = 48 }: { size?: number }) {
  return <LogoImg src="/images/google-calendar-mark.png" size={size} />;
}

export function GoogleCloudMark({ size = 48 }: { size?: number }) {
  return <LogoImg src="/images/google-cloud-mark.png" size={size} />;
}

export function MailMark({ size = 48 }: { size?: number }) {
  return <LogoImg src="/images/gmail-mark.png" size={size} />;
}

export function AppleCalendarMark({ size = 48 }: { size?: number }) {
  return <LogoImg src="/images/apple-calendar-mark.png" size={size} />;
}

export function ZoomMark({ size = 24 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className="h-full w-full" aria-hidden>
      <rect width="24" height="24" rx="6" fill="#2D8CFF" />
      <path
        fill="#fff"
        d="M5.7 8.15h7.35c.72 0 1.3.58 1.3 1.3v5.1c0 .72-.58 1.3-1.3 1.3H5.7c-.72 0-1.3-.58-1.3-1.3v-5.1c0-.72.58-1.3 1.3-1.3Zm9.55 1.55 3.35-1.58c.42-.2.85.1.85.56v6.64c0 .46-.43.76-.85.56l-3.35-1.58Z"
      />
    </svg>
  );
}
