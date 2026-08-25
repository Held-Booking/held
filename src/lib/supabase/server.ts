import { createServerClient } from "@supabase/ssr";
import { cookies, headers } from "next/headers";
import { supabaseCookieOptions } from "@/lib/auth-origin";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export async function createServerSupabase() {
  if (!isSupabaseConfigured()) {
    throw new Error("Supabase is not configured.");
  }

  const cookieStore = await cookies();
  const headerList = await headers();
  const host =
    headerList.get("x-forwarded-host") ?? headerList.get("host") ?? "";
  const cookieOptions = supabaseCookieOptions(host);

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions,
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, { ...cookieOptions, ...options });
            });
          } catch {
            // Called from a Server Component. Proxy refreshes the session.
          }
        },
      },
    },
  );
}
