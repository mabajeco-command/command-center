import { useState, useEffect } from "react";
import {
  XAxis,
  YAxis,
  ResponsiveContainer,
  CartesianGrid,
  Area,
  AreaChart,
} from "recharts";
import { useNetworthCurrent, useNetworthHistory, useSnapshot } from "../hooks/useNetworth";
import { useNavigate } from "react-router-dom";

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
  const [snapshotMsg, setSnapshotMsg] = useState<string | null>(null);
  const navigate = useNavigate();

  const networth = useNetworthCurrent();
  const history = useNetworthHistory(period as "7d" | "30d" | "90d" | "1y" | "all");
  const snapshot = useSnapshot();

  useEffect(() => {
    if (snapshot.isSuccess) {
      setSnapshotMsg("SNAPSHOT SAVED");
      const t = setTimeout(() => setSnapshotMsg(null), 2000);
      return () => clearTimeout(t);
    }
  }, [snapshot.isSuccess]);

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

  const hasAccounts = nw && (nw.breakdown.assets.length > 0 || nw.breakdown.liabilities.length > 0);

  // Empty state
  if (networth.isSuccess && !hasAccounts) {
    return (
      <div style={{ padding: "60px 16px", textAlign: "center" }}>
        <div style={{ border: "1px solid #1a3a1a", padding: "40px 20px", maxWidth: "400px", margin: "0 auto" }}>
          <div style={{ fontSize: "12px", letterSpacing: "0.15em", color: "#e8f0e8", marginBottom: "8px" }}>
            NO ACCOUNTS LINKED
          </div>
          <div style={{ fontSize: "12px", color: "#4a6a4a", marginBottom: "16px" }}>
            Connect a bank account in Settings to start tracking your finances.
          </div>
          <button
            onClick={() => navigate("/settings")}
            style={{
              fontSize: "11px",
              letterSpacing: "0.1em",
              padding: "6px 16px",
              color: "#059669",
              border: "1px solid #1a3a1a",
              background: "transparent",
              cursor: "pointer",
            }}
          >
            → GO TO SETTINGS
          </button>
        </div>
      </div>
    );
  }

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
          <div style={{ fontSize: "11px", color: "#4a6a4a", letterSpacing: "0.12em", marginBottom: "4px" }}>
            NET WORTH
          </div>
          {networth.isLoading ? (
            <div style={{ fontSize: "20px", color: "#4a6a4a" }}>FETCHING DATA...</div>
          ) : networth.isError ? (
            <div style={{ fontSize: "20px", color: "#cc3333" }}>ERROR: FAILED TO LOAD</div>
          ) : (
            <>
              <div style={{ fontSize: "36px", color: "#059669", marginBottom: "4px" }}>
                {nw ? fmt(nw.net_worth) : "—"}
              </div>
              {change !== null && (
                <div
                  style={{
                    fontSize: "12px",
                    color: change >= 0 ? "#047857" : "#991b1b",
                  }}
                >
                  {change >= 0 ? "▲" : "▼"} {fmt(Math.abs(change))}
                  {changePct !== null && ` (${changePct >= 0 ? "+" : ""}${changePct.toFixed(1)}%)`}
                  {" · "}{period.toUpperCase()}
                </div>
              )}
            </>
          )}

          {/* Period tabs */}
          <div style={{ display: "flex", gap: "4px", marginTop: "10px" }}>
            {PERIODS.map((p) => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                style={{
                  fontSize: "11px",
                  letterSpacing: "0.08em",
                  padding: "3px 10px",
                  color: period === p ? "#e8f0e8" : "#4a6a4a",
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
          {history.isLoading ? (
            <div style={{ height: "280px", display: "flex", alignItems: "center", justifyContent: "center", color: "#4a6a4a", fontSize: "12px" }}>
              FETCHING CHART DATA...
            </div>
          ) : history.isError ? (
            <div style={{ height: "280px", display: "flex", alignItems: "center", justifyContent: "center", color: "#cc3333", fontSize: "12px" }}>
              ERROR: FAILED TO LOAD CHART DATA
            </div>
          ) : chartData.length > 0 ? (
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
                  tick={{ fill: "#4a6a4a", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: "#4a6a4a", fontSize: 11 }}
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
                color: "#4a6a4a",
                fontSize: "12px",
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
                fontSize: "11px",
                letterSpacing: "0.15em",
                color: "#4a6a4a",
                display: "flex",
                justifyContent: "space-between",
              }}
            >
              <span>ASSETS</span>
              <span style={{ color: "#059669" }}>{nw ? fmt(nw.total_assets) : "—"}</span>
            </div>
            <div style={{ padding: "4px 12px" }}>
              {networth.isLoading ? (
                <div style={{ padding: "12px 0", color: "#4a6a4a", fontSize: "12px", textAlign: "center" }}>
                  FETCHING...
                </div>
              ) : (
                (nw?.breakdown.assets ?? []).map((a) => {
                  const pct = nw && nw.total_assets > 0 ? (a.balance / nw.total_assets) * 100 : 0;
                  return (
                    <div key={a.account_id} style={{ marginBottom: "6px" }}>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          fontSize: "12px",
                          marginBottom: "2px",
                        }}
                      >
                        <span style={{ color: "#4a6a4a" }}>{a.name}</span>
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
                })
              )}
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
                fontSize: "11px",
                letterSpacing: "0.15em",
                color: "#4a6a4a",
                display: "flex",
                justifyContent: "space-between",
              }}
            >
              <span>LIABILITIES</span>
              <span style={{ color: "#cc3333" }}>{nw ? fmt(nw.total_liabilities) : "—"}</span>
            </div>
            <div style={{ padding: "4px 12px" }}>
              {networth.isLoading ? (
                <div style={{ padding: "12px 0", color: "#4a6a4a", fontSize: "12px", textAlign: "center" }}>
                  FETCHING...
                </div>
              ) : (nw?.breakdown.liabilities ?? []).length === 0 ? (
                <div style={{ padding: "12px 0", color: "#4a6a4a", fontSize: "12px", textAlign: "center" }}>
                  NO LIABILITIES
                </div>
              ) : (
                (nw?.breakdown.liabilities ?? []).map((l) => {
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
                          fontSize: "12px",
                          marginBottom: "2px",
                        }}
                      >
                        <span style={{ color: "#4a6a4a" }}>{l.name}</span>
                        <span style={{ color: "#cc3333" }}>{fmt(Math.abs(l.balance))}</span>
                      </div>
                      <div style={{ height: "5px", background: "#080f08", border: "1px solid #0f1f0f" }}>
                        <div style={{ height: "100%", width: `${pct}%`, background: "#cc3333" }} />
                      </div>
                    </div>
                  );
                })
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
            fontSize: "11px",
            letterSpacing: "0.15em",
            color: "#4a6a4a",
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
            fontSize: "11px",
            letterSpacing: "0.15em",
            color: "#4a6a4a",
          }}
        >
          SNAPSHOTS
        </div>
        <div style={{ padding: "4px 12px" }}>
          {history.isLoading ? (
            <div style={{ padding: "8px 0", color: "#4a6a4a", fontSize: "11px", textAlign: "center" }}>
              FETCHING...
            </div>
          ) : (history.data ?? []).length === 0 ? (
            <div style={{ padding: "8px 0", color: "#4a6a4a", fontSize: "11px", textAlign: "center" }}>
              NO SNAPSHOTS YET
            </div>
          ) : (
            (history.data ?? []).slice(-5).reverse().map((s) => (
              <div
                key={s.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  fontSize: "11px",
                  padding: "3px 0",
                  borderBottom: "1px solid #080f08",
                }}
              >
                <span style={{ color: "#4a6a4a" }}>
                  {new Date(s.date).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                </span>
                <span style={{ color: "#e8f0e8" }}>{fmt(s.net_worth)}</span>
              </div>
            ))
          )}
        </div>

        <div style={{ padding: "8px 12px" }}>
          <button
            onClick={() => snapshot.mutate()}
            disabled={snapshot.isPending}
            style={{
              width: "100%",
              fontSize: "11px",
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
          {snapshotMsg && (
            <div style={{ fontSize: "11px", color: "#059669", textAlign: "center", marginTop: "4px" }}>
              {snapshotMsg}
            </div>
          )}
          {snapshot.isError && (
            <div style={{ fontSize: "11px", color: "#cc3333", textAlign: "center", marginTop: "4px" }}>
              ERROR: FAILED TO TAKE SNAPSHOT
            </div>
          )}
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
          fontSize: "11px",
          marginBottom: "3px",
        }}
      >
        <span style={{ color: "#4a6a4a" }}>{label}</span>
        <span style={{ color: "#e8f0e8" }}>{value}</span>
      </div>
      <div style={{ height: "5px", background: "#080f08", border: "1px solid #0f1f0f" }}>
        <div style={{ height: "100%", width: `${progress}%`, background: "#059669" }} />
      </div>
    </div>
  );
}
