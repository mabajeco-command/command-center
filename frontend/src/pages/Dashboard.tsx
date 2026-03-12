import { useQuery } from "@tanstack/react-query";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  Wallet,
  CreditCard,
  ArrowUpRight,
  ArrowDownRight,
  Target,
  Loader2,
  AlertCircle,
} from "lucide-react";
import api from "../services/api";
import ConnectAccount from "../components/ConnectAccount";

// ── Types ────────────────────────────────────────────────────────────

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

// ── Helpers ──────────────────────────────────────────────────────────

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

const PIE_COLORS = [
  "#10b981", "#3b82f6", "#f59e0b", "#ef4444", "#8b5cf6",
  "#ec4899", "#06b6d4", "#84cc16", "#f97316", "#6366f1",
];

const GOAL_TYPE_LABELS: Record<string, string> = {
  savings: "Savings",
  debt_payoff: "Debt Payoff",
  investment: "Investment",
  emergency_fund: "Emergency Fund",
};

// ── Small Components ─────────────────────────────────────────────────

function LoadingCard() {
  return (
    <div className="flex items-center justify-center h-32 bg-slate-800 rounded-xl border border-slate-700">
      <Loader2 className="w-6 h-6 text-slate-400 animate-spin" />
    </div>
  );
}

function ErrorCard({ message }: { message: string }) {
  return (
    <div className="flex items-center gap-2 p-4 bg-slate-800 rounded-xl border border-red-900/50 text-red-400">
      <AlertCircle className="w-5 h-5 shrink-0" />
      <span className="text-sm">{message}</span>
    </div>
  );
}

function MetricCard({
  label,
  value,
  change,
  icon: Icon,
  iconColor,
}: {
  label: string;
  value: string;
  change?: { value: number; label: string } | null;
  icon: React.ElementType;
  iconColor: string;
}) {
  return (
    <div className="bg-slate-800 rounded-xl border border-slate-700 p-5">
      <div className="flex items-center justify-between mb-3">
        <span className="text-sm text-slate-400">{label}</span>
        <div className={`p-2 rounded-lg ${iconColor}`}>
          <Icon className="w-4 h-4" />
        </div>
      </div>
      <p className="text-2xl font-bold text-white">{value}</p>
      {change && (
        <div className="flex items-center gap-1 mt-2">
          {change.value >= 0 ? (
            <ArrowUpRight className="w-4 h-4 text-emerald-400" />
          ) : (
            <ArrowDownRight className="w-4 h-4 text-red-400" />
          )}
          <span
            className={`text-sm font-medium ${
              change.value >= 0 ? "text-emerald-400" : "text-red-400"
            }`}
          >
            {fmt(Math.abs(change.value))}
          </span>
          <span className="text-xs text-slate-500">{change.label}</span>
        </div>
      )}
    </div>
  );
}

// ── Custom Recharts Tooltip ──────────────────────────────────────────

function NetWorthTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 shadow-lg">
      <p className="text-xs text-slate-400 mb-1">{label}</p>
      <p className="text-sm font-semibold text-white">
        {fmt(payload[0].value)}
      </p>
    </div>
  );
}

function PieTooltip({ active, payload }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 shadow-lg">
      <p className="text-xs text-slate-400">{payload[0].name}</p>
      <p className="text-sm font-semibold text-white">
        {fmtDecimal(payload[0].value)}
      </p>
    </div>
  );
}

// ── Main Dashboard ───────────────────────────────────────────────────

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
      api.get("/transactions", { params: { limit: 10 } }).then((r) => r.data),
  });

  const monthTransactions = useQuery<TransactionPage>({
    queryKey: ["transactions", "month", start_date],
    queryFn: () =>
      api
        .get("/transactions", {
          params: { start_date, end_date, limit: 200 },
        })
        .then((r) => r.data),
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

  // Derived data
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

  // Aggregate spending by category from this month's transactions
  const categoryData = (() => {
    if (!monthTransactions.data?.items) return [];
    const map: Record<string, number> = {};
    for (const t of monthTransactions.data.items) {
      if (t.amount > 0) {
        // positive = spending in Plaid
        const cat = t.category || "Uncategorized";
        map[cat] = (map[cat] || 0) + t.amount;
      }
    }
    return Object.entries(map)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 10);
  })();

  const activeGoals = (goals.data ?? []).filter((g) => g.status === "active");

  // ── Render ───────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-slate-900 p-6 space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-white">Dashboard</h1>
        <p className="text-sm text-slate-400 mt-1">
          Your financial overview at a glance
        </p>
      </div>

      {/* ── Top Row: Key Metrics ──────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {networth.isLoading || cashFlow.isLoading ? (
          <>
            <LoadingCard />
            <LoadingCard />
            <LoadingCard />
            <LoadingCard />
          </>
        ) : networth.isError ? (
          <div className="col-span-full">
            <div className="bg-slate-800 rounded-xl border border-slate-700">
              <ConnectAccount variant="cta" />
            </div>
          </div>
        ) : (
          <>
            <MetricCard
              label="Net Worth"
              value={fmt(networth.data!.net_worth)}
              change={
                networthChange !== null
                  ? { value: networthChange, label: "vs 30 days ago" }
                  : null
              }
              icon={DollarSign}
              iconColor="bg-emerald-500/20 text-emerald-400"
            />
            <MetricCard
              label="Total Assets"
              value={fmt(networth.data!.total_assets)}
              icon={TrendingUp}
              iconColor="bg-blue-500/20 text-blue-400"
            />
            <MetricCard
              label="Total Liabilities"
              value={fmt(networth.data!.total_liabilities)}
              icon={CreditCard}
              iconColor="bg-red-500/20 text-red-400"
            />
            <MetricCard
              label="Monthly Cash Flow"
              value={
                cashFlow.data
                  ? fmt(cashFlow.data.total_income - cashFlow.data.total_spending)
                  : "—"
              }
              change={
                cashFlow.data
                  ? {
                      value:
                        cashFlow.data.total_income - cashFlow.data.total_spending,
                      label: "this month",
                    }
                  : null
              }
              icon={Wallet}
              iconColor="bg-amber-500/20 text-amber-400"
            />
          </>
        )}
      </div>

      {/* ── Middle Row: Charts ────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Net Worth Trend */}
        <div className="lg:col-span-2 bg-slate-800 rounded-xl border border-slate-700 p-5">
          <h2 className="text-sm font-semibold text-slate-300 mb-4">
            Net Worth — Last 30 Days
          </h2>
          {history.isLoading ? (
            <div className="flex items-center justify-center h-56">
              <Loader2 className="w-6 h-6 text-slate-400 animate-spin" />
            </div>
          ) : history.isError ? (
            <ErrorCard message="Failed to load net worth history" />
          ) : chartData.length === 0 ? (
            <div className="flex items-center justify-center h-56 text-slate-500 text-sm">
              No history data yet. Link an account to get started.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <LineChart data={chartData}>
                <XAxis
                  dataKey="date"
                  tick={{ fill: "#64748b", fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: "#64748b", fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`}
                  width={60}
                />
                <Tooltip content={<NetWorthTooltip />} />
                <Line
                  type="monotone"
                  dataKey="value"
                  stroke="#10b981"
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 4, fill: "#10b981" }}
                />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Spending by Category */}
        <div className="bg-slate-800 rounded-xl border border-slate-700 p-5">
          <h2 className="text-sm font-semibold text-slate-300 mb-4">
            Spending by Category
          </h2>
          {monthTransactions.isLoading ? (
            <div className="flex items-center justify-center h-56">
              <Loader2 className="w-6 h-6 text-slate-400 animate-spin" />
            </div>
          ) : monthTransactions.isError ? (
            <ErrorCard message="Failed to load spending data" />
          ) : categoryData.length === 0 ? (
            <div className="flex items-center justify-center h-56 text-slate-500 text-sm">
              No spending data this month
            </div>
          ) : (
            <div className="flex flex-col items-center">
              <ResponsiveContainer width="100%" height={180}>
                <PieChart>
                  <Pie
                    data={categoryData}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={80}
                    dataKey="value"
                    paddingAngle={2}
                  >
                    {categoryData.map((_, i) => (
                      <Cell
                        key={i}
                        fill={PIE_COLORS[i % PIE_COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip content={<PieTooltip />} />
                </PieChart>
              </ResponsiveContainer>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 mt-2 w-full">
                {categoryData.slice(0, 6).map((c, i) => (
                  <div key={c.name} className="flex items-center gap-2 text-xs">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{
                        backgroundColor: PIE_COLORS[i % PIE_COLORS.length],
                      }}
                    />
                    <span className="text-slate-400 truncate">{c.name}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Bottom Row: Transactions & Goals ─────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Recent Transactions */}
        <div className="bg-slate-800 rounded-xl border border-slate-700 p-5">
          <h2 className="text-sm font-semibold text-slate-300 mb-4">
            Recent Transactions
          </h2>
          {transactions.isLoading ? (
            <div className="flex items-center justify-center h-40">
              <Loader2 className="w-6 h-6 text-slate-400 animate-spin" />
            </div>
          ) : transactions.isError ? (
            <ErrorCard message="Failed to load transactions" />
          ) : !transactions.data?.items.length ? (
            <p className="text-slate-500 text-sm py-8 text-center">
              No transactions yet
            </p>
          ) : (
            <div className="space-y-1">
              {transactions.data.items.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between py-2.5 border-b border-slate-700/50 last:border-0"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-white truncate">
                      {t.merchant_name || t.name}
                    </p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="text-xs text-slate-500">
                        {new Date(t.date).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                        })}
                      </span>
                      {t.category && (
                        <span className="text-xs text-slate-600">
                          · {t.category}
                        </span>
                      )}
                      {t.pending && (
                        <span className="text-xs text-amber-500">Pending</span>
                      )}
                    </div>
                  </div>
                  <span
                    className={`text-sm font-medium ml-3 ${
                      t.amount > 0 ? "text-red-400" : "text-emerald-400"
                    }`}
                  >
                    {t.amount > 0 ? "-" : "+"}
                    {fmtDecimal(Math.abs(t.amount))}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Goals Progress */}
        <div className="bg-slate-800 rounded-xl border border-slate-700 p-5">
          <h2 className="text-sm font-semibold text-slate-300 mb-4">
            Goals Progress
          </h2>
          {goals.isLoading ? (
            <div className="flex items-center justify-center h-40">
              <Loader2 className="w-6 h-6 text-slate-400 animate-spin" />
            </div>
          ) : goals.isError ? (
            <ErrorCard message="Failed to load goals" />
          ) : activeGoals.length === 0 ? (
            <p className="text-slate-500 text-sm py-8 text-center">
              No active goals. Create one to start tracking!
            </p>
          ) : (
            <div className="space-y-4">
              {activeGoals.map((g) => {
                const pct = Math.min(g.progress_pct, 100);
                return (
                  <div key={g.id}>
                    <div className="flex items-center justify-between mb-1.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <Target className="w-4 h-4 text-slate-400 shrink-0" />
                        <span className="text-sm text-white truncate">
                          {g.name}
                        </span>
                      </div>
                      <span className="text-xs text-slate-400 ml-2 shrink-0">
                        {GOAL_TYPE_LABELS[g.goal_type] || g.goal_type}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="flex-1 h-2 bg-slate-700 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${pct}%`,
                            backgroundColor:
                              pct >= 100
                                ? "#10b981"
                                : pct >= 50
                                ? "#3b82f6"
                                : "#f59e0b",
                          }}
                        />
                      </div>
                      <span className="text-xs text-slate-400 w-10 text-right">
                        {pct.toFixed(0)}%
                      </span>
                    </div>
                    <div className="flex items-center justify-between mt-1">
                      <span className="text-xs text-slate-500">
                        {fmt(g.current_amount)} of {fmt(g.target_amount)}
                      </span>
                      {g.target_date && (
                        <span className="text-xs text-slate-600">
                          Due{" "}
                          {new Date(g.target_date).toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
