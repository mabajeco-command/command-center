import { useState, useMemo } from "react";
import { useHoldings, useAllocation, usePortfolioAnalysis, useSyncInvestments } from "../hooks/useInvestments";
import type { InvestmentHolding, PortfolioAnalysis } from "../services/api";

/* ── helpers ─────────────────────────────────────────────────── */

const fmt = (n: number) =>
  n >= 1000
    ? `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : `$${n.toFixed(2)}`;

const fmtPct = (n: number) => `${n >= 0 ? "+" : ""}${n.toFixed(1)}%`;
const gainColor = (n: number | null) => (!n ? "var(--text-muted)" : n >= 0 ? "var(--green)" : "var(--red)");

const ASSET_CLASS_LABELS: Record<string, string> = {
  US_EQUITY: "US EQUITY",
  INTERNATIONAL: "INTERNATIONAL",
  FIXED_INCOME: "FIXED INCOME",
  CASH: "CASH",
  ALTERNATIVE: "ALTERNATIVE",
};

type SortKey = "value" | "gain_loss" | "weight" | "name";

/* ── Allocation Bar ──────────────────────────────────────────── */

function AllocationBar({
  label,
  pct,
  target,
  driftExceeded,
}: {
  label: string;
  pct: number;
  target: number;
  driftExceeded: boolean;
}) {
  const diff = pct - target;
  const isOk = Math.abs(diff) <= 2;
  const barWidth = Math.min(pct, 100);

  let statusLabel = "";
  let statusColor = "var(--green)";

  if (isOk) {
    statusLabel = "\u2713";
    statusColor = "var(--green)";
  } else if (diff < 0) {
    statusLabel = "\u26A0 UNDERWEIGHT";
    statusColor = "var(--amber)";
  } else {
    statusLabel = "\u2191 OVERWEIGHT";
    statusColor = "var(--amber)";
  }

  return (
    <div style={{ marginBottom: "12px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
        <span style={{ fontSize: "11px", letterSpacing: "0.08em", color: "var(--text-primary)", minWidth: "130px" }}>
          {label}
        </span>
        <div style={{ flex: 1, display: "flex", alignItems: "center", gap: "8px" }}>
          <div
            style={{
              flex: 1,
              height: "8px",
              background: "#0a1a0a",
              position: "relative",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                width: `${barWidth}%`,
                height: "100%",
                background: driftExceeded ? "var(--amber)" : "var(--green)",
                transition: "width 0.3s",
              }}
            />
          </div>
          <span style={{ fontSize: "12px", fontFamily: "monospace", color: "var(--text-primary)", minWidth: "50px", textAlign: "right" }}>
            {pct.toFixed(1)}%
          </span>
        </div>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", paddingLeft: "138px" }}>
        <span style={{ fontSize: "10px", color: "var(--text-muted)" }}>Target: {target}%</span>
        <span style={{ fontSize: "10px", color: statusColor, letterSpacing: "0.06em" }}>{statusLabel}</span>
      </div>
    </div>
  );
}

/* ── Holdings Table ──────────────────────────────────────────── */

function HoldingsTable({
  holdings,
  sortKey,
  sortDir,
  onSort,
}: {
  holdings: InvestmentHolding[];
  sortKey: SortKey;
  sortDir: "asc" | "desc";
  onSort: (key: SortKey) => void;
}) {
  const SortHeader = ({ label, k, width }: { label: string; k: SortKey; width?: string }) => (
    <th
      onClick={() => onSort(k)}
      style={{
        textAlign: k === "name" ? "left" : "right",
        padding: "8px 12px",
        fontSize: "10px",
        letterSpacing: "0.1em",
        color: sortKey === k ? "var(--green)" : "var(--text-muted)",
        cursor: "pointer",
        userSelect: "none",
        borderBottom: "1px solid var(--border-subtle)",
        width,
      }}
    >
      {label} {sortKey === k ? (sortDir === "desc" ? "\u25BC" : "\u25B2") : ""}
    </th>
  );

  return (
    <table style={{ width: "100%", borderCollapse: "collapse" }}>
      <thead>
        <tr>
          <th style={{ textAlign: "left", padding: "8px 12px", fontSize: "10px", letterSpacing: "0.1em", color: "var(--text-muted)", borderBottom: "1px solid var(--border-subtle)", width: "60px" }}>
            TICKER
          </th>
          <SortHeader label="NAME" k="name" />
          <SortHeader label="VALUE" k="value" width="110px" />
          <SortHeader label="GAIN/LOSS" k="gain_loss" width="130px" />
          <SortHeader label="WEIGHT" k="weight" width="80px" />
          <th style={{ textAlign: "right", padding: "8px 12px", fontSize: "10px", letterSpacing: "0.1em", color: "var(--text-muted)", borderBottom: "1px solid var(--border-subtle)" }}>
            ACCOUNT
          </th>
        </tr>
      </thead>
      <tbody>
        {holdings.map((h, i) => (
          <tr
            key={`${h.ticker || h.name}-${i}`}
            style={{ borderBottom: "1px solid #0a1a0a" }}
            onMouseEnter={(e) => (e.currentTarget.style.background = "#030603")}
            onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
          >
            <td style={{ padding: "10px 12px", fontSize: "12px", color: "var(--green)", fontWeight: 600 }}>
              {h.ticker || "--"}
            </td>
            <td style={{ padding: "10px 12px", fontSize: "11px", color: "var(--text-primary)" }}>
              {h.name}
            </td>
            <td style={{ padding: "10px 12px", fontSize: "12px", color: "var(--text-primary)", fontFamily: "monospace", textAlign: "right" }}>
              {fmt(h.value)}
            </td>
            <td style={{ padding: "10px 12px", textAlign: "right" }}>
              {h.gain_loss !== null ? (
                <span style={{ fontSize: "12px", fontFamily: "monospace", color: gainColor(h.gain_loss) }}>
                  {h.gain_loss >= 0 ? "+" : ""}{fmt(h.gain_loss).replace("$", "$")}
                  <span style={{ fontSize: "10px", marginLeft: "4px", opacity: 0.7 }}>
                    {h.gain_loss_pct !== null ? fmtPct(h.gain_loss_pct) : ""}
                  </span>
                </span>
              ) : (
                <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>--</span>
              )}
            </td>
            <td style={{ padding: "10px 12px", textAlign: "right" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: "6px" }}>
                <div
                  style={{
                    width: "40px",
                    height: "4px",
                    background: "#0a1a0a",
                    overflow: "hidden",
                  }}
                >
                  <div style={{ width: `${Math.min(h.weight, 100)}%`, height: "100%", background: "var(--green)" }} />
                </div>
                <span style={{ fontSize: "11px", fontFamily: "monospace", color: "var(--text-primary)", minWidth: "40px" }}>
                  {h.weight.toFixed(1)}%
                </span>
              </div>
            </td>
            <td style={{ padding: "10px 12px", fontSize: "10px", color: "var(--text-muted)", textAlign: "right", letterSpacing: "0.04em" }}>
              {h.account}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* ── Main Page ───────────────────────────────────────────────── */

export default function Investments() {
  const [sortKey, setSortKey] = useState<SortKey>("value");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [userAge, setUserAge] = useState(28);
  const [analysis, setAnalysis] = useState<PortfolioAnalysis | null>(null);

  const holdingsQ = useHoldings();
  const allocQ = useAllocation(userAge);
  const analysisMut = usePortfolioAnalysis(userAge);
  const syncMut = useSyncInvestments();

  const holdings = holdingsQ.data?.holdings || [];
  const totalValue = holdingsQ.data?.total_portfolio_value || 0;
  const totalGL = holdingsQ.data?.total_gain_loss || 0;
  const totalGLPct = holdingsQ.data?.total_gain_loss_pct || 0;

  const allocation = allocQ.data?.allocation || {};
  const driftExceeded = allocQ.data?.drift_threshold_exceeded || [];

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "desc" ? "asc" : "desc"));
    } else {
      setSortKey(key);
      setSortDir("desc");
    }
  };

  const sortedHoldings = useMemo(() => {
    const sorted = [...holdings];
    sorted.sort((a, b) => {
      let av: number | string, bv: number | string;
      if (sortKey === "name") {
        av = a.name.toLowerCase();
        bv = b.name.toLowerCase();
      } else if (sortKey === "gain_loss") {
        av = a.gain_loss ?? -Infinity;
        bv = b.gain_loss ?? -Infinity;
      } else {
        av = a[sortKey];
        bv = b[sortKey];
      }
      if (av < bv) return sortDir === "asc" ? -1 : 1;
      if (av > bv) return sortDir === "asc" ? 1 : -1;
      return 0;
    });
    return sorted;
  }, [holdings, sortKey, sortDir]);

  const handleAnalyze = () => {
    analysisMut.mutate(undefined, {
      onSuccess: (data) => setAnalysis(data),
    });
  };

  const isEmpty = holdings.length === 0;

  return (
    <div style={{ minHeight: "100vh", background: "var(--bg-page)" }}>
      {/* Header bar */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "6px 20px",
          borderBottom: "1px solid var(--border-subtle)",
        }}
      >
        <span style={{ fontSize: "10px", letterSpacing: "0.1em", color: "var(--text-muted)" }}>
          INVESTMENT PORTFOLIO
        </span>
        <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
          <span style={{ fontSize: "10px", color: "var(--text-muted)", letterSpacing: "0.06em" }}>AGE</span>
          <input
            type="number"
            value={userAge}
            onChange={(e) => setUserAge(Math.max(18, Math.min(100, parseInt(e.target.value) || 28)))}
            style={{
              width: "44px",
              background: "#050505",
              border: "1px solid #1a2a1a",
              color: "var(--text-primary)",
              fontSize: "11px",
              fontFamily: "monospace",
              padding: "2px 6px",
              textAlign: "center",
            }}
          />
          <button
            onClick={() => syncMut.mutate()}
            disabled={syncMut.isPending}
            style={{
              background: "transparent",
              border: "1px solid #1a2a1a",
              color: syncMut.isPending ? "var(--text-muted)" : "var(--green)",
              fontSize: "10px",
              letterSpacing: "0.08em",
              padding: "3px 12px",
              cursor: syncMut.isPending ? "wait" : "pointer",
            }}
          >
            {syncMut.isPending ? "SYNCING..." : "SYNC"}
          </button>
        </div>
      </div>

      {/* Empty state */}
      {isEmpty && !holdingsQ.isLoading && (
        <div style={{ padding: "80px 40px", textAlign: "center" }}>
          <div style={{ fontSize: "13px", color: "var(--text-muted)", marginBottom: "12px" }}>
            NO INVESTMENT ACCOUNTS CONNECTED
          </div>
          <div style={{ fontSize: "11px", color: "#2a3a2a", maxWidth: "400px", margin: "0 auto", lineHeight: 1.6 }}>
            Connect a brokerage or retirement account via Plaid to see your investment portfolio,
            asset allocation, and AI-powered analysis.
          </div>
          <div style={{ fontSize: "10px", color: "#1a2a1a", marginTop: "16px" }}>
            Ensure the Investments product is enabled in your Plaid dashboard.
          </div>
        </div>
      )}

      {holdingsQ.isLoading && (
        <div style={{ padding: "80px 40px", textAlign: "center", color: "var(--text-muted)", fontSize: "11px" }}>
          LOADING PORTFOLIO...
        </div>
      )}

      {!isEmpty && (
        <div style={{ padding: "0 20px 40px" }}>
          {/* ── Summary Cards ──────────────────────────────────────── */}
          <div
            style={{
              display: "flex",
              gap: "24px",
              padding: "20px 0",
              borderBottom: "1px solid var(--border-subtle)",
            }}
          >
            <div>
              <div style={{ fontSize: "10px", letterSpacing: "0.1em", color: "var(--text-muted)", marginBottom: "4px" }}>
                TOTAL VALUE
              </div>
              <div style={{ fontSize: "26px", fontFamily: "monospace", color: "var(--text-primary)", fontWeight: 600 }}>
                {fmt(totalValue)}
              </div>
            </div>
            <div>
              <div style={{ fontSize: "10px", letterSpacing: "0.1em", color: "var(--text-muted)", marginBottom: "4px" }}>
                TOTAL GAIN/LOSS
              </div>
              <div style={{ fontSize: "26px", fontFamily: "monospace", color: gainColor(totalGL), fontWeight: 600 }}>
                {totalGL >= 0 ? "+" : ""}{fmt(totalGL)}
                <span style={{ fontSize: "14px", marginLeft: "8px", opacity: 0.8 }}>
                  ({fmtPct(totalGLPct)})
                </span>
              </div>
            </div>
          </div>

          {/* ── Asset Allocation ───────────────────────────────────── */}
          <div style={{ padding: "20px 0", borderBottom: "1px solid var(--border-subtle)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
              <span style={{ fontSize: "11px", letterSpacing: "0.1em", color: "var(--text-muted)" }}>
                ASSET ALLOCATION
              </span>
              <span style={{ fontSize: "10px", color: "var(--text-muted)", letterSpacing: "0.06em" }}>
                TARGET (AGE-BASED: {userAge})
              </span>
            </div>

            {Object.entries(allocation).map(([cls, data]) => (
              <AllocationBar
                key={cls}
                label={ASSET_CLASS_LABELS[cls] || cls}
                pct={data.pct}
                target={data.target}
                driftExceeded={driftExceeded.includes(cls)}
              />
            ))}

            {allocQ.data?.rebalancing_needed && (
              <div
                style={{
                  marginTop: "8px",
                  padding: "8px 12px",
                  background: "#1a1500",
                  border: "1px solid #3a2a00",
                  fontSize: "11px",
                  color: "var(--amber)",
                  letterSpacing: "0.04em",
                }}
              >
                REBALANCING RECOMMENDED — {driftExceeded.map((d) => ASSET_CLASS_LABELS[d] || d).join(", ")} exceed{driftExceeded.length === 1 ? "s" : ""} drift threshold
              </div>
            )}
          </div>

          {/* ── Holdings Table ─────────────────────────────────────── */}
          <div style={{ padding: "20px 0", borderBottom: "1px solid var(--border-subtle)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
              <span style={{ fontSize: "11px", letterSpacing: "0.1em", color: "var(--text-muted)" }}>
                HOLDINGS ({holdings.length})
              </span>
            </div>

            <HoldingsTable
              holdings={sortedHoldings}
              sortKey={sortKey}
              sortDir={sortDir}
              onSort={handleSort}
            />
          </div>

          {/* ── AI Portfolio Analysis ──────────────────────────────── */}
          <div style={{ padding: "20px 0" }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "12px",
              }}
            >
              <span style={{ fontSize: "11px", letterSpacing: "0.1em", color: "var(--text-muted)" }}>
                AI PORTFOLIO ANALYSIS
              </span>
              <span style={{ fontSize: "10px", color: "var(--amber)", letterSpacing: "0.06em" }}>
                ● CLAUDE
              </span>
            </div>

            {analysis ? (
              <div>
                {/* Main analysis */}
                <div
                  style={{
                    fontSize: "12px",
                    color: "var(--text-primary)",
                    lineHeight: 1.6,
                    padding: "12px",
                    background: "#050808",
                    border: "1px solid #0f1f0f",
                    marginBottom: "16px",
                  }}
                >
                  "{analysis.analysis}"
                </div>

                {/* Recommendations */}
                {analysis.recommendations.length > 0 && (
                  <div style={{ marginBottom: "16px" }}>
                    <div style={{ fontSize: "10px", letterSpacing: "0.1em", color: "var(--text-muted)", marginBottom: "8px" }}>
                      RECOMMENDATIONS
                    </div>
                    {analysis.recommendations.map((r, i) => (
                      <div
                        key={i}
                        style={{
                          fontSize: "11px",
                          color: "var(--text-primary)",
                          padding: "6px 0 6px 12px",
                          borderLeft: "2px solid var(--green)",
                          marginBottom: "6px",
                          lineHeight: 1.5,
                        }}
                      >
                        {r}
                      </div>
                    ))}
                  </div>
                )}

                {/* Risk Flags */}
                {analysis.risk_flags.length > 0 && (
                  <div style={{ marginBottom: "16px" }}>
                    <div style={{ fontSize: "10px", letterSpacing: "0.1em", color: "var(--text-muted)", marginBottom: "8px" }}>
                      RISK FLAGS
                    </div>
                    {analysis.risk_flags.map((f, i) => (
                      <div
                        key={i}
                        style={{
                          fontSize: "11px",
                          color: "var(--amber)",
                          padding: "6px 0 6px 12px",
                          borderLeft: "2px solid var(--amber)",
                          marginBottom: "6px",
                          lineHeight: 1.5,
                        }}
                      >
                        {f}
                      </div>
                    ))}
                  </div>
                )}

                <button
                  onClick={handleAnalyze}
                  disabled={analysisMut.isPending}
                  style={{
                    background: "transparent",
                    border: "1px solid var(--border-amber)",
                    color: "var(--amber)",
                    padding: "6px 16px",
                    fontSize: "10px",
                    letterSpacing: "0.1em",
                    cursor: analysisMut.isPending ? "wait" : "pointer",
                    width: "100%",
                  }}
                >
                  REFRESH ANALYSIS
                </button>
              </div>
            ) : (
              <button
                onClick={handleAnalyze}
                disabled={analysisMut.isPending}
                style={{
                  width: "100%",
                  background: analysisMut.isPending ? "#0a0a0a" : "transparent",
                  border: "1px solid var(--border-amber)",
                  color: "var(--amber)",
                  padding: "10px",
                  fontSize: "11px",
                  letterSpacing: "0.1em",
                  cursor: analysisMut.isPending ? "wait" : "pointer",
                }}
              >
                {analysisMut.isPending ? "ANALYZING PORTFOLIO..." : "ASK ABOUT MY PORTFOLIO"}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
