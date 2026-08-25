export function supabaseCookieOptions(host?: string) {
  const resolved =
    host ??
    (typeof window !== "undefined" ? window.location.hostname : "");
  const name = resolved.split(":")[0].split(",")[0].trim();
  if (name === "bookheld.app" || name.endsWith(".bookheld.app")) {
    return {
      domain: ".bookheld.app",
      path: "/",
      sameSite: "lax" as const,
      secure: true,
    };
  }
  return { path: "/", sameSite: "lax" as const };
}

export function googleSignInRedirectTo() {
  if (typeof window === "undefined") return "https://www.bookheld.app/auth/callback";
  const host = window.location.hostname;
  if (host === "bookheld.app" || host === "www.bookheld.app") {
    return "https://www.bookheld.app/auth/callback";
  }
  return `${window.location.origin}/auth/callback`;
}
