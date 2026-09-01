import type { MetadataRoute } from "next";
import { absUrl } from "@/lib/seo";

const PRIVATE = [
  "/api/",
  "/dashboard",
  "/dashboard/",
  "/onboarding",
  "/auth/",
  "/book/*/manage/",
  "/book/*/success",
  "/me",
  "/me/",
  "/certificate",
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
