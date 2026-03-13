import { useState } from "react";
import { useGoals, useCreateGoal, useDeleteGoal } from "../hooks/useGoals";
import { useBudgetSummary, useCreateBudget, useUpdateBudget, useDeleteBudget } from "../hooks/useBudgets";
import { useNetworthCurrent } from "../hooks/useNetworth";
import { useNavigate } from "react-router-dom";
import type { Goal, BudgetItem } from "../services/api";

const fmt = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(n);

const CATEGORIES = [
  "INCOME", "HOUSING", "FOOD", "TRANSPORT", "SHOPPING",
  "SUBSCRIPTIONS", "HEALTH", "TRAVEL", "INVESTMENT",
  "TRANSFER", "FEES", "OTHER",
];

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

const STATUS_COLOR: Record<string, string> = {
  ON_TRACK: "#059669",
  WARNING: "#d4a010",
  EXCEEDED: "#cc3333",
};

export default function Goals() {
  const [tab, setTab] = useState<"goals" | "budgets">("goals");
  const [newGoal, setNewGoal] = useState({ name: "", target_amount: "", target_date: "", goal_type: "savings" });
  const [newBudget, setNewBudget] = useState({ category: "FOOD", monthly_limit: "" });
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editLimit, setEditLimit] = useState("");
  const [hoveredBudgetId, setHoveredBudgetId] = useState<number | null>(null);
  const navigate = useNavigate();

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

  // Budget data
  const bs = budgetSummary.data;
  const budgetsList = bs?.budgets ?? [];
  const existingCategories = new Set(budgetsList.map((b) => b.category));
  const availableCategories = CATEGORIES.filter((c) => !existingCategories.has(c));

  return (
    <div>
      {/* Page header with tabs */}
      <div
        style={{
          padding: "8px 16px",
          borderBottom: "1px solid #0f1f0f",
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
              color: tab === "goals" ? "#e8f0e8" : "#4a6a4a",
              cursor: "pointer",
              borderBottom: tab === "goals" ? "2px solid #059669" : "2px solid transparent",
              paddingBottom: "2px",
            }}
          >
            GOALS
          </span>
          <span style={{ color: "#0f1f0f", fontSize: "12px" }}>|</span>
          <span
            onClick={() => setTab("budgets")}
            style={{
              fontSize: "12px",
              letterSpacing: "0.15em",
              color: tab === "budgets" ? "#e8f0e8" : "#4a6a4a",
              cursor: "pointer",
              borderBottom: tab === "budgets" ? "2px solid #059669" : "2px solid transparent",
              paddingBottom: "2px",
            }}
          >
            BUDGETS
          </span>
        </div>
        <span style={{ fontSize: "11px", color: "#4a6a4a" }}>
          {tab === "goals"
            ? goals.isLoading
              ? "FETCHING..."
              : `${activeGoals.length} ACTIVE · ${completedGoals.length} COMPLETED`
            : budgetSummary.isLoading
            ? "FETCHING..."
            : bs
            ? `ON TRACK ${bs.categories_on_track} · WARNING ${bs.categories_warning} · EXCEEDED ${bs.categories_exceeded}`
            : ""}
        </span>
      </div>

      {tab === "goals" ? (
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
              <div style={{ gridColumn: "1 / -1", padding: "60px 16px", textAlign: "center", color: "#4a6a4a", fontSize: "12px" }}>
                FETCHING GOALS...
              </div>
            )}

            {goals.isError && (
              <div style={{ gridColumn: "1 / -1", padding: "60px 16px", textAlign: "center", color: "#cc3333", fontSize: "12px" }}>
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
                    borderRight: "1px solid #0f1f0f",
                    borderBottom: "1px solid #0f1f0f",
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
                        color: "#cc3333",
                        background: "transparent",
                        border: "1px solid #3a1a1a",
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
                      <span style={{ color: "#cc3333" }}>CONFIRM DELETE?</span>
                      <button
                        onClick={() => {
                          deleteGoalMut.mutate(g.id, {
                            onSuccess: () => setConfirmDeleteId(null),
                          });
                        }}
                        style={{
                          fontSize: "11px",
                          color: "#cc3333",
                          background: "transparent",
                          border: "1px solid #3a1a1a",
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
                          color: "#4a6a4a",
                          background: "transparent",
                          border: "1px solid #0f1f0f",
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
                  <div style={{ fontSize: "13px", color: "#e8f0e8", marginBottom: "8px" }}>{g.name}</div>
                  <div style={{ display: "flex", alignItems: "baseline", gap: "8px", marginBottom: "6px" }}>
                    <span style={{ fontSize: "28px", color: typeStyle.text }}>{pct.toFixed(0)}%</span>
                    <span style={{ fontSize: "12px", color: "#4a6a4a" }}>
                      {fmt(g.current_amount)} / {fmt(g.target_amount)}
                    </span>
                  </div>
                  <div style={{ height: "5px", background: "#080f08", border: "1px solid #0f1f0f", marginBottom: "8px" }}>
                    <div style={{ height: "100%", width: `${pct}%`, background: typeStyle.fill }} />
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", color: "#4a6a4a" }}>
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
              <div style={{ gridColumn: "1 / -1", padding: "60px 16px", textAlign: "center", color: "#4a6a4a", fontSize: "12px" }}>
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
                fontSize: "11px",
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

            <div style={{ padding: "4px 12px 8px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", marginBottom: "3px" }}>
                <span style={{ color: "#4a6a4a" }}>OVERALL</span>
                <span style={{ color: "#e8f0e8" }}>{combinedProgress.toFixed(0)}%</span>
              </div>
              <div style={{ height: "5px", background: "#080f08", border: "1px solid #0f1f0f" }}>
                <div style={{ height: "100%", width: `${combinedProgress}%`, background: "#059669" }} />
              </div>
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
                <div style={{ fontSize: "11px", color: "#cc3333", marginTop: "4px" }}>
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
              borderBottom: "1px solid #0f1f0f",
              display: "flex",
              alignItems: "center",
              gap: "8px",
            }}
          >
            <span style={{ fontSize: "11px", color: "#4a6a4a", letterSpacing: "0.1em" }}>CATEGORY</span>
            <select
              value={newBudget.category}
              onChange={(e) => setNewBudget({ ...newBudget, category: e.target.value })}
              style={{ ...inputStyle, width: "140px", marginBottom: 0 }}
            >
              {availableCategories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <span style={{ fontSize: "11px", color: "#4a6a4a", letterSpacing: "0.1em" }}>LIMIT</span>
            <input
              type="number"
              placeholder="$0"
              value={newBudget.monthly_limit}
              onChange={(e) => setNewBudget({ ...newBudget, monthly_limit: e.target.value })}
              style={{ ...inputStyle, width: "100px", marginBottom: 0 }}
            />
            <button
              onClick={() => {
                if (!newBudget.monthly_limit) return;
                createBudgetMut.mutate(
                  { category: newBudget.category, monthly_limit: parseFloat(newBudget.monthly_limit) },
                  {
                    onSuccess: () => {
                      setNewBudget({ category: availableCategories[0] || "FOOD", monthly_limit: "" });
                    },
                  }
                );
              }}
              disabled={createBudgetMut.isPending || !newBudget.monthly_limit || availableCategories.length === 0}
              style={{ ...btnStyle, width: "auto", padding: "4px 12px" }}
            >
              {createBudgetMut.isPending ? "ADDING..." : "+ ADD"}
            </button>
            {createBudgetMut.isError && (
              <span style={{ fontSize: "11px", color: "#cc3333" }}>ERROR</span>
            )}
          </div>

          {/* Budget header row */}
          <div
            style={{
              background: "#030303",
              padding: "5px 16px",
              borderBottom: "1px solid #0f1f0f",
              display: "grid",
              gridTemplateColumns: "140px 100px 100px 100px 90px 1fr 40px",
              gap: "8px",
              fontSize: "11px",
              letterSpacing: "0.1em",
              color: "#4a6a4a",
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
            <div style={{ padding: "40px 16px", textAlign: "center", color: "#4a6a4a", fontSize: "12px" }}>
              FETCHING BUDGETS...
            </div>
          ) : budgetSummary.isError ? (
            <div style={{ padding: "40px 16px", textAlign: "center", color: "#cc3333", fontSize: "12px" }}>
              ERROR: FAILED TO LOAD BUDGETS
            </div>
          ) : budgetsList.length === 0 ? (
            <div style={{ padding: "40px 16px", textAlign: "center", color: "#4a6a4a", fontSize: "12px" }}>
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
                borderTop: "1px solid #0f1f0f",
                fontSize: "12px",
                color: "#4a6a4a",
              }}
            >
              <span style={{ letterSpacing: "0.1em", fontSize: "11px" }}>UNBUDGETED SPENDING: </span>
              <span style={{ color: "#d4a010" }}>{fmt(bs.unbudgeted_spending)}</span>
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
                borderTop: "1px solid #0f1f0f",
                display: "flex",
                gap: "24px",
                fontSize: "12px",
              }}
            >
              <span style={{ color: "#4a6a4a" }}>
                TOTAL BUDGETED: <span style={{ color: "#e8f0e8" }}>{fmt(bs.total_budgeted)}</span>
              </span>
              <span style={{ color: "#4a6a4a" }}>
                TOTAL SPENT: <span style={{ color: "#e8f0e8" }}>{fmt(bs.total_spent)}</span>
              </span>
              <span style={{ color: "#4a6a4a" }}>
                REMAINING: <span style={{ color: bs.total_remaining >= 0 ? "#059669" : "#cc3333" }}>{fmt(bs.total_remaining)}</span>
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Sub-components ──────────────────────────────────────────────────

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
  const statusColor = STATUS_COLOR[budget.status] || "#4a6a4a";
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
        borderBottom: "1px solid #080f08",
        display: "grid",
        gridTemplateColumns: "140px 100px 100px 100px 90px 1fr 40px",
        gap: "8px",
        fontSize: "11px",
        alignItems: "center",
      }}
    >
      <span style={{ color: "#e8f0e8" }}>{budget.category}</span>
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
            style={{ color: "#e8f0e8", cursor: "pointer" }}
          >
            {fmt(budget.monthly_limit)}
          </span>
        )}
      </span>
      <span style={{ color: "#e8f0e8" }}>{fmt(budget.spent_this_month)}</span>
      <span style={{ color: budget.remaining >= 0 ? "#059669" : "#cc3333" }}>
        {budget.remaining >= 0 ? fmt(budget.remaining) : `-${fmt(Math.abs(budget.remaining))}`}
      </span>
      <span style={{ color: statusColor, fontSize: "11px", letterSpacing: "0.05em" }}>
        {budget.status.replace("_", " ")}
      </span>
      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
        <div style={{ flex: 1, height: "5px", background: "#080f08", border: "1px solid #0f1f0f" }}>
          <div style={{ height: "100%", width: `${pct}%`, background: statusColor }} />
        </div>
        <span style={{ fontSize: "11px", color: "#4a6a4a", whiteSpace: "nowrap" }}>{paceText}</span>
      </div>
      <span style={{ textAlign: "center" }}>
        {isHovered && (
          <span
            onClick={onDelete}
            style={{ color: "#cc3333", cursor: "pointer", fontSize: "11px" }}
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
      <span style={{ color: "#4a6a4a" }}>{label}</span>
      <span style={{ color }}>{value}</span>
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  width: "100%",
  background: "#000000",
  border: "1px solid #0f1f0f",
  color: "#e8f0e8",
  fontSize: "12px",
  padding: "4px 6px",
  marginBottom: "4px",
};

const btnStyle: React.CSSProperties = {
  width: "100%",
  fontSize: "11px",
  letterSpacing: "0.1em",
  padding: "5px 0",
  color: "#059669",
  border: "1px solid #1a3a1a",
  background: "transparent",
  cursor: "pointer",
};
