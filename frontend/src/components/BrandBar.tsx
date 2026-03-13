import { useMemo } from "react";

export default function BrandBar() {
  const dateStr = useMemo(() => {
    const now = new Date();
    return now
      .toLocaleDateString("en-US", {
        weekday: "short",
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
      .toUpperCase()
      .replace(",", "");
  }, []);

  return (
    <div
      style={{
        background: "#050505",
        borderBottom: "1px solid #1a2a1a",
        padding: "16px 16px 14px",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        position: "relative",
      }}
    >
      {/* Left: Date */}
      <span style={{ color: "#4a6a4a", fontSize: "12px", letterSpacing: "0.1em" }}>
        {dateStr}
      </span>

      {/* Center: Title */}
      <div
        style={{
          position: "absolute",
          left: "50%",
          transform: "translateX(-50%)",
          textAlign: "center",
        }}
      >
        <div style={{ fontSize: "14px", letterSpacing: "0.2em", color: "#e8f0e8" }}>
          MABAJE <span style={{ color: "#059669" }}>&</span> CO // COMMAND
        </div>
        <div
          style={{
            fontSize: "11px",
            letterSpacing: "0.3em",
            color: "#4a6a4a",
            marginTop: "2px",
          }}
        >
          FINANCIAL COMMAND CENTER
        </div>
      </div>

      {/* Right: Plaid Status */}
      <span style={{ fontSize: "12px", color: "#4a6a4a", letterSpacing: "0.1em" }}>
        PLAID <span style={{ color: "#059669" }}>● CONNECTED</span>
      </span>
    </div>
  );
}
