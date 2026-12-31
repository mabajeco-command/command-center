import { useEffect, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useTheme } from "../context/ThemeContext";
import { Icon, type IconName } from "./icons";
import { BrandMark } from "./Sidebar";
import { NAV_ITEMS, spaceFor } from "./navItems";
import { SpaceSwitch } from "./SpaceSwitch";
import { SyncCard, SyncIndicator } from "./SyncStatus";

// Primary destinations on phones — balances and the AI advisor first.
const tabs: { to: string; label: string; icon: IconName }[] = [
  { to: "/", label: "Home", icon: "home" },
  { to: "/accounts", label: "Accounts", icon: "wallet" },
  { to: "/advisor", label: "Advisor", icon: "spark" },
  { to: "/transactions", label: "Activity", icon: "list" },
];

const lifeTabs: typeof tabs = [
  { to: "/life", label: "Life", icon: "home" },
  { to: "/life/goals", label: "Goals", icon: "target" },
  { to: "/life/calendar", label: "Calendar", icon: "calendar" },
  { to: "/life/dates", label: "Dates", icon: "bell" },
];

const moreItems = NAV_ITEMS.filter((i) => !tabs.some((t) => t.to === i.to));

export function MobileHeader() {
  const { theme, toggle } = useTheme();
  const space = spaceFor(useLocation().pathname);
  return (
    <div
      style={{
        background: "var(--bg)",
        padding: "calc(env(safe-area-inset-top) + 10px) 16px 8px",
        display: "flex",
        flexWrap: "wrap",
        justifyContent: "space-between",
        alignItems: "center",
        gap: 12,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
        <BrandMark size={34} />
        <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
          <span style={{ fontSize: 15, fontWeight: 700 }}>Mabaje &amp; Co</span>
          {space === "finances" ? <SyncIndicator short /> : <span style={{ fontSize: 12, color: "var(--muted)" }}>Life</span>}
        </div>
      </div>
      <button
        onClick={toggle}
        aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
        style={{
          width: 44,
          height: 44,
          borderRadius: 14,
          border: "1px solid var(--border)",
          background: "var(--surface)",
          color: "var(--text)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          cursor: "pointer",
        }}
      >
        <Icon name={theme === "dark" ? "moon" : "sun"} size={19} />
      </button>
      <div style={{ width: "100%" }}>
        <SpaceSwitch />
      </div>
    </div>
  );
}

const tabStyle = (active: boolean): React.CSSProperties => ({
  flex: 1,
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  gap: 4,
  minHeight: 52,
  padding: "6px 0",
  textDecoration: "none",
  fontSize: 11,
  fontWeight: 600,
  color: active ? "var(--accent)" : "var(--muted)",
  background: "transparent",
  border: "none",
  cursor: "pointer",
});

export function MobileTabBar() {
  const [moreOpen, setMoreOpen] = useState(false);
  const location = useLocation();
  const life = spaceFor(location.pathname) === "life";
  const moreActive = moreItems.some((i) => location.pathname.startsWith(i.to));

  // Close the sheet whenever navigation happens.
  useEffect(() => setMoreOpen(false), [location.pathname]);

  return (
    <>
      {moreOpen && <MoreSheet onClose={() => setMoreOpen(false)} />}
      <nav
        aria-label="Primary"
        style={{
          display: "flex",
          background: "var(--surface)",
          borderTop: "1px solid var(--border)",
          padding: "4px 6px env(safe-area-inset-bottom)",
          position: "relative",
          zIndex: 40,
        }}
      >
        {(life ? lifeTabs : tabs).map((t) => (
          <NavLink key={t.to} to={t.to} end={t.to === "/" || t.to === "/life"} style={({ isActive }) => tabStyle(isActive && !moreOpen)}>
            <Icon name={t.icon} size={22} />
            {t.label}
          </NavLink>
        ))}
        {!life && (
          <button onClick={() => setMoreOpen((o) => !o)} style={tabStyle(moreOpen || moreActive)} aria-expanded={moreOpen}>
            <Icon name="more" size={22} strokeWidth={2.6} />
            More
          </button>
        )}
      </nav>
    </>
  );
}

function MoreSheet({ onClose }: { onClose: () => void }) {
  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 30,
        background: "var(--overlay)",
        display: "flex",
        flexDirection: "column",
        justifyContent: "flex-end",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "var(--surface)",
          borderRadius: "var(--radius-xl) var(--radius-xl) 0 0",
          border: "1px solid var(--border)",
          borderBottom: "none",
          padding: 16,
          display: "flex",
          flexDirection: "column",
          gap: 12,
          // Leave room for the tab bar, which stays visible beneath the sheet.
          marginBottom: "calc(61px + env(safe-area-inset-bottom))",
        }}
      >
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
          {moreItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              style={({ isActive }) => ({
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                minHeight: 84,
                borderRadius: "var(--radius-md)",
                textDecoration: "none",
                fontSize: 13,
                fontWeight: 500,
                color: isActive ? "var(--accent)" : "var(--text)",
                background: isActive ? "var(--accent-soft)" : "var(--surface-2)",
              })}
            >
              <Icon name={item.icon} size={22} />
              {item.label}
            </NavLink>
          ))}
        </div>
        <SyncCard />
      </div>
    </div>
  );
}
