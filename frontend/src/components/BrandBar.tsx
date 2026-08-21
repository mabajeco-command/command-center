import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTheme } from "../context/ThemeContext";
import { getSyncStatus } from "../services/api";

const formatToday = () =>
  new Date()
    .toLocaleDateString("en-US", {
      weekday: "short",
      day: "2-digit",
      month: "short",
      year: "numeric",
    })
    .toUpperCase()
    .replace(",", "");

export default function BrandBar() {
  const { theme, toggle } = useTheme();

  // Shares the Footer's cache entry — the Footer already polls this key.
  const { data: syncStatus } = useQuery({
    queryKey: ["plaid", "sync-status"],
    queryFn: getSyncStatus,
    staleTime: 30_000,
  });

  const [dateStr, setDateStr] = useState(formatToday);

  // Recompute so the date doesn't go stale past midnight: check every
  // minute and whenever the tab becomes visible again.
  useEffect(() => {
    const update = () => setDateStr(formatToday());
    const interval = setInterval(update, 60_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") update();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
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
        PLAID{" "}
        {syncStatus === undefined ? (
          <span style={{ color: "var(--text-muted)" }}>● …</span>
        ) : syncStatus.items_needing_relink.length > 0 ? (
          <span style={{ color: "var(--amber)" }}>● RELINK NEEDED</span>
        ) : syncStatus.syncing ? (
          <span style={{ color: "var(--amber)" }}>● SYNCING</span>
        ) : (
          <span style={{ color: "var(--green)" }}>● CONNECTED</span>
        )}
      </span>
    </div>
  );
}
