import { useState } from "react";
import { useCalendar, useCalendarMonth } from "../hooks/useTransactions";
import type { CalendarMonth } from "../services/api";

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

export default function Calendar() {
  const calendar = useCalendar();
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
  const [expandedMonth, setExpandedMonth] = useState<{ year: number; month: number } | null>(null);

  const months = calendar.data?.months ?? [];
  const years = [...new Set(months.map((m) => m.year))].sort((a, b) => b - a);
  const yearMonths = months.filter((m) => m.year === selectedYear);

  // Summary row for selected year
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
  const borderColor = m.net > 0 ? "var(--green-deep)" : m.net < 0 ? "var(--cat-fees-border)" : "var(--amber-deep)";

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
            d.top_expenses.map((t, i) => (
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
