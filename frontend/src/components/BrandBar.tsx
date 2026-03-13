import { useMemo } from "react";
import { useTheme } from "../context/ThemeContext";

export default function BrandBar() {
  const { theme, toggle } = useTheme();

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
        background: "var(--bg-brand)",
        borderBottom: "1px solid var(--border-brand)",
        padding: "16px 16px 14px",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        position: "relative",
      }}
    >
      {/* Left: Date + Theme Toggle */}
      <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
        <span style={{ color: "var(--text-muted)", fontSize: "12px", letterSpacing: "0.1em" }}>
          {dateStr}
        </span>
        <button
          onClick={toggle}
          style={{
            fontSize: "9px",
            color: "var(--text-muted)",
            background: "transparent",
            border: "none",
            cursor: "pointer",
            letterSpacing: "0.08em",
            padding: 0,
          }}
        >
          {"◑ "}{theme === "dark" ? "DARK" : "LIGHT"}
        </button>
      </div>

      {/* Center: Title */}
      <div
        style={{
          position: "absolute",
          left: "50%",
          transform: "translateX(-50%)",
          textAlign: "center",
        }}
      >
        <div style={{ fontSize: "14px", letterSpacing: "0.2em", color: "var(--text-primary)" }}>
          MABAJE <span style={{ color: "var(--green)" }}>&</span> CO // COMMAND
        </div>
        <div
          style={{
            fontSize: "11px",
            letterSpacing: "0.3em",
            color: "var(--text-muted)",
            marginTop: "2px",
          }}
        >
          FINANCIAL COMMAND CENTER
        </div>
      </div>

      {/* Right: Plaid Status */}
      <span style={{ fontSize: "12px", color: "var(--text-muted)", letterSpacing: "0.1em" }}>
        PLAID <span style={{ color: "var(--green)" }}>● CONNECTED</span>
      </span>
    </div>
  );
}
