import { NavLink } from "react-router-dom";

const navItems = [
  { to: "/", label: "OVERVIEW" },
  { to: "/accounts", label: "ACCOUNTS" },
  { to: "/transactions", label: "TRANSACTIONS" },
  { to: "/calendar", label: "CALENDAR" },
  { to: "/networth", label: "NET WORTH" },
  { to: "/goals", label: "GOALS" },
  { to: "/advisor", label: "AI ADVISOR", isAI: true },
  { to: "/settings", label: "SETTINGS" },
];

export default function TopNav() {
  return (
    <div
      style={{
        background: "#030303",
        borderBottom: "1px solid #0f1f0f",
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
              fontSize: "10px",
              letterSpacing: "0.08em",
              padding: "4px 12px",
              textDecoration: "none",
              color: item.isAI
                ? "#ffaa00"
                : isActive
                ? "#e8f0e8"
                : "#4a6a4a",
              background: item.isAI
                ? isActive
                  ? "#0a0800"
                  : "#0a0800"
                : isActive
                ? "#050f05"
                : "transparent",
              border: item.isAI
                ? "1px solid #2a2000"
                : isActive
                ? "1px solid #1a3a1a"
                : "1px solid transparent",
            })}
          >
            {item.label}
          </NavLink>
        ))}
      </nav>

      <span style={{ fontSize: "10px", letterSpacing: "0.08em", color: "#4a6a4a" }}>
        ALL SYSTEMS{" "}
        <span style={{ color: "#059669" }}>NOMINAL</span>
      </span>
    </div>
  );
}
