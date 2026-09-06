import type { MetadataRoute } from "next";
import { absUrl } from "@/lib/seo";

// Only block endpoints that carry secrets/tokens or have no crawl value.
// Pages that must stay out of search (e.g. /dashboard, /onboarding) are left
// crawlable so Google can read their noindex tag; blocking them in robots.txt
// hides that tag and causes "Indexed, though blocked by robots.txt".
const PRIVATE = [
  "/api/",
  "/auth/",
  "/book/*/manage/",
  "/book/*/success",
  "/me",
  "/me/",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: [
          "/",
          "/login",
          "/signup",
          "/forgot-password",
          "/privacy",
          "/security",
          "/oauth-demo",
          "/oauth-demo.mp4",
        ],
        disallow: PRIVATE,
      },
      {
        userAgent: [
          "GPTBot",
          "ChatGPT-User",
          "OAI-SearchBot",
          "ClaudeBot",
          "anthropic-ai",
          "PerplexityBot",
          "Google-Extended",
          "Applebot-Extended",
          "CCBot",
        ],
        allow: [
          "/",
          "/login",
          "/signup",
          "/forgot-password",
          "/privacy",
          "/security",
          "/oauth-demo",
          "/oauth-demo.mp4",
        ],
        disallow: PRIVATE,
      },
    ],
    sitemap: absUrl("/sitemap.xml"),
    host: absUrl(),
  };
}
