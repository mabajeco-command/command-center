import { useEffect, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useTheme } from "../context/ThemeContext";
import { getSyncStatus } from "../services/api";
import { relativeTime } from "../hooks/useSyncWatcher";

// Primary destinations on phones — balances and the AI advisor first.
const tabs = [
  { to: "/", glyph: "▣", label: "HOME" },
  { to: "/accounts", glyph: "$", label: "ACCOUNTS" },
  { to: "/advisor", glyph: "◈", label: "AI", isAI: true },
  { to: "/transactions", glyph: "≡", label: "ACTIVITY" },
];

const moreItems = [
  { to: "/networth", label: "NET WORTH" },
  { to: "/bills", label: "BILLS" },
  { to: "/goals", label: "GOALS" },
  { to: "/calendar", label: "CALENDAR" },
  { to: "/business", label: "BUSINESS" },
  { to: "/settings", label: "SETTINGS" },
];

function useSyncStatus() {
  return useQuery({
    queryKey: ["plaid", "sync-status"],
    queryFn: getSyncStatus,
    staleTime: 15_000,
  });
}

function PlaidDot() {
  const { data } = useSyncStatus();
  if (data === undefined) return <span style={{ color: "var(--text-muted)" }}>●</span>;
  if (data.items_needing_relink.length > 0)
    return <span style={{ color: "var(--amber)" }}>● RELINK</span>;
  if (data.syncing) return <span style={{ color: "var(--amber)" }}>● SYNCING</span>;
  return <span style={{ color: "var(--green)" }}>● LIVE</span>;
}

export function MobileHeader() {
  return (
    <div
      style={{
        background: "var(--bg-brand)",
        borderBottom: "1px solid var(--border-brand)",
        padding: "calc(env(safe-area-inset-top) + 10px) 16px 10px",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
      }}
    >
      <div style={{ fontSize: "13px", letterSpacing: "0.12em", color: "var(--text-primary)" }}>
        MABAJE <span style={{ color: "var(--green)" }}>&</span> CO
        <span style={{ color: "var(--text-muted)" }}> // CMD</span>
      </div>
      <span style={{ fontSize: "11px", letterSpacing: "0.08em", color: "var(--text-muted)" }}>
        PLAID <PlaidDot />
      </span>
    </div>
  );
}

const tabStyle = (active: boolean, isAI?: boolean): React.CSSProperties => ({
  flex: 1,
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  gap: "3px",
  padding: "8px 0 6px",
  minHeight: "52px",
  textDecoration: "none",
  fontSize: "10px",
  letterSpacing: "0.08em",
  color: isAI ? "var(--amber-nav)" : active ? "var(--text-primary)" : "var(--text-muted)",
  background: active ? (isAI ? "var(--bg-amber)" : "var(--bg-active)") : "transparent",
  border: "none",
  borderTop: `2px solid ${
    active ? (isAI ? "var(--amber-nav)" : "var(--green)") : "transparent"
  }`,
  cursor: "pointer",
});

export function MobileTabBar() {
  const [moreOpen, setMoreOpen] = useState(false);
  const location = useLocation();
  const moreActive = moreItems.some((i) => location.pathname.startsWith(i.to));

  // Close the sheet whenever navigation happens.
  useEffect(() => setMoreOpen(false), [location.pathname]);

  return (
    <>
      {moreOpen && <MoreSheet onClose={() => setMoreOpen(false)} />}
      <nav
        style={{
          display: "flex",
          background: "var(--bg-surface)",
          borderTop: "1px solid var(--border-default)",
          paddingBottom: "env(safe-area-inset-bottom)",
          position: "relative",
          zIndex: 40,
        }}
      >
        {tabs.map((t) => (
          <NavLink
            key={t.to}
            to={t.to}
            end={t.to === "/"}
            style={({ isActive }) => tabStyle(isActive && !moreOpen, t.isAI)}
          >
            <span style={{ fontSize: "16px", lineHeight: 1 }}>{t.glyph}</span>
            {t.label}
          </NavLink>
        ))}
        <button
          onClick={() => setMoreOpen((o) => !o)}
          style={tabStyle(moreOpen || moreActive)}
          aria-expanded={moreOpen}
        >
          <span style={{ fontSize: "16px", lineHeight: 1 }}>⋯</span>
          MORE
        </button>
      </nav>
    </>
  );
}

function MoreSheet({ onClose }: { onClose: () => void }) {
  const { theme, toggle } = useTheme();
  const { data: status, isError } = useSyncStatus();
  const [plaidEnv, setPlaidEnv] = useState("...");

  useEffect(() => {
    fetch(`${import.meta.env.VITE_API_BASE ?? "http://localhost:8101"}/health`)
      .then((r) => r.json())
      .then((d) => setPlaidEnv((d.plaid_env || "unknown").toUpperCase()))
      .catch(() => setPlaidEnv("OFFLINE"));
  }, []);

  const lastSync = isError
    ? "UNAVAILABLE"
    : !status
    ? "..."
    : status.syncing
    ? "SYNCING..."
    : status.last_synced
    ? relativeTime(status.last_synced)
    : "NEVER";

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 30,
        background: "rgba(0,0,0,0.6)",
        display: "flex",
        flexDirection: "column",
        justifyContent: "flex-end",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "var(--bg-surface)",
          borderTop: "1px solid var(--border-brand)",
          // Leave room for the tab bar, which stays visible beneath the sheet.
          marginBottom: "calc(53px + env(safe-area-inset-bottom))",
        }}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "1px",
            background: "var(--border-default)",
          }}
        >
          {moreItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              style={({ isActive }) => ({
                padding: "16px",
                fontSize: "12px",
                letterSpacing: "0.1em",
                textDecoration: "none",
                color: isActive ? "var(--text-primary)" : "var(--text-muted)",
                background: isActive ? "var(--bg-active)" : "var(--bg-surface)",
              })}
            >
              {item.label}
            </NavLink>
          ))}
        </div>
        <div
          style={{
            padding: "12px 16px",
            fontSize: "11px",
            letterSpacing: "0.05em",
            color: "var(--text-ghost)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "12px",
            borderTop: "1px solid var(--border-default)",
          }}
        >
          <span>
            LAST SYNC: <span style={{ color: "var(--green-dark)" }}>{lastSync}</span>
            {" // "}
            <span style={{ color: "var(--green-dark)" }}>{plaidEnv}</span>
          </span>
          <button
            onClick={toggle}
            style={{
              fontSize: "11px",
              color: "var(--text-muted)",
              background: "transparent",
              border: "1px solid var(--border-default)",
              padding: "6px 10px",
              letterSpacing: "0.08em",
              cursor: "pointer",
            }}
          >
            ◑ {theme === "dark" ? "DARK" : "LIGHT"}
          </button>
        </div>
      </div>
    </div>
  );
}
