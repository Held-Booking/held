import type { NextConfig } from "next";
import { SECURITY_HEADERS } from "./src/lib/security/headers";

const NOINDEX = [{ key: "X-Robots-Tag", value: "noindex, nofollow" }];
const NO_REFERRER = [
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
  { key: "Referrer-Policy", value: "no-referrer" },
];
const GLOBAL_SECURITY = Object.entries(SECURITY_HEADERS).map(([key, value]) => ({
  key,
  value,
}));

const nextConfig: NextConfig = {
  poweredByHeader: false,
  allowedDevOrigins: ["127.0.0.1"],
  async headers() {
    return [
      { source: "/:path*", headers: GLOBAL_SECURITY },
      { source: "/login", headers: NOINDEX },
      { source: "/signup", headers: NOINDEX },
      { source: "/forgot-password", headers: NOINDEX },
      { source: "/onboarding", headers: NOINDEX },
      { source: "/me", headers: NO_REFERRER },
      { source: "/me/:path*", headers: NO_REFERRER },
      { source: "/dashboard", headers: NOINDEX },
      { source: "/dashboard/:path*", headers: NOINDEX },
      { source: "/auth/:path*", headers: NOINDEX },
      { source: "/book/:slug/success", headers: NO_REFERRER },
      { source: "/book/:slug/manage/:token", headers: NO_REFERRER },
      { source: "/book/:slug/review/:token", headers: NO_REFERRER },
      {
        source: "/oauth-demo.mp4",
        headers: [
          { key: "Cache-Control", value: "public, max-age=3600" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
    ];
  },
  async redirects() {
    return [
      {
        source: "/held-software-limited",
        destination: "/about",
        permanent: true,
      },
      {
        source: "/certificate",
        destination: "/about",
        permanent: true,
      },
      {
        source: "/bookheld",
        destination: "/",
        permanent: true,
      },
      {
        source: "/booking-software",
        destination: "/booking-software-africa",
        permanent: true,
      },
      {
        source: "/booking-software-in-nigeria",
        destination: "/booking-software-africa",
        permanent: true,
      },
      {
        source: "/booking-software-nigeria",
        destination: "/booking-software-africa",
        permanent: true,
      },
      {
        source: "/calendly-alternative-nigeria",
        destination: "/calendly-alternative-africa",
        permanent: true,
      },
      {
        source: "/photographer-booking-nigeria",
        destination: "/photographer-booking-africa",
        permanent: true,
      },
      {
        source: "/booking",
        destination: "/how-it-works",
        permanent: true,
      },
      {
        source: "/",
        has: [{ type: "host", value: "bookheld.app" }],
        destination: "https://www.bookheld.app/",
        permanent: true,
      },
      {
        source: "/:path*",
        has: [{ type: "host", value: "bookheld.app" }],
        destination: "https://www.bookheld.app/:path*",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
