import { useState } from "react";
import { useCalendar, useCalendarMonth, useUpcomingPayments } from "../hooks/useTransactions";
import type { CalendarMonth, UpcomingPayment } from "../services/api";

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

type Tab = "monthly" | "upcoming";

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
        {(["monthly", "upcoming"] as Tab[]).map((t) => (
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
            {t === "monthly" ? "MONTHLY P&L" : "UPCOMING PAYMENTS"}
          </button>
        ))}
      </div>

      {tab === "monthly" ? <MonthlyPL /> : <UpcomingPaymentsTab />}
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

function balanceColor(balance: number): string {
  if (balance >= 2000) return "var(--green)";
  if (balance >= 1000) return "var(--amber)";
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

  // Build running balance for each row
  let runningBalance = data.starting_balance;
  const rows = data.upcoming.map((u) => {
    runningBalance = Math.round((runningBalance + u.amount) * 100) / 100;
    return { ...u, projected_balance: runningBalance };
  });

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
        <span style={{ fontSize: "12px", color: balanceColor(data.starting_balance) }}>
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
                color: u.is_income ? "#059669" : "#cc3333",
                textAlign: "right",
              }}
            >
              {u.is_income ? "+" : ""}{fmtDecimal(Math.abs(u.amount))}
            </div>

            {/* Running balance */}
            <div
              style={{
                fontSize: "12px",
                color: balanceColor(u.projected_balance),
                textAlign: "right",
              }}
            >
              BAL: {fmt(u.projected_balance)}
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

// ── MONTHLY P&L TAB ───────────────────────────────────────────────

function MonthlyPL() {
  const calendar = useCalendar();
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
  const [expandedMonth, setExpandedMonth] = useState<{ year: number; month: number } | null>(null);

  const months = calendar.data?.months ?? [];
  const years = [...new Set(months.map((m) => m.year))].sort((a, b) => b - a);
  const yearMonths = months.filter((m) => m.year === selectedYear);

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
                  background: y === selectedYear ? "var(--bg-active)" : "transparent",
                  border: y === selectedYear ? "1px solid var(--border-active)" : "1px solid transparent",
                  color: y === selectedYear ? "var(--text-primary)" : "var(--text-muted)",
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
            {selectedYear} INCOME
          </div>
          <div style={{ fontSize: "18px", color: "var(--green)" }}>{fmt(yearIncome)}</div>
        </div>
        <div style={{ padding: "10px 16px", borderRight: "1px solid var(--border-default)" }}>
          <div style={{ fontSize: "11px", color: "var(--text-muted)", letterSpacing: "0.12em", marginBottom: "3px" }}>
            {selectedYear} SPENDING
          </div>
          <div style={{ fontSize: "18px", color: "var(--red)" }}>{fmt(yearSpending)}</div>
        </div>
        <div style={{ padding: "10px 16px" }}>
          <div style={{ fontSize: "11px", color: "var(--text-muted)", letterSpacing: "0.12em", marginBottom: "3px" }}>
            {selectedYear} NET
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
    </div>
  );
}
