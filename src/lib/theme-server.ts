import { cookies } from "next/headers";
import { isDashTheme, THEME_COOKIE, type DashTheme, type Theme } from "@/lib/theme";

export async function getTheme(): Promise<Theme> {
  void cookies;
  return "light";
}

export async function getDashTheme(): Promise<DashTheme> {
  const store = await cookies();
  const value = store.get(THEME_COOKIE)?.value;
  return isDashTheme(value) ? value : "system";
}
