import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { BRAND } from "@/lib/constants";

export const alt = `${BRAND.name}. ${BRAND.tagline}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const runtime = "nodejs";

export default async function Image() {
  const file = await readFile(join(process.cwd(), "public/og/held-1200x630.png"));
  return new Response(file, {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
    },
  });
}
