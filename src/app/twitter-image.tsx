import { ImageResponse } from "next/og";

export const alt = "PaperTrade Academy: practice trading with virtual money";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Share card used by every public page that does not set its own image. Plain shapes and the default font: no assets to ship. */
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
          padding: 72,
          background: "#0f1623",
          color: "#e8edf5",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div style={{ width: 22, height: 64, background: "#f0a82c", borderRadius: 4 }} />
          <div style={{ width: 22, height: 96, background: "#3fb68b", borderRadius: 4 }} />
          <div style={{ width: 22, height: 48, background: "#e5605a", borderRadius: 4 }} />
          <div style={{ fontSize: 34, marginLeft: 12, fontWeight: 700 }}>PaperTrade Academy</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ fontSize: 72, fontWeight: 700, lineHeight: 1.08 }}>Practice trading with virtual money</div>
          <div style={{ fontSize: 32, color: "#9aa8bd" }}>Free simulator and beginner course. Delayed real prices. No real money.</div>
        </div>
      </div>
    ),
    { ...size },
  );
}
