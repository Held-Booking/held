import { existsSync } from "node:fs";
import { join } from "node:path";
import { absUrl } from "@/lib/seo";

const LOCAL_FILE = "oauth-demo.mp4";

export function oauthDemoFileSrc() {
  const fromEnv = (process.env.NEXT_PUBLIC_OAUTH_DEMO_VIDEO_URL ?? "").trim();
  if (fromEnv) return fromEnv;
  return `/${LOCAL_FILE}`;
}

export function oauthDemoFileHref() {
  const src = oauthDemoFileSrc();
  if (src.startsWith("http://") || src.startsWith("https://")) return src;
  return absUrl(src);
}

export function oauthDemoHasLocalFile() {
  return existsSync(join(process.cwd(), "public", LOCAL_FILE));
}

export function oauthDemoHasVideo() {
  const fromEnv = (process.env.NEXT_PUBLIC_OAUTH_DEMO_VIDEO_URL ?? "").trim();
  return Boolean(fromEnv) || oauthDemoHasLocalFile();
}
