export function isSupabaseConfigured() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  return url.startsWith("https://") && key.length > 20;
}

export function supabaseGoogleCallbackUri() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "");
  return url.startsWith("https://") ? `${url}/auth/v1/callback` : "";
}

export function isServiceRoleConfigured() {
  return (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").length > 20;
}

export function isStripeConfigured() {
  return (process.env.STRIPE_SECRET_KEY ?? "").startsWith("sk_");
}

export function paystackSecret() {
  return (process.env.PAYSTACK_SECRET_KEY ?? "")
    .trim()
    .replace(/^["']|["']$/g, "");
}

export function isPaystackConfigured() {
  return paystackSecret().startsWith("sk_");
}

export function isResendConfigured() {
  return (process.env.RESEND_API_KEY ?? "").startsWith("re_");
}

export function isWhatsAppCloudConfigured() {
  const token = (process.env.WHATSAPP_ACCESS_TOKEN ?? "").trim();
  const phoneId = (process.env.WHATSAPP_PHONE_NUMBER_ID ?? "").trim();
  return token.length > 20 && phoneId.length > 5;
}

export function isGoogleConfigured() {
  const id = (process.env.GOOGLE_CLIENT_ID ?? "")
    .trim()
    .replace(/^["']|["']$/g, "");
  const secret = (process.env.GOOGLE_CLIENT_SECRET ?? "")
    .trim()
    .replace(/^["']|["']$/g, "");
  return Boolean(id && secret);
}

export function isZoomConfigured() {
  const id = (process.env.ZOOM_CLIENT_ID ?? "")
    .trim()
    .replace(/^["']|["']$/g, "");
  const secret = (process.env.ZOOM_CLIENT_SECRET ?? "")
    .trim()
    .replace(/^["']|["']$/g, "");
  return Boolean(id && secret);
}
