import { NavLink } from "react-router-dom";

const navItems = [
  { to: "/", label: "OVERVIEW" },
  { to: "/accounts", label: "ACCOUNTS" },
  { to: "/transactions", label: "TRANSACTIONS" },
  { to: "/calendar", label: "CALENDAR" },
  { to: "/networth", label: "NET WORTH" },
  { to: "/goals", label: "GOALS" },
  { to: "/bills", label: "BILLS" },
  { to: "/business", label: "BUSINESS" },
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

      <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
        <span
          title="Command palette (Cmd+K / Ctrl+K)"
          style={{
            fontSize: "10px",
            letterSpacing: "0.08em",
            color: "var(--text-ghost)",
            border: "1px solid var(--border-subtle)",
            padding: "1px 5px",
          }}
        >
          ⌘K
        </span>
        <span style={{ fontSize: "12px", letterSpacing: "0.08em", color: "var(--text-muted)" }}>
          ALL SYSTEMS{" "}
          <span style={{ color: "var(--green)" }}>NOMINAL</span>
        </span>
      </div>
    </div>
  );
}
