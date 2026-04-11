import { useMemo, useState, useEffect } from "react";

export default function Footer() {
  const syncTime = useMemo(() => {
    return new Date().toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
  }, []);

  const [plaidEnv, setPlaidEnv] = useState("...");
  useEffect(() => {
    fetch(window.location.hostname.includes("ngrok") ? "/health" : "http://localhost:8101/health")
      .then((r) => r.json())
      .then((d) => setPlaidEnv((d.plaid_env || "unknown").toUpperCase()))
      .catch(() => setPlaidEnv("OFFLINE"));
  }, []);

  const itemStyle = { marginRight: "16px" };
  const highlight: React.CSSProperties = { color: "var(--green-dark)" };

  return (
    <div
      style={{
        background: "var(--bg-surface)",
        borderTop: "1px solid var(--border-default)",
        padding: "4px 14px",
        fontSize: "11px",
        color: "var(--text-ghost)",
        letterSpacing: "0.05em",
        display: "flex",
        alignItems: "center",
      }}
    >
      <span style={itemStyle}>
        LAST SYNC: <span style={highlight}>{syncTime}</span>
      </span>
      <span style={itemStyle}>
        PLAID: <span style={highlight}>CONNECTED</span> // {plaidEnv}
      </span>
      <span style={itemStyle}>
        DB: <span style={highlight}>mabajeco.db</span>
      </span>
      <span>
        PORT <span style={highlight}>8100</span> //{" "}
        <span style={highlight}>8101</span>
      </span>
    </div>
  );
}
