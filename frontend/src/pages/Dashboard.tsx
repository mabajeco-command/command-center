import { useQuery } from "@tanstack/react-query";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  ResponsiveContainer,
} from "recharts";
import api from "../services/api";
import ConnectAccount from "../components/ConnectAccount";

// ── Types ──────────────────────────────────────────────────────────

interface NetWorthCurrent {
  total_assets: number;
  total_liabilities: number;
  net_worth: number;
  breakdown: {
    assets: { account_id: number; name: string; type: string; balance: number }[];
    liabilities: { account_id: number; name: string; type: string; balance: number }[];
  };
}

interface NetWorthSnapshot {
  id: number;
  date: string;
  total_assets: number;
  total_liabilities: number;
  net_worth: number;
}

interface Transaction {
  id: number;
  account_id: number;
  amount: number;
  date: string;
  name: string;
  merchant_name: string | null;
  category: string | null;
  pending: boolean;
}

interface TransactionPage {
  items: Transaction[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

interface TransactionSummary {
  start_date: string;
  end_date: string;
  total_income: number;
  total_spending: number;
  net: number;
  transaction_count: number;
}

interface Goal {
  id: number;
  name: string;
  description: string | null;
  goal_type: string;
  target_amount: number;
  current_amount: number;
  target_date: string | null;
  status: string;
  progress_pct: number;
}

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
        background: "#030303",
        borderBottom: "1px solid #0f1f0f",
        padding: "5px 12px",
        fontSize: "9px",
        letterSpacing: "0.15em",
        color: "#4a6a4a",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
      }}
    >
      <span>{title}</span>
      {right && <span style={{ color: rightColor || "#059669" }}>{right}</span>}
    </div>
  );
}

// ── Main Dashboard ─────────────────────────────────────────────────

export default function Dashboard() {
  const { start_date, end_date } = getMonthRange();

  const networth = useQuery<NetWorthCurrent>({
    queryKey: ["networth", "current"],
    queryFn: () => api.get("/networth/current").then((r) => r.data),
  });

  const history = useQuery<NetWorthSnapshot[]>({
    queryKey: ["networth", "history", "30d"],
    queryFn: () =>
      api.get("/networth/history", { params: { period: "30d" } }).then((r) => r.data),
  });

  const transactions = useQuery<TransactionPage>({
    queryKey: ["transactions", "recent"],
    queryFn: () =>
      api.get("/transactions", { params: { limit: 8 } }).then((r) => r.data),
  });

  const cashFlow = useQuery<TransactionSummary>({
    queryKey: ["transactions", "summary", start_date],
    queryFn: () =>
      api
        .get("/transactions/summary", { params: { start_date, end_date } })
        .then((r) => r.data),
  });

  const goals = useQuery<Goal[]>({
    queryKey: ["goals"],
    queryFn: () => api.get("/goals").then((r) => r.data),
  });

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

  // If no accounts connected
  if (networth.isError) {
    return (
      <div style={{ padding: "40px 16px", textAlign: "center" }}>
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
          borderBottom: "1px solid #0f1f0f",
        }}
      >
        <MetricCell
          label="NET WORTH"
          value={nw ? fmt(nw.net_worth) : "—"}
          change={networthChange}
          changeLabel="30D"
          color="#059669"
        />
        <MetricCell
          label="TOTAL ASSETS"
          value={nw ? fmt(nw.total_assets) : "—"}
          color="#d4a010"
        />
        <MetricCell
          label="LIABILITIES"
          value={nw ? fmt(nw.total_liabilities) : "—"}
          color="#cc3333"
        />
        <MetricCell
          label="CASH FLOW"
          value={cf ? fmt(cf.total_income - cf.total_spending) : "—"}
          change={cf ? cf.total_income - cf.total_spending : null}
          changeLabel="MTD"
          color="#059669"
          noBorder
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
        <div style={{ borderRight: "1px solid #0f1f0f" }}>
          <PanelHeader title="NET WORTH // 30D TREND" right={nw ? fmt(nw.net_worth) : ""} />
          <div style={{ padding: "8px 0" }}>
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height={160}>
                <LineChart data={chartData}>
                  <XAxis
                    dataKey="date"
                    tick={{ fill: "#4a6a4a", fontSize: 8 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: "#4a6a4a", fontSize: 8 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`}
                    width={50}
                  />
                  <Line
                    type="monotone"
                    dataKey="value"
                    stroke="#059669"
                    strokeWidth={1.5}
                    dot={false}
                    activeDot={{ r: 2.5, fill: "#059669" }}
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
                  color: "#4a6a4a",
                  fontSize: "10px",
                }}
              >
                NO HISTORY DATA
              </div>
            )}
          </div>

          {/* Accounts breakdown */}
          <PanelHeader
            title="ACCOUNTS"
            right={nw ? `${(nw.breakdown.assets.length + nw.breakdown.liabilities.length)} LINKED` : ""}
          />
          {nw && (
            <div style={{ padding: "4px 12px" }}>
              {nw.breakdown.assets.map((a) => (
                <AccountRow key={a.account_id} name={a.name} balance={a.balance} type="asset" total={nw.total_assets} />
              ))}
              {nw.breakdown.liabilities.map((l) => (
                <AccountRow key={l.account_id} name={l.name} balance={l.balance} type="liability" total={nw.total_liabilities} />
              ))}
            </div>
          )}
        </div>

        {/* Col 2: Transactions + Goals */}
        <div style={{ borderRight: "1px solid #0f1f0f" }}>
          <PanelHeader
            title="RECENT TRANSACTIONS"
            right={transactions.data ? `${transactions.data.total} TOTAL` : ""}
          />
          <div style={{ padding: "0 12px" }}>
            {(transactions.data?.items ?? []).map((t) => (
              <div
                key={t.id}
                style={{
                  borderBottom: "1px solid #080f08",
                  padding: "6px 0",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <div>
                  <div style={{ fontSize: "11px", color: "#e8f0e8" }}>
                    {t.merchant_name || t.name}
                  </div>
                  <div style={{ fontSize: "9px", color: "#4a6a4a" }}>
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
                    fontSize: "11px",
                    color: t.amount > 0 ? "#cc3333" : "#059669",
                  }}
                >
                  {t.amount > 0 ? "-" : "+"}
                  {fmtDecimal(Math.abs(t.amount))}
                </span>
              </div>
            ))}
            {(!transactions.data?.items || transactions.data.items.length === 0) && (
              <div style={{ padding: "20px 0", color: "#4a6a4a", fontSize: "10px", textAlign: "center" }}>
                NO TRANSACTIONS
              </div>
            )}
          </div>

          {/* Goals section */}
          <PanelHeader
            title="GOALS"
            right={`${activeGoals.length} ACTIVE`}
            rightColor="#d4a010"
          />
          <div style={{ padding: "4px 12px" }}>
            {activeGoals.map((g) => {
              const pct = Math.min(g.progress_pct, 100);
              const color =
                g.goal_type === "debt_payoff"
                  ? "#cc3333"
                  : g.goal_type === "investment"
                  ? "#d4a010"
                  : "#059669";
              return (
                <div key={g.id} style={{ marginBottom: "8px" }}>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      fontSize: "10px",
                      marginBottom: "3px",
                    }}
                  >
                    <span style={{ color: "#4a6a4a" }}>{g.name}</span>
                    <span style={{ color: "#e8f0e8" }}>
                      {fmt(g.current_amount)} / {fmt(g.target_amount)}
                    </span>
                  </div>
                  <div
                    style={{
                      height: "5px",
                      background: "#080f08",
                      border: "1px solid #0f1f0f",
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
            })}
            {activeGoals.length === 0 && (
              <div style={{ padding: "20px 0", color: "#4a6a4a", fontSize: "10px", textAlign: "center" }}>
                NO ACTIVE GOALS
              </div>
            )}
          </div>
        </div>

        {/* Col 3: AI Advisor */}
        <div style={{ background: "#020502" }}>
          <div
            style={{
              background: "#030803",
              borderBottom: "1px solid #080f08",
              padding: "5px 12px",
              fontSize: "9px",
              letterSpacing: "0.15em",
              color: "#d4a010",
              display: "flex",
              justifyContent: "space-between",
            }}
          >
            <span>AI ADVISOR // INSIGHTS</span>
            <span style={{ color: "#7a6020" }}>3 NEW</span>
          </div>
          <div style={{ padding: "0 12px" }}>
            <InsightRow
              tag="[!]"
              tagColor="#d4a010"
              text="Monthly spending up 12% vs prior period. Subscription costs driving increase."
            />
            <InsightRow
              tag="[+]"
              tagColor="#059669"
              text="Emergency fund on track — projected to hit target by Q3."
            />
            <InsightRow
              tag="[?]"
              tagColor="#3d7ab8"
              text="Consider consolidating checking accounts to reduce fee exposure."
            />
            <InsightRow
              tag="[↑]"
              tagColor="#059669"
              text="Net worth grew 3.2% this month. Strongest growth in savings category."
            />
            <InsightRow
              tag="[!]"
              tagColor="#d4a010"
              text="Credit card balance approaching 30% utilization threshold."
            />
          </div>
          <div style={{ padding: "8px 12px", borderTop: "1px solid #080f08" }}>
            <input
              type="text"
              placeholder="ASK ADVISOR..."
              style={{
                width: "100%",
                background: "#030803",
                border: "1px solid #1a1200",
                color: "#e8f0e8",
                fontSize: "10px",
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
}: {
  label: string;
  value: string;
  change?: number | null;
  changeLabel?: string;
  color: string;
  noBorder?: boolean;
}) {
  return (
    <div
      style={{
        borderRight: noBorder ? "none" : "1px solid #0f1f0f",
        padding: "10px 14px",
      }}
    >
      <div
        style={{
          fontSize: "9px",
          color: "#4a6a4a",
          letterSpacing: "0.12em",
          marginBottom: "4px",
        }}
      >
        {label}
      </div>
      <div style={{ fontSize: "20px", letterSpacing: "0.02em", color }}>
        {value}
      </div>
      {change !== undefined && change !== null && (
        <div
          style={{
            fontSize: "10px",
            color: change >= 0 ? "#047857" : "#991b1b",
            marginTop: "2px",
          }}
        >
          {change >= 0 ? "▲" : "▼"} {fmt(Math.abs(change))} {changeLabel}
        </div>
      )}
      {change === null && changeLabel && (
        <div style={{ fontSize: "10px", color: "#4a6a4a", marginTop: "2px" }}>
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
  const color = type === "asset" ? "#059669" : "#cc3333";
  return (
    <div style={{ marginBottom: "6px" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          fontSize: "10px",
          marginBottom: "2px",
        }}
      >
        <span style={{ color: "#4a6a4a" }}>{name}</span>
        <span style={{ color: type === "asset" ? "#e8f0e8" : "#cc3333" }}>
          {fmt(Math.abs(balance))}
        </span>
      </div>
      <div
        style={{
          height: "5px",
          background: "#080f08",
          border: "1px solid #0f1f0f",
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
        borderBottom: "1px solid #080f08",
        fontSize: "10px",
        color: "#e8f0e8",
        lineHeight: "1.5",
      }}
    >
      <span style={{ color: tagColor }}>{tag}</span>{" "}
      {text}
    </div>
  );
}
