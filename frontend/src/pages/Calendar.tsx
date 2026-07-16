import { useState, useMemo } from "react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend,
} from "recharts";
import { useCalendar, useCalendarMonth, useUpcomingPayments, useSpendingTrends } from "../hooks/useTransactions";
import type { CalendarMonth, UpcomingPayment, TrendMonth } from "../services/api";
import { CATEGORIES } from "../lib/categories";

const fmt = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(n);

const fmtDecimal = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n);

const MONTH_NAMES = [
  "JAN", "FEB", "MAR", "APR", "MAY", "JUN",
  "JUL", "AUG", "SEP", "OCT", "NOV", "DEC",
];

type Tab = "monthly" | "upcoming" | "trends";

const TAB_LABELS: Record<Tab, string> = {
  monthly: "MONTHLY P&L",
  upcoming: "UPCOMING PAYMENTS",
  trends: "TRENDS",
};

export default function Calendar() {
  const [tab, setTab] = useState<Tab>("monthly");

  return (
    <div>
      {/* Tab header */}
      <div
        style={{
          background: "var(--bg-panel)",
          borderBottom: "1px solid var(--border-default)",
          padding: "0 16px",
          display: "flex",
          gap: "0",
        }}
      >
        {(["monthly", "upcoming", "trends"] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            style={{
              background: "transparent",
              border: "none",
              borderBottom: tab === t ? "2px solid var(--green)" : "2px solid transparent",
              color: tab === t ? "var(--text-primary)" : "var(--text-muted)",
              fontSize: "12px",
              letterSpacing: "0.12em",
              padding: "10px 16px",
              cursor: "pointer",
            }}
          >
            {TAB_LABELS[t]}
          </button>
        ))}
      </div>

      {tab === "monthly" ? <MonthlyPL /> : tab === "upcoming" ? <UpcomingPaymentsTab /> : <TrendsTab />}
    </div>
  );
}

// ── UPCOMING PAYMENTS TAB ─────────────────────────────────────────

function formatDateLabel(dateStr: string, daysUntil: number): string {
  if (daysUntil === 0) return "TODAY";
  if (daysUntil === 1) return "TOMORROW";
  const d = new Date(dateStr + "T00:00:00");
  const month = d.toLocaleDateString("en-US", { month: "short" }).toUpperCase();
  const day = d.getDate();
  if (daysUntil <= 7) return `${month} ${day} (IN ${daysUntil} DAYS)`;
  return `${month} ${day}`;
}

// Color by the server-provided danger threshold: below it is red,
// within 2x of it is amber, above that is green.
function balanceColor(balance: number, dangerThreshold: number): string {
  if (balance >= dangerThreshold * 2) return "var(--green)";
  if (balance >= dangerThreshold) return "var(--amber)";
  return "var(--red)";
}

function UpcomingPaymentsTab() {
  const upcoming = useUpcomingPayments();

  if (upcoming.isLoading) {
    return (
      <div style={{ padding: "60px 0", textAlign: "center", color: "var(--text-muted)", fontSize: "11px" }}>
        LOADING UPCOMING PAYMENTS...
      </div>
    );
  }

  if (upcoming.isError) {
    return (
      <div style={{ padding: "60px 0", textAlign: "center", color: "var(--red)", fontSize: "11px" }}>
        ERROR LOADING UPCOMING PAYMENTS
      </div>
    );
  }

  const data = upcoming.data;
  if (!data || data.upcoming.length === 0) {
    return (
      <div style={{ padding: "60px 0", textAlign: "center", color: "var(--text-muted)", fontSize: "12px" }}>
        NO RECURRING TRANSACTIONS DETECTED — CONNECT ACCOUNTS AND ALLOW 90 DAYS OF HISTORY
      </div>
    );
  }

  const totalExpenses = data.upcoming
    .filter((u) => !u.is_income)
    .reduce((s, u) => s + u.amount, 0);
  const totalIncome = data.upcoming
    .filter((u) => u.is_income)
    .reduce((s, u) => s + u.amount, 0);

  // Use the server's cash-flow projection (balance_end per day) instead of
  // recomputing a running balance client-side.
  const threshold = data.danger_threshold;
  const balanceByDate = new Map(
    data.cash_flow_projection.map((d) => [d.date, d.balance_end])
  );
  const rows = data.upcoming.map((u) => ({
    ...u,
    projected_balance: balanceByDate.get(u.expected_date),
  }));

  return (
    <div>
      {/* Summary header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "10px 16px",
          borderBottom: "1px solid var(--border-default)",
        }}
      >
        <div style={{ fontSize: "12px", letterSpacing: "0.12em", color: "var(--text-muted)" }}>
          UPCOMING PAYMENTS — NEXT 30 DAYS
        </div>
        <div style={{ fontSize: "14px", color: "var(--red)" }}>
          TOTAL DUE: {fmtDecimal(totalExpenses)}
        </div>
      </div>

      {/* Danger warning banner */}
      {data.danger_detected && (
        <div
          style={{
            padding: "8px 16px",
            background: "rgba(204, 51, 51, 0.1)",
            borderBottom: "1px solid var(--red)",
            fontSize: "12px",
            color: "var(--red)",
            letterSpacing: "0.08em",
          }}
        >
          CASH FLOW WARNING: Balance drops to {fmt(data.lowest_projected_balance)} on{" "}
          {new Date(data.lowest_balance_date + "T00:00:00").toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
          })}
        </div>
      )}

      {/* TODAY divider */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "8px 16px",
          background: "var(--bg-ai)",
          borderBottom: "2px solid var(--amber)",
        }}
      >
        <span style={{ fontSize: "12px", letterSpacing: "0.12em", color: "var(--amber)" }}>
          TODAY
        </span>
        <span style={{ fontSize: "12px", color: balanceColor(data.starting_balance, threshold) }}>
          BAL: {fmt(data.starting_balance)}
        </span>
      </div>

      {/* Payment rows */}
      <div>
        {rows.map((u, i) => (
          <div
            key={`${u.name}-${u.expected_date}-${i}`}
            style={{
              display: "grid",
              gridTemplateColumns: "90px 1fr 130px 110px 120px",
              alignItems: "center",
              padding: "8px 16px",
              borderBottom: "1px solid var(--border-subtle)",
              background: i % 2 === 0 ? "transparent" : "var(--bg-ai)",
            }}
          >
            {/* Date */}
            <div style={{ fontSize: "12px", color: "var(--text-muted)", letterSpacing: "0.05em" }}>
              {formatDateLabel(u.expected_date, u.days_until)}
            </div>

            {/* Name */}
            <div style={{ fontSize: "13px", color: "var(--text-primary)" }}>
              {u.name}
            </div>

            {/* Category */}
            <div style={{ fontSize: "11px", color: "var(--text-muted)", letterSpacing: "0.05em" }}>
              {u.category}
            </div>

            {/* Amount */}
            <div
              style={{
                fontSize: "13px",
                color: u.is_income ? "var(--green)" : "var(--red)",
                textAlign: "right",
              }}
            >
              {u.is_income ? "+" : ""}{fmtDecimal(Math.abs(u.amount))}
            </div>

            {/* Projected balance (from server cash-flow projection) */}
            <div
              style={{
                fontSize: "12px",
                color:
                  u.projected_balance !== undefined
                    ? balanceColor(u.projected_balance, threshold)
                    : "var(--text-muted)",
                textAlign: "right",
              }}
            >
              {u.projected_balance !== undefined ? `BAL: ${fmt(u.projected_balance)}` : "—"}
            </div>
          </div>
        ))}
      </div>

      {/* Summary footer */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          padding: "10px 16px",
          borderTop: "2px solid var(--border-default)",
          background: "var(--bg-panel)",
        }}
      >
        <div style={{ fontSize: "12px", color: "var(--red)", letterSpacing: "0.08em" }}>
          TOTAL DUE  {fmtDecimal(totalExpenses)}
        </div>
        <div style={{ fontSize: "12px", color: "var(--green)", letterSpacing: "0.08em" }}>
          TOTAL EXPECTED IN  {fmtDecimal(totalIncome)}
        </div>
      </div>
    </div>
  );
}

// ── TRENDS TAB ────────────────────────────────────────────────────

function TrendsTab() {
  const [period, setPeriod] = useState(6);
  const trends = useSpendingTrends(period);

  const data = trends.data;
  const months = data?.months ?? [];
  const allCats = data?.all_categories ?? [];

  // Generate insights
  const insights = useMemo(() => {
    if (!months || months.length < 2) return [];
    const result: { icon: string; text: string; color: string }[] = [];
    const last = months[months.length - 1];
    const prev = months[months.length - 2];

    // Category averages
    const catAvg: Record<string, number> = {};
    const catValues: Record<string, number[]> = {};
    for (const cat of allCats) {
      const vals = months.map((m) => m.by_category[cat] || 0);
      catAvg[cat] = vals.reduce((a, b) => a + b, 0) / vals.length;
      catValues[cat] = vals;
    }

    // Biggest spike last month vs average
    let biggestSpikeCat = "";
    let biggestSpikePct = 0;
    for (const cat of allCats) {
      const lastVal = last.by_category[cat] || 0;
      const avg = catAvg[cat];
      if (avg > 0 && lastVal > avg) {
        const pct = ((lastVal - avg) / avg) * 100;
        if (pct > biggestSpikePct) {
          biggestSpikePct = pct;
          biggestSpikeCat = cat;
        }
      }
    }
    if (biggestSpikeCat && biggestSpikePct > 20) {
      result.push({
        icon: "▲",
        text: `${biggestSpikeCat} up ${Math.round(biggestSpikePct)}% in ${last.month_short} vs average`,
        color: "var(--red)",
      });
    }

    // Biggest drop
    let biggestDropCat = "";
    let biggestDropPct = 0;
    for (const cat of allCats) {
      const lastVal = last.by_category[cat] || 0;
      const avg = catAvg[cat];
      if (avg > 0 && lastVal < avg) {
        const pct = ((avg - lastVal) / avg) * 100;
        if (pct > biggestDropPct) {
          biggestDropPct = pct;
          biggestDropCat = cat;
        }
      }
    }
    if (biggestDropCat && biggestDropPct > 20) {
      result.push({
        icon: "▼",
        text: `${biggestDropCat} down ${Math.round(biggestDropPct)}% in ${last.month_short} — best in ${months.length} months`,
        color: "var(--green)",
      });
    }

    // Most consistent category (lowest coefficient of variation)
    let mostConsistent = "";
    let lowestCV = Infinity;
    for (const cat of allCats) {
      const vals = catValues[cat];
      const avg = catAvg[cat];
      if (avg < 50) continue; // skip tiny categories
      const variance = vals.reduce((s, v) => s + (v - avg) ** 2, 0) / vals.length;
      const cv = Math.sqrt(variance) / avg;
      if (cv < lowestCV) {
        lowestCV = cv;
        mostConsistent = cat;
      }
    }
    if (mostConsistent && lowestCV < 0.4) {
      const vals = catValues[mostConsistent];
      const min = Math.round(Math.min(...vals));
      const max = Math.round(Math.max(...vals));
      result.push({
        icon: "→",
        text: `${mostConsistent} consistent — ${fmt(min)} to ${fmt(max)} every month`,
        color: "var(--amber)",
      });
    }

    // Overall spending trend
    if (last.total_spending < prev.total_spending) {
      const drop = Math.round(((prev.total_spending - last.total_spending) / prev.total_spending) * 100);
      if (drop > 5) {
        result.push({
          icon: "▼",
          text: `Total spending down ${drop}% month-over-month`,
          color: "var(--green)",
        });
      }
    }

    return result.slice(0, 4);
  }, [months, allCats]);

  if (trends.isLoading) {
    return (
      <div style={{ padding: "60px 0", textAlign: "center", color: "var(--text-muted)", fontSize: "11px" }}>
        LOADING SPENDING TRENDS...
      </div>
    );
  }

  if (trends.isError) {
    return (
      <div style={{ padding: "60px 0", textAlign: "center", color: "var(--red)", fontSize: "11px" }}>
        ERROR LOADING TRENDS
      </div>
    );
  }

  if (months.length < 2) {
    return (
      <div style={{ padding: "60px 0", textAlign: "center", color: "var(--text-muted)", fontSize: "12px" }}>
        NEED AT LEAST 2 MONTHS OF DATA FOR TRENDS
      </div>
    );
  }

  return (
    <div>
      {/* Header + period selector */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "10px 16px",
          borderBottom: "1px solid var(--border-default)",
          background: "var(--bg-panel)",
        }}
      >
        <span style={{ fontSize: "12px", letterSpacing: "0.12em", color: "var(--text-muted)" }}>
          SPENDING TRENDS — {data?.period?.toUpperCase()}
        </span>
        <div style={{ display: "flex", gap: "4px" }}>
          {[3, 6, 12].map((p) => (
            <button
              key={p}
              onClick={() => setPeriod(p)}
              style={{
                background: period === p ? "var(--bg-active)" : "transparent",
                border: period === p ? "1px solid var(--border-active)" : "1px solid var(--border-default)",
                color: period === p ? "var(--text-primary)" : "var(--text-muted)",
                fontSize: "11px",
                padding: "3px 10px",
                cursor: "pointer",
                letterSpacing: "0.08em",
              }}
            >
              {p} MONTHS
            </button>
          ))}
        </div>
      </div>

      {/* Monthly overview header */}
      <div style={{ padding: "6px 16px", borderBottom: "1px solid var(--border-subtle)" }}>
        <span style={{ fontSize: "11px", letterSpacing: "0.12em", color: "var(--text-muted)" }}>
          MONTHLY OVERVIEW
        </span>
      </div>

      {/* Summary row */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: `100px repeat(${months.length}, 1fr)`,
          padding: "6px 16px",
          borderBottom: "1px solid var(--border-subtle)",
          fontSize: "11px",
          letterSpacing: "0.06em",
        }}
      >
        <span style={{ color: "var(--text-muted)" }}></span>
        {months.map((m) => (
          <span key={m.month} style={{ color: "var(--text-muted)", textAlign: "right" }}>
            {m.month_short}
          </span>
        ))}
      </div>
      {/* Income row */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: `100px repeat(${months.length}, 1fr)`,
          padding: "4px 16px",
          fontSize: "11px",
        }}
      >
        <span style={{ color: "var(--text-muted)", letterSpacing: "0.08em" }}>INCOME</span>
        {months.map((m) => (
          <span key={m.month} style={{ color: "var(--green)", textAlign: "right", fontFamily: "monospace" }}>
            {fmt(m.total_income)}
          </span>
        ))}
      </div>
      {/* Spending row */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: `100px repeat(${months.length}, 1fr)`,
          padding: "4px 16px",
          fontSize: "11px",
        }}
      >
        <span style={{ color: "var(--text-muted)", letterSpacing: "0.08em" }}>SPENT</span>
        {months.map((m) => (
          <span key={m.month} style={{ color: "var(--red)", textAlign: "right", fontFamily: "monospace" }}>
            {fmt(m.total_spending)}
          </span>
        ))}
      </div>
      {/* Net row */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: `100px repeat(${months.length}, 1fr)`,
          padding: "4px 16px",
          borderBottom: "1px solid var(--border-default)",
          fontSize: "11px",
        }}
      >
        <span style={{ color: "var(--text-muted)", letterSpacing: "0.08em" }}>NET</span>
        {months.map((m) => (
          <span
            key={m.month}
            style={{
              color: m.net >= 0 ? "var(--green)" : "var(--red)",
              textAlign: "right",
              fontFamily: "monospace",
            }}
          >
            {m.net >= 0 ? "+" : ""}{fmt(m.net)}
          </span>
        ))}
      </div>

      {/* Grouped bar chart */}
      <div style={{ padding: "16px", borderBottom: "1px solid var(--border-default)" }}>
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={months}>
            <XAxis dataKey="month_short" stroke="var(--text-muted)" tick={{ fontSize: 10 }} />
            <YAxis stroke="var(--text-muted)" tick={{ fontSize: 9 }} tickFormatter={(v: number) => `$${(v / 1000).toFixed(0)}K`} />
            <Tooltip
              contentStyle={{ backgroundColor: "var(--bg-dropdown)", border: "1px solid var(--border-default)", fontSize: "11px" }}
              formatter={(value: number) => [`$${value.toLocaleString()}`, ""]}
            />
            <Legend wrapperStyle={{ fontSize: "10px" }} />
            <Bar dataKey="total_income" fill="var(--green)" name="Income" />
            <Bar dataKey="total_spending" fill="var(--red)" name="Spending" />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Category breakdown table */}
      <div style={{ padding: "6px 16px", borderBottom: "1px solid var(--border-subtle)" }}>
        <span style={{ fontSize: "11px", letterSpacing: "0.12em", color: "var(--text-muted)" }}>
          CATEGORY BREAKDOWN
        </span>
      </div>

      {/* Category header */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: `120px repeat(${months.length}, 1fr) 80px`,
          padding: "5px 16px",
          borderBottom: "1px solid var(--border-subtle)",
          fontSize: "11px",
          letterSpacing: "0.06em",
          color: "var(--text-ghost)",
        }}
      >
        <span>CATEGORY</span>
        {months.map((m) => (
          <span key={m.month} style={{ textAlign: "right" }}>{m.month_short}</span>
        ))}
        <span style={{ textAlign: "right" }}>AVG</span>
      </div>

      {/* Category rows — priority order. The trends endpoint returns the
          app's own taxonomy (see lib/categories), not Plaid-style names. */}
      {(() => {
        const EXCLUDED_CATEGORIES = ["INCOME", "TRANSFER", "FEES"];
        const PRIORITY_CATEGORIES = CATEGORIES.filter(
          (c) => c !== "OTHER" && !EXCLUDED_CATEGORIES.includes(c)
        );

        const catTotal = (cat: string) =>
          months.reduce((s, m) => s + (m.by_category[cat] || 0), 0);

        // Priority cats that have data
        const priorityRows = PRIORITY_CATEGORIES.filter((cat) => catTotal(cat) > 0);

        // "Other" = everything not in priority or excluded, with spend > 0
        const otherCats = allCats.filter(
          (cat) =>
            !PRIORITY_CATEGORIES.includes(cat) &&
            !EXCLUDED_CATEGORIES.includes(cat) &&
            catTotal(cat) > 0
        );

        const renderRow = (label: string, getCatValues: (m: any) => number, muted = false) => {
          const values = months.map(getCatValues);
          const avg = values.reduce((a, b) => a + b, 0) / values.length;
          if (avg === 0 && values.every((v) => v === 0)) return null;
          return (
            <div
              key={label}
              style={{
                display: "grid",
                gridTemplateColumns: `120px repeat(${months.length}, 1fr) 80px`,
                padding: "5px 16px",
                borderBottom: "1px solid var(--border-subtle)",
                fontSize: "11px",
                alignItems: "center",
                opacity: muted ? 0.5 : 1,
              }}
            >
              <span style={{ color: "var(--text-primary)", letterSpacing: "0.06em", fontStyle: muted ? "italic" : "normal" }}>
                {label}
              </span>
              {values.map((v, i) => (
                <span
                  key={i}
                  style={{
                    textAlign: "right",
                    fontFamily: "monospace",
                    color: v === 0 ? "var(--text-ghost)" : "var(--text-muted)",
                  }}
                >
                  {v === 0 ? "—" : fmt(v)}
                </span>
              ))}
              <span
                style={{
                  textAlign: "right",
                  fontFamily: "monospace",
                  color: "var(--text-primary)",
                  fontWeight: 600,
                }}
              >
                {fmt(avg)}
              </span>
            </div>
          );
        };

        return (
          <>
            {priorityRows.map((cat) =>
              renderRow(cat, (m) => m.by_category[cat] || 0)
            )}
            {otherCats.length > 0 &&
              renderRow(
                "OTHER",
                (m) => otherCats.reduce((s, c) => s + (m.by_category[c] || 0), 0),
                true
              )}
          </>
        );
      })()}

      {/* Insights */}
      {insights.length > 0 && (
        <div style={{ padding: "12px 16px", borderTop: "1px solid var(--border-default)" }}>
          <div style={{ fontSize: "11px", letterSpacing: "0.12em", color: "var(--text-muted)", marginBottom: "8px" }}>
            INSIGHTS
          </div>
          {insights.map((ins, i) => (
            <div
              key={i}
              style={{
                padding: "6px 0",
                fontSize: "12px",
                color: ins.color,
                borderBottom: i < insights.length - 1 ? "1px solid var(--border-subtle)" : "none",
              }}
            >
              {ins.icon} {ins.text}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── MONTHLY P&L TAB ───────────────────────────────────────────────

function MonthlyPL() {
  const calendar = useCalendar();
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [expandedMonth, setExpandedMonth] = useState<{ year: number; month: number } | null>(null);

  const months = calendar.data?.months ?? [];
  const years = [...new Set(months.map((m) => m.year))].sort((a, b) => b - a);
  // Default to the latest year that actually has data
  const effectiveYear = selectedYear ?? years[0] ?? new Date().getFullYear();
  const yearMonths = months.filter((m) => m.year === effectiveYear);

  const yearIncome = yearMonths.reduce((s, m) => s + m.total_income, 0);
  const yearSpending = yearMonths.reduce((s, m) => s + m.total_spending, 0);
  const yearNet = yearIncome - yearSpending;
  const yearTxCount = yearMonths.reduce((s, m) => s + m.transaction_count, 0);

  if (calendar.isLoading) {
    return (
      <div style={{ padding: "60px 0", textAlign: "center", color: "var(--text-muted)", fontSize: "11px" }}>
        LOADING CALENDAR DATA...
      </div>
    );
  }

  if (calendar.isError) {
    return (
      <div style={{ padding: "60px 0", textAlign: "center", color: "var(--red)", fontSize: "11px" }}>
        ERROR LOADING CALENDAR DATA
      </div>
    );
  }

  if (months.length === 0) {
    return (
      <div style={{ padding: "60px 0", textAlign: "center", color: "var(--text-muted)", fontSize: "11px" }}>
        NO TRANSACTION DATA — CONNECT AN ACCOUNT TO VIEW MONTHLY P&L
      </div>
    );
  }

  return (
    <div>
      {/* Header with year nav */}
      <div
        style={{
          background: "var(--bg-panel)",
          borderBottom: "1px solid var(--border-default)",
          padding: "8px 16px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <span style={{ fontSize: "12px", letterSpacing: "0.15em", color: "var(--text-muted)" }}>
            FINANCIAL CALENDAR
          </span>
          <div style={{ display: "flex", gap: "4px" }}>
            {years.map((y) => (
              <button
                key={y}
                onClick={() => { setSelectedYear(y); setExpandedMonth(null); }}
                style={{
                  background: y === effectiveYear ? "var(--bg-active)" : "transparent",
                  border: y === effectiveYear ? "1px solid var(--border-active)" : "1px solid transparent",
                  color: y === effectiveYear ? "var(--text-primary)" : "var(--text-muted)",
                  fontSize: "12px",
                  padding: "3px 10px",
                  cursor: "pointer",
                  letterSpacing: "0.08em",
                }}
              >
                {y}
              </button>
            ))}
          </div>
        </div>
        <div style={{ fontSize: "12px", color: "var(--text-muted)", letterSpacing: "0.08em" }}>
          {yearTxCount} TRANSACTIONS
        </div>
      </div>

      {/* Year summary row */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr 1fr",
          borderBottom: "1px solid var(--border-default)",
        }}
      >
        <div style={{ padding: "10px 16px", borderRight: "1px solid var(--border-default)" }}>
          <div style={{ fontSize: "11px", color: "var(--text-muted)", letterSpacing: "0.12em", marginBottom: "3px" }}>
            {effectiveYear} INCOME
          </div>
          <div style={{ fontSize: "18px", color: "var(--green)" }}>{fmt(yearIncome)}</div>
        </div>
        <div style={{ padding: "10px 16px", borderRight: "1px solid var(--border-default)" }}>
          <div style={{ fontSize: "11px", color: "var(--text-muted)", letterSpacing: "0.12em", marginBottom: "3px" }}>
            {effectiveYear} SPENDING
          </div>
          <div style={{ fontSize: "18px", color: "var(--red)" }}>{fmt(yearSpending)}</div>
        </div>
        <div style={{ padding: "10px 16px" }}>
          <div style={{ fontSize: "11px", color: "var(--text-muted)", letterSpacing: "0.12em", marginBottom: "3px" }}>
            {effectiveYear} NET
          </div>
          <div style={{ fontSize: "18px", color: yearNet >= 0 ? "var(--green)" : "var(--red)" }}>
            {yearNet >= 0 ? "+" : ""}{fmt(yearNet)}
          </div>
        </div>
      </div>

      {/* Month cards grid */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(4, 1fr)",
          gap: "0",
        }}
      >
        {yearMonths.map((m) => (
          <MonthCard
            key={`${m.year}-${m.month}`}
            month={m}
            isExpanded={expandedMonth?.year === m.year && expandedMonth?.month === m.month}
            onToggle={() =>
              setExpandedMonth(
                expandedMonth?.year === m.year && expandedMonth?.month === m.month
                  ? null
                  : { year: m.year, month: m.month }
              )
            }
          />
        ))}
      </div>

      {/* Expanded detail panel */}
      {expandedMonth && (
        <MonthDetail year={expandedMonth.year} month={expandedMonth.month} />
      )}
    </div>
  );
}

function MonthCard({
  month: m,
  isExpanded,
  onToggle,
}: {
  month: CalendarMonth;
  isExpanded: boolean;
  onToggle: () => void;
}) {
  const netColor = m.net > 0 ? "var(--green)" : m.net < 0 ? "var(--red)" : "var(--amber)";

  return (
    <div
      onClick={onToggle}
      style={{
        borderRight: "1px solid var(--border-default)",
        borderBottom: "1px solid var(--border-default)",
        padding: "12px 14px",
        cursor: "pointer",
        background: isExpanded ? "var(--bg-active)" : "var(--bg-ai)",
        borderLeft: isExpanded ? `3px solid ${netColor}` : "3px solid transparent",
        transition: "background 0.15s",
      }}
      onMouseEnter={(e) => {
        if (!isExpanded) e.currentTarget.style.background = "var(--bg-ai-head)";
      }}
      onMouseLeave={(e) => {
        if (!isExpanded) e.currentTarget.style.background = "var(--bg-ai)";
      }}
    >
      {/* Month label */}
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "8px" }}>
        <span style={{ fontSize: "11px", letterSpacing: "0.1em", color: "var(--text-primary)", fontWeight: 600 }}>
          {MONTH_NAMES[m.month - 1]}
        </span>
        <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
          {m.transaction_count} tx
        </span>
      </div>

      {/* Net */}
      <div style={{ fontSize: "16px", color: netColor, marginBottom: "8px" }}>
        {m.net >= 0 ? "+" : ""}{fmt(m.net)}
      </div>

      {/* Income / Spending */}
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px" }}>
        <span style={{ color: "var(--green)" }}>IN {fmt(m.total_income)}</span>
        <span style={{ color: "var(--red)" }}>OUT {fmt(m.total_spending)}</span>
      </div>

      {/* Mini bar */}
      <div style={{ marginTop: "6px", height: "3px", background: "var(--bar-track)", display: "flex" }}>
        {m.total_income + m.total_spending > 0 && (
          <>
            <div
              style={{
                height: "100%",
                width: `${(m.total_income / (m.total_income + m.total_spending)) * 100}%`,
                background: "var(--green)",
              }}
            />
            <div
              style={{
                height: "100%",
                width: `${(m.total_spending / (m.total_income + m.total_spending)) * 100}%`,
                background: "var(--red)",
              }}
            />
          </>
        )}
      </div>
    </div>
  );
}

function MonthDetail({ year, month }: { year: number; month: number }) {
  const detail = useCalendarMonth(year, month);

  if (detail.isLoading) {
    return (
      <div style={{ padding: "30px 0", textAlign: "center", color: "var(--text-muted)", fontSize: "12px" }}>
        LOADING {MONTH_NAMES[month - 1]} {year} DETAIL...
      </div>
    );
  }

  if (detail.isError || !detail.data) {
    return (
      <div style={{ padding: "30px 0", textAlign: "center", color: "var(--red)", fontSize: "12px" }}>
        ERROR LOADING MONTH DETAIL
      </div>
    );
  }

  const d = detail.data;
  const expenseCategories = d.categories.filter((c) => !c.is_income);
  const incomeCategories = d.categories.filter((c) => c.is_income);
  const maxCatAmount = Math.max(...expenseCategories.map((c) => c.amount), 1);

  return (
    <div style={{ borderTop: "2px solid var(--border-active)" }}>
      {/* Detail header */}
      <div
        style={{
          background: "var(--bg-panel)",
          borderBottom: "1px solid var(--border-default)",
          padding: "6px 16px",
          fontSize: "11px",
          letterSpacing: "0.15em",
          color: "var(--text-muted)",
          display: "flex",
          justifyContent: "space-between",
        }}
      >
        <span>{d.label.toUpperCase()} // BREAKDOWN</span>
        <span>{d.transaction_count} TRANSACTIONS</span>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr" }}>
        {/* Col 1: Category breakdown */}
        <div style={{ borderRight: "1px solid var(--border-default)", padding: "10px 16px" }}>
          <div style={{ fontSize: "11px", color: "var(--text-muted)", letterSpacing: "0.12em", marginBottom: "8px" }}>
            SPENDING BY CATEGORY
          </div>
          {expenseCategories.length === 0 ? (
            <div style={{ fontSize: "12px", color: "var(--text-muted)", padding: "10px 0" }}>NO EXPENSES</div>
          ) : (
            expenseCategories
              .sort((a, b) => b.amount - a.amount)
              .map((c) => (
                <div key={c.category} style={{ marginBottom: "8px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", marginBottom: "2px" }}>
                    <span style={{ color: "var(--text-primary)" }}>{c.category}</span>
                    <span style={{ color: "var(--red)" }}>{fmtDecimal(c.amount)}</span>
                  </div>
                  <div style={{ height: "4px", background: "var(--bar-track)" }}>
                    <div
                      style={{
                        height: "100%",
                        width: `${(c.amount / maxCatAmount) * 100}%`,
                        background: "var(--red)",
                      }}
                    />
                  </div>
                  <div style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "1px" }}>
                    {c.transaction_count} transactions
                  </div>
                </div>
              ))
          )}

          {incomeCategories.length > 0 && (
            <>
              <div style={{ fontSize: "11px", color: "var(--text-muted)", letterSpacing: "0.12em", margin: "12px 0 8px" }}>
                INCOME BY CATEGORY
              </div>
              {incomeCategories
                .sort((a, b) => b.amount - a.amount)
                .map((c) => (
                  <div key={c.category} style={{ marginBottom: "6px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px" }}>
                      <span style={{ color: "var(--text-primary)" }}>{c.category}</span>
                      <span style={{ color: "var(--green)" }}>{fmtDecimal(c.amount)}</span>
                    </div>
                  </div>
                ))}
            </>
          )}
        </div>

        {/* Col 2: Top expenses */}
        <div style={{ borderRight: "1px solid var(--border-default)", padding: "10px 16px" }}>
          <div style={{ fontSize: "11px", color: "var(--text-muted)", letterSpacing: "0.12em", marginBottom: "8px" }}>
            TOP EXPENSES
          </div>
          {d.top_expenses.length === 0 ? (
            <div style={{ fontSize: "12px", color: "var(--text-muted)", padding: "10px 0" }}>NONE</div>
          ) : (
            d.top_expenses.map((t) => (
              <div
                key={t.id}
                style={{
                  padding: "5px 0",
                  borderBottom: "1px solid var(--border-subtle)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <div>
                  <div style={{ fontSize: "12px", color: "var(--text-primary)" }}>{t.name}</div>
                  <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                    {new Date(t.date).toLocaleDateString("en-US", { month: "short", day: "numeric" })} · {t.category}
                  </div>
                </div>
                <span style={{ fontSize: "12px", color: "var(--red)" }}>-{fmtDecimal(t.amount)}</span>
              </div>
            ))
          )}
        </div>

        {/* Col 3: Top income */}
        <div style={{ padding: "10px 16px" }}>
          <div style={{ fontSize: "11px", color: "var(--text-muted)", letterSpacing: "0.12em", marginBottom: "8px" }}>
            TOP INCOME
          </div>
          {d.top_income.length === 0 ? (
            <div style={{ fontSize: "12px", color: "var(--text-muted)", padding: "10px 0" }}>NONE</div>
          ) : (
            d.top_income.map((t) => (
              <div
                key={t.id}
                style={{
                  padding: "5px 0",
                  borderBottom: "1px solid var(--border-subtle)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <div>
                  <div style={{ fontSize: "12px", color: "var(--text-primary)" }}>{t.name}</div>
                  <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                    {new Date(t.date).toLocaleDateString("en-US", { month: "short", day: "numeric" })} · {t.category}
                  </div>
                </div>
                <span style={{ fontSize: "12px", color: "var(--green)" }}>+{fmtDecimal(t.amount)}</span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Internal transfers — money moved between own accounts, neither
          income nor spending */}
      {d.transfers && d.transfers.transaction_count > 0 && (
        <div style={{ borderTop: "1px solid var(--border-default)", padding: "10px 16px" }}>
          <div
            style={{
              fontSize: "11px",
              color: "var(--text-muted)",
              letterSpacing: "0.12em",
              marginBottom: "8px",
              display: "flex",
              justifyContent: "space-between",
            }}
          >
            <span>INTERNAL TRANSFERS — NOT COUNTED AS INCOME OR SPENDING</span>
            <span>
              {d.transfers.transaction_count} TRANSACTIONS · {fmtDecimal(d.transfers.total_moved)} MOVED
            </span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", columnGap: "24px" }}>
            {d.transfers.top.map((t) => (
              <div
                key={t.id}
                style={{
                  padding: "5px 0",
                  borderBottom: "1px solid var(--border-subtle)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <div>
                  <div style={{ fontSize: "12px", color: "var(--text-primary)" }}>{t.name}</div>
                  <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                    {new Date(t.date).toLocaleDateString("en-US", { month: "short", day: "numeric" })} ·{" "}
                    {t.direction === "out" ? "MONEY OUT" : "MONEY IN"}
                  </div>
                </div>
                <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                  {t.direction === "out" ? "→" : "←"} {fmtDecimal(t.amount)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
