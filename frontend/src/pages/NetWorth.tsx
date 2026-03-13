import { useState, useEffect } from "react";
import {
  XAxis,
  YAxis,
  ResponsiveContainer,
  CartesianGrid,
  Area,
  AreaChart,
} from "recharts";
import { useNetworthCurrent, useNetworthHistory, useSnapshot, useMilestones } from "../hooks/useNetworth";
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
  const milestones = useMilestones();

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
        <div style={{ border: "1px solid var(--border-active)", padding: "40px 20px", maxWidth: "400px", margin: "0 auto" }}>
          <div style={{ fontSize: "12px", letterSpacing: "0.15em", color: "var(--text-primary)", marginBottom: "8px" }}>
            NO ACCOUNTS LINKED
          </div>
          <div style={{ fontSize: "12px", color: "var(--text-muted)", marginBottom: "16px" }}>
            Connect a bank account in Settings to start tracking your finances.
          </div>
          <button
            onClick={() => navigate("/settings")}
            style={{
              fontSize: "11px",
              letterSpacing: "0.1em",
              padding: "6px 16px",
              color: "var(--green)",
              border: "1px solid var(--border-active)",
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
            borderBottom: "1px solid var(--border-default)",
          }}
        >
          <div style={{ fontSize: "11px", color: "var(--text-muted)", letterSpacing: "0.12em", marginBottom: "4px" }}>
            NET WORTH
          </div>
          {networth.isLoading ? (
            <div style={{ fontSize: "20px", color: "var(--text-muted)" }}>FETCHING DATA...</div>
          ) : networth.isError ? (
            <div style={{ fontSize: "20px", color: "var(--red)" }}>ERROR: FAILED TO LOAD</div>
          ) : (
            <>
              <div style={{ fontSize: "36px", color: "var(--green)", marginBottom: "4px" }}>
                {nw ? fmt(nw.net_worth) : "—"}
              </div>
              {change !== null && (
                <div
                  style={{
                    fontSize: "12px",
                    color: change >= 0 ? "var(--green-dark)" : "var(--red-dark)",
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
                  color: period === p ? "var(--text-primary)" : "var(--text-muted)",
                  background: period === p ? "var(--bg-active)" : "transparent",
                  border: period === p ? "1px solid var(--border-active)" : "1px solid transparent",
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
            <div style={{ height: "280px", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text-muted)", fontSize: "12px" }}>
              FETCHING CHART DATA...
            </div>
          ) : history.isError ? (
            <div style={{ height: "280px", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--red)", fontSize: "12px" }}>
              ERROR: FAILED TO LOAD CHART DATA
            </div>
          ) : chartData.length > 0 ? (
            <ResponsiveContainer width="100%" height={280}>
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="nwFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--green)" stopOpacity={0.05} />
                    <stop offset="100%" stopColor="var(--green)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="var(--border-subtle)" strokeDasharray="4 4" />
                <XAxis
                  dataKey="date"
                  tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`}
                  width={55}
                />
                <Area
                  type="monotone"
                  dataKey="value"
                  stroke="var(--green)"
                  strokeWidth={1.5}
                  fill="url(#nwFill)"
                  dot={false}
                  activeDot={{ r: 2.5, fill: "var(--green)" }}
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
                color: "var(--text-muted)",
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
          <div style={{ borderRight: "1px solid var(--border-default)" }}>
            <div
              style={{
                background: "var(--bg-panel)",
                borderBottom: "1px solid var(--border-default)",
                borderTop: "1px solid var(--border-default)",
                padding: "5px 12px",
                fontSize: "11px",
                letterSpacing: "0.15em",
                color: "var(--text-muted)",
                display: "flex",
                justifyContent: "space-between",
              }}
            >
              <span>ASSETS</span>
              <span style={{ color: "var(--green)" }}>{nw ? fmt(nw.total_assets) : "—"}</span>
            </div>
            <div style={{ padding: "4px 12px" }}>
              {networth.isLoading ? (
                <div style={{ padding: "12px 0", color: "var(--text-muted)", fontSize: "12px", textAlign: "center" }}>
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
                        <span style={{ color: "var(--text-muted)" }}>{a.name}</span>
                        <span style={{ color: "var(--text-primary)" }}>{fmt(a.balance)}</span>
                      </div>
                      <div style={{ height: "5px", background: "var(--bar-track)", border: "1px solid var(--border-default)" }}>
                        <div
                          style={{
                            height: "100%",
                            width: `${pct}%`,
                            background: a.type === "investment" ? "var(--amber)" : "var(--green)",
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
                background: "var(--bg-panel)",
                borderBottom: "1px solid var(--border-default)",
                borderTop: "1px solid var(--border-default)",
                padding: "5px 12px",
                fontSize: "11px",
                letterSpacing: "0.15em",
                color: "var(--text-muted)",
                display: "flex",
                justifyContent: "space-between",
              }}
            >
              <span>LIABILITIES</span>
              <span style={{ color: "var(--red)" }}>{nw ? fmt(nw.total_liabilities) : "—"}</span>
            </div>
            <div style={{ padding: "4px 12px" }}>
              {networth.isLoading ? (
                <div style={{ padding: "12px 0", color: "var(--text-muted)", fontSize: "12px", textAlign: "center" }}>
                  FETCHING...
                </div>
              ) : (nw?.breakdown.liabilities ?? []).length === 0 ? (
                <div style={{ padding: "12px 0", color: "var(--text-muted)", fontSize: "12px", textAlign: "center" }}>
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
                        <span style={{ color: "var(--text-muted)" }}>{l.name}</span>
                        <span style={{ color: "var(--red)" }}>{fmt(Math.abs(l.balance))}</span>
                      </div>
                      <div style={{ height: "5px", background: "var(--bar-track)", border: "1px solid var(--border-default)" }}>
                        <div style={{ height: "100%", width: `${pct}%`, background: "var(--red)" }} />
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
      <div style={{ width: "200px", borderLeft: "1px solid var(--border-default)" }}>
        <div
          style={{
            background: "var(--bg-panel)",
            borderBottom: "1px solid var(--border-default)",
            padding: "5px 12px",
            fontSize: "11px",
            letterSpacing: "0.15em",
            color: "var(--text-muted)",
          }}
        >
          MILESTONES
        </div>
        <div style={{ padding: "8px 12px" }}>
          {milestones.isLoading ? (
            <div style={{ padding: "8px 0", color: "var(--text-muted)", fontSize: "11px", textAlign: "center" }}>
              FETCHING...
            </div>
          ) : milestones.data ? (
            milestones.data.milestones.map((m) => {
              const isNext = milestones.data!.next_milestone?.target === m.target;
              return (
                <div
                  key={m.target}
                  style={{
                    marginBottom: "8px",
                    padding: isNext ? "6px" : "0",
                    border: isNext ? "1px solid var(--amber)" : "none",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      fontSize: "11px",
                      marginBottom: "3px",
                    }}
                  >
                    <span style={{ color: m.reached ? "#059669" : "var(--text-muted)" }}>
                      {m.reached ? "✓ " : "  "}{m.label}
                    </span>
                    <span style={{ color: m.reached ? "var(--text-muted)" : "var(--text-primary)", fontSize: "10px" }}>
                      {m.reached && m.reached_date
                        ? new Date(m.reached_date).toLocaleDateString("en-US", { month: "short", year: "numeric" })
                        : isNext
                        ? `${fmt(milestones.data!.next_milestone!.remaining)} to go`
                        : `${m.progress_pct}%`}
                    </span>
                  </div>
                  <div style={{ height: "5px", background: "var(--bar-track)", border: "1px solid var(--border-default)" }}>
                    <div
                      style={{
                        height: "100%",
                        width: `${m.progress_pct}%`,
                        background: m.reached ? "#059669" : isNext ? "var(--amber)" : "var(--text-muted)",
                        transition: "width 0.5s ease",
                      }}
                    />
                  </div>
                </div>
              );
            })
          ) : (
            <div style={{ padding: "8px 0", color: "var(--text-muted)", fontSize: "11px", textAlign: "center" }}>
              NO DATA
            </div>
          )}
        </div>

        <div
          style={{
            background: "var(--bg-panel)",
            borderBottom: "1px solid var(--border-default)",
            borderTop: "1px solid var(--border-default)",
            padding: "5px 12px",
            fontSize: "11px",
            letterSpacing: "0.15em",
            color: "var(--text-muted)",
          }}
        >
          SNAPSHOTS
        </div>
        <div style={{ padding: "4px 12px" }}>
          {history.isLoading ? (
            <div style={{ padding: "8px 0", color: "var(--text-muted)", fontSize: "11px", textAlign: "center" }}>
              FETCHING...
            </div>
          ) : (history.data ?? []).length === 0 ? (
            <div style={{ padding: "8px 0", color: "var(--text-muted)", fontSize: "11px", textAlign: "center" }}>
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
                  borderBottom: "1px solid var(--border-subtle)",
                }}
              >
                <span style={{ color: "var(--text-muted)" }}>
                  {new Date(s.date).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                </span>
                <span style={{ color: "var(--text-primary)" }}>{fmt(s.net_worth)}</span>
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
              color: "var(--green)",
              border: "1px solid var(--border-active)",
              background: "transparent",
              cursor: "pointer",
            }}
          >
            {snapshot.isPending ? "TAKING..." : "▶ TAKE SNAPSHOT NOW"}
          </button>
          {snapshotMsg && (
            <div style={{ fontSize: "11px", color: "var(--green)", textAlign: "center", marginTop: "4px" }}>
              {snapshotMsg}
            </div>
          )}
          {snapshot.isError && (
            <div style={{ fontSize: "11px", color: "var(--red)", textAlign: "center", marginTop: "4px" }}>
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
        <span style={{ color: "var(--text-muted)" }}>{label}</span>
        <span style={{ color: "var(--text-primary)" }}>{value}</span>
      </div>
      <div style={{ height: "5px", background: "var(--bar-track)", border: "1px solid var(--border-default)" }}>
        <div style={{ height: "100%", width: `${progress}%`, background: "var(--green)" }} />
      </div>
    </div>
  );
}
