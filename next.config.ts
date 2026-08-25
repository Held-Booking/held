import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async redirects() {
    return [
      {
        source: "/held-software-limited",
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
        destination: "/how-it-works",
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
