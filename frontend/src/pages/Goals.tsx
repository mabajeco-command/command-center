import { useState, useRef, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useGoals, useCreateGoal, useUpdateGoal, useDeleteGoal } from "../hooks/useGoals";
import { useBudgetSummary, useCreateBudget, useUpdateBudget, useDeleteBudget } from "../hooks/useBudgets";
import { useBudgetCoach, useGenerateBudgetCoach } from "../hooks/useBudgetCoach";
import { useNetworthCurrent } from "../hooks/useNetworth";
import { useNavigate } from "react-router-dom";
import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer,
  ReferenceLine, Area, ComposedChart,
} from "recharts";
import type { Goal, BudgetItem, RetirementProjection, AccountDetail } from "../services/api";
import { getRetirementProjection, getRetirementAIAnalysis, getAccountSummary, getAccounts } from "../services/api";
import { CATEGORIES } from "../lib/categories";
import { useResponsive } from "../hooks/useIsMobile";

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
  const [newGoal, setNewGoal] = useState({ name: "", target_amount: "", target_date: "", goal_type: "savings", linked_account_id: "" });
  const [newBudget, setNewBudget] = useState({ category: "", monthly_limit: "" });
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editLimit, setEditLimit] = useState("");
  const [hoveredBudgetId, setHoveredBudgetId] = useState<number | null>(null);
  const navigate = useNavigate();
  const { isMobile, m } = useResponsive();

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
  const updateGoalMut = useUpdateGoal();
  const deleteGoalMut = useDeleteGoal();
  const networth = useNetworthCurrent();

  // Accounts for the "TRACK FROM ACCOUNT" selects (same key as Accounts page).
  const accountsQuery = useQuery({ queryKey: ["accounts"], queryFn: getAccounts });
  const accounts: AccountDetail[] = accountsQuery.data ?? [];

  // Per-card edit state (TRACK FROM ACCOUNT + manual progress)
  const [editingGoalId, setEditingGoalId] = useState<number | null>(null);
  const [editGoalLink, setEditGoalLink] = useState(""); // "" = MANUAL
  const [editGoalAmount, setEditGoalAmount] = useState("");
  const [editGoalError, setEditGoalError] = useState("");

  const startGoalEdit = (g: Goal) => {
    setEditingGoalId(g.id);
    setEditGoalLink(g.linked_account_id != null ? String(g.linked_account_id) : "");
    setEditGoalAmount("");
    setEditGoalError("");
  };

  const saveGoalEdit = (g: Goal) => {
    const newLink = editGoalLink === "" ? null : parseInt(editGoalLink, 10);
    const data: Partial<Goal> = {};
    if (newLink !== (g.linked_account_id ?? null)) data.linked_account_id = newLink;
    // Manual progress only applies when the goal ends up unlinked.
    if (newLink === null && editGoalAmount.trim() !== "") {
      data.current_amount = parseFloat(editGoalAmount);
    }
    if (Object.keys(data).length === 0) {
      setEditingGoalId(null);
      return;
    }
    setEditGoalError("");
    updateGoalMut.mutate(
      { id: g.id, data },
      {
        onSuccess: () => setEditingGoalId(null),
        onError: (err) => {
          const detail = (err as { response?: { data?: { detail?: string } } })
            ?.response?.data?.detail;
          setEditGoalError(detail || "FAILED TO UPDATE GOAL");
        },
      },
    );
  };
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
          <div style={{ fontSize: "12px", letterSpacing: m("0.08em", "0.15em"), color: "var(--text-primary)", marginBottom: "8px" }}>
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
          padding: m("2px 12px 6px", "8px 16px"),
          borderBottom: "1px solid var(--border-default)",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: m("wrap", undefined),
          rowGap: m("2px", undefined),
        }}
      >
        <div style={{ display: "flex", gap: m("12px", "16px"), alignItems: "center" }}>
          <span
            onClick={() => setTab("goals")}
            style={{
              fontSize: "12px",
              letterSpacing: m("0.06em", "0.15em"),
              color: tab === "goals" ? "var(--text-primary)" : "var(--text-muted)",
              cursor: "pointer",
              borderBottom: tab === "goals" ? "2px solid var(--green)" : "2px solid transparent",
              paddingBottom: "2px",
              ...(isMobile ? { paddingTop: "10px", paddingBottom: "6px" } : {}),
            }}
          >
            GOALS
          </span>
          <span style={{ color: "var(--border-default)", fontSize: "12px" }}>|</span>
          <span
            onClick={() => setTab("budgets")}
            style={{
              fontSize: "12px",
              letterSpacing: m("0.06em", "0.15em"),
              color: tab === "budgets" ? "var(--text-primary)" : "var(--text-muted)",
              cursor: "pointer",
              borderBottom: tab === "budgets" ? "2px solid var(--green)" : "2px solid transparent",
              paddingBottom: "2px",
              ...(isMobile ? { paddingTop: "10px", paddingBottom: "6px" } : {}),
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
              letterSpacing: m("0.06em", "0.15em"),
              color: tab === "retirement" ? "var(--text-primary)" : "var(--text-muted)",
              cursor: "pointer",
              borderBottom: tab === "retirement" ? "2px solid var(--green)" : "2px solid transparent",
              paddingBottom: "2px",
              ...(isMobile ? { paddingTop: "10px", paddingBottom: "6px" } : {}),
            }}
          >
            RETIREMENT
          </span>
        </div>
        <span style={{ fontSize: "11px", color: "var(--text-muted)", ...(isMobile ? { width: "100%", letterSpacing: "0.04em" } : {}) }}>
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
          isMobile={isMobile}
        />
      ) : tab === "goals" ? (
        /* ── GOALS TAB ──────────────────────────────────────────── */
        <div style={{ display: "flex", flexDirection: m("column", undefined) }}>
          <div
            style={{
              flex: 1,
              display: "grid",
              gridTemplateColumns: m("1fr", "1fr 1fr"),
              gap: "0",
              minWidth: m(0, undefined),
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
              const isEditingGoal = editingGoalId === g.id;
              const editLinkIsAccount = editGoalLink !== "";
              return (
                <div
                  key={g.id}
                  style={{
                    padding: m("12px", "12px 14px"),
                    borderRight: m("none", "1px solid var(--border-default)"),
                    borderBottom: "1px solid var(--border-default)",
                    position: "relative",
                    minWidth: m(0, undefined),
                  }}
                >
                  {/* Edit + delete buttons */}
                  {!isConfirming && (
                    <div style={isMobile
                      ? { display: "flex", justifyContent: "flex-end", gap: "8px", marginBottom: "8px" }
                      : { position: "absolute", top: "8px", right: "10px", display: "flex", gap: "6px" }}>
                      <button
                        onClick={() => (isEditingGoal ? setEditingGoalId(null) : startGoalEdit(g))}
                        style={{
                          fontSize: "11px",
                          color: "var(--text-muted)",
                          background: "transparent",
                          border: "1px solid var(--border-default)",
                          padding: m("8px 14px", "1px 6px"),
                          cursor: "pointer",
                          letterSpacing: "0.05em",
                          opacity: 0.7,
                          minHeight: m(40, undefined),
                        }}
                        onMouseEnter={(e) => (e.currentTarget.style.opacity = "1")}
                        onMouseLeave={(e) => (e.currentTarget.style.opacity = "0.7")}
                      >
                        {isEditingGoal ? "CANCEL" : "EDIT"}
                      </button>
                      <button
                        onClick={() => setConfirmDeleteId(g.id)}
                        style={{
                          fontSize: "11px",
                          color: "var(--red)",
                          background: "transparent",
                          border: "1px solid var(--border-red)",
                          padding: m("8px 14px", "1px 6px"),
                          cursor: "pointer",
                          letterSpacing: "0.05em",
                          opacity: 0.7,
                          minHeight: m(40, undefined),
                        }}
                        onMouseEnter={(e) => (e.currentTarget.style.opacity = "1")}
                        onMouseLeave={(e) => (e.currentTarget.style.opacity = "0.7")}
                      >
                        ×
                      </button>
                    </div>
                  )}

                  {/* Inline delete confirmation */}
                  {isConfirming && (
                    <div
                      style={isMobile ? {
                        display: "flex",
                        justifyContent: "flex-end",
                        alignItems: "center",
                        gap: "8px",
                        fontSize: "11px",
                        letterSpacing: "0.05em",
                        marginBottom: "8px",
                      } : {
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
                          padding: m("8px 14px", "1px 6px"),
                          minHeight: m(40, undefined),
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
                          padding: m("8px 14px", "1px 6px"),
                          minHeight: m(40, undefined),
                          cursor: "pointer",
                        }}
                      >
                        NO
                      </button>
                    </div>
                  )}

                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "6px", paddingRight: isMobile ? 0 : isConfirming ? "160px" : "96px" }}>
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
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px", flexWrap: "wrap" }}>
                    <span style={{ fontSize: "13px", color: "var(--text-primary)", ...(isMobile ? { overflowWrap: "anywhere", minWidth: 0 } : {}) }}>{g.name}</span>
                    {g.auto_tracked && (
                      <span
                        style={{
                          fontSize: "11px",
                          padding: "1px 6px",
                          color: "var(--green)",
                          border: "1px solid var(--border-active)",
                          letterSpacing: m("0.04em", "0.08em"),
                          ...(isMobile ? { overflowWrap: "anywhere", maxWidth: "100%" } : {}),
                        }}
                      >
                        AUTO · TRACKS {(g.linked_account_name || "ACCOUNT").toUpperCase()}
                      </span>
                    )}
                  </div>
                  <div style={{ display: "flex", alignItems: "baseline", gap: "8px", marginBottom: "6px", flexWrap: m("wrap", undefined) }}>
                    <span style={{ fontSize: "28px", color: typeStyle.text }}>{g.progress_pct.toFixed(0)}%</span>
                    <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                      {fmt(g.current_amount)} / {fmt(g.target_amount)}
                    </span>
                  </div>
                  <div style={{ height: "5px", background: "var(--bar-track)", border: "1px solid var(--border-default)", marginBottom: "8px" }}>
                    <div style={{ height: "100%", width: `${pct}%`, background: typeStyle.fill }} />
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", color: "var(--text-muted)", gap: m("8px", undefined), flexWrap: m("wrap", undefined) }}>
                    <span>REMAINING: {fmt(Math.max(remaining, 0))}</span>
                    {g.target_date && (
                      <span>
                        ETA:{" "}
                        {new Date(g.target_date).toLocaleDateString("en-US", { month: "short", year: "numeric" })}
                      </span>
                    )}
                  </div>

                  {/* Inline edit: account linking + manual progress */}
                  {isEditingGoal && (
                    <div style={{ marginTop: "10px", paddingTop: "8px", borderTop: "1px solid var(--border-subtle)" }}>
                      <div style={{ fontSize: "11px", color: "var(--text-muted)", letterSpacing: m("0.06em", "0.1em"), marginBottom: "2px" }}>
                        TRACK FROM ACCOUNT
                      </div>
                      <select
                        value={editGoalLink}
                        onChange={(e) => {
                          setEditGoalLink(e.target.value);
                          setEditGoalError("");
                        }}
                        style={{ ...inputStyle, marginBottom: "6px", ...(isMobile ? mobileInput : {}) }}
                      >
                        <option value="">MANUAL</option>
                        {accounts.map((a) => (
                          <option key={a.id} value={String(a.id)}>
                            {a.name.toUpperCase()}
                          </option>
                        ))}
                      </select>
                      {editLinkIsAccount ? (
                        <div style={{ fontSize: "11px", color: "var(--text-muted)", marginBottom: "6px", lineHeight: "1.5" }}>
                          PROGRESS SYNCS FROM THE ACCOUNT BALANCE — MANUAL UPDATES ARE DISABLED. UNLINK (MANUAL) TO EDIT PROGRESS.
                        </div>
                      ) : (
                        <>
                          <div style={{ fontSize: "11px", color: "var(--text-muted)", letterSpacing: m("0.06em", "0.1em"), marginBottom: "2px" }}>
                            UPDATE PROGRESS
                          </div>
                          <input
                            type="number"
                            placeholder={`CURRENT: ${fmt(g.current_amount)}`}
                            value={editGoalAmount}
                            onChange={(e) => setEditGoalAmount(e.target.value)}
                            style={{ ...inputStyle, marginBottom: "6px", ...(isMobile ? mobileInput : {}) }}
                          />
                        </>
                      )}
                      <button
                        onClick={() => saveGoalEdit(g)}
                        disabled={updateGoalMut.isPending}
                        style={isMobile ? { ...btnStyle, ...mobileBtn } : btnStyle}
                      >
                        {updateGoalMut.isPending ? "SAVING..." : "SAVE"}
                      </button>
                      {editGoalError && (
                        <div style={{ fontSize: "11px", color: "var(--red)", marginTop: "4px", lineHeight: "1.5" }}>
                          {editGoalError}
                        </div>
                      )}
                    </div>
                  )}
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
          <div style={isMobile ? { width: "100%" } : { width: "210px", borderLeft: "1px solid var(--border-default)" }}>
            <div
              style={{
                background: "var(--bg-panel)",
                borderBottom: "1px solid var(--border-default)",
                padding: m("8px 12px", "5px 12px"),
                fontSize: "11px",
                letterSpacing: m("0.08em", "0.15em"),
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
                padding: m("8px 12px", "5px 12px"),
                fontSize: "11px",
                letterSpacing: m("0.08em", "0.15em"),
                color: "var(--text-muted)",
              }}
            >
              ADD GOAL
            </div>
            <div style={{ padding: m("10px 12px 16px", "8px 12px") }}>
              <input
                type="text"
                placeholder="GOAL NAME"
                value={newGoal.name}
                onChange={(e) => setNewGoal({ ...newGoal, name: e.target.value })}
                style={isMobile ? { ...inputStyle, ...mobileInput } : inputStyle}
              />
              <input
                type="number"
                placeholder="TARGET AMOUNT"
                value={newGoal.target_amount}
                onChange={(e) => setNewGoal({ ...newGoal, target_amount: e.target.value })}
                style={isMobile ? { ...inputStyle, ...mobileInput } : inputStyle}
              />
              <input
                type="date"
                value={newGoal.target_date}
                onChange={(e) => setNewGoal({ ...newGoal, target_date: e.target.value })}
                style={isMobile ? { ...inputStyle, ...mobileInput } : inputStyle}
              />
              <select
                value={newGoal.goal_type}
                onChange={(e) => setNewGoal({ ...newGoal, goal_type: e.target.value })}
                style={{ ...inputStyle, marginBottom: "6px", ...(isMobile ? mobileInput : {}) }}
              >
                <option value="savings">SAVINGS</option>
                <option value="debt_payoff">DEBT PAYOFF</option>
                <option value="investment">INVESTMENT</option>
                <option value="emergency_fund">EMERGENCY FUND</option>
              </select>
              <div style={{ fontSize: "11px", color: "var(--text-muted)", letterSpacing: m("0.06em", "0.1em"), marginBottom: "2px" }}>
                TRACK FROM ACCOUNT
              </div>
              <select
                value={newGoal.linked_account_id}
                onChange={(e) => setNewGoal({ ...newGoal, linked_account_id: e.target.value })}
                style={{ ...inputStyle, marginBottom: "6px", ...(isMobile ? mobileInput : {}) }}
              >
                <option value="">MANUAL</option>
                {accounts.map((a) => (
                  <option key={a.id} value={String(a.id)}>
                    {a.name.toUpperCase()}
                  </option>
                ))}
              </select>
              <button
                onClick={() => {
                  if (!newGoal.name || !newGoal.target_amount) return;
                  const data: {
                    name: string;
                    goal_type: string;
                    target_amount: number;
                    target_date?: string;
                    linked_account_id?: number;
                  } = {
                    name: newGoal.name,
                    goal_type: newGoal.goal_type,
                    target_amount: parseFloat(newGoal.target_amount),
                  };
                  if (newGoal.target_date) data.target_date = newGoal.target_date;
                  if (newGoal.linked_account_id) data.linked_account_id = parseInt(newGoal.linked_account_id, 10);
                  createGoal.mutate(data, {
                    onSuccess: () => {
                      setNewGoal({ name: "", target_amount: "", target_date: "", goal_type: "savings", linked_account_id: "" });
                    },
                  });
                }}
                disabled={createGoal.isPending || !newGoal.name || !newGoal.target_amount}
                style={isMobile ? { ...btnStyle, ...mobileBtn } : btnStyle}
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
              padding: m("10px 12px", "8px 16px"),
              borderBottom: "1px solid var(--border-default)",
              display: "flex",
              alignItems: "center",
              gap: "8px",
              flexWrap: m("wrap", undefined),
            }}
          >
            <span style={{ fontSize: "11px", color: "var(--text-muted)", letterSpacing: m("0.06em", "0.1em"), ...(isMobile ? { width: "64px" } : {}) }}>CATEGORY</span>
            <select
              value={newBudget.category}
              onChange={(e) => setNewBudget({ ...newBudget, category: e.target.value })}
              style={{ ...inputStyle, width: "140px", marginBottom: 0, ...(isMobile ? { ...mobileInput, width: "auto", flex: "1 1 calc(100% - 72px)", minWidth: 0 } : {}) }}
            >
              {availableCategories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <span style={{ fontSize: "11px", color: "var(--text-muted)", letterSpacing: m("0.06em", "0.1em"), ...(isMobile ? { width: "64px" } : {}) }}>LIMIT</span>
            <input
              type="number"
              placeholder="$0"
              value={newBudget.monthly_limit}
              onChange={(e) => setNewBudget({ ...newBudget, monthly_limit: e.target.value })}
              style={{ ...inputStyle, width: "100px", marginBottom: 0, ...(isMobile ? { ...mobileInput, width: "auto", flex: "1 1 0", minWidth: 0 } : {}) }}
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
              style={{ ...btnStyle, width: "auto", padding: m("8px 16px", "4px 12px"), minHeight: m(40, undefined) }}
            >
              {createBudgetMut.isPending ? "ADDING..." : "+ ADD"}
            </button>
            {createBudgetMut.isError && (
              <span style={{ fontSize: "11px", color: "var(--red)" }}>ERROR</span>
            )}
          </div>

          {/* Budget header row (hidden on mobile — rows stack) */}
          {!isMobile && (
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
          )}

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
                isMobile={isMobile}
              />
            ))
          )}

          {/* Unbudgeted spending */}
          {bs && bs.unbudgeted_spending > 0 && (
            <div
              style={{
                padding: m("10px 12px", "8px 16px"),
                borderTop: "1px solid var(--border-default)",
                fontSize: "12px",
                color: "var(--text-muted)",
                ...(isMobile ? { overflowWrap: "anywhere", lineHeight: "1.5" } : {}),
              }}
            >
              <span style={{ letterSpacing: m("0.06em", "0.1em"), fontSize: "11px" }}>UNBUDGETED SPENDING: </span>
              <span style={{ color: "var(--amber)" }}>{fmt(bs.unbudgeted_spending)}</span>
              {bs.unbudgeted_categories.length > 0 && (
                <span style={isMobile ? { display: "block", marginTop: "4px", fontSize: "11px" } : { marginLeft: "12px" }}>
                  {bs.unbudgeted_categories.map((c) => `${c.category} (${fmt(c.spent)})`).join(", ")}
                </span>
              )}
            </div>
          )}

          {/* Summary bar */}
          {bs && budgetsList.length > 0 && (
            <div
              style={{
                padding: m("10px 12px", "8px 16px"),
                borderTop: "1px solid var(--border-default)",
                display: "flex",
                gap: m("4px 16px", "24px"),
                fontSize: "12px",
                flexWrap: m("wrap", undefined),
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

          {/* AI Budget Coach */}
          <BudgetCoachPanel isMobile={isMobile} />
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
  isMobile = false,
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
  isMobile?: boolean;
}) {
  const m = <T,>(mobile: T, desktop: T): T => (isMobile ? mobile : desktop);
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
    <div style={{ padding: m("12px", "16px") }}>
      <div style={{ fontSize: "11px", letterSpacing: m("0.08em", "0.15em"), color: "var(--text-muted)", marginBottom: m("12px", "16px") }}>
        RETIREMENT PROJECTOR
      </div>

      <div style={{ display: "flex", flexDirection: m("column", undefined), gap: "24px", marginBottom: "24px" }}>
        {/* Inputs */}
        <div style={{ width: m("100%", "240px") }}>
          <div style={{ fontSize: "11px", letterSpacing: m("0.06em", "0.1em"), color: "var(--text-muted)", marginBottom: "8px" }}>INPUTS</div>
          <RetInput isMobile={isMobile} label="CURRENT AGE" value={inputs.current_age} onChange={(v) => setInputs({ ...inputs, current_age: v })} />
          <RetInput isMobile={isMobile} label="RETIREMENT AGE" value={inputs.retirement_age} onChange={(v) => setInputs({ ...inputs, retirement_age: v })} />
          <RetInput isMobile={isMobile} label="CURRENT SAVINGS" value={inputs.current_savings} onChange={(v) => setInputs({ ...inputs, current_savings: v })} prefix="$" />
          <RetInput isMobile={isMobile} label="MONTHLY CONTRIBUTION" value={inputs.monthly_contribution} onChange={(v) => setInputs({ ...inputs, monthly_contribution: v })} prefix="$" />
          <RetInput isMobile={isMobile} label="EXPECTED RETURN" value={inputs.expected_return} onChange={(v) => setInputs({ ...inputs, expected_return: v })} suffix="%" />
          <RetInput isMobile={isMobile} label="MONTHLY BUDGET (RETIREMENT)" value={inputs.monthly_budget} onChange={(v) => setInputs({ ...inputs, monthly_budget: v })} prefix="$" />

          <button
            onClick={handleCalculate}
            disabled={loading || !canCalculate}
            style={{
              ...btnStyle,
              ...(isMobile ? mobileBtn : {}),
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
          <div style={{ flex: 1, minWidth: m(0, undefined) }}>
            <div style={{ fontSize: "11px", letterSpacing: m("0.06em", "0.1em"), color: "var(--text-muted)", marginBottom: "8px" }}>
              PROJECTION SUMMARY
            </div>

            <div style={{ display: "flex", gap: "24px", marginBottom: "16px" }}>
              <div>
                <div style={{ fontSize: "11px", color: "var(--text-muted)", marginBottom: "2px" }}>
                  AT RETIREMENT ({inputs.retirement_age})
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: m("wrap", undefined) }}>
                  <span style={{ fontSize: m("24px", "28px"), color: "var(--text-primary)" }}>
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

            <div style={{ display: "grid", gridTemplateColumns: m("1fr 1fr", "1fr 1fr 1fr"), gap: m("12px", "16px") }}>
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
          <div style={{ fontSize: "11px", letterSpacing: m("0.06em", "0.1em"), color: "var(--text-muted)", marginBottom: "8px" }}>
            PROJECTION CHART
          </div>
          <div style={{ border: "1px solid var(--border-default)", padding: "12px 8px 4px" }}>
            <ResponsiveContainer width="100%" height={m(210, 260)}>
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
                  width={m(52, 65)}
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
                    position: m("insideTopLeft", "right"),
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
          <div style={{ fontSize: "11px", letterSpacing: m("0.06em", "0.1em"), color: "var(--text-muted)", marginBottom: "8px" }}>
            AI ANALYSIS
          </div>
          <div style={{
            border: "1px solid var(--border-ai)",
            background: "var(--bg-ai)",
            padding: "12px 14px",
            fontSize: "12px",
            lineHeight: "1.6",
            color: "var(--text-primary)",
            ...(isMobile ? { padding: "12px", overflowWrap: "anywhere" } : {}),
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
                width: m("100%", "auto"),
                padding: m("10px 12px", "4px 12px"),
                minHeight: m(40, undefined),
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
  isMobile = false,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  prefix?: string;
  suffix?: string;
  isMobile?: boolean;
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
          style={{ ...inputStyle, marginBottom: 0, flex: 1, ...(isMobile ? { ...mobileInput, minWidth: 0 } : {}) }}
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
  isMobile = false,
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
  isMobile?: boolean;
}) {
  const statusColor = STATUS_COLOR[budget.status] || "var(--text-muted)";
  const pct = Math.min(budget.percent_used, 100);

  const paceText =
    budget.status === "EXCEEDED"
      ? `Over by ${fmt(Math.abs(budget.remaining))}`
      : `${fmt(budget.projected_spending)}/mo projected`;

  const limitCell = isEditing ? (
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
        style={{ ...inputStyle, width: "70px", marginBottom: 0, fontSize: "12px", ...(isMobile ? { ...mobileInput, width: "96px" } : {}) }}
      />
    </span>
  ) : (
    <span
      onClick={onStartEdit}
      style={{ color: "var(--text-primary)", cursor: "pointer", ...(isMobile ? { textDecoration: "underline dotted", textUnderlineOffset: "3px" } : {}) }}
    >
      {fmt(budget.monthly_limit)}
    </span>
  );

  if (isMobile) {
    // Stacked two-line row: category + spent / limit, then remaining · status · pace bar.
    return (
      <div
        onMouseEnter={() => onHover(true)}
        onMouseLeave={() => onHover(false)}
        style={{
          padding: "10px 12px",
          borderBottom: "1px solid var(--border-subtle)",
          fontSize: "12px",
          minHeight: "44px",
          boxSizing: "border-box",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
          <span style={{ color: "var(--text-primary)", minWidth: 0, overflowWrap: "anywhere" }}>{budget.category}</span>
          <span style={{ display: "flex", alignItems: "center", gap: "4px", whiteSpace: "nowrap", flexShrink: 0 }}>
            <span style={{ color: "var(--text-primary)" }}>{fmt(budget.spent_this_month)}</span>
            <span style={{ color: "var(--text-muted)" }}>/</span>
            {limitCell}
            {isHovered && !isEditing && (
              <span
                onClick={onDelete}
                style={{ color: "var(--red)", cursor: "pointer", fontSize: "13px", padding: "6px 4px 6px 10px" }}
              >
                ×
              </span>
            )}
          </span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "4px 8px", marginTop: "6px", fontSize: "11px", flexWrap: "wrap" }}>
          <span style={{ color: budget.remaining >= 0 ? "var(--green)" : "var(--red)", whiteSpace: "nowrap" }}>
            {budget.remaining >= 0 ? fmt(budget.remaining) : `-${fmt(Math.abs(budget.remaining))}`} LEFT
          </span>
          <span style={{ color: "var(--text-muted)" }}>·</span>
          <span style={{ color: statusColor, letterSpacing: "0.04em", whiteSpace: "nowrap" }}>
            {budget.status.replace("_", " ")}
          </span>
          <span style={{ color: "var(--text-muted)" }}>·</span>
          <span style={{ color: "var(--text-muted)", whiteSpace: "nowrap" }}>{paceText}</span>
        </div>
        <div style={{ height: "5px", background: "var(--bar-track)", border: "1px solid var(--border-default)", marginTop: "6px" }}>
          <div style={{ height: "100%", width: `${pct}%`, background: statusColor }} />
        </div>
      </div>
    );
  }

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

function BudgetCoachPanel({ isMobile = false }: { isMobile?: boolean }) {
  const m = <T,>(mobile: T, desktop: T): T => (isMobile ? mobile : desktop);
  const coach = useBudgetCoach();
  const generate = useGenerateBudgetCoach();

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ income: "", fixed: "", trigger: "" });
  const prefilledRef = useRef(false);

  const plan = coach.data?.plan ?? null;

  // Pre-fill the form once: from the stored plan inputs when a plan exists,
  // otherwise from the backend-suggested defaults.
  useEffect(() => {
    if (coach.isSuccess && coach.data && !prefilledRef.current) {
      prefilledRef.current = true;
      const p = coach.data.plan;
      if (p) {
        setForm({
          income: String(p.monthly_income),
          fixed: String(p.fixed_expenses),
          trigger: p.spending_trigger,
        });
      } else {
        setForm({
          income: String(coach.data.defaults.suggested_income),
          fixed: String(coach.data.defaults.suggested_fixed_expenses),
          trigger: "",
        });
      }
    }
  }, [coach.isSuccess, coach.data]);

  const canGenerate = form.income !== "" && form.fixed !== "" && form.trigger.trim() !== "";

  const handleGenerate = () => {
    if (!canGenerate || generate.isPending) return;
    generate.mutate(
      {
        monthly_income: parseFloat(form.income),
        fixed_expenses: parseFloat(form.fixed),
        spending_trigger: form.trigger.trim(),
      },
      { onSuccess: () => setShowForm(false) }
    );
  };

  const sectionLabel: React.CSSProperties = {
    fontSize: "11px",
    letterSpacing: m("0.08em", "0.15em"),
    color: "var(--text-muted)",
    marginBottom: "8px",
  };

  const renderForm = () => (
    <div style={{ padding: m("12px", "12px 16px"), maxWidth: "520px" }}>
      <div style={{ fontSize: "12px", color: "var(--text-muted)", marginBottom: "12px", lineHeight: "1.5" }}>
        A budget built for your real life — no shame, no guilt.
      </div>
      <div style={{ display: "flex", flexDirection: m("column", undefined), gap: m("8px", "16px"), marginBottom: "8px" }}>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: "11px", color: "var(--text-muted)", letterSpacing: m("0.06em", "0.1em"), marginBottom: "2px" }}>
            MONTHLY INCOME
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
            <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>$</span>
            <input
              type="number"
              value={form.income}
              onChange={(e) => setForm({ ...form, income: e.target.value })}
              style={{ ...inputStyle, marginBottom: 0, flex: 1, ...(isMobile ? { ...mobileInput, minWidth: 0 } : {}) }}
            />
          </div>
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: "11px", color: "var(--text-muted)", letterSpacing: m("0.06em", "0.1em"), marginBottom: "2px" }}>
            FIXED MONTHLY EXPENSES
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
            <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>$</span>
            <input
              type="number"
              value={form.fixed}
              onChange={(e) => setForm({ ...form, fixed: e.target.value })}
              style={{ ...inputStyle, marginBottom: 0, flex: 1, ...(isMobile ? { ...mobileInput, minWidth: 0 } : {}) }}
            />
          </div>
        </div>
      </div>
      <div style={{ marginBottom: "10px" }}>
        <div style={{ fontSize: "11px", color: "var(--text-muted)", letterSpacing: m("0.06em", "0.1em"), marginBottom: "2px" }}>
          MY BIGGEST SPENDING TRIGGER
        </div>
        <textarea
          value={form.trigger}
          onChange={(e) => setForm({ ...form, trigger: e.target.value })}
          placeholder="late-night food delivery when I'm stressed"
          rows={2}
          style={{ ...inputStyle, marginBottom: 0, resize: "vertical", fontFamily: "inherit", ...(isMobile ? { padding: "8px", boxSizing: "border-box" } : {}) }}
        />
      </div>
      <button
        onClick={handleGenerate}
        disabled={generate.isPending || !canGenerate}
        style={{ ...btnStyle, ...(isMobile ? mobileBtn : {}), opacity: canGenerate || generate.isPending ? 1 : 0.5 }}
      >
        {generate.isPending ? "COACHING IN PROGRESS..." : "GENERATE MY PLAN"}
      </button>
      {generate.isPending && (
        <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "6px", letterSpacing: "0.05em" }}>
          Your coach is building a plan around your real numbers — this takes about a minute.
        </div>
      )}
      {generate.isError && !generate.isPending && (
        <div style={{ fontSize: "11px", color: "var(--red)", marginTop: "6px" }}>
          ERROR: FAILED TO GENERATE PLAN —{" "}
          <span onClick={handleGenerate} style={{ cursor: "pointer", textDecoration: "underline" }}>
            RETRY
          </span>
        </div>
      )}
      {plan && !generate.isPending && (
        <button
          onClick={() => setShowForm(false)}
          style={{
            ...btnStyle,
            ...(isMobile ? mobileBtn : {}),
            marginTop: "6px",
            color: "var(--text-muted)",
            border: "1px solid var(--border-default)",
          }}
        >
          CANCEL — KEEP CURRENT PLAN
        </button>
      )}
    </div>
  );

  const renderPlan = () => {
    if (!plan) return null;
    const alloc = plan.content.allocation;
    const cells = [
      { label: "NEEDS", pct: alloc.needs_pct, amount: alloc.needs_amount, color: "var(--text-primary)" },
      { label: "WANTS", pct: alloc.wants_pct, amount: alloc.wants_amount, color: "var(--amber)" },
      { label: "SAVINGS", pct: alloc.savings_pct, amount: alloc.savings_amount, color: "var(--green)" },
    ];

    return (
      <div style={{ padding: m("12px", "12px 16px") }}>
        {/* Summary */}
        <div style={{ fontSize: "12px", color: "var(--text-primary)", lineHeight: "1.6", marginBottom: "16px", maxWidth: "640px" }}>
          {plan.content.summary}
        </div>

        {/* Allocation */}
        <div style={sectionLabel}>ALLOCATION</div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr 1fr",
            gap: "1px",
            background: "var(--border-subtle)",
            border: "1px solid var(--border-default)",
            maxWidth: "520px",
            marginBottom: "6px",
          }}
        >
          {cells.map((c) => (
            <div key={c.label} style={{ background: "var(--bg-page)", padding: m("8px", "10px 12px"), minWidth: m(0, undefined) }}>
              <div style={{ fontSize: "11px", letterSpacing: m("0.05em", "0.1em"), color: "var(--text-muted)", marginBottom: "4px" }}>
                {c.label}
              </div>
              <div style={{ fontSize: m("20px", "22px"), color: c.color }}>{c.pct}%</div>
              <div style={{ fontSize: m("11px", "12px"), color: "var(--text-muted)", overflowWrap: m("anywhere", undefined) }}>{fmt(c.amount)}/mo</div>
            </div>
          ))}
        </div>
        <div style={{ fontSize: "11px", color: "var(--text-muted)", marginBottom: "16px", maxWidth: "520px", lineHeight: "1.5" }}>
          {alloc.note}
        </div>

        {/* Category limits */}
        {plan.content.category_limits.length > 0 && (
          <>
            <div style={sectionLabel}>CATEGORY LIMITS</div>
            <div style={{ border: "1px solid var(--border-default)", maxWidth: "640px", marginBottom: "16px" }}>
              {!isMobile && (
              <div
                style={{
                  background: "var(--bg-panel)",
                  padding: "5px 12px",
                  borderBottom: "1px solid var(--border-default)",
                  display: "grid",
                  gridTemplateColumns: "140px 100px 1fr",
                  gap: "8px",
                  fontSize: "11px",
                  letterSpacing: "0.1em",
                  color: "var(--text-muted)",
                }}
              >
                <span>CATEGORY</span>
                <span>LIMIT</span>
                <span>WHY</span>
              </div>
              )}
              {plan.content.category_limits.map((c, i) => isMobile ? (
                <div
                  key={i}
                  style={{
                    padding: "8px 12px",
                    borderBottom: i < plan.content.category_limits.length - 1 ? "1px solid var(--border-subtle)" : "none",
                    fontSize: "12px",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", gap: "8px" }}>
                    <span style={{ color: "var(--text-primary)", minWidth: 0, overflowWrap: "anywhere" }}>{c.category}</span>
                    <span style={{ color: "var(--text-primary)", whiteSpace: "nowrap" }}>{fmt(c.monthly_limit)}</span>
                  </div>
                  <div style={{ color: "var(--text-muted)", lineHeight: "1.5", fontSize: "11px", marginTop: "2px" }}>{c.rationale}</div>
                </div>
              ) : (
                <div
                  key={i}
                  style={{
                    padding: "6px 12px",
                    borderBottom: i < plan.content.category_limits.length - 1 ? "1px solid var(--border-subtle)" : "none",
                    display: "grid",
                    gridTemplateColumns: "140px 100px 1fr",
                    gap: "8px",
                    fontSize: "11px",
                    alignItems: "baseline",
                  }}
                >
                  <span style={{ color: "var(--text-primary)" }}>{c.category}</span>
                  <span style={{ color: "var(--text-primary)" }}>{fmt(c.monthly_limit)}</span>
                  <span style={{ color: "var(--text-muted)", lineHeight: "1.5" }}>{c.rationale}</span>
                </div>
              ))}
            </div>
          </>
        )}

        {/* Weekly review ritual */}
        {plan.content.weekly_review.length > 0 && (
          <>
            <div style={sectionLabel}>WEEKLY REVIEW RITUAL</div>
            <div style={{ marginBottom: "16px", maxWidth: "640px" }}>
              {plan.content.weekly_review.map((step, i) => (
                <div key={i} style={{ display: "flex", gap: "10px", fontSize: "12px", marginBottom: "6px", lineHeight: "1.5" }}>
                  <span style={{ color: "var(--text-muted)", flexShrink: 0 }}>{String(i + 1).padStart(2, "0")}</span>
                  <span style={{ color: "var(--text-primary)" }}>{step}</span>
                </div>
              ))}
            </div>
          </>
        )}

        {/* Guilt-free rules */}
        {plan.content.guilt_free_rules.length > 0 && (
          <>
            <div style={sectionLabel}>GUILT-FREE RULES</div>
            <div style={{ marginBottom: "16px", maxWidth: "640px" }}>
              {plan.content.guilt_free_rules.map((rule, i) => (
                <div
                  key={i}
                  style={{
                    fontSize: "12px",
                    color: "var(--text-primary)",
                    lineHeight: "1.5",
                    paddingLeft: "10px",
                    borderLeft: "2px solid var(--green)",
                    marginBottom: "6px",
                  }}
                >
                  <span style={{ color: "var(--green)", marginRight: "6px" }}>✓</span>
                  {rule}
                </div>
              ))}
            </div>
          </>
        )}

        {/* Decline scripts */}
        {plan.content.decline_scripts.length > 0 && (
          <>
            <div style={sectionLabel}>HOW TO SAY NO</div>
            <div style={{ marginBottom: "16px", maxWidth: "640px" }}>
              {plan.content.decline_scripts.map((script, i) => (
                <div
                  key={i}
                  style={{
                    fontSize: "12px",
                    color: "var(--text-primary)",
                    fontStyle: "italic",
                    lineHeight: "1.5",
                    padding: "6px 10px",
                    border: "1px solid var(--border-default)",
                    background: "var(--bg-panel)",
                    marginBottom: "6px",
                  }}
                >
                  “{script}”
                </div>
              ))}
            </div>
          </>
        )}

        {/* Footer */}
        <div style={{ display: "flex", alignItems: "center", gap: m("8px 16px", "16px"), paddingTop: "8px", borderTop: "1px solid var(--border-subtle)", flexWrap: m("wrap", undefined) }}>
          <span style={{ fontSize: "11px", color: "var(--text-muted)", letterSpacing: "0.05em" }}>
            GENERATED{" "}
            {new Date(plan.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }).toUpperCase()}
          </span>
          <button
            onClick={() => {
              setForm({
                income: String(plan.monthly_income),
                fixed: String(plan.fixed_expenses),
                trigger: plan.spending_trigger,
              });
              setShowForm(true);
            }}
            style={{ ...btnStyle, width: "auto", padding: m("10px 14px", "4px 12px"), minHeight: m(40, undefined) }}
          >
            UPDATE PLAN
          </button>
        </div>
      </div>
    );
  };

  return (
    <div style={{ borderTop: "1px solid var(--border-default)", marginTop: "8px" }}>
      <div
        style={{
          background: "var(--bg-panel)",
          borderBottom: "1px solid var(--border-default)",
          padding: m("8px 12px", "5px 16px"),
          fontSize: "11px",
          letterSpacing: m("0.06em", "0.15em"),
          color: "var(--green)",
        }}
      >
        SHAME-FREE BUDGET // AI COACH
      </div>

      {coach.isLoading ? (
        <div style={{ padding: "24px 16px", textAlign: "center", color: "var(--text-muted)", fontSize: "12px", letterSpacing: "0.1em" }}>
          FETCHING COACH...
        </div>
      ) : coach.isError ? (
        <div style={{ padding: "24px 16px", textAlign: "center", fontSize: "12px" }}>
          <div style={{ color: "var(--red)", marginBottom: "8px" }}>ERROR: FAILED TO LOAD BUDGET COACH</div>
          <button onClick={() => coach.refetch()} style={{ ...btnStyle, width: "auto", padding: "4px 12px" }}>
            RETRY
          </button>
        </div>
      ) : plan && !showForm ? (
        renderPlan()
      ) : (
        renderForm()
      )}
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

// Mobile-only overrides (applied when isMobile): taller tap targets.
const mobileInput: React.CSSProperties = {
  padding: "8px",
  minHeight: "40px",
  boxSizing: "border-box",
};

const mobileBtn: React.CSSProperties = {
  padding: "10px 0",
  minHeight: "40px",
  letterSpacing: "0.06em",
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
