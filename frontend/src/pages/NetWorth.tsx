import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  XAxis,
  YAxis,
  ResponsiveContainer,
  CartesianGrid,
  Area,
  AreaChart,
} from "recharts";
import api from "../services/api";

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
  created_at: string;
}

const fmt = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(n);

const PERIODS = ["7d", "30d", "90d", "1y", "all"] as const;

export default function NetWorth() {
  const [period, setPeriod] = useState<string>("30d");
  const queryClient = useQueryClient();

  const networth = useQuery<NetWorthCurrent>({
    queryKey: ["networth", "current"],
    queryFn: () => api.get("/networth/current").then((r) => r.data),
  });

  const history = useQuery<NetWorthSnapshot[]>({
    queryKey: ["networth", "history", period],
    queryFn: () =>
      api.get("/networth/history", { params: { period } }).then((r) => r.data),
  });

  const snapshot = useMutation({
    mutationFn: () => api.post("/networth/snapshot").then((r) => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["networth"] });
    },
  });

  const nw = networth.data;
  const chartData = (history.data ?? []).map((s) => ({
    date: new Date(s.date).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    }),
    value: s.net_worth,
  }));

  const change =
    history.data && history.data.length >= 2
      ? history.data[history.data.length - 1].net_worth - history.data[0].net_worth
      : null;

  const changePct =
    history.data && history.data.length >= 2 && history.data[0].net_worth !== 0
      ? ((history.data[history.data.length - 1].net_worth - history.data[0].net_worth) /
          Math.abs(history.data[0].net_worth)) *
        100
      : null;

  return (
    <div style={{ display: "flex" }}>
      {/* Main content */}
      <div style={{ flex: 1 }}>
        {/* Hero */}
        <div
          style={{
            padding: "16px 16px 12px",
            borderBottom: "1px solid #0f1f0f",
          }}
        >
          <div style={{ fontSize: "9px", color: "#2a4a2a", letterSpacing: "0.12em", marginBottom: "4px" }}>
            NET WORTH
          </div>
          <div style={{ fontSize: "36px", color: "#059669", marginBottom: "4px" }}>
            {nw ? fmt(nw.net_worth) : "—"}
          </div>
          {change !== null && (
            <div
              style={{
                fontSize: "10px",
                color: change >= 0 ? "#047857" : "#991b1b",
              }}
            >
              {change >= 0 ? "▲" : "▼"} {fmt(Math.abs(change))}
              {changePct !== null && ` (${changePct >= 0 ? "+" : ""}${changePct.toFixed(1)}%)`}
              {" · "}{period.toUpperCase()}
            </div>
          )}

          {/* Period tabs */}
          <div style={{ display: "flex", gap: "4px", marginTop: "10px" }}>
            {PERIODS.map((p) => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                style={{
                  fontSize: "9px",
                  letterSpacing: "0.08em",
                  padding: "3px 10px",
                  color: period === p ? "#e8f0e8" : "#2a4a2a",
                  background: period === p ? "#050f05" : "transparent",
                  border: period === p ? "1px solid #1a3a1a" : "1px solid transparent",
                  cursor: "pointer",
                }}
              >
                {p.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        {/* Chart */}
        <div style={{ padding: "8px 0" }}>
          {chartData.length > 0 ? (
            <ResponsiveContainer width="100%" height={280}>
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="nwFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#059669" stopOpacity={0.05} />
                    <stop offset="100%" stopColor="#059669" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#080f08" strokeDasharray="4 4" />
                <XAxis
                  dataKey="date"
                  tick={{ fill: "#1a3a1a", fontSize: 8 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: "#1a3a1a", fontSize: 8 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`}
                  width={55}
                />
                <Area
                  type="monotone"
                  dataKey="value"
                  stroke="#059669"
                  strokeWidth={1.5}
                  fill="url(#nwFill)"
                  dot={false}
                  activeDot={{ r: 2.5, fill: "#059669" }}
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div
              style={{
                height: "280px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#2a4a2a",
                fontSize: "10px",
              }}
            >
              NO HISTORY DATA — TAKE A SNAPSHOT TO START TRACKING
            </div>
          )}
        </div>

        {/* Breakdown */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr" }}>
          {/* Assets */}
          <div style={{ borderRight: "1px solid #0f1f0f" }}>
            <div
              style={{
                background: "#030303",
                borderBottom: "1px solid #0f1f0f",
                borderTop: "1px solid #0f1f0f",
                padding: "5px 12px",
                fontSize: "9px",
                letterSpacing: "0.15em",
                color: "#2a4a2a",
                display: "flex",
                justifyContent: "space-between",
              }}
            >
              <span>ASSETS</span>
              <span style={{ color: "#059669" }}>{nw ? fmt(nw.total_assets) : "—"}</span>
            </div>
            <div style={{ padding: "4px 12px" }}>
              {(nw?.breakdown.assets ?? []).map((a) => {
                const pct = nw && nw.total_assets > 0 ? (a.balance / nw.total_assets) * 100 : 0;
                return (
                  <div key={a.account_id} style={{ marginBottom: "6px" }}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: "10px",
                        marginBottom: "2px",
                      }}
                    >
                      <span style={{ color: "#2a4a2a" }}>{a.name}</span>
                      <span style={{ color: "#e8f0e8" }}>{fmt(a.balance)}</span>
                    </div>
                    <div style={{ height: "5px", background: "#080f08", border: "1px solid #0f1f0f" }}>
                      <div
                        style={{
                          height: "100%",
                          width: `${pct}%`,
                          background: a.type === "investment" ? "#d4a010" : "#059669",
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Liabilities */}
          <div>
            <div
              style={{
                background: "#030303",
                borderBottom: "1px solid #0f1f0f",
                borderTop: "1px solid #0f1f0f",
                padding: "5px 12px",
                fontSize: "9px",
                letterSpacing: "0.15em",
                color: "#2a4a2a",
                display: "flex",
                justifyContent: "space-between",
              }}
            >
              <span>LIABILITIES</span>
              <span style={{ color: "#cc3333" }}>{nw ? fmt(nw.total_liabilities) : "—"}</span>
            </div>
            <div style={{ padding: "4px 12px" }}>
              {(nw?.breakdown.liabilities ?? []).map((l) => {
                const pct =
                  nw && nw.total_liabilities > 0
                    ? (Math.abs(l.balance) / nw.total_liabilities) * 100
                    : 0;
                return (
                  <div key={l.account_id} style={{ marginBottom: "6px" }}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: "10px",
                        marginBottom: "2px",
                      }}
                    >
                      <span style={{ color: "#2a4a2a" }}>{l.name}</span>
                      <span style={{ color: "#cc3333" }}>{fmt(Math.abs(l.balance))}</span>
                    </div>
                    <div style={{ height: "5px", background: "#080f08", border: "1px solid #0f1f0f" }}>
                      <div style={{ height: "100%", width: `${pct}%`, background: "#cc3333" }} />
                    </div>
                  </div>
                );
              })}
              {(!nw?.breakdown.liabilities || nw.breakdown.liabilities.length === 0) && (
                <div style={{ padding: "12px 0", color: "#2a4a2a", fontSize: "10px", textAlign: "center" }}>
                  NO LIABILITIES
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Right side panel */}
      <div style={{ width: "200px", borderLeft: "1px solid #0f1f0f" }}>
        <div
          style={{
            background: "#030303",
            borderBottom: "1px solid #0f1f0f",
            padding: "5px 12px",
            fontSize: "9px",
            letterSpacing: "0.15em",
            color: "#2a4a2a",
          }}
        >
          MILESTONES
        </div>
        <div style={{ padding: "8px 12px" }}>
          <MilestoneRow label="NEXT TARGET" value="$100,000" progress={nw ? Math.min((nw.net_worth / 100000) * 100, 100) : 0} />
          <MilestoneRow label="DEBT FREE" value="TBD" progress={0} />
        </div>

        <div
          style={{
            background: "#030303",
            borderBottom: "1px solid #0f1f0f",
            borderTop: "1px solid #0f1f0f",
            padding: "5px 12px",
            fontSize: "9px",
            letterSpacing: "0.15em",
            color: "#2a4a2a",
          }}
        >
          SNAPSHOTS
        </div>
        <div style={{ padding: "4px 12px" }}>
          {(history.data ?? []).slice(-5).reverse().map((s) => (
            <div
              key={s.id}
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontSize: "9px",
                padding: "3px 0",
                borderBottom: "1px solid #080f08",
              }}
            >
              <span style={{ color: "#1a3a1a" }}>
                {new Date(s.date).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
              </span>
              <span style={{ color: "#e8f0e8" }}>{fmt(s.net_worth)}</span>
            </div>
          ))}
        </div>

        <div style={{ padding: "8px 12px" }}>
          <button
            onClick={() => snapshot.mutate()}
            disabled={snapshot.isPending}
            style={{
              width: "100%",
              fontSize: "9px",
              letterSpacing: "0.1em",
              padding: "5px 0",
              color: "#059669",
              border: "1px solid #1a3a1a",
              background: "transparent",
              cursor: "pointer",
            }}
          >
            {snapshot.isPending ? "TAKING..." : "▶ TAKE SNAPSHOT NOW"}
          </button>
        </div>
      </div>
    </div>
  );
}

function MilestoneRow({
  label,
  value,
  progress,
}: {
  label: string;
  value: string;
  progress: number;
}) {
  return (
    <div style={{ marginBottom: "8px" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          fontSize: "9px",
          marginBottom: "3px",
        }}
      >
        <span style={{ color: "#2a4a2a" }}>{label}</span>
        <span style={{ color: "#e8f0e8" }}>{value}</span>
      </div>
      <div style={{ height: "5px", background: "#080f08", border: "1px solid #0f1f0f" }}>
        <div style={{ height: "100%", width: `${progress}%`, background: "#059669" }} />
      </div>
    </div>
  );
}
