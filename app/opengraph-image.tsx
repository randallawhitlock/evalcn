import { ImageResponse } from "next/og";

import { SITE_DESCRIPTION } from "@/components/docs/site";

const HEADLINE = "Which answer is better?";

export const alt = `evalcn. ${HEADLINE} ${SITE_DESCRIPTION}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// The image renderer can't read CSS variables, so these repeat the light theme
// in globals.css.
const colors = {
  background: "#f8f9fb",
  foreground: "#111521",
  card: "#ffffff",
  primary: "#2447d8",
  muted: "#4c556e",
  border: "#dfe4ee",
};

const tile = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  width: 72,
  height: 84,
  fontSize: 40,
} as const;

/** The picture that shows when someone shares a link to the site. */
export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          width: "100%",
          height: "100%",
          padding: 80,
          background: colors.background,
          color: colors.foreground,
        }}
      >
        <div style={{ display: "flex", alignItems: "center" }}>
          <div
            style={{
              ...tile,
              background: colors.primary,
              color: colors.card,
              borderRadius: "16px 0 0 16px",
            }}
          >
            A
          </div>
          <div
            style={{
              ...tile,
              background: colors.card,
              border: `2px solid ${colors.border}`,
              borderRadius: "0 16px 16px 0",
            }}
          >
            B
          </div>
          <div style={{ display: "flex", marginLeft: 32, fontSize: 60 }}>evalcn</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 92, letterSpacing: -3 }}>
            {HEADLINE}
          </div>
          <div style={{ display: "flex", marginTop: 28, fontSize: 38, color: colors.muted }}>
            {SITE_DESCRIPTION}
          </div>
        </div>
      </div>
    ),
    size
  );
}
