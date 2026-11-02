import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import { useState } from "react";
import { useNetworthCurrent, useNetworthHistory, useWealthScore } from "../hooks/useNetworth";
import { useTransactions, useTransactionSummary, useRecurringSummary, useUpcomingPayments } from "../hooks/useTransactions";
import { useGoals } from "../hooks/useGoals";
import { useBudgetSummary } from "../hooks/useBudgets";
import { useWeeklyDigest, useMarkDigestRead, useDismissDigest } from "../hooks/useDigest";
import { useAIInsights } from "../hooks/useAI";
import ConnectAccount from "../components/ConnectAccount";
import { useNavigate } from "react-router-dom";
import type { WeeklyDigest } from "../services/api";
import { getMonthRange } from "../lib/format";
import { useResponsive } from "../hooks/useIsMobile";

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
  const { isMobile, m } = useResponsive();
  return (
    <div
      style={{
        background: "var(--bg-panel)",
        borderBottom: "1px solid var(--border-default)",
        padding: m("8px 12px", "5px 12px"),
        fontSize: "11px",
        letterSpacing: m("0.06em", "0.15em"),
        color: "var(--text-muted)",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        ...(isMobile ? { flexWrap: "wrap" as const, gap: "2px 12px" } : {}),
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
  const { isMobile, m } = useResponsive();
  const [advisorQ, setAdvisorQ] = useState("");

  const networth = useNetworthCurrent();
  const history = useNetworthHistory("30d");
  const transactions = useTransactions({ limit: 8 });
  const cashFlow = useTransactionSummary(start_date, end_date);
  const goals = useGoals();
  const budgetSummary = useBudgetSummary();
  const recurringSummary = useRecurringSummary();
  const upcomingPayments = useUpcomingPayments();
  const wealthScore = useWealthScore();
  const digest = useWeeklyDigest();
  const markRead = useMarkDigestRead();
  const dismissMutation = useDismissDigest();
  const [scoreExpanded, setScoreExpanded] = useState(false);
  const [digestModalOpen, setDigestModalOpen] = useState(false);
  const insightsQuery = useAIInsights();
  const aiInsights = insightsQuery.data?.insights ?? [];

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

  // ── Sections (shared by desktop columns and mobile stack) ──
  const chartSection = (
    <>
      <PanelHeader title="NET WORTH // 30D TREND" right={nw ? fmt(nw.net_worth) : ""} />
      <div style={{ padding: "8px 0" }}>
        {history.isLoading ? (
          <SectionLoading label="CHART DATA" />
        ) : history.isError ? (
          <SectionError label="CHART DATA" />
        ) : chartData.length > 0 ? (
          <ResponsiveContainer width="100%" height={m(200, 160)}>
            <LineChart data={chartData}>
              <XAxis
                dataKey="date"
                tick={{ fill: "var(--text-muted)", fontSize: m(11, 12) }}
                axisLine={false}
                tickLine={false}
                {...(isMobile ? { minTickGap: 24 } : {})}
              />
              <YAxis
                tick={{ fill: "var(--text-muted)", fontSize: 12 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`}
                width={50}
              />
              <Tooltip
                cursor={{ stroke: "var(--border-default)", strokeDasharray: "4 4" }}
                contentStyle={{
                  backgroundColor: "var(--bg-dropdown)",
                  border: "1px solid var(--border-default)",
                  fontSize: "11px",
                }}
                labelStyle={{ color: "var(--text-muted)" }}
                formatter={(value: number) => [
                  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(value),
                  "NET WORTH",
                ]}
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
    </>
  );

  const accountsSection = (
    <>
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
        <div style={{ padding: m("8px 12px", "4px 12px") }}>
          {nw.breakdown.assets.map((a) => (
            <AccountRow key={a.account_id} name={a.name} balance={a.balance} type="asset" total={nw.total_assets} />
          ))}
          {nw.breakdown.liabilities.map((l) => (
            <AccountRow key={l.account_id} name={l.name} balance={l.balance} type="liability" total={nw.total_liabilities} />
          ))}
        </div>
      ) : null}
    </>
  );

  const transactionsSection = (
    <>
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
                padding: m("9px 0", "6px 0"),
                display: "flex",
                justifyContent: "space-between",
                alignItems: m("flex-start", "center"),
                ...(isMobile ? { gap: "10px" } : {}),
              }}
            >
              <div style={isMobile ? { minWidth: 0, flex: 1 } : undefined}>
                <div
                  style={{
                    fontSize: "13px",
                    color: "var(--text-primary)",
                    ...(isMobile ? { overflowWrap: "anywhere" as const, lineHeight: 1.35 } : {}),
                  }}
                >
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
                  ...(isMobile ? { whiteSpace: "nowrap" as const, flexShrink: 0, lineHeight: 1.35 } : {}),
                }}
              >
                {t.amount > 0 ? "-" : "+"}
                {fmtDecimal(Math.abs(t.amount))}
              </span>
            </div>
          ))
        )}
      </div>
    </>
  );

  const goalsSection = (
    <>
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
                    ...(isMobile ? { gap: "10px", alignItems: "baseline" } : {}),
                  }}
                >
                  <span style={{ color: "var(--text-muted)", ...(isMobile ? { minWidth: 0, overflowWrap: "anywhere" as const } : {}) }}>{g.name}</span>
                  <span style={{ color: "var(--text-primary)", ...(isMobile ? { whiteSpace: "nowrap" as const, flexShrink: 0 } : {}) }}>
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
    </>
  );

  const budgetsSection = (
    <>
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
                    ...(isMobile ? { gap: "10px", alignItems: "baseline" } : {}),
                  }}
                >
                  <span style={{ color: "var(--text-muted)", ...(isMobile ? { minWidth: 0, overflowWrap: "anywhere" as const } : {}) }}>{b.category}</span>
                  <span style={{ display: "flex", gap: "8px", alignItems: "center", ...(isMobile ? { whiteSpace: "nowrap" as const, flexShrink: 0 } : {}) }}>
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
    </>
  );

  const aiColumnContent = (
    <>
      {/* Wealth Score widget */}
      {hasAccounts && (
        <>
          <div
            onClick={() => setScoreExpanded(!scoreExpanded)}
            style={{
              background: "var(--bg-ai-head)",
              borderBottom: "1px solid var(--border-subtle)",
              padding: m("8px 12px", "5px 12px"),
              fontSize: "11px",
              letterSpacing: m("0.06em", "0.15em"),
              color: "var(--amber)",
              ...(isMobile ? { flexWrap: "wrap" as const, gap: "2px 12px" } : {}),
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
              padding: m("8px 12px", "5px 12px"),
              fontSize: "11px",
              letterSpacing: m("0.06em", "0.15em"),
              color: "var(--amber)",
              ...(isMobile ? { flexWrap: "wrap" as const, gap: "2px 12px" } : {}),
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
                padding: m("8px 12px", "5px 12px"),
                fontSize: "11px",
                letterSpacing: m("0.06em", "0.15em"),
                color: "var(--amber)",
                ...(isMobile ? { flexWrap: "wrap" as const, gap: "2px 12px" } : {}),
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
                      padding: m("7px 0", "3px 0"),
                      fontSize: m("12px", "11px"),
                      borderBottom: i < thisWeek.length - 1 ? "1px solid var(--border-subtle)" : "none",
                      ...(isMobile ? { gap: "10px" } : {}),
                    }}
                  >
                    <span style={{ color: "var(--text-muted)", ...(isMobile ? { minWidth: 0, overflowWrap: "anywhere" as const } : {}) }}>
                      {label}  {u.name}
                    </span>
                    <span style={{ color: u.is_income ? "var(--green)" : "var(--red)", ...(isMobile ? { whiteSpace: "nowrap" as const, flexShrink: 0 } : {}) }}>
                      {u.is_income ? "+" : ""}{fmtDecimal(Math.abs(u.amount))}
                    </span>
                  </div>
                );
              })}
            </div>
          </>
        );
      })()}

      {/* Weekly Digest Card */}
      {hasAccounts && digest.data && !digest.data.dismissed_at && (
        <DigestCard
          digest={digest.data}
          onReadFull={() => {
            setDigestModalOpen(true);
            if (!digest.data!.is_read) markRead.mutate(digest.data!.id);
          }}
          onDismiss={() => dismissMutation.mutate(digest.data!.id)}
        />
      )}

      <div
        style={{
          background: "var(--bg-ai-head)",
          borderBottom: "1px solid var(--border-subtle)",
          padding: m("8px 12px", "5px 12px"),
          fontSize: "11px",
          letterSpacing: m("0.06em", "0.15em"),
          color: "var(--amber)",
          ...(isMobile ? { flexWrap: "wrap" as const, gap: "2px 12px" } : {}),
          display: "flex",
          justifyContent: "space-between",
        }}
      >
        <span>AI ADVISOR // INSIGHTS</span>
        <span style={{ color: "var(--amber-dark)" }}>
          {hasAccounts && aiInsights.length > 0 ? `${aiInsights.length} NEW` : "—"}
        </span>
      </div>
      <div style={{ padding: "0 12px" }}>
        {insightsQuery.isLoading ? (
          <div style={{ padding: "20px 0", color: "var(--text-muted)", fontSize: "12px", textAlign: "center" }}>
            GENERATING INSIGHTS...
          </div>
        ) : insightsQuery.isError ? (
          <div style={{ padding: "20px 0", color: "var(--red)", fontSize: "12px", textAlign: "center" }}>
            INSIGHTS UNAVAILABLE
          </div>
        ) : hasAccounts && aiInsights.length > 0 ? (
          <>
            {aiInsights.map((insight, i) => {
              const tagMap: Record<string, { symbol: string; color: string }> = {
                ALERT: { symbol: "[!]", color: "var(--amber)" },
                WARN: { symbol: "[!]", color: "var(--amber)" },
                GOOD: { symbol: "[+]", color: "var(--green)" },
                INFO: { symbol: "[?]", color: "var(--blue)" },
              };
              const t = tagMap[insight.tag] || tagMap.INFO;
              return (
                <InsightRow
                  key={insight.id || i}
                  tag={t.symbol}
                  tagColor={t.color}
                  text={insight.subtitle}
                />
              );
            })}
          </>
        ) : hasAccounts ? (
          <div style={{ padding: "20px 0", color: "var(--text-muted)", fontSize: "12px", textAlign: "center" }}>
            NO INSIGHTS AVAILABLE — CHECK BACK LATER
          </div>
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
          value={advisorQ}
          onChange={(e) => setAdvisorQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && advisorQ.trim()) {
              navigate(`/advisor?q=${encodeURIComponent(advisorQ.trim())}`);
              setAdvisorQ("");
            }
          }}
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
    </>
  );

  return (
    <div>
      {/* ── Metric Grid (4 columns) ─────────────────────────────── */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: m("1fr 1fr", "1fr 1fr 1fr 1fr"),
          borderBottom: "1px solid var(--border-default)",
        }}
      >
        <MetricCell
          label="NET WORTH"
          cell={0}
          value={networth.isLoading ? "..." : nw ? fmt(nw.net_worth) : "—"}
          change={networthChange}
          changeLabel="30D"
          color="var(--green)"
          isError={networth.isError}
        />
        <MetricCell
          label="TOTAL ASSETS"
          cell={1}
          value={networth.isLoading ? "..." : nw ? fmt(nw.total_assets) : "—"}
          color="var(--amber)"
          isError={networth.isError}
        />
        <MetricCell
          label="LIABILITIES"
          cell={2}
          value={networth.isLoading ? "..." : nw ? fmt(nw.total_liabilities) : "—"}
          color="var(--red)"
          isError={networth.isError}
        />
        <MetricCell
          label="CASH FLOW"
          cell={3}
          value={cashFlow.isLoading ? "..." : cf ? fmt(cf.total_income - cf.total_spending) : "—"}
          change={cf ? cf.total_income - cf.total_spending : null}
          changeLabel="MTD"
          color="var(--green)"
          noBorder
          isError={cashFlow.isError}
        />
      </div>

      {/* ── Body: 3 columns (desktop) / single stack (mobile) ──── */}
      {isMobile ? (
        <div>
          {/* Balances first, then activity, then everything else */}
          {accountsSection}
          {transactionsSection}
          {chartSection}
          <div style={{ background: "var(--bg-ai)", borderTop: "1px solid var(--border-default)" }}>
            {aiColumnContent}
          </div>
          {goalsSection}
          {budgetsSection}
        </div>
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr 1fr",
            flex: 1,
          }}
        >
          {/* Col 1: Chart + Accounts */}
          <div style={{ borderRight: "1px solid var(--border-default)" }}>
            {chartSection}
            {accountsSection}
          </div>

          {/* Col 2: Transactions + Goals */}
          <div style={{ borderRight: "1px solid var(--border-default)" }}>
            {transactionsSection}
            {goalsSection}
            {budgetsSection}
          </div>

          {/* Col 3: Wealth Score + AI Advisor */}
          <div style={{ background: "var(--bg-ai)" }}>
            {aiColumnContent}
          </div>
        </div>
      )}

      {/* Digest Modal */}
      {digestModalOpen && digest.data && (
        <DigestModal
          digest={digest.data}
          onClose={() => setDigestModalOpen(false)}
        />
      )}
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
  cell,
}: {
  label: string;
  value: string;
  change?: number | null;
  changeLabel?: string;
  color: string;
  noBorder?: boolean;
  isError?: boolean;
  /** Position in the grid (0-3); used for the 2x2 mobile borders. */
  cell?: number;
}) {
  const { isMobile, m } = useResponsive();
  const idx = cell ?? 0;
  return (
    <div
      style={
        isMobile
          ? {
              borderRight: idx % 2 === 0 ? "1px solid var(--border-default)" : "none",
              borderBottom: idx < 2 ? "1px solid var(--border-default)" : "none",
              padding: "10px 12px",
              minWidth: 0,
            }
          : {
              borderRight: noBorder ? "none" : "1px solid var(--border-default)",
              padding: "10px 14px",
            }
      }
    >
      <div
        style={{
          fontSize: m("10px", "11px"),
          color: "var(--text-muted)",
          letterSpacing: m("0.06em", "0.12em"),
          marginBottom: "4px",
        }}
      >
        {label}
      </div>
      {isError ? (
        <div style={{ fontSize: "12px", color: "var(--red)" }}>ERROR</div>
      ) : (
        <div
          style={{
            fontSize: m("19px", "22px"),
            letterSpacing: "0.02em",
            color,
            ...(isMobile ? { whiteSpace: "nowrap" as const, overflow: "hidden", textOverflow: "ellipsis" } : {}),
          }}
        >
          {value}
        </div>
      )}
      {!isError && change !== undefined && change !== null && (
        <div
          style={{
            fontSize: m("11px", "12px"),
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
  const { isMobile, m } = useResponsive();
  return (
    <div style={{ marginBottom: m("10px", "6px") }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          fontSize: m("13px", "12px"),
          marginBottom: m("4px", "2px"),
          ...(isMobile ? { gap: "10px", alignItems: "baseline" } : {}),
        }}
      >
        <span style={{ color: "var(--text-muted)", ...(isMobile ? { minWidth: 0, overflowWrap: "anywhere" as const } : {}) }}>{name}</span>
        <span
          style={{
            color: type === "asset" ? "var(--text-primary)" : "var(--red)",
            ...(isMobile ? { whiteSpace: "nowrap" as const, flexShrink: 0 } : {}),
          }}
        >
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

// ── Weekly Digest Components ──────────────────────────────────────

function DigestCard({
  digest,
  onReadFull,
  onDismiss,
}: {
  digest: WeeklyDigest;
  onReadFull: () => void;
  onDismiss: () => void;
}) {
  const { isMobile, m } = useResponsive();
  const s = digest.sections;
  const weekRange = digest.week_label.replace("Week of ", "").toUpperCase();
  const nwColor = s.net_worth.change >= 0 ? "var(--green)" : "var(--red)";
  const nwArrow = s.net_worth.change >= 0 ? "▲" : "▼";
  const spendColor = s.spending.vs_weekly_avg <= 0 ? "var(--green)" : "var(--red)";
  const spendArrow = s.spending.vs_weekly_avg <= 0 ? "▼" : "▲";
  const priorityColor =
    s.action_item.priority === "HIGH" ? "var(--red)" : s.action_item.priority === "MEDIUM" ? "var(--amber)" : "var(--green)";

  return (
    <div style={{ borderBottom: "1px solid var(--border-subtle)" }}>
      <div
        style={{
          background: "var(--bg-ai-head)",
          borderBottom: "1px solid var(--border-subtle)",
          padding: m("8px 12px", "5px 12px"),
          fontSize: "11px",
          letterSpacing: m("0.06em", "0.15em"),
          color: "var(--green)",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          ...(isMobile ? { gap: "8px" } : {}),
        }}
      >
        <span>WEEKLY DIGEST — {weekRange}</span>
        {!digest.is_read && (
          <span
            style={{
              background: "var(--green)",
              color: "var(--bg-page)",
              padding: "1px 6px",
              fontSize: "9px",
              letterSpacing: "0.1em",
            }}
          >
            NEW
          </span>
        )}
      </div>
      <div style={{ padding: "10px 12px" }}>
        {/* Headline */}
        <div
          style={{
            fontSize: "12px",
            color: "var(--text-primary)",
            lineHeight: "1.5",
            marginBottom: "10px",
            borderBottom: "1px solid var(--border-subtle)",
            paddingBottom: "8px",
          }}
        >
          {s.headline}
        </div>

        {/* Key Metrics */}
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "4px", fontSize: "11px", ...(isMobile ? { flexWrap: "wrap" as const, gap: "2px 10px" } : {}) }}>
          <span style={{ color: "var(--text-muted)", letterSpacing: "0.08em" }}>NET WORTH</span>
          <span>
            <span style={{ color: nwColor }}>{nwArrow} ${Math.abs(s.net_worth.change).toLocaleString()}</span>
            <span style={{ color: "var(--text-muted)", marginLeft: "6px" }}>{s.net_worth.change_pct >= 0 ? "+" : ""}{s.net_worth.change_pct}%</span>
            <span style={{ color: "var(--text-primary)", marginLeft: "8px" }}>${s.net_worth.current.toLocaleString()}</span>
          </span>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "4px", fontSize: "11px", ...(isMobile ? { flexWrap: "wrap" as const, gap: "2px 10px" } : {}) }}>
          <span style={{ color: "var(--text-muted)", letterSpacing: "0.08em" }}>SPENDING</span>
          <span>
            <span style={{ color: "var(--text-primary)" }}>${s.spending.total.toLocaleString()}</span>
            <span style={{ color: spendColor, marginLeft: "6px" }}>
              {spendArrow} ${Math.abs(s.spending.vs_weekly_avg).toLocaleString()} vs avg
            </span>
          </span>
        </div>
        {s.goals.highlight_goal && (
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "4px", fontSize: "11px", ...(isMobile ? { flexWrap: "wrap" as const, gap: "2px 10px" } : {}) }}>
            <span style={{ color: "var(--text-muted)", letterSpacing: "0.08em" }}>GOALS</span>
            <span style={{ color: "var(--text-primary)" }}>
              {s.goals.highlight_goal}
              {s.goals.progress_change !== 0 && (
                <span style={{ color: "var(--green)", marginLeft: "6px" }}>
                  +{s.goals.progress_change}% this week
                </span>
              )}
            </span>
          </div>
        )}

        {/* Action Item */}
        <div
          style={{
            marginTop: "10px",
            padding: "8px",
            background: "var(--bg-ai-head)",
            border: "1px solid var(--border-ai)",
            fontSize: "11px",
            lineHeight: "1.5",
          }}
        >
          <div style={{ color: priorityColor, letterSpacing: "0.1em", fontSize: "10px", marginBottom: "4px" }}>
            THIS WEEK&apos;S ACTION
          </div>
          <div style={{ color: "var(--text-primary)", marginBottom: "2px", fontWeight: "bold", fontSize: "11px" }}>
            {s.action_item.title}
          </div>
          <div style={{ color: "var(--text-muted)" }}>{s.action_item.detail}</div>
        </div>

        {/* Buttons */}
        <div style={{ display: "flex", gap: "8px", marginTop: "10px" }}>
          <button
            onClick={onReadFull}
            style={{
              flex: 1,
              background: "transparent",
              border: "1px solid var(--green)",
              color: "var(--green)",
              padding: m("10px 8px", "5px 8px"),
              fontSize: "10px",
              letterSpacing: "0.1em",
              cursor: "pointer",
              ...(isMobile ? { minHeight: "40px" } : {}),
            }}
          >
            READ FULL DIGEST
          </button>
          <button
            onClick={onDismiss}
            style={{
              background: "transparent",
              border: "1px solid var(--border-default)",
              color: "var(--text-muted)",
              padding: m("10px 8px", "5px 8px"),
              fontSize: "10px",
              letterSpacing: "0.1em",
              cursor: "pointer",
              ...(isMobile ? { minHeight: "40px" } : {}),
            }}
          >
            DISMISS
          </button>
        </div>
      </div>
    </div>
  );
}

function DigestModal({
  digest,
  onClose,
}: {
  digest: WeeklyDigest;
  onClose: () => void;
}) {
  const { isMobile, m } = useResponsive();
  const s = digest.sections;
  const nwColor = s.net_worth.change >= 0 ? "var(--green)" : "var(--red)";
  const priorityColor =
    s.action_item.priority === "HIGH" ? "var(--red)" : s.action_item.priority === "MEDIUM" ? "var(--amber)" : "var(--green)";

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        background: "rgba(0,0,0,0.7)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 1000,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "var(--bg-panel)",
          border: "1px solid var(--border-default)",
          width: m("100%", "600px"),
          maxHeight: m("90vh", "80vh"),
          overflowY: "auto",
          ...(isMobile ? { maxWidth: "100vw", margin: "0 8px" } : {}),
        }}
      >
        {/* Header */}
        <div
          style={{
            background: "var(--bg-ai-head)",
            padding: "12px 16px",
            borderBottom: "1px solid var(--border-default)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div>
            <div style={{ fontSize: "11px", letterSpacing: "0.15em", color: "var(--green)" }}>
              WEEKLY FINANCIAL DIGEST
            </div>
            <div style={{ fontSize: "13px", color: "var(--text-primary)", marginTop: "2px" }}>
              {digest.week_label}
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              background: "transparent",
              border: "1px solid var(--border-default)",
              color: "var(--text-muted)",
              padding: m("10px 14px", "4px 10px"),
              fontSize: "11px",
              cursor: "pointer",
              ...(isMobile ? { flexShrink: 0 } : {}),
            }}
          >
            CLOSE
          </button>
        </div>

        {/* Headline */}
        <div
          style={{
            padding: "14px 16px",
            borderBottom: "1px solid var(--border-default)",
            fontSize: "14px",
            color: "var(--text-primary)",
            lineHeight: "1.5",
          }}
        >
          {s.headline}
        </div>

        {/* Net Worth Section */}
        <DigestSection title="NET WORTH" color={nwColor}>
          <div style={{ display: "flex", gap: m("12px 20px", "20px"), marginBottom: "8px", ...(isMobile ? { flexWrap: "wrap" as const } : {}) }}>
            <div>
              <div style={{ fontSize: "10px", color: "var(--text-muted)", letterSpacing: "0.08em" }}>CHANGE</div>
              <div style={{ fontSize: "18px", color: nwColor }}>
                {s.net_worth.change >= 0 ? "+" : ""}${s.net_worth.change.toLocaleString()}
              </div>
            </div>
            <div>
              <div style={{ fontSize: "10px", color: "var(--text-muted)", letterSpacing: "0.08em" }}>PERCENT</div>
              <div style={{ fontSize: "18px", color: nwColor }}>
                {s.net_worth.change_pct >= 0 ? "+" : ""}{s.net_worth.change_pct}%
              </div>
            </div>
            <div>
              <div style={{ fontSize: "10px", color: "var(--text-muted)", letterSpacing: "0.08em" }}>CURRENT</div>
              <div style={{ fontSize: "18px", color: "var(--text-primary)" }}>
                ${s.net_worth.current.toLocaleString()}
              </div>
            </div>
          </div>
          <div style={{ fontSize: "12px", color: "var(--text-muted)", lineHeight: "1.5" }}>
            {s.net_worth.narrative}
          </div>
        </DigestSection>

        {/* Spending Section */}
        <DigestSection title="SPENDING" color="var(--amber)">
          <div style={{ display: "flex", gap: m("12px 20px", "20px"), marginBottom: "8px", ...(isMobile ? { flexWrap: "wrap" as const } : {}) }}>
            <div>
              <div style={{ fontSize: "10px", color: "var(--text-muted)", letterSpacing: "0.08em" }}>TOTAL</div>
              <div style={{ fontSize: "18px", color: "var(--text-primary)" }}>${s.spending.total.toLocaleString()}</div>
            </div>
            <div>
              <div style={{ fontSize: "10px", color: "var(--text-muted)", letterSpacing: "0.08em" }}>VS AVG</div>
              <div style={{ fontSize: "18px", color: s.spending.vs_weekly_avg <= 0 ? "var(--green)" : "var(--red)" }}>
                {s.spending.vs_weekly_avg <= 0 ? "" : "+"}${s.spending.vs_weekly_avg.toLocaleString()}
              </div>
            </div>
            <div>
              <div style={{ fontSize: "10px", color: "var(--text-muted)", letterSpacing: "0.08em" }}>ON BUDGET</div>
              <div style={{ fontSize: "18px", color: "var(--green)" }}>{s.spending.on_budget}</div>
            </div>
            <div>
              <div style={{ fontSize: "10px", color: "var(--text-muted)", letterSpacing: "0.08em" }}>OVER</div>
              <div style={{ fontSize: "18px", color: s.spending.over_budget > 0 ? "var(--red)" : "var(--green)" }}>
                {s.spending.over_budget}
              </div>
            </div>
          </div>
          {s.spending.over_budget_category && (
            <div style={{ fontSize: "11px", color: "var(--red)", marginBottom: "4px" }}>
              {s.spending.over_budget_category}: ${s.spending.over_budget_amount.toLocaleString()} over
            </div>
          )}
          <div style={{ fontSize: "12px", color: "var(--text-muted)", lineHeight: "1.5" }}>
            {s.spending.narrative}
          </div>
        </DigestSection>

        {/* Biggest Transaction */}
        <DigestSection title="BIGGEST TRANSACTION" color="var(--blue)">
          <div style={{ display: "flex", gap: m("12px 20px", "20px"), marginBottom: "8px", ...(isMobile ? { flexWrap: "wrap" as const } : {}) }}>
            <div>
              <div style={{ fontSize: "10px", color: "var(--text-muted)", letterSpacing: "0.08em" }}>NAME</div>
              <div style={{ fontSize: "14px", color: "var(--text-primary)" }}>{s.biggest_transaction.name}</div>
            </div>
            <div>
              <div style={{ fontSize: "10px", color: "var(--text-muted)", letterSpacing: "0.08em" }}>AMOUNT</div>
              <div style={{ fontSize: "14px", color: "var(--text-primary)" }}>
                ${s.biggest_transaction.amount.toLocaleString()}
              </div>
            </div>
            {s.biggest_transaction.date && (
              <div>
                <div style={{ fontSize: "10px", color: "var(--text-muted)", letterSpacing: "0.08em" }}>DATE</div>
                <div style={{ fontSize: "14px", color: "var(--text-primary)" }}>{s.biggest_transaction.date}</div>
              </div>
            )}
          </div>
          <div style={{ fontSize: "12px", color: "var(--text-muted)", lineHeight: "1.5" }}>
            {s.biggest_transaction.narrative}
          </div>
        </DigestSection>

        {/* Goals */}
        <DigestSection title="GOALS" color="var(--amber)">
          <div style={{ fontSize: "12px", color: "var(--text-primary)", lineHeight: "1.5", marginBottom: "4px" }}>
            {s.goals.summary}
          </div>
          {s.goals.highlight_goal && (
            <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
              Highlight: {s.goals.highlight_goal}
              {s.goals.progress_change !== 0 && (
                <span style={{ color: "var(--green)", marginLeft: "6px" }}>
                  +{s.goals.progress_change}%
                </span>
              )}
            </div>
          )}
        </DigestSection>

        {/* Action Item */}
        <div style={{ padding: "12px 16px", borderBottom: "1px solid var(--border-default)" }}>
          <div style={{ fontSize: "10px", letterSpacing: "0.15em", color: priorityColor, marginBottom: "6px" }}>
            THIS WEEK&apos;S ACTION — {s.action_item.priority}
          </div>
          <div style={{ fontSize: "14px", color: "var(--text-primary)", marginBottom: "4px" }}>
            {s.action_item.title}
          </div>
          <div style={{ fontSize: "12px", color: "var(--text-muted)", lineHeight: "1.5" }}>
            {s.action_item.detail}
          </div>
        </div>

        {/* Footer */}
        <div
          style={{
            padding: "10px 16px",
            fontSize: "10px",
            color: "var(--text-muted)",
            textAlign: "center",
            letterSpacing: "0.08em",
          }}
        >
          {digest.generated_at && (
            <>GENERATED {new Date(digest.generated_at).toLocaleString().toUpperCase()}</>
          )}
        </div>
      </div>
    </div>
  );
}

function DigestSection({
  title,
  color,
  children,
}: {
  title: string;
  color: string;
  children: React.ReactNode;
}) {
  return (
    <div style={{ padding: "12px 16px", borderBottom: "1px solid var(--border-default)" }}>
      <div
        style={{
          fontSize: "10px",
          letterSpacing: "0.15em",
          color,
          marginBottom: "8px",
          borderLeft: `2px solid ${color}`,
          paddingLeft: "8px",
        }}
      >
        {title}
      </div>
      {children}
    </div>
  );
}
