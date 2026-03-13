import { useState, useEffect, useCallback } from "react";
import { useDebtSummary } from "../hooks/useDebt";
import { getPayoffPlan, getDebtComparison, updateManualAccount } from "../services/api";
import type { PayoffPlan, DebtComparison, DebtItem } from "../services/api";
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer,
  ReferenceLine,
} from "recharts";
import { useQueryClient } from "@tanstack/react-query";

const fmt = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(n);

const COLORS = [
  "var(--red)", "var(--amber)", "var(--green)", "#6366f1",
  "#ec4899", "#14b8a6", "#f97316", "#8b5cf6",
];

const CATEGORY_LABELS: Record<string, string> = {
  auto: "AUTO LOAN",
  mortgage: "MORTGAGE",
  student: "STUDENT LOAN",
  credit_card: "CREDIT CARD",
  personal: "PERSONAL LOAN",
  other: "OTHER",
};

export default function DebtPayoff() {
  const { data: summary, isLoading, error, refetch: refetchSummary } = useDebtSummary();
  const queryClient = useQueryClient();

  const [strategy, setStrategy] = useState<"avalanche" | "snowball">("avalanche");
  const [extraMonthly, setExtraMonthly] = useState(0);
  const [plan, setPlan] = useState<PayoffPlan | null>(null);
  const [minOnlyPlan, setMinOnlyPlan] = useState<PayoffPlan | null>(null);
  const [comparison, setComparison] = useState<DebtComparison | null>(null);
  const [planLoading, setPlanLoading] = useState(false);

  // Edit debt details modal
  const [editingDebt, setEditingDebt] = useState<DebtItem | null>(null);
  const [editRate, setEditRate] = useState("");
  const [editMinPay, setEditMinPay] = useState("");
  const [saving, setSaving] = useState(false);

  const fetchPlans = useCallback(async () => {
    setPlanLoading(true);
    try {
      const [planResult, minResult, compResult] = await Promise.all([
        getPayoffPlan(extraMonthly, strategy),
        getPayoffPlan(0, strategy),
        getDebtComparison(extraMonthly),
      ]);
      setPlan(planResult);
      setMinOnlyPlan(minResult);
      setComparison(compResult);
    } catch {
      // silent — summary will show debts even if plan fails
    } finally {
      setPlanLoading(false);
    }
  }, [extraMonthly, strategy]);

  // Fetch plans when strategy/extra changes and we have eligible debts
  useEffect(() => {
    if (summary && summary.debts.some((d) => d.interest_rate != null && d.min_payment != null)) {
      fetchPlans();
    }
  }, [summary, fetchPlans]);

  const handleSaveDebtDetails = async () => {
    if (!editingDebt) return;
    setSaving(true);
    try {
      const updates: Record<string, number> = {};
      if (editRate) updates.interest_rate = parseFloat(editRate);
      if (editMinPay) updates.min_payment = parseFloat(editMinPay);
      await updateManualAccount(editingDebt.account_id, updates);
      setEditingDebt(null);
      setEditRate("");
      setEditMinPay("");
      queryClient.invalidateQueries({ queryKey: ["debt-summary"] });
      refetchSummary();
    } catch {
      // silent
    } finally {
      setSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div style={{ padding: 32, color: "var(--text-muted)", letterSpacing: "0.08em", fontSize: 13 }}>
        LOADING DEBT DATA...
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ padding: 32, color: "var(--red)", letterSpacing: "0.08em", fontSize: 13 }}>
        FAILED TO LOAD DEBT DATA
      </div>
    );
  }

  const debts = summary?.debts ?? [];
  const eligibleDebts = debts.filter((d) => d.interest_rate != null && d.min_payment != null);
  const missingDebts = debts.filter((d) => d.interest_rate == null || d.min_payment == null);
  const hasEligible = eligibleDebts.length > 0;

  // Chart data from plan
  const chartData = plan?.monthly_history
    .filter((_, i) => i % 3 === 0 || i === (plan?.monthly_history.length ?? 1) - 1)
    .map((point) => {
      const row: Record<string, number> = { month: point.month };
      point.debts.forEach((d) => {
        row[d.name] = d.remaining;
      });
      return row;
    }) ?? [];

  const debtNames = plan?.debts.map((d) => d.name) ?? [];

  return (
    <div style={{ padding: "24px 32px", maxWidth: 1100 }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 24 }}>
        <div>
          <h1 style={{
            fontSize: 13, letterSpacing: "0.12em", color: "var(--text-primary)",
            margin: 0, fontWeight: 500,
          }}>
            DEBT PAYOFF PLANNER
          </h1>
          <div style={{ fontSize: 11, color: "var(--text-muted)", letterSpacing: "0.08em", marginTop: 4 }}>
            STRATEGIC DEBT ELIMINATION
          </div>
        </div>
        {summary && (
          <div style={{ textAlign: "right" }}>
            <span style={{ fontSize: 11, color: "var(--text-muted)", letterSpacing: "0.08em" }}>TOTAL DEBT </span>
            <span style={{ fontSize: 18, color: "var(--red)", fontWeight: 600, fontFamily: "var(--font-mono, monospace)" }}>
              {fmt(summary.total_debt)}
            </span>
          </div>
        )}
      </div>

      {/* No debts state */}
      {debts.length === 0 && (
        <div style={{
          border: "1px solid var(--border-default)", padding: 40, textAlign: "center",
          background: "var(--bg-panel)",
        }}>
          <div style={{ fontSize: 13, color: "var(--text-muted)", letterSpacing: "0.08em" }}>
            NO LIABILITY ACCOUNTS FOUND
          </div>
          <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 8 }}>
            Add a loan or credit card account to start planning your debt payoff.
          </div>
        </div>
      )}

      {/* Debt list */}
      {debts.length > 0 && (
        <div style={{
          border: "1px solid var(--border-default)", background: "var(--bg-panel)",
          marginBottom: 20,
        }}>
          <div style={{
            padding: "10px 16px", borderBottom: "1px solid var(--border-default)",
            display: "flex", justifyContent: "space-between", alignItems: "center",
          }}>
            <span style={{ fontSize: 11, letterSpacing: "0.1em", color: "var(--text-muted)" }}>YOUR DEBTS</span>
            <span style={{ fontSize: 11, letterSpacing: "0.08em", color: "var(--text-muted)" }}>
              AVG APR: <span style={{ color: "var(--text-primary)" }}>{summary?.avg_interest_rate.toFixed(1)}%</span>
            </span>
          </div>
          {debts.map((debt) => {
            const isMissing = debt.interest_rate == null || debt.min_payment == null;
            return (
              <div
                key={debt.account_id}
                style={{
                  padding: "12px 16px",
                  borderBottom: "1px solid var(--border-default)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  opacity: isMissing ? 0.7 : 1,
                }}
              >
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 13, color: "var(--text-primary)", fontWeight: 500 }}>
                    {debt.name}
                  </div>
                  <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>
                    {CATEGORY_LABELS[debt.category ?? "other"] ?? (debt.category?.toUpperCase() || "OTHER")}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 32, alignItems: "center" }}>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontSize: 14, color: "var(--red)", fontFamily: "var(--font-mono, monospace)" }}>
                      {fmt(debt.balance)}
                    </div>
                  </div>
                  <div style={{ textAlign: "right", minWidth: 60 }}>
                    <div style={{ fontSize: 12, color: "var(--text-primary)" }}>
                      {debt.interest_rate != null ? `${debt.interest_rate.toFixed(2)}%` : "—"}
                    </div>
                    <div style={{ fontSize: 10, color: "var(--text-muted)" }}>APR</div>
                  </div>
                  <div style={{ textAlign: "right", minWidth: 80 }}>
                    <div style={{ fontSize: 12, color: "var(--text-primary)" }}>
                      {debt.min_payment != null ? `${fmt(debt.min_payment)}/mo` : "—"}
                    </div>
                    <div style={{ fontSize: 10, color: "var(--text-muted)" }}>MIN PAYMENT</div>
                  </div>
                  {isMissing && (
                    <button
                      onClick={() => {
                        setEditingDebt(debt);
                        setEditRate(debt.interest_rate != null ? String(debt.interest_rate) : "");
                        setEditMinPay(debt.min_payment != null ? String(debt.min_payment) : "");
                      }}
                      style={{
                        fontSize: 10, letterSpacing: "0.08em", padding: "4px 10px",
                        background: "var(--bg-amber)", border: "1px solid var(--border-amber)",
                        color: "var(--amber-nav)", cursor: "pointer",
                      }}
                    >
                      + ADD DETAILS
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Missing data warning */}
      {missingDebts.length > 0 && (
        <div style={{
          padding: "10px 16px", marginBottom: 20, fontSize: 11, letterSpacing: "0.06em",
          background: "var(--bg-amber)", border: "1px solid var(--border-amber)",
          color: "var(--amber-nav)",
        }}>
          ⚠ {missingDebts.length} debt{missingDebts.length > 1 ? "s" : ""} missing interest rate or minimum payment.
          Click "ADD DETAILS" to include {missingDebts.length > 1 ? "them" : "it"} in your payoff plan.
        </div>
      )}

      {/* Edit debt modal */}
      {editingDebt && (
        <div style={{
          position: "fixed", top: 0, left: 0, right: 0, bottom: 0,
          background: "rgba(0,0,0,0.6)", display: "flex", alignItems: "center",
          justifyContent: "center", zIndex: 1000,
        }}
          onClick={() => setEditingDebt(null)}
        >
          <div
            style={{
              background: "var(--bg-panel)", border: "1px solid var(--border-default)",
              padding: 24, width: 360,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ fontSize: 12, letterSpacing: "0.1em", color: "var(--text-primary)", marginBottom: 16 }}>
              EDIT — {editingDebt.name}
            </div>
            <div style={{ marginBottom: 12 }}>
              <label style={{ fontSize: 10, letterSpacing: "0.08em", color: "var(--text-muted)", display: "block", marginBottom: 4 }}>
                INTEREST RATE (APR %)
              </label>
              <input
                type="number"
                step="0.01"
                value={editRate}
                onChange={(e) => setEditRate(e.target.value)}
                placeholder="e.g. 7.9"
                style={{
                  width: "100%", padding: "8px 10px", fontSize: 13,
                  background: "var(--bg-surface)", border: "1px solid var(--border-default)",
                  color: "var(--text-primary)", boxSizing: "border-box",
                }}
              />
            </div>
            <div style={{ marginBottom: 16 }}>
              <label style={{ fontSize: 10, letterSpacing: "0.08em", color: "var(--text-muted)", display: "block", marginBottom: 4 }}>
                MINIMUM MONTHLY PAYMENT ($)
              </label>
              <input
                type="number"
                step="1"
                value={editMinPay}
                onChange={(e) => setEditMinPay(e.target.value)}
                placeholder="e.g. 1200"
                style={{
                  width: "100%", padding: "8px 10px", fontSize: 13,
                  background: "var(--bg-surface)", border: "1px solid var(--border-default)",
                  color: "var(--text-primary)", boxSizing: "border-box",
                }}
              />
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                onClick={handleSaveDebtDetails}
                disabled={saving || (!editRate && !editMinPay)}
                style={{
                  flex: 1, padding: "8px 0", fontSize: 11, letterSpacing: "0.08em",
                  background: "var(--green)", border: "none", color: "#000",
                  cursor: saving ? "wait" : "pointer", opacity: saving ? 0.6 : 1,
                }}
              >
                {saving ? "SAVING..." : "SAVE"}
              </button>
              <button
                onClick={() => setEditingDebt(null)}
                style={{
                  flex: 1, padding: "8px 0", fontSize: 11, letterSpacing: "0.08em",
                  background: "transparent", border: "1px solid var(--border-default)",
                  color: "var(--text-muted)", cursor: "pointer",
                }}
              >
                CANCEL
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Controls: extra payment + strategy toggle */}
      {hasEligible && (
        <div style={{
          display: "flex", gap: 24, marginBottom: 20, alignItems: "flex-end", flexWrap: "wrap",
        }}>
          {/* Extra monthly payment */}
          <div style={{ flex: 1, minWidth: 240 }}>
            <label style={{ fontSize: 10, letterSpacing: "0.1em", color: "var(--text-muted)", display: "block", marginBottom: 6 }}>
              EXTRA MONTHLY PAYMENT
            </label>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <input
                type="range"
                min={0}
                max={5000}
                step={50}
                value={extraMonthly}
                onChange={(e) => setExtraMonthly(Number(e.target.value))}
                style={{ flex: 1, accentColor: "var(--green)" }}
              />
              <div style={{
                padding: "6px 12px", background: "var(--bg-surface)",
                border: "1px solid var(--border-default)", minWidth: 80, textAlign: "center",
              }}>
                <input
                  type="number"
                  min={0}
                  max={50000}
                  value={extraMonthly}
                  onChange={(e) => setExtraMonthly(Math.max(0, Number(e.target.value)))}
                  style={{
                    width: 70, background: "transparent", border: "none",
                    color: "var(--green)", fontSize: 14, textAlign: "center",
                    fontFamily: "var(--font-mono, monospace)",
                  }}
                />
                <span style={{ fontSize: 10, color: "var(--text-muted)" }}>/mo</span>
              </div>
            </div>
          </div>

          {/* Strategy toggle */}
          <div>
            <label style={{ fontSize: 10, letterSpacing: "0.1em", color: "var(--text-muted)", display: "block", marginBottom: 6 }}>
              STRATEGY
            </label>
            <div style={{ display: "flex", gap: 0 }}>
              {(["avalanche", "snowball"] as const).map((s) => (
                <button
                  key={s}
                  onClick={() => setStrategy(s)}
                  style={{
                    padding: "8px 16px", fontSize: 11, letterSpacing: "0.08em",
                    border: strategy === s
                      ? "1px solid var(--border-active)"
                      : "1px solid var(--border-default)",
                    background: strategy === s ? "var(--bg-active)" : "var(--bg-surface)",
                    color: strategy === s ? "var(--text-primary)" : "var(--text-muted)",
                    cursor: "pointer",
                  }}
                >
                  {s === "avalanche" ? "AVALANCHE" : "SNOWBALL"}
                </button>
              ))}
            </div>
            <div style={{ fontSize: 9, color: "var(--text-muted)", marginTop: 3, letterSpacing: "0.06em" }}>
              {strategy === "avalanche" ? "Highest APR first" : "Smallest balance first"}
            </div>
          </div>
        </div>
      )}

      {/* Payoff plan results */}
      {planLoading && (
        <div style={{ padding: 24, color: "var(--text-muted)", fontSize: 11, letterSpacing: "0.08em" }}>
          CALCULATING PAYOFF PLAN...
        </div>
      )}

      {!planLoading && plan && hasEligible && (
        <>
          {/* Hero stats */}
          <div style={{
            border: "1px solid var(--border-default)", background: "var(--bg-panel)",
            padding: 20, marginBottom: 20,
          }}>
            <div style={{ fontSize: 11, letterSpacing: "0.1em", color: "var(--text-muted)", marginBottom: 16 }}>
              PAYOFF PLAN — {strategy.toUpperCase()}
              {extraMonthly > 0 ? ` + ${fmt(extraMonthly)}/MO EXTRA` : " — MINIMUM PAYMENTS ONLY"}
            </div>
            <div style={{ display: "flex", gap: 40, flexWrap: "wrap" }}>
              <div>
                <div style={{ fontSize: 10, color: "var(--text-muted)", letterSpacing: "0.08em" }}>DEBT FREE DATE</div>
                <div style={{ fontSize: 22, color: "var(--green)", fontWeight: 600 }}>{plan.payoff_date}</div>
                <div style={{ fontSize: 11, color: "var(--text-muted)" }}>({plan.payoff_months} months)</div>
              </div>
              <div>
                <div style={{ fontSize: 10, color: "var(--text-muted)", letterSpacing: "0.08em" }}>TOTAL INTEREST</div>
                <div style={{ fontSize: 22, color: "var(--red)", fontWeight: 600, fontFamily: "var(--font-mono, monospace)" }}>
                  {fmt(plan.total_interest_paid)}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 10, color: "var(--text-muted)", letterSpacing: "0.08em" }}>TOTAL PAID</div>
                <div style={{ fontSize: 22, color: "var(--text-primary)", fontWeight: 600, fontFamily: "var(--font-mono, monospace)" }}>
                  {fmt(plan.total_paid)}
                </div>
              </div>
            </div>

            {/* vs minimum payments */}
            {extraMonthly > 0 && minOnlyPlan && (
              <div style={{
                marginTop: 16, paddingTop: 16, borderTop: "1px solid var(--border-default)",
                fontSize: 11, color: "var(--text-muted)", letterSpacing: "0.06em",
              }}>
                <span style={{ opacity: 0.7 }}>vs. minimum payments only: </span>
                <span style={{ color: "var(--text-primary)" }}>
                  {minOnlyPlan.payoff_date}
                </span>
                <span style={{ color: "var(--red)", marginLeft: 8 }}>
                  (+{minOnlyPlan.payoff_months - plan.payoff_months} months longer)
                </span>
                <span style={{ color: "var(--red)", marginLeft: 12 }}>
                  (+{fmt(minOnlyPlan.total_interest_paid - plan.total_interest_paid)} more in interest)
                </span>
              </div>
            )}
          </div>

          {/* Payoff order */}
          <div style={{
            border: "1px solid var(--border-default)", background: "var(--bg-panel)",
            marginBottom: 20,
          }}>
            <div style={{
              padding: "10px 16px", borderBottom: "1px solid var(--border-default)",
              fontSize: 11, letterSpacing: "0.1em", color: "var(--text-muted)",
            }}>
              PAYOFF ORDER
            </div>
            {plan.debts
              .sort((a, b) => (a.payoff_month ?? 999) - (b.payoff_month ?? 999))
              .map((debt, i) => (
                <div
                  key={debt.account_id}
                  style={{
                    padding: "10px 16px", borderBottom: "1px solid var(--border-default)",
                    display: "flex", justifyContent: "space-between", alignItems: "center",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <span style={{
                      fontSize: 11, color: "var(--text-muted)", width: 20, textAlign: "center",
                    }}>
                      {i + 1}.
                    </span>
                    <span style={{ fontSize: 13, color: "var(--text-primary)" }}>{debt.name}</span>
                  </div>
                  <div style={{ display: "flex", gap: 24, alignItems: "center", fontSize: 12 }}>
                    <span style={{ color: "var(--text-muted)" }}>
                      {fmt(debt.balance)} @ {debt.interest_rate.toFixed(1)}%
                    </span>
                    <span style={{ color: "var(--green)", fontWeight: 500 }}>
                      {debt.payoff_date ? `→ ${debt.payoff_date}` : "—"}
                    </span>
                    <span style={{ color: "var(--red)", fontSize: 11 }}>
                      {fmt(debt.total_interest)} interest
                    </span>
                  </div>
                </div>
              ))}
          </div>

          {/* Strategy comparison */}
          {comparison && (
            <div style={{
              border: "1px solid var(--border-default)", background: "var(--bg-panel)",
              marginBottom: 20,
            }}>
              <div style={{
                padding: "10px 16px", borderBottom: "1px solid var(--border-default)",
                fontSize: 11, letterSpacing: "0.1em", color: "var(--text-muted)",
              }}>
                STRATEGY COMPARISON
              </div>
              <div style={{ padding: 16 }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid var(--border-default)" }}>
                      <th style={{ textAlign: "left", padding: "8px 0", fontSize: 10, letterSpacing: "0.08em", color: "var(--text-muted)" }}></th>
                      <th style={{ textAlign: "right", padding: "8px 0", fontSize: 10, letterSpacing: "0.08em", color: "var(--text-muted)" }}>AVALANCHE</th>
                      <th style={{ textAlign: "right", padding: "8px 0", fontSize: 10, letterSpacing: "0.08em", color: "var(--text-muted)" }}>SNOWBALL</th>
                      <th style={{ textAlign: "right", padding: "8px 0", fontSize: 10, letterSpacing: "0.08em", color: "var(--text-muted)" }}>DIFFERENCE</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr style={{ borderBottom: "1px solid var(--border-default)" }}>
                      <td style={{ padding: "10px 0", color: "var(--text-muted)" }}>Payoff Date</td>
                      <td style={{ padding: "10px 0", textAlign: "right", color: "var(--text-primary)" }}>
                        {comparison.avalanche.payoff_date}
                      </td>
                      <td style={{ padding: "10px 0", textAlign: "right", color: "var(--text-primary)" }}>
                        {comparison.snowball.payoff_date}
                      </td>
                      <td style={{ padding: "10px 0", textAlign: "right", color: comparison.avalanche_faster_months > 0 ? "var(--green)" : "var(--text-muted)" }}>
                        {comparison.avalanche_faster_months > 0
                          ? `${comparison.avalanche_faster_months} mo faster`
                          : comparison.avalanche_faster_months < 0
                            ? `${Math.abs(comparison.avalanche_faster_months)} mo slower`
                            : "Same"
                        }
                      </td>
                    </tr>
                    <tr style={{ borderBottom: "1px solid var(--border-default)" }}>
                      <td style={{ padding: "10px 0", color: "var(--text-muted)" }}>Total Interest</td>
                      <td style={{ padding: "10px 0", textAlign: "right", color: "var(--text-primary)", fontFamily: "var(--font-mono, monospace)" }}>
                        {fmt(comparison.avalanche.total_interest_paid)}
                      </td>
                      <td style={{ padding: "10px 0", textAlign: "right", color: "var(--text-primary)", fontFamily: "var(--font-mono, monospace)" }}>
                        {fmt(comparison.snowball.total_interest_paid)}
                      </td>
                      <td style={{ padding: "10px 0", textAlign: "right", color: comparison.avalanche_saves > 0 ? "var(--green)" : "var(--text-muted)", fontFamily: "var(--font-mono, monospace)" }}>
                        {comparison.avalanche_saves > 0
                          ? `Save ${fmt(comparison.avalanche_saves)}`
                          : comparison.avalanche_saves < 0
                            ? `${fmt(Math.abs(comparison.avalanche_saves))} more`
                            : "Same"
                        }
                      </td>
                    </tr>
                    <tr>
                      <td style={{ padding: "10px 0", color: "var(--text-muted)" }}>Total Paid</td>
                      <td style={{ padding: "10px 0", textAlign: "right", color: "var(--text-primary)", fontFamily: "var(--font-mono, monospace)" }}>
                        {fmt(comparison.avalanche.total_paid)}
                      </td>
                      <td style={{ padding: "10px 0", textAlign: "right", color: "var(--text-primary)", fontFamily: "var(--font-mono, monospace)" }}>
                        {fmt(comparison.snowball.total_paid)}
                      </td>
                      <td style={{ padding: "10px 0", textAlign: "right", color: "var(--text-muted)" }}>—</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Payoff progress chart */}
          {chartData.length > 1 && (
            <div style={{
              border: "1px solid var(--border-default)", background: "var(--bg-panel)",
              padding: 20,
            }}>
              <div style={{ fontSize: 11, letterSpacing: "0.1em", color: "var(--text-muted)", marginBottom: 16 }}>
                PAYOFF PROGRESS
              </div>
              <ResponsiveContainer width="100%" height={300}>
                <AreaChart data={chartData}>
                  <XAxis
                    dataKey="month"
                    tick={{ fill: "var(--text-muted)", fontSize: 10 }}
                    tickLine={false}
                    axisLine={{ stroke: "var(--border-default)" }}
                    label={{
                      value: "MONTHS",
                      position: "insideBottomRight",
                      offset: -5,
                      style: { fontSize: 9, fill: "var(--text-muted)", letterSpacing: "0.08em" },
                    }}
                  />
                  <YAxis
                    tick={{ fill: "var(--text-muted)", fontSize: 10 }}
                    tickLine={false}
                    axisLine={{ stroke: "var(--border-default)" }}
                    tickFormatter={(v: number) => `$${(v / 1000).toFixed(0)}k`}
                  />
                  <Tooltip
                    contentStyle={{
                      background: "var(--bg-surface)",
                      border: "1px solid var(--border-default)",
                      fontSize: 11,
                      color: "var(--text-primary)",
                    }}
                    formatter={(value: number) => fmt(value)}
                    labelFormatter={(label: number) => `Month ${label}`}
                  />
                  {debtNames.map((name, i) => (
                    <Area
                      key={name}
                      type="monotone"
                      dataKey={name}
                      stackId="1"
                      stroke={COLORS[i % COLORS.length]}
                      fill={COLORS[i % COLORS.length]}
                      fillOpacity={0.3}
                    />
                  ))}
                  {plan.payoff_months && (
                    <ReferenceLine
                      x={plan.payoff_months}
                      stroke="var(--green)"
                      strokeDasharray="4 4"
                      label={{
                        value: "DEBT FREE",
                        position: "top",
                        style: { fontSize: 9, fill: "var(--green)", letterSpacing: "0.08em" },
                      }}
                    />
                  )}
                </AreaChart>
              </ResponsiveContainer>
              {/* Legend */}
              <div style={{ display: "flex", gap: 16, marginTop: 12, flexWrap: "wrap" }}>
                {debtNames.map((name, i) => (
                  <div key={name} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <div style={{
                      width: 10, height: 10, background: COLORS[i % COLORS.length],
                      opacity: 0.6,
                    }} />
                    <span style={{ fontSize: 10, color: "var(--text-muted)" }}>{name}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
