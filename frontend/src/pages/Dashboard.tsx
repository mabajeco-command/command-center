import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  ResponsiveContainer,
} from "recharts";
import { useState } from "react";
import { useNetworthCurrent, useNetworthHistory, useWealthScore } from "../hooks/useNetworth";
import { useTransactions, useTransactionSummary, useRecurringSummary, useUpcomingPayments } from "../hooks/useTransactions";
import { useGoals } from "../hooks/useGoals";
import { useBudgetSummary } from "../hooks/useBudgets";
import ConnectAccount from "../components/ConnectAccount";
import { useNavigate } from "react-router-dom";

// ── Helpers ────────────────────────────────────────────────────────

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

const fmtCompact = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
    notation: "compact",
  }).format(n);

function getMonthRange() {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  return {
    start_date: start.toISOString().split("T")[0],
    end_date: end.toISOString().split("T")[0],
  };
}

// ── Panel Header ───────────────────────────────────────────────────

function PanelHeader({
  title,
  right,
  rightColor,
}: {
  title: string;
  right?: string;
  rightColor?: string;
}) {
  return (
    <div
      style={{
        background: "var(--bg-panel)",
        borderBottom: "1px solid var(--border-default)",
        padding: "5px 12px",
        fontSize: "11px",
        letterSpacing: "0.15em",
        color: "var(--text-muted)",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
      }}
    >
      <span>{title}</span>
      {right && <span style={{ color: rightColor || "var(--green)" }}>{right}</span>}
    </div>
  );
}

function SectionLoading({ label }: { label: string }) {
  return (
    <div style={{ padding: "20px 0", color: "var(--text-muted)", fontSize: "12px", textAlign: "center" }}>
      FETCHING {label}...
    </div>
  );
}

function SectionError({ label }: { label: string }) {
  return (
    <div style={{ padding: "20px 0", color: "var(--red)", fontSize: "12px", textAlign: "center" }}>
      ERROR: FAILED TO LOAD {label}
    </div>
  );
}

// ── Main Dashboard ─────────────────────────────────────────────────

export default function Dashboard() {
  const { start_date, end_date } = getMonthRange();
  const navigate = useNavigate();

  const networth = useNetworthCurrent();
  const history = useNetworthHistory("30d");
  const transactions = useTransactions({ limit: 8 });
  const cashFlow = useTransactionSummary(start_date, end_date);
  const goals = useGoals();
  const budgetSummary = useBudgetSummary();
  const recurringSummary = useRecurringSummary();
  const upcomingPayments = useUpcomingPayments();
  const wealthScore = useWealthScore();
  const [scoreExpanded, setScoreExpanded] = useState(false);

  const nw = networth.data;
  const cf = cashFlow.data;
  const networthChange =
    history.data && history.data.length >= 2
      ? history.data[history.data.length - 1].net_worth - history.data[0].net_worth
      : null;

  const chartData = (history.data ?? []).map((s) => ({
    date: new Date(s.date).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    }),
    value: s.net_worth,
  }));

  const activeGoals = (goals.data ?? []).filter((g) => g.status === "active");

  const hasAccounts = nw && (nw.breakdown.assets.length > 0 || nw.breakdown.liabilities.length > 0);

  // Empty state: no accounts
  if (networth.isSuccess && !hasAccounts) {
    return (
      <div style={{ padding: "60px 16px", textAlign: "center" }}>
        <ConnectAccount variant="cta" />
      </div>
    );
  }

  return (
    <div>
      {/* ── Metric Grid (4 columns) ─────────────────────────────── */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr 1fr 1fr",
          borderBottom: "1px solid var(--border-default)",
        }}
      >
        <MetricCell
          label="NET WORTH"
          value={networth.isLoading ? "..." : nw ? fmt(nw.net_worth) : "—"}
          change={networthChange}
          changeLabel="30D"
          color="var(--green)"
          isError={networth.isError}
        />
        <MetricCell
          label="TOTAL ASSETS"
          value={networth.isLoading ? "..." : nw ? fmt(nw.total_assets) : "—"}
          color="var(--amber)"
          isError={networth.isError}
        />
        <MetricCell
          label="LIABILITIES"
          value={networth.isLoading ? "..." : nw ? fmt(nw.total_liabilities) : "—"}
          color="var(--red)"
          isError={networth.isError}
        />
        <MetricCell
          label="CASH FLOW"
          value={cashFlow.isLoading ? "..." : cf ? fmt(cf.total_income - cf.total_spending) : "—"}
          change={cf ? cf.total_income - cf.total_spending : null}
          changeLabel="MTD"
          color="var(--green)"
          noBorder
          isError={cashFlow.isError}
        />
      </div>

      {/* ── Body: 3 columns ──────────────────────────────────────── */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr 1fr",
          flex: 1,
        }}
      >
        {/* Col 1: Chart + Accounts */}
        <div style={{ borderRight: "1px solid var(--border-default)" }}>
          <PanelHeader title="NET WORTH // 30D TREND" right={nw ? fmt(nw.net_worth) : ""} />
          <div style={{ padding: "8px 0" }}>
            {history.isLoading ? (
              <SectionLoading label="CHART DATA" />
            ) : history.isError ? (
              <SectionError label="CHART DATA" />
            ) : chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height={160}>
                <LineChart data={chartData}>
                  <XAxis
                    dataKey="date"
                    tick={{ fill: "var(--text-muted)", fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: "var(--text-muted)", fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`}
                    width={50}
                  />
                  <Line
                    type="monotone"
                    dataKey="value"
                    stroke="var(--green)"
                    strokeWidth={1.5}
                    dot={false}
                    activeDot={{ r: 2.5, fill: "var(--green)" }}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div
                style={{
                  height: "160px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "var(--text-muted)",
                  fontSize: "12px",
                }}
              >
                NO HISTORY DATA
              </div>
            )}
          </div>

          {/* Accounts breakdown */}
          <PanelHeader
            title="ACCOUNTS"
            right={nw ? `${nw.breakdown.assets.length + nw.breakdown.liabilities.length} LINKED` : ""}
          />
          {networth.isLoading ? (
            <SectionLoading label="ACCOUNTS" />
          ) : networth.isError ? (
            <SectionError label="ACCOUNTS" />
          ) : nw ? (
            <div style={{ padding: "4px 12px" }}>
              {nw.breakdown.assets.map((a) => (
                <AccountRow key={a.account_id} name={a.name} balance={a.balance} type="asset" total={nw.total_assets} />
              ))}
              {nw.breakdown.liabilities.map((l) => (
                <AccountRow key={l.account_id} name={l.name} balance={l.balance} type="liability" total={nw.total_liabilities} />
              ))}
            </div>
          ) : null}
        </div>

        {/* Col 2: Transactions + Goals */}
        <div style={{ borderRight: "1px solid var(--border-default)" }}>
          <PanelHeader
            title="RECENT TRANSACTIONS"
            right={transactions.data ? `${transactions.data.total} TOTAL` : ""}
          />
          <div style={{ padding: "0 12px" }}>
            {transactions.isLoading ? (
              <SectionLoading label="TRANSACTIONS" />
            ) : transactions.isError ? (
              <SectionError label="TRANSACTIONS" />
            ) : (transactions.data?.items ?? []).length === 0 ? (
              <div style={{ padding: "20px 0", color: "var(--text-muted)", fontSize: "12px", textAlign: "center" }}>
                NO TRANSACTIONS YET — CONNECT AN ACCOUNT
              </div>
            ) : (
              (transactions.data?.items ?? []).map((t) => (
                <div
                  key={t.id}
                  style={{
                    borderBottom: "1px solid var(--border-subtle)",
                    padding: "6px 0",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <div>
                    <div style={{ fontSize: "13px", color: "var(--text-primary)" }}>
                      {t.merchant_name || t.name}
                    </div>
                    <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                      {new Date(t.date).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                      })}
                      {t.category && ` · ${t.category}`}
                      {t.pending && " · PENDING"}
                    </div>
                  </div>
                  <span
                    style={{
                      fontSize: "13px",
                      color: t.amount > 0 ? "var(--red)" : "var(--green)",
                    }}
                  >
                    {t.amount > 0 ? "-" : "+"}
                    {fmtDecimal(Math.abs(t.amount))}
                  </span>
                </div>
              ))
            )}
          </div>

          {/* Goals section */}
          <PanelHeader
            title="GOALS"
            right={`${activeGoals.length} ACTIVE`}
            rightColor="var(--amber)"
          />
          <div style={{ padding: "4px 12px" }}>
            {goals.isLoading ? (
              <SectionLoading label="GOALS" />
            ) : goals.isError ? (
              <SectionError label="GOALS" />
            ) : activeGoals.length === 0 ? (
              <div style={{ padding: "20px 0", color: "var(--text-muted)", fontSize: "12px", textAlign: "center" }}>
                NO ACTIVE GOALS —{" "}
                <span
                  onClick={() => navigate("/goals")}
                  style={{ color: "var(--green)", cursor: "pointer" }}
                >
                  ADD ONE IN GOALS
                </span>
              </div>
            ) : (
              activeGoals.map((g) => {
                const pct = Math.min(g.progress_pct, 100);
                const color =
                  g.goal_type === "debt_payoff"
                    ? "var(--red)"
                    : g.goal_type === "investment"
                    ? "var(--amber)"
                    : "var(--green)";
                return (
                  <div key={g.id} style={{ marginBottom: "8px" }}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: "12px",
                        marginBottom: "3px",
                      }}
                    >
                      <span style={{ color: "var(--text-muted)" }}>{g.name}</span>
                      <span style={{ color: "var(--text-primary)" }}>
                        {fmt(g.current_amount)} / {fmt(g.target_amount)}
                      </span>
                    </div>
                    <div
                      style={{
                        height: "5px",
                        background: "var(--bar-track)",
                        border: "1px solid var(--border-default)",
                      }}
                    >
                      <div
                        style={{
                          height: "100%",
                          width: `${pct}%`,
                          background: color,
                        }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Budgets section */}
          <PanelHeader
            title={`BUDGETS — ${budgetSummary.data?.month?.toUpperCase() || "THIS MONTH"}`}
            right={
              budgetSummary.data
                ? `ON TRACK ${budgetSummary.data.categories_on_track}  WARNING ${budgetSummary.data.categories_warning}  EXCEEDED ${budgetSummary.data.categories_exceeded}`
                : ""
            }
            rightColor="var(--text-muted)"
          />
          <div style={{ padding: "4px 12px" }}>
            {budgetSummary.isLoading ? (
              <SectionLoading label="BUDGETS" />
            ) : budgetSummary.isError ? (
              <SectionError label="BUDGETS" />
            ) : (budgetSummary.data?.budgets ?? []).length === 0 ? (
              <div style={{ padding: "20px 0", color: "var(--text-muted)", fontSize: "12px", textAlign: "center" }}>
                NO BUDGETS SET —{" "}
                <span
                  onClick={() => navigate("/goals")}
                  style={{ color: "var(--green)", cursor: "pointer" }}
                >
                  ADD ONE IN GOALS
                </span>
              </div>
            ) : (
              (budgetSummary.data?.budgets ?? []).map((b) => {
                const pct = Math.min(b.percent_used, 100);
                const barColor =
                  b.status === "EXCEEDED"
                    ? "var(--red)"
                    : b.status === "WARNING"
                    ? "var(--amber)"
                    : "var(--green)";
                const statusColor = barColor;
                return (
                  <div key={b.id} style={{ marginBottom: "8px" }}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: "12px",
                        marginBottom: "3px",
                      }}
                    >
                      <span style={{ color: "var(--text-muted)" }}>{b.category}</span>
                      <span style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                        <span style={{ color: "var(--text-primary)" }}>
                          {fmt(b.spent_this_month)} / {fmt(b.monthly_limit)}
                        </span>
                        <span style={{ color: statusColor, fontSize: "11px" }}>{b.status.replace("_", " ")}</span>
                      </span>
                    </div>
                    <div
                      style={{
                        height: "5px",
                        background: "var(--bar-track)",
                        border: "1px solid var(--border-default)",
                      }}
                    >
                      <div
                        style={{
                          height: "100%",
                          width: `${pct}%`,
                          background: barColor,
                        }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Col 3: Wealth Score + AI Advisor */}
        <div style={{ background: "var(--bg-ai)" }}>
          {/* Wealth Score widget */}
          {hasAccounts && (
            <>
              <div
                onClick={() => setScoreExpanded(!scoreExpanded)}
                style={{
                  background: "var(--bg-ai-head)",
                  borderBottom: "1px solid var(--border-subtle)",
                  padding: "5px 12px",
                  fontSize: "11px",
                  letterSpacing: "0.15em",
                  color: "var(--amber)",
                  display: "flex",
                  justifyContent: "space-between",
                  cursor: "pointer",
                }}
              >
                <span>WEALTH SCORE</span>
                <span style={{ color: "var(--text-muted)", fontSize: "10px" }}>
                  {scoreExpanded ? "▲ COLLAPSE" : "▼ EXPAND"}
                </span>
              </div>
              <div style={{ padding: "8px 12px", borderBottom: "1px solid var(--border-subtle)" }}>
                {wealthScore.isLoading ? (
                  <div style={{ padding: "8px 0", color: "var(--text-muted)", fontSize: "11px", textAlign: "center" }}>
                    CALCULATING...
                  </div>
                ) : wealthScore.isError ? (
                  <div style={{ padding: "8px 0", color: "var(--red)", fontSize: "11px", textAlign: "center" }}>
                    ERROR LOADING SCORE
                  </div>
                ) : wealthScore.data ? (
                  <>
                    <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "8px" }}>
                      <div style={{ fontSize: "32px", color: "var(--text-primary)", lineHeight: 1 }}>
                        {wealthScore.data.score}
                      </div>
                      <div style={{ fontSize: "18px", color: "var(--amber)", fontWeight: "bold" }}>
                        {wealthScore.data.grade}
                      </div>
                    </div>
                    {wealthScore.data.components.map((c) => {
                      const barColor = c.score >= 75 ? "var(--green)" : c.score >= 50 ? "var(--amber)" : "var(--red)";
                      return (
                        <div key={c.name} style={{ marginBottom: "5px" }}>
                          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "10px", marginBottom: "2px" }}>
                            <span style={{ color: "var(--text-muted)", letterSpacing: "0.08em" }}>
                              {c.name.toUpperCase()}
                            </span>
                            <span style={{ color: barColor }}>{c.score}%</span>
                          </div>
                          <div style={{ height: "4px", background: "var(--bar-track)", border: "1px solid var(--border-default)" }}>
                            <div style={{ height: "100%", width: `${c.score}%`, background: barColor, transition: "width 0.5s ease" }} />
                          </div>
                        </div>
                      );
                    })}
                    {scoreExpanded && (
                      <div style={{ marginTop: "8px", borderTop: "1px solid var(--border-subtle)", paddingTop: "8px" }}>
                        {wealthScore.data.components.map((c) => (
                          <div key={c.name} style={{ fontSize: "11px", color: "var(--text-muted)", marginBottom: "4px", lineHeight: "1.4" }}>
                            <span style={{ color: c.score >= 75 ? "var(--green)" : c.score >= 50 ? "var(--amber)" : "var(--red)" }}>
                              {c.name}:
                            </span>{" "}
                            {c.detail} ({c.weighted}/{c.max}pts)
                          </div>
                        ))}
                        {wealthScore.data.ai_summary && (
                          <div style={{ marginTop: "8px", padding: "6px 8px", background: "var(--bg-ai-head)", fontSize: "11px", color: "var(--text-primary)", lineHeight: "1.5", border: "1px solid var(--border-ai)" }}>
                            <span style={{ color: "var(--amber)", fontSize: "10px", letterSpacing: "0.1em" }}>AI INSIGHT</span>
                            <div style={{ marginTop: "4px" }}>{wealthScore.data.ai_summary}</div>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                ) : null}
              </div>
            </>
          )}

          {/* Recurring widget */}
          {hasAccounts && recurringSummary.data && (recurringSummary.data.subscription_count + recurringSummary.data.bill_count) > 0 && (
            <>
              <div
                style={{
                  background: "var(--bg-ai-head)",
                  borderBottom: "1px solid var(--border-subtle)",
                  padding: "5px 12px",
                  fontSize: "11px",
                  letterSpacing: "0.15em",
                  color: "var(--amber)",
                  display: "flex",
                  justifyContent: "space-between",
                }}
              >
                <span>RECURRING</span>
                <span style={{ color: "var(--amber-dark)" }}>
                  {recurringSummary.data.subscription_count + recurringSummary.data.bill_count} items · {fmtCompact(recurringSummary.data.total_monthly_recurring_expenses)}/mo
                </span>
              </div>
              <div
                onClick={() => navigate("/transactions")}
                style={{
                  padding: "6px 12px 8px",
                  borderBottom: "1px solid var(--border-subtle)",
                  cursor: "pointer",
                  fontSize: "11px",
                  color: "var(--text-muted)",
                  lineHeight: "1.6",
                }}
              >
                {recurringSummary.data.top_names.slice(0, 4).join(" · ")}
                {recurringSummary.data.top_names.length > 4 && ` · +${recurringSummary.data.top_names.length - 4} more`}
              </div>
            </>
          )}

          {/* Upcoming this week widget */}
          {hasAccounts && (() => {
            const thisWeek = (upcomingPayments.data?.upcoming ?? []).filter((u) => u.days_until <= 7);
            if (thisWeek.length === 0) return null;
            return (
              <>
                <div
                  onClick={() => navigate("/calendar")}
                  style={{
                    background: "var(--bg-ai-head)",
                    borderBottom: "1px solid var(--border-subtle)",
                    padding: "5px 12px",
                    fontSize: "11px",
                    letterSpacing: "0.15em",
                    color: "var(--amber)",
                    display: "flex",
                    justifyContent: "space-between",
                    cursor: "pointer",
                  }}
                >
                  <span>UPCOMING THIS WEEK</span>
                  <span style={{ color: "var(--amber-dark)" }}>{thisWeek.length} ITEMS</span>
                </div>
                <div
                  onClick={() => navigate("/calendar")}
                  style={{
                    padding: "4px 12px 6px",
                    borderBottom: "1px solid var(--border-subtle)",
                    cursor: "pointer",
                  }}
                >
                  {thisWeek.map((u, i) => {
                    const d = new Date(u.expected_date + "T00:00:00");
                    const label = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
                    return (
                      <div
                        key={`${u.name}-${i}`}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          padding: "3px 0",
                          fontSize: "11px",
                          borderBottom: i < thisWeek.length - 1 ? "1px solid var(--border-subtle)" : "none",
                        }}
                      >
                        <span style={{ color: "var(--text-muted)" }}>
                          {label}  {u.name}
                        </span>
                        <span style={{ color: u.is_income ? "#059669" : "#cc3333" }}>
                          {u.is_income ? "+" : ""}{fmtDecimal(Math.abs(u.amount))}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </>
            );
          })()}

          <div
            style={{
              background: "var(--bg-ai-head)",
              borderBottom: "1px solid var(--border-subtle)",
              padding: "5px 12px",
              fontSize: "11px",
              letterSpacing: "0.15em",
              color: "var(--amber)",
              display: "flex",
              justifyContent: "space-between",
            }}
          >
            <span>AI ADVISOR // INSIGHTS</span>
            <span style={{ color: "var(--amber-dark)" }}>{hasAccounts ? "3 NEW" : "—"}</span>
          </div>
          <div style={{ padding: "0 12px" }}>
            {hasAccounts ? (
              <>
                <InsightRow
                  tag="[!]"
                  tagColor="var(--amber)"
                  text="Monthly spending up 12% vs prior period. Subscription costs driving increase."
                />
                <InsightRow
                  tag="[+]"
                  tagColor="var(--green)"
                  text="Emergency fund on track — projected to hit target by Q3."
                />
                <InsightRow
                  tag="[?]"
                  tagColor="var(--blue)"
                  text="Consider consolidating checking accounts to reduce fee exposure."
                />
                <InsightRow
                  tag="[↑]"
                  tagColor="var(--green)"
                  text="Net worth grew 3.2% this month. Strongest growth in savings category."
                />
                <InsightRow
                  tag="[!]"
                  tagColor="var(--amber)"
                  text="Credit card balance approaching 30% utilization threshold."
                />
              </>
            ) : (
              <div style={{ padding: "20px 0", color: "var(--text-muted)", fontSize: "12px", textAlign: "center" }}>
                CONNECT AN ACCOUNT TO GET PERSONALIZED INSIGHTS
              </div>
            )}
          </div>
          <div style={{ padding: "8px 12px", borderTop: "1px solid var(--border-subtle)" }}>
            <input
              type="text"
              placeholder="ASK ADVISOR..."
              style={{
                width: "100%",
                background: "var(--bg-ai-head)",
                border: "1px solid var(--border-ai)",
                color: "var(--text-primary)",
                fontSize: "12px",
                padding: "6px 8px",
                letterSpacing: "0.05em",
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Sub-components ─────────────────────────────────────────────────

function MetricCell({
  label,
  value,
  change,
  changeLabel,
  color,
  noBorder,
  isError,
}: {
  label: string;
  value: string;
  change?: number | null;
  changeLabel?: string;
  color: string;
  noBorder?: boolean;
  isError?: boolean;
}) {
  return (
    <div
      style={{
        borderRight: noBorder ? "none" : "1px solid var(--border-default)",
        padding: "10px 14px",
      }}
    >
      <div
        style={{
          fontSize: "11px",
          color: "var(--text-muted)",
          letterSpacing: "0.12em",
          marginBottom: "4px",
        }}
      >
        {label}
      </div>
      {isError ? (
        <div style={{ fontSize: "12px", color: "var(--red)" }}>ERROR</div>
      ) : (
        <div style={{ fontSize: "22px", letterSpacing: "0.02em", color }}>
          {value}
        </div>
      )}
      {!isError && change !== undefined && change !== null && (
        <div
          style={{
            fontSize: "12px",
            color: change >= 0 ? "var(--green-dark)" : "var(--red-dark)",
            marginTop: "2px",
          }}
        >
          {change >= 0 ? "▲" : "▼"} {fmt(Math.abs(change))} {changeLabel}
        </div>
      )}
      {!isError && change === null && changeLabel && (
        <div style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "2px" }}>
          — {changeLabel}
        </div>
      )}
    </div>
  );
}

function AccountRow({
  name,
  balance,
  type,
  total,
}: {
  name: string;
  balance: number;
  type: "asset" | "liability";
  total: number;
}) {
  const pct = total > 0 ? Math.min((Math.abs(balance) / total) * 100, 100) : 0;
  const color = type === "asset" ? "var(--green)" : "var(--red)";
  return (
    <div style={{ marginBottom: "6px" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          fontSize: "12px",
          marginBottom: "2px",
        }}
      >
        <span style={{ color: "var(--text-muted)" }}>{name}</span>
        <span style={{ color: type === "asset" ? "var(--text-primary)" : "var(--red)" }}>
          {fmt(Math.abs(balance))}
        </span>
      </div>
      <div
        style={{
          height: "5px",
          background: "var(--bar-track)",
          border: "1px solid var(--border-default)",
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${pct}%`,
            background: color,
          }}
        />
      </div>
    </div>
  );
}

function InsightRow({
  tag,
  tagColor,
  text,
}: {
  tag: string;
  tagColor: string;
  text: string;
}) {
  return (
    <div
      style={{
        padding: "7px 0",
        borderBottom: "1px solid var(--border-subtle)",
        fontSize: "12px",
        color: "var(--text-primary)",
        lineHeight: "1.5",
      }}
    >
      <span style={{ color: tagColor }}>{tag}</span>{" "}
      {text}
    </div>
  );
}
