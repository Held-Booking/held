import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseCookieOptions } from "@/lib/auth-origin";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (path === "/auth/callback" || path === "/auth/reset") {
    return NextResponse.next();
  }

  // Next.js posts server actions to the current page. Refreshing the session
  // here replaces that POST and the form never returns (Hold on... forever).
  if (request.method !== "GET" && request.headers.has("next-action")) {
    return NextResponse.next();
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.next();
  }

  let response = NextResponse.next({ request });
  const cookieOptions = supabaseCookieOptions(
    request.headers.get("x-forwarded-host") ?? request.nextUrl.hostname,
  );

  try {
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookieOptions,
        cookies: {
          getAll() {
            return request.cookies.getAll();
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value }) => {
              request.cookies.set(name, value);
            });
            response = NextResponse.next({ request });
            cookiesToSet.forEach(({ name, value, options }) => {
              response.cookies.set(name, value, { ...cookieOptions, ...options });
            });
          },
        },
      },
    );

    const {
      data: { user },
    } = await supabase.auth.getUser();

    const gated = path.startsWith("/dashboard") || path.startsWith("/onboarding");

    if (!user && gated) {
      const login = new URL("/login", request.url);
      login.searchParams.set("next", path);
      return NextResponse.redirect(login);
    }

    if (user && (path === "/login" || path === "/signup")) {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }
  } catch {
    return NextResponse.next();
  }

  return response;
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/onboarding",
    "/login",
    "/signup",
    "/auth/reset",
    "/auth/update-password",
    "/api/google/:path*",
  ],
};
