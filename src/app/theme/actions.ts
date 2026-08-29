"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { isDashTheme, THEME_COOKIE, type DashTheme } from "@/lib/theme";

export async function setTheme(theme: DashTheme) {
  if (!isDashTheme(theme)) return;
  const store = await cookies();
  store.set(THEME_COOKIE, theme, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });
  revalidatePath("/dashboard", "layout");
}
