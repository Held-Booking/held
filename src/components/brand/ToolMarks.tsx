export function PaystackMark({ size = 22 }: { size?: number }) {
  return (
    <img
      src="/images/paystack-mark.png"
      alt=""
      width={size}
      height={size}
      className="object-contain"
      aria-hidden
      draggable={false}
    />
  );
}

export function WhatsAppMark({ size = 20 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden>
      <path
        fill="#25D366"
        d="M12.04 2a9.91 9.91 0 0 0-8.57 14.86L2 22l5.25-1.38A9.91 9.91 0 1 0 12.04 2m5.73 14.16c-.24.67-1.38 1.28-1.91 1.36-.49.08-1.1.1-1.77-.11-.41-.13-.93-.3-1.6-.59-2.82-1.22-4.65-4.06-4.8-4.25-.13-.19-1.15-1.53-1.15-2.92s.78-2.07 1.04-2.35c.26-.28.56-.35.75-.35h.55c.17 0 .4-.07.63.48.24.56.82 1.98.89 2.13.07.14.12.31.02.5-.1.19-.15.31-.29.47-.13.17-.29.37-.41.5-.13.14-.27.3-.12.58.16.28.7 1.16 1.51 1.88.1.05 1.87 1.71 3.3 2.14.22.12.4.1.55-.06.14-.16.62-.72.79-.97.16-.25.33-.2.55-.12.22.08 1.39.66 1.63.78.24.12.4.18.46.28.05.09.05.66-.19 1.32"
      />
    </svg>
  );
}

export function GoogleCalendarMark({ size = 20 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden>
      <path fill="#188038" d="M19.5 4h-15A2.5 2.5 0 0 0 2 6.5V9h20V6.5A2.5 2.5 0 0 0 19.5 4Z" />
      <path fill="#1967D2" d="M2 9v10.5A2.5 2.5 0 0 0 4.5 22H12V9H2Z" />
      <path fill="#FBBC04" d="M12 9v13h7.5a2.5 2.5 0 0 0 2.5-2.5V9H12Z" />
      <path fill="#EA4335" d="M2 6.5A2.5 2.5 0 0 1 4.5 4H12v5H2V6.5Z" />
      <path fill="#fff" d="M8.2 18.15V11.2h1.55v5.5h3.25v1.45H8.2Z" />
    </svg>
  );
}
