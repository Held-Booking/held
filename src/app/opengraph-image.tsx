import { ImageResponse } from "next/og";
import { BRAND } from "@/lib/constants";

export const alt = `${BRAND.name}. ${BRAND.tagline}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#fcfbf8",
          color: "#071a31",
          padding: 72,
        }}
      >
        <div
          style={{
            display: "flex",
            fontSize: 22,
            fontWeight: 600,
            letterSpacing: 4,
            textTransform: "uppercase",
            color: "#0b63f6",
          }}
        >
          bookheld.app
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div
            style={{
              display: "flex",
              fontSize: 92,
              fontWeight: 800,
              letterSpacing: -4,
            }}
          >
            {BRAND.name}
            <span style={{ color: "#0b63f6" }}>.</span>
          </div>
          <div style={{ marginTop: 18, fontSize: 34, color: "#5f6d77" }}>
            {BRAND.tagline}
          </div>
        </div>
      </div>
    ),
    { ...size },
  );
}
