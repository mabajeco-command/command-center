import { useMemo } from "react";

export default function Footer() {
  const syncTime = useMemo(() => {
    return new Date().toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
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
        PLAID: <span style={highlight}>CONNECTED</span> // SANDBOX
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
