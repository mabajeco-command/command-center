import { useState } from "react";
import { useGoals, useCreateGoal } from "../hooks/useGoals";
import { useNetworthCurrent } from "../hooks/useNetworth";
import { useNavigate } from "react-router-dom";
import type { Goal } from "../services/api";

const fmt = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(n);

const TYPE_COLORS: Record<string, { text: string; border: string; fill: string }> = {
  savings: { text: "#059669", border: "#1a3a1a", fill: "#059669" },
  debt_payoff: { text: "#cc3333", border: "#3a1a1a", fill: "#cc3333" },
  investment: { text: "#d4a010", border: "#2a2000", fill: "#d4a010" },
  emergency_fund: { text: "#059669", border: "#1a3a1a", fill: "#059669" },
};

const TYPE_LABELS: Record<string, string> = {
  savings: "SAVINGS",
  debt_payoff: "DEBT PAYOFF",
  investment: "INVESTMENT",
  emergency_fund: "EMERGENCY",
};

function getStatusLabel(goal: Goal): { label: string; color: string } {
  if (goal.status === "completed") return { label: "COMPLETED", color: "#059669" };
  if (goal.status === "paused") return { label: "PAUSED", color: "#4a6a4a" };
  if (goal.progress_pct >= 75) return { label: "ON TRACK", color: "#059669" };
  if (goal.progress_pct >= 40) return { label: "BEHIND", color: "#d4a010" };
  return { label: "AT RISK", color: "#cc3333" };
}

export default function Goals() {
  const [newGoal, setNewGoal] = useState({ name: "", target_amount: "", target_date: "", goal_type: "savings" });
  const navigate = useNavigate();

  const goals = useGoals();
  const createGoal = useCreateGoal();
  const networth = useNetworthCurrent();

  const allGoals = goals.data ?? [];
  const activeGoals = allGoals.filter((g) => g.status === "active");
  const completedGoals = allGoals.filter((g) => g.status === "completed");
  const onTrackCount = activeGoals.filter((g) => g.progress_pct >= 75).length;
  const behindCount = activeGoals.filter((g) => g.progress_pct < 75 && g.progress_pct >= 40).length;

  const combinedProgress =
    activeGoals.length > 0
      ? activeGoals.reduce((s, g) => s + g.progress_pct, 0) / activeGoals.length
      : 0;

  // Empty state (no accounts)
  const hasAccounts = networth.data &&
    (networth.data.breakdown.assets.length > 0 || networth.data.breakdown.liabilities.length > 0);

  if (networth.isSuccess && !hasAccounts) {
    return (
      <div style={{ padding: "60px 16px", textAlign: "center" }}>
        <div style={{ border: "1px solid #1a3a1a", padding: "40px 20px", maxWidth: "400px", margin: "0 auto" }}>
          <div style={{ fontSize: "12px", letterSpacing: "0.15em", color: "#e8f0e8", marginBottom: "8px" }}>
            NO ACCOUNTS LINKED
          </div>
          <div style={{ fontSize: "10px", color: "#4a6a4a", marginBottom: "16px" }}>
            Connect a bank account in Settings to start tracking your finances.
          </div>
          <button
            onClick={() => navigate("/settings")}
            style={{
              fontSize: "9px",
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
    <div>
      {/* Page header */}
      <div
        style={{
          padding: "8px 16px",
          borderBottom: "1px solid #0f1f0f",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <span style={{ fontSize: "12px", letterSpacing: "0.15em", color: "#e8f0e8" }}>
          GOALS
        </span>
        <span style={{ fontSize: "9px", color: "#4a6a4a" }}>
          {goals.isLoading
            ? "FETCHING..."
            : `${activeGoals.length} ACTIVE · ${completedGoals.length} COMPLETED`}
        </span>
      </div>

      <div style={{ display: "flex" }}>
        {/* Goal grid (2x2) */}
        <div
          style={{
            flex: 1,
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "0",
          }}
        >
          {goals.isLoading && (
            <div
              style={{
                gridColumn: "1 / -1",
                padding: "60px 16px",
                textAlign: "center",
                color: "#4a6a4a",
                fontSize: "10px",
              }}
            >
              FETCHING GOALS...
            </div>
          )}

          {goals.isError && (
            <div
              style={{
                gridColumn: "1 / -1",
                padding: "60px 16px",
                textAlign: "center",
                color: "#cc3333",
                fontSize: "10px",
              }}
            >
              ERROR: FAILED TO LOAD GOALS
            </div>
          )}

          {!goals.isLoading && !goals.isError && activeGoals.map((g) => {
            const typeStyle = TYPE_COLORS[g.goal_type] || TYPE_COLORS.savings;
            const status = getStatusLabel(g);
            const pct = Math.min(g.progress_pct, 100);
            const remaining = g.target_amount - g.current_amount;
            return (
              <div
                key={g.id}
                style={{
                  padding: "12px 14px",
                  borderRight: "1px solid #0f1f0f",
                  borderBottom: "1px solid #0f1f0f",
                }}
              >
                {/* Type badge + status */}
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "6px" }}>
                  <span
                    style={{
                      fontSize: "9px",
                      padding: "2px 6px",
                      color: typeStyle.text,
                      border: `1px solid ${typeStyle.border}`,
                      letterSpacing: "0.08em",
                    }}
                  >
                    {TYPE_LABELS[g.goal_type] || g.goal_type.toUpperCase()}
                  </span>
                  <span style={{ fontSize: "9px", color: status.color, letterSpacing: "0.05em" }}>
                    {status.label}
                  </span>
                </div>

                {/* Name */}
                <div style={{ fontSize: "13px", color: "#e8f0e8", marginBottom: "8px" }}>
                  {g.name}
                </div>

                {/* Percentage + amounts */}
                <div style={{ display: "flex", alignItems: "baseline", gap: "8px", marginBottom: "6px" }}>
                  <span style={{ fontSize: "28px", color: typeStyle.text }}>
                    {pct.toFixed(0)}%
                  </span>
                  <span style={{ fontSize: "10px", color: "#4a6a4a" }}>
                    {fmt(g.current_amount)} / {fmt(g.target_amount)}
                  </span>
                </div>

                {/* Progress bar */}
                <div style={{ height: "5px", background: "#080f08", border: "1px solid #0f1f0f", marginBottom: "8px" }}>
                  <div style={{ height: "100%", width: `${pct}%`, background: typeStyle.fill }} />
                </div>

                {/* Meta row */}
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "9px", color: "#4a6a4a" }}>
                  <span>REMAINING: {fmt(Math.max(remaining, 0))}</span>
                  {g.target_date && (
                    <span>
                      ETA:{" "}
                      {new Date(g.target_date).toLocaleDateString("en-US", {
                        month: "short",
                        year: "numeric",
                      })}
                    </span>
                  )}
                </div>
              </div>
            );
          })}

          {!goals.isLoading && !goals.isError && activeGoals.length === 0 && (
            <div
              style={{
                gridColumn: "1 / -1",
                padding: "60px 16px",
                textAlign: "center",
                color: "#4a6a4a",
                fontSize: "10px",
              }}
            >
              NO ACTIVE GOALS — CREATE ONE TO START TRACKING
            </div>
          )}
        </div>

        {/* Right summary panel */}
        <div style={{ width: "210px", borderLeft: "1px solid #0f1f0f" }}>
          <div
            style={{
              background: "#030303",
              borderBottom: "1px solid #0f1f0f",
              padding: "5px 12px",
              fontSize: "9px",
              letterSpacing: "0.15em",
              color: "#4a6a4a",
            }}
          >
            SUMMARY
          </div>
          <div style={{ padding: "8px 12px" }}>
            <SummaryRow label="ACTIVE" value={String(activeGoals.length)} color="#e8f0e8" />
            <SummaryRow label="ON TRACK" value={String(onTrackCount)} color="#059669" />
            <SummaryRow label="BEHIND" value={String(behindCount)} color="#d4a010" />
            <SummaryRow label="COMPLETED" value={String(completedGoals.length)} color="#059669" />
          </div>

          {/* Combined progress */}
          <div style={{ padding: "4px 12px 8px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "9px", marginBottom: "3px" }}>
              <span style={{ color: "#4a6a4a" }}>OVERALL</span>
              <span style={{ color: "#e8f0e8" }}>{combinedProgress.toFixed(0)}%</span>
            </div>
            <div style={{ height: "5px", background: "#080f08", border: "1px solid #0f1f0f" }}>
              <div style={{ height: "100%", width: `${combinedProgress}%`, background: "#059669" }} />
            </div>
          </div>

          {/* Quick add form */}
          <div
            style={{
              background: "#030303",
              borderBottom: "1px solid #0f1f0f",
              borderTop: "1px solid #0f1f0f",
              padding: "5px 12px",
              fontSize: "9px",
              letterSpacing: "0.15em",
              color: "#4a6a4a",
            }}
          >
            ADD GOAL
          </div>
          <div style={{ padding: "8px 12px" }}>
            <input
              type="text"
              placeholder="GOAL NAME"
              value={newGoal.name}
              onChange={(e) => setNewGoal({ ...newGoal, name: e.target.value })}
              style={{
                width: "100%",
                background: "#000000",
                border: "1px solid #0f1f0f",
                color: "#e8f0e8",
                fontSize: "10px",
                padding: "4px 6px",
                marginBottom: "4px",
              }}
            />
            <input
              type="number"
              placeholder="TARGET AMOUNT"
              value={newGoal.target_amount}
              onChange={(e) => setNewGoal({ ...newGoal, target_amount: e.target.value })}
              style={{
                width: "100%",
                background: "#000000",
                border: "1px solid #0f1f0f",
                color: "#e8f0e8",
                fontSize: "10px",
                padding: "4px 6px",
                marginBottom: "4px",
              }}
            />
            <input
              type="date"
              value={newGoal.target_date}
              onChange={(e) => setNewGoal({ ...newGoal, target_date: e.target.value })}
              style={{
                width: "100%",
                background: "#000000",
                border: "1px solid #0f1f0f",
                color: "#e8f0e8",
                fontSize: "10px",
                padding: "4px 6px",
                marginBottom: "4px",
              }}
            />
            <select
              value={newGoal.goal_type}
              onChange={(e) => setNewGoal({ ...newGoal, goal_type: e.target.value })}
              style={{
                width: "100%",
                background: "#000000",
                border: "1px solid #0f1f0f",
                color: "#e8f0e8",
                fontSize: "10px",
                padding: "4px 6px",
                marginBottom: "6px",
              }}
            >
              <option value="savings">SAVINGS</option>
              <option value="debt_payoff">DEBT PAYOFF</option>
              <option value="investment">INVESTMENT</option>
              <option value="emergency_fund">EMERGENCY FUND</option>
            </select>
            <button
              onClick={() => {
                if (!newGoal.name || !newGoal.target_amount) return;
                const data: { name: string; goal_type: string; target_amount: number; target_date?: string } = {
                  name: newGoal.name,
                  goal_type: newGoal.goal_type,
                  target_amount: parseFloat(newGoal.target_amount),
                };
                if (newGoal.target_date) data.target_date = newGoal.target_date;
                createGoal.mutate(data, {
                  onSuccess: () => {
                    setNewGoal({ name: "", target_amount: "", target_date: "", goal_type: "savings" });
                  },
                });
              }}
              disabled={createGoal.isPending || !newGoal.name || !newGoal.target_amount}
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
              {createGoal.isPending ? "CREATING..." : "+ CREATE GOAL"}
            </button>
            {createGoal.isError && (
              <div style={{ fontSize: "9px", color: "#cc3333", marginTop: "4px" }}>
                ERROR: FAILED TO CREATE GOAL
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function SummaryRow({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "10px", marginBottom: "4px" }}>
      <span style={{ color: "#4a6a4a" }}>{label}</span>
      <span style={{ color }}>{value}</span>
    </div>
  );
}
