import { NavLink } from "react-router-dom";

const navItems = [
  { to: "/", label: "OVERVIEW" },
  { to: "/accounts", label: "ACCOUNTS" },
  { to: "/transactions", label: "TRANSACTIONS" },
  { to: "/calendar", label: "CALENDAR" },
  { to: "/networth", label: "NET WORTH" },
  { to: "/goals", label: "GOALS" },
  { to: "/debt", label: "DEBT" },
  { to: "/investments", label: "INVESTMENTS" },
  { to: "/markets", label: "MARKETS" },
  { to: "/advisor", label: "AI ADVISOR", isAI: true },
  { to: "/settings", label: "SETTINGS" },
];

export default function TopNav() {
  return (
    <div
      style={{
        background: "var(--bg-surface)",
        borderBottom: "1px solid var(--border-default)",
        padding: "4px 16px",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
      }}
    >
      <nav style={{ display: "flex", gap: "2px" }}>
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === "/"}
            style={({ isActive }) => ({
              fontSize: "12px",
              letterSpacing: "0.08em",
              padding: "4px 12px",
              textDecoration: "none",
              color: item.isAI
                ? "var(--amber-nav)"
                : isActive
                ? "var(--text-primary)"
                : "var(--text-muted)",
              background: item.isAI
                ? isActive
                  ? "var(--bg-amber)"
                  : "var(--bg-amber)"
                : isActive
                ? "var(--bg-active)"
                : "transparent",
              border: item.isAI
                ? "1px solid var(--border-amber)"
                : isActive
                ? "1px solid var(--border-active)"
                : "1px solid transparent",
            })}
          >
            {item.label}
          </NavLink>
        ))}
      </nav>

      <span style={{ fontSize: "12px", letterSpacing: "0.08em", color: "var(--text-muted)" }}>
        ALL SYSTEMS{" "}
        <span style={{ color: "var(--green)" }}>NOMINAL</span>
      </span>
    </div>
  );
}
