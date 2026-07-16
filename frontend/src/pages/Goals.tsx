import { useState, useRef, useEffect } from "react";
import { useGoals, useCreateGoal, useDeleteGoal } from "../hooks/useGoals";
import { useBudgetSummary, useCreateBudget, useUpdateBudget, useDeleteBudget } from "../hooks/useBudgets";
import { useNetworthCurrent } from "../hooks/useNetworth";
import { useNavigate } from "react-router-dom";
import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer,
  ReferenceLine, Area, ComposedChart,
} from "recharts";
import type { Goal, BudgetItem, RetirementProjection } from "../services/api";
import { getRetirementProjection, getRetirementAIAnalysis, getAccountSummary } from "../services/api";
import { CATEGORIES } from "../lib/categories";

const fmt = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(n);

const TYPE_COLORS: Record<string, { text: string; border: string; fill: string }> = {
  savings: { text: "var(--green)", border: "var(--border-active)", fill: "var(--green)" },
  debt_payoff: { text: "var(--red)", border: "var(--border-red)", fill: "var(--red)" },
  investment: { text: "var(--amber)", border: "var(--border-amber)", fill: "var(--amber)" },
  emergency_fund: { text: "var(--green)", border: "var(--border-active)", fill: "var(--green)" },
};

const TYPE_LABELS: Record<string, string> = {
  savings: "SAVINGS",
  debt_payoff: "DEBT PAYOFF",
  investment: "INVESTMENT",
  emergency_fund: "EMERGENCY",
};

function getStatusLabel(goal: Goal): { label: string; color: string } {
  if (goal.status === "completed") return { label: "COMPLETED", color: "var(--green)" };
  if (goal.status === "paused") return { label: "PAUSED", color: "var(--text-muted)" };
  if (goal.progress_pct >= 75) return { label: "ON TRACK", color: "var(--green)" };
  if (goal.progress_pct >= 40) return { label: "BEHIND", color: "var(--amber)" };
  return { label: "AT RISK", color: "var(--red)" };
}

const STATUS_COLOR: Record<string, string> = {
  ON_TRACK: "var(--green)",
  WARNING: "var(--amber)",
  EXCEEDED: "var(--red)",
};

export default function Goals() {
  const [tab, setTab] = useState<"goals" | "budgets" | "retirement">("goals");
  const [newGoal, setNewGoal] = useState({ name: "", target_amount: "", target_date: "", goal_type: "savings" });
  const [newBudget, setNewBudget] = useState({ category: "", monthly_limit: "" });
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editLimit, setEditLimit] = useState("");
  const [hoveredBudgetId, setHoveredBudgetId] = useState<number | null>(null);
  const navigate = useNavigate();

  // Retirement state
  const [retInputs, setRetInputs] = useState({
    current_age: "",
    retirement_age: "65",
    current_savings: "",
    monthly_contribution: "",
    expected_return: "7.0",
    monthly_budget: "",
  });
  const [retProjection, setRetProjection] = useState<RetirementProjection | null>(null);
  const [retLoading, setRetLoading] = useState(false);
  const [retError, setRetError] = useState("");
  const [retAI, setRetAI] = useState("");
  const [retAILoading, setRetAILoading] = useState(false);
  const [retSavingsLoaded, setRetSavingsLoaded] = useState(false);
  const retAIRef = useRef<HTMLDivElement>(null!);

  const goals = useGoals();
  const createGoal = useCreateGoal();
  const deleteGoalMut = useDeleteGoal();
  const networth = useNetworthCurrent();
  const budgetSummary = useBudgetSummary();
  const createBudgetMut = useCreateBudget();
  const updateBudgetMut = useUpdateBudget();
  const deleteBudgetMut = useDeleteBudget();

  const allGoals = goals.data ?? [];
  const activeGoals = allGoals.filter((g) => g.status === "active");
  const completedGoals = allGoals.filter((g) => g.status === "completed");
  const onTrackCount = activeGoals.filter((g) => g.progress_pct >= 75).length;
  const behindCount = activeGoals.filter((g) => g.progress_pct < 75 && g.progress_pct >= 40).length;

  const combinedProgress =
    activeGoals.length > 0
      ? activeGoals.reduce((s, g) => s + g.progress_pct, 0) / activeGoals.length
      : 0;

  const hasAccounts = networth.data &&
    (networth.data.breakdown.assets.length > 0 || networth.data.breakdown.liabilities.length > 0);

  // Budget data
  const bs = budgetSummary.data;
  const budgetsList = bs?.budgets ?? [];
  const existingCategories = new Set(budgetsList.map((b) => b.category));
  const availableCategories = CATEGORIES.filter((c) => !existingCategories.has(c));

  // Keep the new-budget category pinned to a selectable (not-yet-budgeted) option
  useEffect(() => {
    if (availableCategories.length > 0 && !availableCategories.includes(newBudget.category)) {
      setNewBudget((prev) => ({ ...prev, category: availableCategories[0] }));
    }
  }, [availableCategories, newBudget.category]);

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
    <div>
      {/* Page header with tabs */}
      <div
        style={{
          padding: "8px 16px",
          borderBottom: "1px solid var(--border-default)",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <div style={{ display: "flex", gap: "16px", alignItems: "center" }}>
          <span
            onClick={() => setTab("goals")}
            style={{
              fontSize: "12px",
              letterSpacing: "0.15em",
              color: tab === "goals" ? "var(--text-primary)" : "var(--text-muted)",
              cursor: "pointer",
              borderBottom: tab === "goals" ? "2px solid var(--green)" : "2px solid transparent",
              paddingBottom: "2px",
            }}
          >
            GOALS
          </span>
          <span style={{ color: "var(--border-default)", fontSize: "12px" }}>|</span>
          <span
            onClick={() => setTab("budgets")}
            style={{
              fontSize: "12px",
              letterSpacing: "0.15em",
              color: tab === "budgets" ? "var(--text-primary)" : "var(--text-muted)",
              cursor: "pointer",
              borderBottom: tab === "budgets" ? "2px solid var(--green)" : "2px solid transparent",
              paddingBottom: "2px",
            }}
          >
            BUDGETS
          </span>
          <span style={{ color: "var(--border-default)", fontSize: "12px" }}>|</span>
          <span
            onClick={() => {
              setTab("retirement");
              if (!retSavingsLoaded) {
                setRetSavingsLoaded(true);
                getAccountSummary().then((s) => {
                  setRetInputs((prev) => ({
                    ...prev,
                    current_savings: prev.current_savings || String(Math.max(0, s.total_assets)),
                  }));
                }).catch(() => {});
              }
            }}
            style={{
              fontSize: "12px",
              letterSpacing: "0.15em",
              color: tab === "retirement" ? "var(--text-primary)" : "var(--text-muted)",
              cursor: "pointer",
              borderBottom: tab === "retirement" ? "2px solid var(--green)" : "2px solid transparent",
              paddingBottom: "2px",
            }}
          >
            RETIREMENT
          </span>
        </div>
        <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
          {tab === "goals"
            ? goals.isLoading
              ? "FETCHING..."
              : `${activeGoals.length} ACTIVE · ${completedGoals.length} COMPLETED`
            : tab === "budgets"
            ? budgetSummary.isLoading
              ? "FETCHING..."
              : bs
              ? `ON TRACK ${bs.categories_on_track} · WARNING ${bs.categories_warning} · EXCEEDED ${bs.categories_exceeded}`
              : ""
            : retProjection
            ? retProjection.on_track
              ? "▲ ON TRACK"
              : "▼ BEHIND"
            : "RETIREMENT PROJECTOR"}
        </span>
      </div>

      {tab === "retirement" ? (
        /* ── RETIREMENT TAB ────────────────────────────────────── */
        <RetirementTab
          inputs={retInputs}
          setInputs={setRetInputs}
          projection={retProjection}
          setProjection={setRetProjection}
          loading={retLoading}
          setLoading={setRetLoading}
          error={retError}
          setError={setRetError}
          ai={retAI}
          setAI={setRetAI}
          aiLoading={retAILoading}
          setAILoading={setRetAILoading}
          aiRef={retAIRef}
          navigate={navigate}
        />
      ) : tab === "goals" ? (
        /* ── GOALS TAB ──────────────────────────────────────────── */
        <div style={{ display: "flex" }}>
          <div
            style={{
              flex: 1,
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "0",
            }}
          >
            {goals.isLoading && (
              <div style={{ gridColumn: "1 / -1", padding: "60px 16px", textAlign: "center", color: "var(--text-muted)", fontSize: "12px" }}>
                FETCHING GOALS...
              </div>
            )}

            {goals.isError && (
              <div style={{ gridColumn: "1 / -1", padding: "60px 16px", textAlign: "center", color: "var(--red)", fontSize: "12px" }}>
                ERROR: FAILED TO LOAD GOALS
              </div>
            )}

            {!goals.isLoading && !goals.isError && activeGoals.map((g) => {
              const typeStyle = TYPE_COLORS[g.goal_type] || TYPE_COLORS.savings;
              const status = getStatusLabel(g);
              const pct = Math.min(g.progress_pct, 100);
              const remaining = g.target_amount - g.current_amount;
              const isConfirming = confirmDeleteId === g.id;
              return (
                <div
                  key={g.id}
                  style={{
                    padding: "12px 14px",
                    borderRight: "1px solid var(--border-default)",
                    borderBottom: "1px solid var(--border-default)",
                    position: "relative",
                  }}
                >
                  {/* Delete button */}
                  {!isConfirming && (
                    <button
                      onClick={() => setConfirmDeleteId(g.id)}
                      style={{
                        position: "absolute",
                        top: "8px",
                        right: "10px",
                        fontSize: "11px",
                        color: "var(--red)",
                        background: "transparent",
                        border: "1px solid var(--border-red)",
                        padding: "1px 6px",
                        cursor: "pointer",
                        letterSpacing: "0.05em",
                        opacity: 0.7,
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.opacity = "1")}
                      onMouseLeave={(e) => (e.currentTarget.style.opacity = "0.7")}
                    >
                      ×
                    </button>
                  )}

                  {/* Inline delete confirmation */}
                  {isConfirming && (
                    <div
                      style={{
                        position: "absolute",
                        top: "8px",
                        right: "10px",
                        display: "flex",
                        alignItems: "center",
                        gap: "6px",
                        fontSize: "11px",
                        letterSpacing: "0.05em",
                      }}
                    >
                      <span style={{ color: "var(--red)" }}>CONFIRM DELETE?</span>
                      <button
                        onClick={() => {
                          deleteGoalMut.mutate(g.id, {
                            onSuccess: () => setConfirmDeleteId(null),
                          });
                        }}
                        style={{
                          fontSize: "11px",
                          color: "var(--red)",
                          background: "transparent",
                          border: "1px solid var(--border-red)",
                          padding: "1px 6px",
                          cursor: "pointer",
                        }}
                      >
                        YES
                      </button>
                      <button
                        onClick={() => setConfirmDeleteId(null)}
                        style={{
                          fontSize: "11px",
                          color: "var(--text-muted)",
                          background: "transparent",
                          border: "1px solid var(--border-default)",
                          padding: "1px 6px",
                          cursor: "pointer",
                        }}
                      >
                        NO
                      </button>
                    </div>
                  )}

                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "6px", paddingRight: isConfirming ? "160px" : "24px" }}>
                    <span
                      style={{
                        fontSize: "11px",
                        padding: "2px 6px",
                        color: typeStyle.text,
                        border: `1px solid ${typeStyle.border}`,
                        letterSpacing: "0.08em",
                      }}
                    >
                      {TYPE_LABELS[g.goal_type] || g.goal_type.toUpperCase()}
                    </span>
                    <span style={{ fontSize: "11px", color: status.color, letterSpacing: "0.05em" }}>
                      {status.label}
                    </span>
                  </div>
                  <div style={{ fontSize: "13px", color: "var(--text-primary)", marginBottom: "8px" }}>{g.name}</div>
                  <div style={{ display: "flex", alignItems: "baseline", gap: "8px", marginBottom: "6px" }}>
                    <span style={{ fontSize: "28px", color: typeStyle.text }}>{g.progress_pct.toFixed(0)}%</span>
                    <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                      {fmt(g.current_amount)} / {fmt(g.target_amount)}
                    </span>
                  </div>
                  <div style={{ height: "5px", background: "var(--bar-track)", border: "1px solid var(--border-default)", marginBottom: "8px" }}>
                    <div style={{ height: "100%", width: `${pct}%`, background: typeStyle.fill }} />
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", color: "var(--text-muted)" }}>
                    <span>REMAINING: {fmt(Math.max(remaining, 0))}</span>
                    {g.target_date && (
                      <span>
                        ETA:{" "}
                        {new Date(g.target_date).toLocaleDateString("en-US", { month: "short", year: "numeric" })}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}

            {!goals.isLoading && !goals.isError && activeGoals.length === 0 && (
              <div style={{ gridColumn: "1 / -1", padding: "60px 16px", textAlign: "center", color: "var(--text-muted)", fontSize: "12px" }}>
                NO ACTIVE GOALS — CREATE ONE TO START TRACKING
              </div>
            )}
          </div>

          {/* Right summary panel */}
          <div style={{ width: "210px", borderLeft: "1px solid var(--border-default)" }}>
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
              SUMMARY
            </div>
            <div style={{ padding: "8px 12px" }}>
              <SummaryRow label="ACTIVE" value={String(activeGoals.length)} color="var(--text-primary)" />
              <SummaryRow label="ON TRACK" value={String(onTrackCount)} color="var(--green)" />
              <SummaryRow label="BEHIND" value={String(behindCount)} color="var(--amber)" />
              <SummaryRow label="COMPLETED" value={String(completedGoals.length)} color="var(--green)" />
            </div>

            <div style={{ padding: "4px 12px 8px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", marginBottom: "3px" }}>
                <span style={{ color: "var(--text-muted)" }}>OVERALL</span>
                <span style={{ color: "var(--text-primary)" }}>{combinedProgress.toFixed(0)}%</span>
              </div>
              <div style={{ height: "5px", background: "var(--bar-track)", border: "1px solid var(--border-default)" }}>
                <div style={{ height: "100%", width: `${Math.min(combinedProgress, 100)}%`, background: "var(--green)" }} />
              </div>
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
              ADD GOAL
            </div>
            <div style={{ padding: "8px 12px" }}>
              <input
                type="text"
                placeholder="GOAL NAME"
                value={newGoal.name}
                onChange={(e) => setNewGoal({ ...newGoal, name: e.target.value })}
                style={inputStyle}
              />
              <input
                type="number"
                placeholder="TARGET AMOUNT"
                value={newGoal.target_amount}
                onChange={(e) => setNewGoal({ ...newGoal, target_amount: e.target.value })}
                style={inputStyle}
              />
              <input
                type="date"
                value={newGoal.target_date}
                onChange={(e) => setNewGoal({ ...newGoal, target_date: e.target.value })}
                style={inputStyle}
              />
              <select
                value={newGoal.goal_type}
                onChange={(e) => setNewGoal({ ...newGoal, goal_type: e.target.value })}
                style={{ ...inputStyle, marginBottom: "6px" }}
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
                style={btnStyle}
              >
                {createGoal.isPending ? "CREATING..." : "+ CREATE GOAL"}
              </button>
              {createGoal.isError && (
                <div style={{ fontSize: "11px", color: "var(--red)", marginTop: "4px" }}>
                  ERROR: FAILED TO CREATE GOAL
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* ── BUDGETS TAB ────────────────────────────────────────── */
        <div>
          {/* Add budget bar */}
          <div
            style={{
              padding: "8px 16px",
              borderBottom: "1px solid var(--border-default)",
              display: "flex",
              alignItems: "center",
              gap: "8px",
            }}
          >
            <span style={{ fontSize: "11px", color: "var(--text-muted)", letterSpacing: "0.1em" }}>CATEGORY</span>
            <select
              value={newBudget.category}
              onChange={(e) => setNewBudget({ ...newBudget, category: e.target.value })}
              style={{ ...inputStyle, width: "140px", marginBottom: 0 }}
            >
              {availableCategories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <span style={{ fontSize: "11px", color: "var(--text-muted)", letterSpacing: "0.1em" }}>LIMIT</span>
            <input
              type="number"
              placeholder="$0"
              value={newBudget.monthly_limit}
              onChange={(e) => setNewBudget({ ...newBudget, monthly_limit: e.target.value })}
              style={{ ...inputStyle, width: "100px", marginBottom: 0 }}
            />
            <button
              onClick={() => {
                if (!newBudget.monthly_limit || !availableCategories.includes(newBudget.category)) return;
                createBudgetMut.mutate(
                  { category: newBudget.category, monthly_limit: parseFloat(newBudget.monthly_limit) },
                  {
                    onSuccess: () => {
                      // Category is re-pinned by the effect once the budget list refreshes
                      setNewBudget((prev) => ({ ...prev, monthly_limit: "" }));
                    },
                  }
                );
              }}
              disabled={
                createBudgetMut.isPending ||
                !newBudget.monthly_limit ||
                !availableCategories.includes(newBudget.category)
              }
              style={{ ...btnStyle, width: "auto", padding: "4px 12px" }}
            >
              {createBudgetMut.isPending ? "ADDING..." : "+ ADD"}
            </button>
            {createBudgetMut.isError && (
              <span style={{ fontSize: "11px", color: "var(--red)" }}>ERROR</span>
            )}
          </div>

          {/* Budget header row */}
          <div
            style={{
              background: "var(--bg-panel)",
              padding: "5px 16px",
              borderBottom: "1px solid var(--border-default)",
              display: "grid",
              gridTemplateColumns: "140px 100px 100px 100px 90px 1fr 40px",
              gap: "8px",
              fontSize: "11px",
              letterSpacing: "0.1em",
              color: "var(--text-muted)",
            }}
          >
            <span>CATEGORY</span>
            <span>LIMIT</span>
            <span>SPENT</span>
            <span>REMAINING</span>
            <span>STATUS</span>
            <span>PACE</span>
            <span></span>
          </div>

          {/* Budget rows */}
          {budgetSummary.isLoading ? (
            <div style={{ padding: "40px 16px", textAlign: "center", color: "var(--text-muted)", fontSize: "12px" }}>
              FETCHING BUDGETS...
            </div>
          ) : budgetSummary.isError ? (
            <div style={{ padding: "40px 16px", textAlign: "center", color: "var(--red)", fontSize: "12px" }}>
              ERROR: FAILED TO LOAD BUDGETS
            </div>
          ) : budgetsList.length === 0 ? (
            <div style={{ padding: "40px 16px", textAlign: "center", color: "var(--text-muted)", fontSize: "12px" }}>
              NO BUDGETS SET — ADD ONE TO START TRACKING SPENDING LIMITS
            </div>
          ) : (
            budgetsList.map((b) => (
              <BudgetRow
                key={b.id}
                budget={b}
                isEditing={editingId === b.id}
                editLimit={editLimit}
                isHovered={hoveredBudgetId === b.id}
                onHover={(h) => setHoveredBudgetId(h ? b.id : null)}
                onStartEdit={() => {
                  setEditingId(b.id);
                  setEditLimit(String(b.monthly_limit));
                }}
                onEditChange={setEditLimit}
                onSaveEdit={() => {
                  if (!editLimit) return;
                  updateBudgetMut.mutate(
                    { id: b.id, data: { monthly_limit: parseFloat(editLimit) } },
                    { onSuccess: () => setEditingId(null) }
                  );
                }}
                onCancelEdit={() => setEditingId(null)}
                onDelete={() => deleteBudgetMut.mutate(b.id)}
              />
            ))
          )}

          {/* Unbudgeted spending */}
          {bs && bs.unbudgeted_spending > 0 && (
            <div
              style={{
                padding: "8px 16px",
                borderTop: "1px solid var(--border-default)",
                fontSize: "12px",
                color: "var(--text-muted)",
              }}
            >
              <span style={{ letterSpacing: "0.1em", fontSize: "11px" }}>UNBUDGETED SPENDING: </span>
              <span style={{ color: "var(--amber)" }}>{fmt(bs.unbudgeted_spending)}</span>
              {bs.unbudgeted_categories.length > 0 && (
                <span style={{ marginLeft: "12px" }}>
                  {bs.unbudgeted_categories.map((c) => `${c.category} (${fmt(c.spent)})`).join(", ")}
                </span>
              )}
            </div>
          )}

          {/* Summary bar */}
          {bs && budgetsList.length > 0 && (
            <div
              style={{
                padding: "8px 16px",
                borderTop: "1px solid var(--border-default)",
                display: "flex",
                gap: "24px",
                fontSize: "12px",
              }}
            >
              <span style={{ color: "var(--text-muted)" }}>
                TOTAL BUDGETED: <span style={{ color: "var(--text-primary)" }}>{fmt(bs.total_budgeted)}</span>
              </span>
              <span style={{ color: "var(--text-muted)" }}>
                TOTAL SPENT: <span style={{ color: "var(--text-primary)" }}>{fmt(bs.total_spent)}</span>
              </span>
              <span style={{ color: "var(--text-muted)" }}>
                REMAINING: <span style={{ color: bs.total_remaining >= 0 ? "var(--green)" : "var(--red)" }}>{fmt(bs.total_remaining)}</span>
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Sub-components ──────────────────────────────────────────────────

function RetirementTab({
  inputs,
  setInputs,
  projection,
  setProjection,
  loading,
  setLoading,
  error,
  setError,
  ai,
  setAI,
  aiLoading,
  setAILoading,
  aiRef,
  navigate,
}: {
  inputs: { current_age: string; retirement_age: string; current_savings: string; monthly_contribution: string; expected_return: string; monthly_budget: string };
  setInputs: React.Dispatch<React.SetStateAction<typeof inputs>>;
  projection: RetirementProjection | null;
  setProjection: (p: RetirementProjection | null) => void;
  loading: boolean;
  setLoading: (b: boolean) => void;
  error: string;
  setError: (s: string) => void;
  ai: string;
  setAI: (s: string) => void;
  aiLoading: boolean;
  setAILoading: (b: boolean) => void;
  aiRef: React.RefObject<HTMLDivElement>;
  navigate: (path: string) => void;
}) {
  const canCalculate =
    inputs.current_age && inputs.retirement_age && inputs.current_savings &&
    inputs.monthly_contribution && inputs.expected_return && inputs.monthly_budget;

  const handleCalculate = async () => {
    if (!canCalculate) return;
    setLoading(true);
    setError("");
    setAI("");
    try {
      const data = {
        current_age: parseInt(inputs.current_age),
        retirement_age: parseInt(inputs.retirement_age),
        current_savings: parseFloat(inputs.current_savings),
        monthly_contribution: parseFloat(inputs.monthly_contribution),
        expected_annual_return: parseFloat(inputs.expected_return) / 100,
        retirement_monthly_expense: parseFloat(inputs.monthly_budget),
      };
      const result = await getRetirementProjection(data);
      setProjection(result);

      // Auto-fetch AI analysis
      setAILoading(true);
      try {
        const aiResult = await getRetirementAIAnalysis({
          ...data,
          total_at_retirement: result.total_at_retirement,
          required_nest_egg: result.required_nest_egg,
          on_track: result.on_track,
          shortfall: result.shortfall,
          current_monthly_contribution_result: result.current_monthly_contribution,
          needed_monthly_contribution: result.needed_monthly_contribution,
          contribution_gap: result.contribution_gap,
        });
        setAI(aiResult.analysis);
        setTimeout(() => aiRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
      } catch {
        setAI("Failed to load AI analysis.");
      } finally {
        setAILoading(false);
      }
    } catch (e: any) {
      setError(e.response?.data?.detail || "Failed to calculate projection.");
    } finally {
      setLoading(false);
    }
  };

  const surplus = projection ? projection.total_at_retirement - projection.required_nest_egg : 0;

  return (
    <div style={{ padding: "16px" }}>
      <div style={{ fontSize: "11px", letterSpacing: "0.15em", color: "var(--text-muted)", marginBottom: "16px" }}>
        RETIREMENT PROJECTOR
      </div>

      <div style={{ display: "flex", gap: "24px", marginBottom: "24px" }}>
        {/* Inputs */}
        <div style={{ width: "240px" }}>
          <div style={{ fontSize: "11px", letterSpacing: "0.1em", color: "var(--text-muted)", marginBottom: "8px" }}>INPUTS</div>
          <RetInput label="CURRENT AGE" value={inputs.current_age} onChange={(v) => setInputs({ ...inputs, current_age: v })} />
          <RetInput label="RETIREMENT AGE" value={inputs.retirement_age} onChange={(v) => setInputs({ ...inputs, retirement_age: v })} />
          <RetInput label="CURRENT SAVINGS" value={inputs.current_savings} onChange={(v) => setInputs({ ...inputs, current_savings: v })} prefix="$" />
          <RetInput label="MONTHLY CONTRIBUTION" value={inputs.monthly_contribution} onChange={(v) => setInputs({ ...inputs, monthly_contribution: v })} prefix="$" />
          <RetInput label="EXPECTED RETURN" value={inputs.expected_return} onChange={(v) => setInputs({ ...inputs, expected_return: v })} suffix="%" />
          <RetInput label="MONTHLY BUDGET (RETIREMENT)" value={inputs.monthly_budget} onChange={(v) => setInputs({ ...inputs, monthly_budget: v })} prefix="$" />

          <button
            onClick={handleCalculate}
            disabled={loading || !canCalculate}
            style={{
              ...btnStyle,
              marginTop: "8px",
              opacity: canCalculate ? 1 : 0.5,
            }}
          >
            {loading ? "CALCULATING..." : "CALCULATE"}
          </button>
          {error && <div style={{ fontSize: "11px", color: "var(--red)", marginTop: "4px" }}>{error}</div>}
        </div>

        {/* Projection Summary */}
        {projection && (
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: "11px", letterSpacing: "0.1em", color: "var(--text-muted)", marginBottom: "8px" }}>
              PROJECTION SUMMARY
            </div>

            <div style={{ display: "flex", gap: "24px", marginBottom: "16px" }}>
              <div>
                <div style={{ fontSize: "11px", color: "var(--text-muted)", marginBottom: "2px" }}>
                  AT RETIREMENT ({inputs.retirement_age})
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <span style={{ fontSize: "28px", color: "var(--text-primary)" }}>
                    {fmt(projection.total_at_retirement)}
                  </span>
                  <span style={{
                    fontSize: "11px",
                    letterSpacing: "0.08em",
                    color: projection.on_track ? "var(--green)" : "var(--red)",
                    padding: "2px 6px",
                    border: `1px solid ${projection.on_track ? "var(--border-active)" : "var(--border-red)"}`,
                  }}>
                    {projection.on_track ? "▲ ON TRACK" : "▼ BEHIND"}
                  </span>
                </div>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "16px" }}>
              <div>
                <div style={{ fontSize: "11px", color: "var(--text-muted)", marginBottom: "2px" }}>REQUIRED (4% RULE)</div>
                <div style={{ fontSize: "16px", color: "var(--text-primary)" }}>{fmt(projection.required_nest_egg)}</div>
              </div>
              <div>
                <div style={{ fontSize: "11px", color: "var(--text-muted)", marginBottom: "2px" }}>
                  {surplus >= 0 ? "SURPLUS" : "SHORTFALL"}
                </div>
                <div style={{ fontSize: "16px", color: surplus >= 0 ? "var(--green)" : "var(--red)" }}>
                  {surplus >= 0 ? "+" : "-"}{fmt(Math.abs(surplus))}
                </div>
              </div>
              <div>
                <div style={{ fontSize: "11px", color: "var(--text-muted)", marginBottom: "2px" }}>YEARS TO RETIREMENT</div>
                <div style={{ fontSize: "16px", color: "var(--text-primary)" }}>{projection.years_to_retirement}</div>
              </div>
            </div>

            {projection.contribution_gap > 0 && (
              <div style={{
                marginTop: "12px",
                padding: "6px 10px",
                border: "1px solid var(--border-red)",
                fontSize: "12px",
                color: "var(--red)",
              }}>
                Increase monthly contribution by {fmt(projection.contribution_gap)} to get on track
                <span style={{ color: "var(--text-muted)", marginLeft: "8px" }}>
                  (need {fmt(projection.needed_monthly_contribution)}/mo, currently {fmt(projection.current_monthly_contribution)}/mo)
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Chart */}
      {projection && projection.yearly_projection.length > 0 && (
        <div style={{ marginBottom: "24px" }}>
          <div style={{ fontSize: "11px", letterSpacing: "0.1em", color: "var(--text-muted)", marginBottom: "8px" }}>
            PROJECTION CHART
          </div>
          <div style={{ border: "1px solid var(--border-default)", padding: "12px 8px 4px" }}>
            <ResponsiveContainer width="100%" height={260}>
              <ComposedChart data={projection.yearly_projection}>
                <XAxis
                  dataKey="age"
                  tick={{ fill: "var(--text-muted)", fontSize: 10 }}
                  tickLine={{ stroke: "var(--border-default)" }}
                  axisLine={{ stroke: "var(--border-default)" }}
                />
                <YAxis
                  tickFormatter={(v) =>
                    Math.abs(v) >= 1_000_000
                      ? `$${(v / 1_000_000).toFixed(1)}M`
                      : `$${Math.round(v / 1000)}k`
                  }
                  tick={{ fill: "var(--text-muted)", fontSize: 10 }}
                  tickLine={{ stroke: "var(--border-default)" }}
                  axisLine={{ stroke: "var(--border-default)" }}
                  width={65}
                />
                <Tooltip
                  contentStyle={{
                    background: "var(--bg-page)",
                    border: "1px solid var(--border-active)",
                    fontSize: "11px",
                    color: "var(--text-primary)",
                  }}
                  formatter={(value: number) => [fmt(value), "Balance"]}
                  labelFormatter={(label) => `Age ${label}`}
                />
                <ReferenceLine
                  y={projection.required_nest_egg}
                  stroke="var(--amber)"
                  strokeDasharray="6 4"
                  strokeWidth={1.5}
                  label={{
                    value: `Target: ${fmt(projection.required_nest_egg)}`,
                    position: "right",
                    fill: "var(--amber)",
                    fontSize: 10,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="balance"
                  stroke="none"
                  fill="var(--green)"
                  fillOpacity={0.08}
                />
                <Line
                  type="monotone"
                  dataKey="balance"
                  stroke="var(--green)"
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 3, stroke: "var(--green)", fill: "var(--bg-page)" }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* AI Analysis */}
      {(aiLoading || ai) && (
        <div ref={aiRef} style={{ marginBottom: "16px" }}>
          <div style={{ fontSize: "11px", letterSpacing: "0.1em", color: "var(--text-muted)", marginBottom: "8px" }}>
            AI ANALYSIS
          </div>
          <div style={{
            border: "1px solid var(--border-ai)",
            background: "var(--bg-ai)",
            padding: "12px 14px",
            fontSize: "12px",
            lineHeight: "1.6",
            color: "var(--text-primary)",
          }}>
            {aiLoading ? (
              <span style={{ color: "var(--text-muted)", letterSpacing: "0.1em", fontSize: "11px" }}>
                ADVISOR ANALYZING...
              </span>
            ) : (
              ai
            )}
          </div>
          {ai && !aiLoading && (
            <button
              onClick={() => navigate("/advisor")}
              style={{
                ...btnStyle,
                width: "auto",
                padding: "4px 12px",
                marginTop: "8px",
                color: "var(--amber)",
                border: "1px solid var(--border-ai)",
              }}
            >
              → ASK FOLLOW-UP IN ADVISOR
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function RetInput({
  label,
  value,
  onChange,
  prefix,
  suffix,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  prefix?: string;
  suffix?: string;
}) {
  return (
    <div style={{ marginBottom: "6px" }}>
      <div style={{ fontSize: "11px", color: "var(--text-muted)", marginBottom: "2px", letterSpacing: "0.05em" }}>
        {label}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
        {prefix && <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>{prefix}</span>}
        <input
          type="number"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          style={{ ...inputStyle, marginBottom: 0, flex: 1 }}
        />
        {suffix && <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>{suffix}</span>}
      </div>
    </div>
  );
}

function BudgetRow({
  budget,
  isEditing,
  editLimit,
  isHovered,
  onHover,
  onStartEdit,
  onEditChange,
  onSaveEdit,
  onCancelEdit,
  onDelete,
}: {
  budget: BudgetItem;
  isEditing: boolean;
  editLimit: string;
  isHovered: boolean;
  onHover: (h: boolean) => void;
  onStartEdit: () => void;
  onEditChange: (v: string) => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  onDelete: () => void;
}) {
  const statusColor = STATUS_COLOR[budget.status] || "var(--text-muted)";
  const pct = Math.min(budget.percent_used, 100);

  const paceText =
    budget.status === "EXCEEDED"
      ? `Over by ${fmt(Math.abs(budget.remaining))}`
      : `${fmt(budget.projected_spending)}/mo projected`;

  return (
    <div
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
      style={{
        padding: "6px 16px",
        borderBottom: "1px solid var(--border-subtle)",
        display: "grid",
        gridTemplateColumns: "140px 100px 100px 100px 90px 1fr 40px",
        gap: "8px",
        fontSize: "11px",
        alignItems: "center",
      }}
    >
      <span style={{ color: "var(--text-primary)" }}>{budget.category}</span>
      <span>
        {isEditing ? (
          <span style={{ display: "flex", gap: "4px", alignItems: "center" }}>
            <input
              type="number"
              value={editLimit}
              onChange={(e) => onEditChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") onSaveEdit();
                if (e.key === "Escape") onCancelEdit();
              }}
              autoFocus
              style={{ ...inputStyle, width: "70px", marginBottom: 0, fontSize: "12px" }}
            />
          </span>
        ) : (
          <span
            onClick={onStartEdit}
            style={{ color: "var(--text-primary)", cursor: "pointer" }}
          >
            {fmt(budget.monthly_limit)}
          </span>
        )}
      </span>
      <span style={{ color: "var(--text-primary)" }}>{fmt(budget.spent_this_month)}</span>
      <span style={{ color: budget.remaining >= 0 ? "var(--green)" : "var(--red)" }}>
        {budget.remaining >= 0 ? fmt(budget.remaining) : `-${fmt(Math.abs(budget.remaining))}`}
      </span>
      <span style={{ color: statusColor, fontSize: "11px", letterSpacing: "0.05em" }}>
        {budget.status.replace("_", " ")}
      </span>
      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
        <div style={{ flex: 1, height: "5px", background: "var(--bar-track)", border: "1px solid var(--border-default)" }}>
          <div style={{ height: "100%", width: `${pct}%`, background: statusColor }} />
        </div>
        <span style={{ fontSize: "11px", color: "var(--text-muted)", whiteSpace: "nowrap" }}>{paceText}</span>
      </div>
      <span style={{ textAlign: "center" }}>
        {isHovered && (
          <span
            onClick={onDelete}
            style={{ color: "var(--red)", cursor: "pointer", fontSize: "11px" }}
          >
            ×
          </span>
        )}
      </span>
    </div>
  );
}

function SummaryRow({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", marginBottom: "4px" }}>
      <span style={{ color: "var(--text-muted)" }}>{label}</span>
      <span style={{ color }}>{value}</span>
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  width: "100%",
  background: "var(--bg-page)",
  border: "1px solid var(--border-default)",
  color: "var(--text-primary)",
  fontSize: "12px",
  padding: "4px 6px",
  marginBottom: "4px",
};

const btnStyle: React.CSSProperties = {
  width: "100%",
  fontSize: "11px",
  letterSpacing: "0.1em",
  padding: "5px 0",
  color: "var(--green)",
  border: "1px solid var(--border-active)",
  background: "transparent",
  cursor: "pointer",
};
