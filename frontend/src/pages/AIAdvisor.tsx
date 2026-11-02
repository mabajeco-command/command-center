import { useState, useEffect, useRef, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { useQueryClient } from "@tanstack/react-query";
import {
  sendAIChat,
  sendInsightChat,
  analyzeScenario,
  applyInsightAction,
  type AdvisorAction,
  type AIInsight,
  type ScenarioResponse,
} from "../services/api";
import { useAIInsights, useTaxInsights } from "../hooks/useAI";
import { useMonthlyReview } from "../hooks/useMonthlyReview";
import { invalidateAfterAdvisorActions } from "../lib/advisorActions";
import { useResponsive } from "../hooks/useIsMobile";

interface Message {
  id: number;
  role: "ai" | "user";
  text: string;
  timestamp: string;
  actions?: AdvisorAction[];
}

const TAG_COLORS: Record<string, { color: string; border: string }> = {
  ALERT: { color: "var(--red)", border: "#cc333344" },
  WARN: { color: "var(--amber)", border: "#d4a01044" },
  GOOD: { color: "var(--green)", border: "#05966944" },
  INFO: { color: "var(--blue)", border: "#3d7ab844" },
};

const TAG_FALLBACK = { color: "var(--text-muted)", border: "#4a6a4a44" };

const KEY_NUMBER_COLORS: Record<string, { color: string; alpha: string }> = {
  positive: { color: "var(--green)", alpha: "#05966933" },
  negative: { color: "var(--red)", alpha: "#cc333333" },
  neutral: { color: "var(--text-muted)", alpha: "#4a6a4a33" },
};

const KN_FALLBACK = { color: "var(--text-muted)", alpha: "#4a6a4a33" };

type TabType = "insights" | "scenarios" | "tax" | "review";

const TAB_LABELS: Record<TabType, string> = {
  insights: "INSIGHTS",
  scenarios: "SCENARIOS",
  tax: "TAX",
  review: "MONTHLY REVIEW",
};

const fmtFull = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(n);

// "2026-09" -> "SEPTEMBER 2026"
const monthLabelToText = (label: string) => {
  const [y, m] = label.split("-").map(Number);
  if (!y || !m) return label.toUpperCase();
  return new Date(y, m - 1, 1)
    .toLocaleDateString("en-US", { month: "long", year: "numeric" })
    .toUpperCase();
};

// Label of the month before the current one, e.g. "2026-08"
const previousMonthLabel = () => {
  const now = new Date();
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, "0")}`;
};

const PRESET_SCENARIOS = [
  { label: "Buy a house", scenario: "What if I buy a $400K house with 20% down?" },
  { label: "Buy a car", scenario: "What if I buy a $35K car with a 5-year loan?" },
  { label: "Start a business", scenario: "What if I invest $50K to start a small business?" },
  { label: "Take a pay cut", scenario: "What if I take a $15K annual pay cut for my dream job?" },
  { label: "Have a child", scenario: "What if we have a child? (estimate $15K first year, then $12K/year)" },
  { label: "Pay off all debt", scenario: "What if I aggressively pay off all my debt as fast as possible?" },
  { label: "Take time off", scenario: "What if I quit my job and take 3 months off?" },
  { label: "Lump sum invest", scenario: "What if I invest $20K as a lump sum in index funds?" },
];

const VERDICT_COLORS: Record<string, string> = {
  GREEN: "#059669",
  LIGHT_GREEN: "#047857",
  WARN: "#d4a010",
  RED: "#cc3333",
  DARK_RED: "#991b1b",
};

const SUGGESTED_PROMPTS = [
  "How is my net worth trending?",
  "Where am I overspending?",
  "Am I on track for my goals?",
  "What should I pay off first?",
  "How much can I save this month?",
  "Set up a food budget for me",
  "Recategorize a merchant",
];

const ACTION_CHIP_STYLES: Record<
  AdvisorAction["status"],
  { color: string; border: string; background: string; prefix: string }
> = {
  done: { color: "var(--green)", border: "#05966944", background: "#05966911", prefix: "✓" },
  error: { color: "var(--red)", border: "#cc333344", background: "#cc333311", prefix: "✗" },
  needs_confirmation: {
    color: "var(--amber)",
    border: "var(--border-amber)",
    background: "var(--bg-amber)",
    prefix: "?",
  },
};

const ts = () =>
  new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });

export default function AIAdvisor() {
  const queryClient = useQueryClient();
  const { isMobile, m } = useResponsive();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuestion = searchParams.get("q");
  const sentInitialRef = useRef(false);
  const askParam = searchParams.get("ask");
  const sentAskRef = useRef(false);

  const [activeTab, setActiveTab] = useState<TabType>("insights");
  const [selectedInsight, setSelectedInsight] = useState<AIInsight | null>(null);
  const [selectedInsightIdx, setSelectedInsightIdx] = useState<number | null>(null);
  // Mobile only: the horizontal insight strip above the chat can be folded away
  const [insightStripOpen, setInsightStripOpen] = useState(true);

  // Insights via shared react-query cache (also used by Dashboard)
  const insightsQuery = useAIInsights();
  const insights = insightsQuery.data?.insights ?? [];
  const insightsLoading = insightsQuery.isPending || insightsQuery.isFetching;

  // Scenario state
  const [scenarioInput, setScenarioInput] = useState("");
  const [scenarioLoading, setScenarioLoading] = useState(false);
  const [scenarioResult, setScenarioResult] = useState<ScenarioResponse | null>(null);
  const [scenarioError, setScenarioError] = useState<string | null>(null);

  // Tax insights — only fetched while the TAX tab is active
  const taxQuery = useTaxInsights(activeTab === "tax");

  // Monthly review — fetched on page load (also powers the READY pill on the
  // INSIGHTS tab); auto-generates once via the hook when the GET returns null.
  const { query: reviewQuery, generate: reviewGenerate } = useMonthlyReview();
  const review = reviewQuery.data ?? null;
  const reviewReady = review !== null && review.month_label === previousMonthLabel();

  // Separate chat histories
  const [generalMessages, setGeneralMessages] = useState<Message[]>([
    {
      id: 1,
      role: "ai",
      text: "Welcome to the AI Advisor. I have access to your live financial data including accounts, transactions, goals, and net worth history. Ask me anything about your finances.",
      timestamp: ts(),
    },
  ]);
  const [insightMessages, setInsightMessages] = useState<Message[]>([]);

  const [input, setInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const nextId = useRef(2);

  // Current messages based on mode
  const messages = selectedInsight ? insightMessages : generalMessages;
  const setMessages = selectedInsight ? setInsightMessages : setGeneralMessages;

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [generalMessages, insightMessages, selectedInsight]);

  // Auto-send question from Dashboard "ASK ADVISOR" input
  useEffect(() => {
    if (initialQuestion && !sentInitialRef.current) {
      sentInitialRef.current = true;
      setActiveTab("insights");
      // Clear the URL param so refreshing doesn't re-send
      searchParams.delete("q");
      setSearchParams(searchParams, { replace: true });
      // Slight delay to let the component fully mount
      setTimeout(() => handleSend(initialQuestion), 300);
    }
  }, [initialQuestion]);

  // Auto-submit /advisor?ask=<text> into the general advisor chat exactly
  // once (e.g. from the command palette), then strip the param.
  useEffect(() => {
    if (askParam && !sentAskRef.current) {
      sentAskRef.current = true;
      setActiveTab("insights");
      setSelectedInsight(null);
      setSelectedInsightIdx(null);
      searchParams.delete("ask");
      setSearchParams(searchParams, { replace: true });
      // Slight delay to let the component fully mount
      setTimeout(() => handleSend(askParam), 300);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [askParam]);

  // Per-insight one-click fix state, keyed by insight id.
  const [applyState, setApplyState] = useState<
    Record<string, { status: "pending" | "done" | "error"; summary?: string; detail?: string | null }>
  >({});

  const handleApplyAction = async (insight: AIInsight, key: string) => {
    const action = insight.action;
    if (!action) return;
    const current = applyState[key];
    if (current?.status === "pending" || current?.status === "done") return;
    setApplyState((prev) => ({ ...prev, [key]: { status: "pending" } }));
    try {
      const res = await applyInsightAction({ tool: action.tool, params: action.params });
      if (res.status === "done") {
        setApplyState((prev) => ({ ...prev, [key]: { status: "done", summary: res.summary } }));
        // Refresh the pages this fix touched (single synthetic action record).
        invalidateAfterAdvisorActions(queryClient, [
          { tool: res.tool, summary: res.summary, status: "done", detail: res.detail },
        ]);
      } else {
        setApplyState((prev) => ({ ...prev, [key]: { status: "error", detail: res.detail } }));
      }
    } catch (err) {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? null;
      setApplyState((prev) => ({ ...prev, [key]: { status: "error", detail } }));
    }
  };

  const refreshInsights = () => {
    // Clear selection when refreshing
    setSelectedInsight(null);
    setSelectedInsightIdx(null);
    setInsightMessages([]);
    setApplyState({});
    insightsQuery.refetch();
  };

  const handleSelectInsight = (insight: AIInsight, idx: number) => {
    if (selectedInsightIdx === idx) return; // already selected
    setSelectedInsight(insight);
    setSelectedInsightIdx(idx);
    // Pre-seed chat with opening message
    setInsightMessages([
      {
        id: nextId.current++,
        role: "ai",
        text: insight.opening_message,
        timestamp: ts(),
      },
    ]);
    setInput("");
  };

  const handleBack = () => {
    setSelectedInsight(null);
    setSelectedInsightIdx(null);
    setInsightMessages([]);
    setInput("");
  };

  const handleSend = async (text?: string) => {
    const msg = text || input;
    if (!msg.trim() || chatLoading) return;

    const userMsg: Message = {
      id: nextId.current++,
      role: "user",
      text: msg,
      timestamp: ts(),
    };

    // Add to the correct history
    if (selectedInsight) {
      setInsightMessages((prev) => [...prev, userMsg]);
    } else {
      setGeneralMessages((prev) => [...prev, userMsg]);
    }
    setInput("");
    setChatLoading(true);

    // Build history from existing messages (excluding welcome message for general chat)
    const currentMessages = selectedInsight ? insightMessages : generalMessages;
    const history = currentMessages
      .filter((m) => selectedInsight ? true : m.id > 1)
      .map((m) => ({
        role: m.role === "ai" ? "assistant" : "user",
        content: m.text,
      }));

    try {
      let replyText: string;
      let actions: AdvisorAction[] = [];
      if (selectedInsight) {
        const data = await sendInsightChat(
          selectedInsight.id,
          selectedInsight.title,
          selectedInsight.detail,
          msg,
          history,
        );
        replyText = data.response;
      } else {
        const data = await sendAIChat(msg, history);
        replyText = data.reply;
        actions = data.actions ?? [];
      }
      const aiMsg: Message = {
        id: nextId.current++,
        role: "ai",
        text: replyText,
        timestamp: ts(),
        ...(actions.length > 0 ? { actions } : {}),
      };
      if (selectedInsight) {
        setInsightMessages((prev) => [...prev, aiMsg]);
      } else {
        setGeneralMessages((prev) => [...prev, aiMsg]);
        // Pages showing budgets/goals/bills/etc. should reflect any writes
        // the advisor just made.
        invalidateAfterAdvisorActions(queryClient, actions);
      }
    } catch {
      const errMsg: Message = {
        id: nextId.current++,
        role: "ai",
        text: "Sorry, I was unable to process that request. Please try again.",
        timestamp: ts(),
      };
      if (selectedInsight) {
        setInsightMessages((prev) => [...prev, errMsg]);
      } else {
        setGeneralMessages((prev) => [...prev, errMsg]);
      }
    } finally {
      setChatLoading(false);
    }
  };

  // ── Scenario handlers ──────────────────────────────────────────────

  const handleRunScenario = async (text?: string) => {
    const scenario = text || scenarioInput;
    if (!scenario.trim() || scenarioLoading) return;

    setScenarioLoading(true);
    setScenarioError(null);
    setScenarioResult(null);

    try {
      const result = await analyzeScenario(scenario);
      setScenarioResult(result);
    } catch {
      setScenarioError("Failed to analyze scenario. Please try again.");
    } finally {
      setScenarioLoading(false);
    }
  };

  const handleFollowUp = (question: string) => {
    // Switch to insights tab chat with the question pre-filled
    setActiveTab("insights");
    setSelectedInsight(null);
    setSelectedInsightIdx(null);
    setInput(question);
  };

  const buildChartData = () => {
    if (!scenarioResult) return [];
    const { impacts } = scenarioResult;
    const points: { label: string; withScenario: number; baseline: number }[] = [];

    const immediate = impacts.immediate;

    // Derive current NW: year_1 projected - year_1 change from today = current NW
    const derivedNW = impacts.year_1
      ? (impacts.year_1.projected_net_worth || 0) - (impacts.year_1.net_worth_change_from_today || 0)
      : 0;

    // Baseline is a flat "current net worth" reference line — we don't have a
    // no-scenario growth projection from the API, so don't pretend we do.
    points.push({ label: "Now", withScenario: derivedNW + (immediate?.net_worth_change || 0), baseline: derivedNW });

    const horizonMap: Record<string, string> = { year_1: "1 Year", year_5: "5 Years", year_10: "10 Years" };
    for (const [key, label] of Object.entries(horizonMap)) {
      const impact = impacts[key];
      if (impact) {
        points.push({
          label,
          withScenario: impact.projected_net_worth || 0,
          baseline: derivedNW,
        });
      }
    }

    return points;
  };

  const fmtDollar = (v: number) => {
    if (Math.abs(v) >= 1_000_000) return `$${(v / 1_000_000).toFixed(1)}M`;
    if (Math.abs(v) >= 1_000) return `$${(v / 1_000).toFixed(0)}k`;
    return `$${v.toFixed(0)}`;
  };

  const renderScenarios = () => {
    const chartData = buildChartData();
    const verdictColor = scenarioResult
      ? VERDICT_COLORS[scenarioResult.verdict_color] || "var(--text-muted)"
      : "var(--text-muted)";

    return (
      <div style={{ flex: 1, minHeight: m(0, undefined), overflow: "auto", padding: m("16px 12px", "20px 24px") }}>
        {/* Header */}
        <div style={{ marginBottom: m("16px", "20px") }}>
          <div
            style={{
              fontSize: "11px",
              letterSpacing: m("0.08em", "0.15em"),
              color: "var(--amber)",
              marginBottom: "6px",
            }}
          >
            SCENARIO PLANNER
          </div>
          <div style={{ fontSize: "12px", color: "var(--text-muted)", lineHeight: "1.5" }}>
            Describe a financial "what if" and Claude will project the impact on your real numbers.
          </div>
        </div>

        {/* Preset scenarios */}
        <div style={{ marginBottom: "16px" }}>
          <div
            style={{
              fontSize: "11px",
              letterSpacing: "0.1em",
              color: "var(--text-muted)",
              marginBottom: "8px",
            }}
          >
            QUICK SCENARIOS
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
            {PRESET_SCENARIOS.map((p) => (
              <button
                key={p.label}
                onClick={() => {
                  setScenarioInput(p.scenario);
                  handleRunScenario(p.scenario);
                }}
                disabled={scenarioLoading}
                style={{
                  fontSize: m("12px", "11px"),
                  padding: m("9px 12px", "5px 10px"),
                  minHeight: m("40px", undefined),
                  color: scenarioLoading ? "var(--text-disabled)" : "var(--text-primary)",
                  border: "1px solid var(--border-default)",
                  background: "var(--bg-card)",
                  cursor: scenarioLoading ? "not-allowed" : "pointer",
                  letterSpacing: "0.03em",
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* Custom input */}
        <div style={{ marginBottom: "20px" }}>
          <div
            style={{
              fontSize: "11px",
              letterSpacing: "0.1em",
              color: "var(--text-muted)",
              marginBottom: "8px",
            }}
          >
            OR DESCRIBE YOUR OWN
          </div>
          <div style={{ display: "flex", gap: "8px" }}>
            <input
              type="text"
              value={scenarioInput}
              onChange={(e) => setScenarioInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleRunScenario()}
              placeholder="What if I buy a $400K house with 20% down?"
              disabled={scenarioLoading}
              style={{
                flex: 1,
                minWidth: m(0, undefined),
                minHeight: m("44px", undefined),
                background: "var(--bg-page)",
                border: "1px solid var(--border-ai)",
                color: "var(--text-primary)",
                fontSize: "12px",
                padding: "8px 12px",
                letterSpacing: "0.03em",
              }}
            />
            <button
              onClick={() => handleRunScenario()}
              disabled={scenarioLoading || !scenarioInput.trim()}
              style={{
                fontSize: "11px",
                letterSpacing: m("0.06em", "0.1em"),
                padding: m("8px 14px", "8px 16px"),
                minHeight: m("44px", undefined),
                color: scenarioLoading ? "var(--amber-disabled)" : "var(--amber)",
                border: "1px solid var(--border-amber)",
                background: "var(--bg-amber)",
                cursor: scenarioLoading || !scenarioInput.trim() ? "not-allowed" : "pointer",
                whiteSpace: "nowrap",
              }}
            >
              {scenarioLoading ? "ANALYZING..." : "ANALYZE"}
            </button>
          </div>
        </div>

        {/* Loading state */}
        {scenarioLoading && (
          <div
            style={{
              padding: "40px 20px",
              textAlign: "center",
              fontSize: "11px",
              letterSpacing: "0.1em",
              color: "var(--amber)",
            }}
          >
            RUNNING SCENARIO ANALYSIS...
          </div>
        )}

        {/* Error state */}
        {scenarioError && (
          <div
            style={{
              padding: "12px 16px",
              fontSize: "12px",
              color: "var(--red)",
              border: "1px solid #cc333344",
              background: "#cc333311",
              marginBottom: "16px",
            }}
          >
            {scenarioError}
          </div>
        )}

        {/* Results */}
        {scenarioResult && !scenarioLoading && (
          <div>
            {/* Divider */}
            <div style={{ borderBottom: "1px solid var(--border-default)", marginBottom: "16px" }} />

            {/* Scenario + Verdict header */}
            <div style={{ marginBottom: "16px" }}>
              <div
                style={{
                  fontSize: "11px",
                  letterSpacing: "0.1em",
                  color: "var(--text-muted)",
                  marginBottom: "4px",
                }}
              >
                SCENARIO
              </div>
              <div style={{ fontSize: "14px", color: "var(--text-primary)", marginBottom: "10px" }}>
                {scenarioResult.scenario}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: m("wrap", undefined) }}>
                <div
                  style={{
                    fontSize: "11px",
                    letterSpacing: "0.1em",
                    color: "var(--text-muted)",
                  }}
                >
                  VERDICT
                </div>
                <span
                  style={{
                    fontSize: "12px",
                    fontWeight: 600,
                    padding: "3px 10px",
                    color: verdictColor,
                    border: `1px solid ${verdictColor}44`,
                    background: `${verdictColor}11`,
                    letterSpacing: "0.08em",
                  }}
                >
                  {scenarioResult.verdict}
                </span>
              </div>
            </div>

            {/* Assumptions */}
            <div style={{ marginBottom: "20px" }}>
              <div
                style={{
                  fontSize: "11px",
                  letterSpacing: m("0.08em", "0.15em"),
                  color: "var(--text-muted)",
                  marginBottom: "8px",
                }}
              >
                ASSUMPTIONS
              </div>
              {scenarioResult.assumptions.map((a, i) => (
                <div
                  key={i}
                  style={{
                    fontSize: "12px",
                    color: "var(--text-primary)",
                    lineHeight: "1.6",
                    paddingLeft: "10px",
                    borderLeft: "2px solid var(--border-default)",
                    marginBottom: "4px",
                  }}
                >
                  {a}
                </div>
              ))}
            </div>

            {/* Impact Timeline */}
            <div style={{ marginBottom: "20px" }}>
              <div
                style={{
                  fontSize: "11px",
                  letterSpacing: m("0.08em", "0.15em"),
                  color: "var(--text-muted)",
                  marginBottom: "8px",
                }}
              >
                IMPACT TIMELINE
              </div>

              {/* Impact table */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: m(
                    `64px repeat(${Math.max(Object.keys(scenarioResult.impacts).length, 1)}, minmax(0, 1fr))`,
                    "100px repeat(auto-fill, minmax(100px, 1fr))",
                  ),
                  gap: "1px",
                  background: "var(--border-subtle)",
                  border: "1px solid var(--border-default)",
                  marginBottom: "16px",
                }}
              >
                {/* Header row */}
                <div style={{ background: "var(--bg-card)", padding: "6px 8px", fontSize: "11px", color: "var(--text-muted)", letterSpacing: "0.05em" }} />
                {Object.entries(scenarioResult.impacts).map(([key]) => (
                  <div
                    key={key}
                    style={{
                      background: "var(--bg-card)",
                      padding: m("6px 4px", "6px 8px"),
                      fontSize: m("10px", "11px"),
                      color: "var(--text-muted)",
                      letterSpacing: m("0", "0.05em"),
                      textTransform: "uppercase",
                      overflowWrap: m("anywhere", undefined),
                    }}
                  >
                    {key.replace("_", " ").replace("year ", "")}
                    {key.startsWith("year") ? "Y" : ""}
                  </div>
                ))}

                {/* Net worth change row */}
                <div style={{ background: "var(--bg-page)", padding: m("6px 4px", "6px 8px"), fontSize: m("10px", "11px"), color: "var(--text-muted)" }}>
                  NW CHANGE
                </div>
                {Object.entries(scenarioResult.impacts).map(([key, impact]) => {
                  const val = impact.net_worth_change ?? impact.net_worth_change_from_today ?? 0;
                  return (
                    <div
                      key={key}
                      style={{
                        background: "var(--bg-page)",
                        padding: m("6px 4px", "6px 8px"),
                        fontSize: m("11px", "12px"),
                        fontWeight: 600,
                        whiteSpace: m("nowrap", undefined),
                        color: val >= 0 ? "var(--green)" : "var(--red)",
                      }}
                    >
                      {val >= 0 ? "+" : ""}{fmtDollar(val)}
                    </div>
                  );
                })}
              </div>

              {/* Chart */}
              {chartData.length > 1 && (
                <ResponsiveContainer width="100%" height={m(200, 240)}>
                  <LineChart data={chartData} margin={m({ top: 10, right: 8, bottom: 0, left: 0 }, { top: 10, right: 20, bottom: 10, left: 10 })}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                      axisLine={{ stroke: "var(--border-default)" }}
                    />
                    <YAxis
                      width={m(48, undefined)}
                      tickFormatter={(v: number) => fmtDollar(v)}
                      tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                      axisLine={{ stroke: "var(--border-default)" }}
                    />
                    <Tooltip
                      contentStyle={{
                        background: "var(--bg-card)",
                        border: "1px solid var(--border-default)",
                        fontSize: "12px",
                        color: "var(--text-primary)",
                      }}
                      formatter={(v: number) => [`$${v.toLocaleString()}`, ""]}
                    />
                    <Legend wrapperStyle={{ fontSize: "11px", color: "var(--text-muted)" }} />
                    <Line
                      type="monotone"
                      dataKey="withScenario"
                      name="With Scenario"
                      stroke={verdictColor}
                      strokeWidth={2}
                      dot={{ fill: verdictColor, r: 4 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="baseline"
                      name="Current Net Worth"
                      stroke="var(--green)"
                      strokeWidth={2}
                      strokeDasharray="6 3"
                      dot={{ fill: "var(--green)", r: 4 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>

            {/* AI Analysis */}
            <div style={{ marginBottom: "20px" }}>
              <div
                style={{
                  fontSize: "11px",
                  letterSpacing: m("0.08em", "0.15em"),
                  color: "var(--text-muted)",
                  marginBottom: "8px",
                }}
              >
                AI ANALYSIS
              </div>
              <div
                style={{
                  fontSize: "12px",
                  color: "var(--text-primary)",
                  lineHeight: "1.7",
                  padding: "12px 14px",
                  background: "var(--bg-ai-msg)",
                  border: "1px solid var(--border-ai)",
                  borderLeft: "2px solid var(--amber)",
                }}
              >
                {scenarioResult.ai_analysis}
              </div>
            </div>

            {/* Key Question */}
            <div style={{ marginBottom: "20px" }}>
              <div
                style={{
                  fontSize: "11px",
                  letterSpacing: m("0.08em", "0.15em"),
                  color: "var(--amber)",
                  marginBottom: "8px",
                }}
              >
                KEY QUESTION
              </div>
              <div
                style={{
                  fontSize: "13px",
                  color: "var(--text-primary)",
                  fontWeight: 600,
                  lineHeight: "1.5",
                }}
              >
                {scenarioResult.key_question}
              </div>
            </div>

            {/* Actions */}
            <div style={{ display: "flex", gap: "8px", marginBottom: "20px", flexWrap: m("wrap", undefined) }}>
              <button
                onClick={() => handleFollowUp(`Regarding the scenario "${scenarioResult.scenario}": ${scenarioResult.key_question}`)}
                style={{
                  fontSize: "11px",
                  letterSpacing: "0.1em",
                  padding: "6px 14px",
                  minHeight: m("42px", undefined),
                  flex: m("1 1 auto", undefined),
                  color: "var(--amber)",
                  border: "1px solid var(--border-amber)",
                  background: "var(--bg-amber)",
                  cursor: "pointer",
                }}
              >
                ASK FOLLOW-UP
              </button>
              <button
                onClick={() => {
                  setScenarioResult(null);
                  setScenarioInput("");
                  setScenarioError(null);
                }}
                style={{
                  fontSize: "11px",
                  letterSpacing: "0.1em",
                  padding: "6px 14px",
                  minHeight: m("42px", undefined),
                  flex: m("1 1 auto", undefined),
                  color: "var(--text-muted)",
                  border: "1px solid var(--border-default)",
                  background: "transparent",
                  cursor: "pointer",
                }}
              >
                NEW SCENARIO
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  // ── Render ──────────────────────────────────────────────────────────

  const renderInsightDetail = () => {
    if (!selectedInsight) return null;

    return (
      <>
        {/* Back button + header */}
        <div
          style={{
            background: "var(--bg-ai-head)",
            borderBottom: "1px solid var(--border-ai)",
            padding: m("0 12px", "6px 16px"),
            display: "flex",
            alignItems: "center",
            gap: "12px",
            flexShrink: m(0, undefined),
          }}
        >
          <button
            onClick={handleBack}
            style={{
              fontSize: "11px",
              letterSpacing: m("0.06em", "0.1em"),
              color: "var(--text-muted)",
              background: "transparent",
              border: "none",
              cursor: "pointer",
              padding: m<string | number>("12px 0", 0),
              minHeight: m("44px", undefined),
            }}
            onMouseEnter={(e) => (e.currentTarget.style.color = "var(--text-primary)")}
            onMouseLeave={(e) => (e.currentTarget.style.color = "var(--text-muted)")}
          >
            ← BACK TO INSIGHTS
          </button>
        </div>

        {/* Scrollable content area */}
        <div style={{ flex: 1, minHeight: m(0, undefined), overflow: "auto", padding: m("14px 12px", "16px") }}>
          {/* Tag + Priority */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              marginBottom: "8px",
            }}
          >
            <span
              style={{
                fontSize: "11px",
                padding: "2px 6px",
                color: (TAG_COLORS[selectedInsight.tag] || TAG_FALLBACK).color,
                border: `1px solid ${(TAG_COLORS[selectedInsight.tag] || TAG_FALLBACK).border}`,
                letterSpacing: "0.1em",
              }}
            >
              {selectedInsight.tag}
            </span>
            <span
              style={{
                fontSize: "12px",
                color: "var(--text-muted)",
                letterSpacing: "0.1em",
              }}
            >
              {selectedInsight.priority}
            </span>
          </div>

          {/* Title */}
          <div
            style={{
              fontSize: m("17px", "16px"),
              color: "var(--text-primary)",
              marginBottom: "12px",
              lineHeight: "1.3",
            }}
          >
            {selectedInsight.title}
          </div>

          {/* Divider */}
          <div
            style={{
              borderBottom: "1px solid var(--border-ai)",
              marginBottom: "12px",
            }}
          />

          {/* Detail text */}
          <div
            style={{
              fontSize: m("13px", "11px"),
              color: "var(--text-primary)",
              lineHeight: m("1.6", "1.7"),
              marginBottom: "20px",
            }}
          >
            {selectedInsight.detail}
          </div>

          {/* Key Numbers */}
          {selectedInsight.key_numbers && selectedInsight.key_numbers.length > 0 && (
            <>
              <div
                style={{
                  fontSize: "11px",
                  color: "var(--text-muted)",
                  letterSpacing: m("0.08em", "0.15em"),
                  marginBottom: "10px",
                }}
              >
                KEY NUMBERS
              </div>
              <div style={{ marginBottom: "20px" }}>
                {selectedInsight.key_numbers.map((kn, i) => (
                  <div
                    key={i}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "12px",
                      marginBottom: "8px",
                    }}
                  >
                    <span
                      style={{
                        fontSize: "12px",
                        color: "var(--text-muted)",
                        width: m(undefined, "140px"),
                        flex: m("1 1 auto", undefined),
                        minWidth: m(0, undefined),
                        flexShrink: m(1, 0),
                      }}
                    >
                      {kn.label}
                    </span>
                    <span
                      style={{
                        fontSize: m("12px", "11px"),
                        color: (KEY_NUMBER_COLORS[kn.type] || KN_FALLBACK).color,
                        fontWeight: 600,
                        width: m(undefined, "100px"),
                        whiteSpace: m("nowrap", undefined),
                        textAlign: m("right", undefined),
                        flexShrink: 0,
                      }}
                    >
                      {kn.value}
                    </span>
                    <div
                      style={{
                        flex: m<string | number>("0 0 48px", 1),
                        height: "4px",
                        borderRadius: "2px",
                        background: (KEY_NUMBER_COLORS[kn.type] || KN_FALLBACK).alpha,
                      }}
                    >
                      <div
                        style={{
                          width: "60%",
                          height: "100%",
                          borderRadius: "2px",
                          background: (KEY_NUMBER_COLORS[kn.type] || KN_FALLBACK).color,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* Divider */}
          <div
            style={{
              borderBottom: "1px solid var(--border-ai)",
              marginBottom: "12px",
            }}
          />

          {/* Focused Conversation header */}
          <div
            style={{
              fontSize: "11px",
              color: "var(--amber)",
              letterSpacing: m("0.08em", "0.15em"),
              marginBottom: "12px",
            }}
          >
            FOCUSED CONVERSATION
          </div>

          {/* Insight chat messages */}
          {insightMessages.map((msg) => (
            <div
              key={msg.id}
              style={{
                marginBottom: m("12px", "10px"),
                maxWidth: m("92%", "90%"),
                marginLeft: msg.role === "user" ? "auto" : "0",
                marginRight: msg.role === "ai" ? "auto" : "0",
              }}
            >
              <div
                style={{
                  fontSize: m("11px", "12px"),
                  color: msg.role === "ai" ? "var(--amber-dark)" : "var(--text-muted)",
                  marginBottom: "3px",
                  letterSpacing: m("0.05em", "0.1em"),
                  textAlign: msg.role === "user" ? "right" : "left",
                }}
              >
                {msg.role === "ai" ? "AI ADVISOR" : "YOU"} · {msg.timestamp}
              </div>
              <div
                style={{
                  background: msg.role === "ai" ? "var(--bg-ai-msg)" : "var(--bg-active)",
                  border: `1px solid ${msg.role === "ai" ? "var(--border-ai)" : "var(--border-active)"}`,
                  borderLeft: msg.role === "ai" ? "2px solid var(--amber)" : undefined,
                  borderRight: msg.role === "user" ? "2px solid var(--green)" : undefined,
                  padding: m("10px 12px", "8px 10px"),
                  fontSize: m("14px", "12px"),
                  color: "var(--text-primary)",
                  lineHeight: m("1.55", "1.5"),
                  whiteSpace: "pre-wrap",
                  overflowWrap: m("anywhere", undefined),
                }}
              >
                {msg.text}
              </div>
            </div>
          ))}
          {chatLoading && (
            <div style={{ marginBottom: "10px", maxWidth: "90%" }}>
              <div
                style={{
                  fontSize: "12px",
                  color: "var(--amber-dark)",
                  marginBottom: "3px",
                  letterSpacing: "0.1em",
                }}
              >
                AI ADVISOR · {ts()}
              </div>
              <div
                style={{
                  background: "var(--bg-ai-msg)",
                  border: "1px solid var(--border-ai)",
                  borderLeft: "2px solid var(--amber)",
                  padding: "8px 10px",
                  fontSize: "12px",
                  color: "var(--amber)",
                  lineHeight: "1.5",
                  letterSpacing: "0.05em",
                }}
              >
                ADVISOR THINKING...
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input */}
        <div
          style={{
            padding: m("8px 12px", "8px 16px"),
            borderTop: "1px solid var(--border-ai)",
            display: "flex",
            gap: "8px",
            flexShrink: m(0, undefined),
            background: m("var(--bg-ai-head)", undefined),
          }}
        >
          <input
            type="text"
            placeholder="Ask a follow-up question..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSend()}
            disabled={chatLoading}
            style={{
              flex: 1,
              minWidth: m(0, undefined),
              minHeight: m("44px", undefined),
              background: "var(--bg-page)",
              border: "1px solid var(--border-ai)",
              color: "var(--text-primary)",
              fontSize: "12px",
              padding: m("8px 12px", "6px 10px"),
              letterSpacing: "0.03em",
            }}
          />
          <button
            onClick={() => handleSend()}
            disabled={chatLoading}
            style={{
              fontSize: m("12px", "11px"),
              letterSpacing: "0.1em",
              padding: m("8px 16px", "6px 14px"),
              minHeight: m("44px", undefined),
              minWidth: m("76px", undefined),
              flexShrink: m(0, undefined),
              color: chatLoading ? "var(--amber-disabled)" : "var(--amber)",
              border: "1px solid var(--border-amber)",
              background: "var(--bg-amber)",
              cursor: chatLoading ? "not-allowed" : "pointer",
            }}
          >
            {chatLoading ? "SENDING..." : "SEND"}
          </button>
        </div>
      </>
    );
  };

  // ACTIONS block shown above an assistant reply that performed tool calls.
  // Read-only lookups collapse into a single muted line; writes render as
  // status-colored receipt chips.
  const renderActions = (actions: AdvisorAction[]) => {
    const reads = actions.filter((a) => a.read);
    const writes = actions.filter((a) => !a.read);

    return (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-start",
          gap: "4px",
          marginBottom: "6px",
        }}
      >
        {reads.length > 0 && (
          <div
            style={{
              fontSize: "11px",
              color: "var(--text-muted)",
              letterSpacing: "0.08em",
            }}
          >
            LOOKED UP: {reads.length} {reads.length === 1 ? "QUERY" : "QUERIES"}
          </div>
        )}
        {writes.map((action, i) => {
          const chip = ACTION_CHIP_STYLES[action.status] ?? ACTION_CHIP_STYLES.error;
          return (
            <div
              key={i}
              style={{
                fontSize: "11px",
                letterSpacing: "0.08em",
                padding: "3px 8px",
                color: chip.color,
                border: `1px solid ${chip.border}`,
                background: chip.background,
                textTransform: "uppercase",
                lineHeight: "1.5",
                maxWidth: m("100%", undefined),
                overflowWrap: m("anywhere", undefined),
              }}
            >
              {chip.prefix} {action.summary}
              {action.status === "needs_confirmation" && " — CONFIRM IN CHAT"}
              {action.status === "error" && action.detail && (
                <div
                  style={{
                    color: "var(--text-muted)",
                    textTransform: "none",
                    letterSpacing: "0.03em",
                  }}
                >
                  {action.detail}
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  const renderGeneralChat = () => (
    <>
      {/* Chat header */}
      <div
        style={{
          background: "var(--bg-ai-head)",
          borderBottom: "1px solid var(--border-ai)",
          padding: m("6px 12px", "6px 16px"),
          fontSize: "11px",
          letterSpacing: m("0.05em", "0.1em"),
          color: "var(--text-muted)",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: m("8px", "12px"),
          flexShrink: m(0, undefined),
          minHeight: m("36px", undefined),
        }}
      >
        {isMobile ? (
          <span>
            ASK ADVISOR // <span style={{ color: "var(--amber)" }}>CLAUDE</span>
          </span>
        ) : (
          <span>
            ASK ADVISOR // POWERED BY{" "}
            <span style={{ color: "var(--amber)" }}>CLAUDE</span> · READS YOUR LIVE DATA ·
            CAN MANAGE BUDGETS, GOALS &amp; BILLS ON REQUEST
          </span>
        )}
        {reviewReady && (
          <button
            onClick={() => setActiveTab("review")}
            style={{
              fontSize: "11px",
              letterSpacing: m("0.05em", "0.1em"),
              padding: m("6px 10px", "1px 8px"),
              color: "var(--green)",
              border: "1px solid var(--border-active)",
              borderRadius: "10px",
              background: "transparent",
              cursor: "pointer",
              whiteSpace: "nowrap",
            }}
          >
            ● MONTHLY REVIEW READY
          </button>
        )}
      </div>

      {/* Messages */}
      <div style={{ flex: 1, minHeight: m(0, undefined), overflow: "auto", padding: m("12px", "12px 16px") }}>
        {generalMessages.map((msg) => (
          <div
            key={msg.id}
            style={{
              marginBottom: m("12px", "10px"),
              maxWidth: m("88%", "80%"),
              marginLeft: msg.role === "user" ? "auto" : "0",
              marginRight: msg.role === "ai" ? "auto" : "0",
            }}
          >
            <div
              style={{
                fontSize: m("11px", "12px"),
                color: msg.role === "ai" ? "var(--amber-dark)" : "var(--text-muted)",
                marginBottom: "3px",
                letterSpacing: m("0.05em", "0.1em"),
                textAlign: msg.role === "user" ? "right" : "left",
              }}
            >
              {msg.role === "ai" ? "AI ADVISOR" : "YOU"} · {msg.timestamp}
            </div>
            {msg.role === "ai" && msg.actions && msg.actions.length > 0 && renderActions(msg.actions)}
            <div
              style={{
                background: msg.role === "ai" ? "var(--bg-ai-msg)" : "var(--bg-active)",
                border: `1px solid ${msg.role === "ai" ? "var(--border-ai)" : "var(--border-active)"}`,
                borderLeft: msg.role === "ai" ? "2px solid var(--amber)" : undefined,
                borderRight: msg.role === "user" ? "2px solid var(--green)" : undefined,
                padding: m("10px 12px", "8px 10px"),
                fontSize: m("14px", "12px"),
                color: "var(--text-primary)",
                lineHeight: m("1.55", "1.5"),
                whiteSpace: "pre-wrap",
                overflowWrap: m("anywhere", undefined),
              }}
            >
              {msg.text}
            </div>
          </div>
        ))}
        {chatLoading && (
          <div style={{ marginBottom: "10px", maxWidth: "80%" }}>
            <div
              style={{
                fontSize: "12px",
                color: "var(--amber-dark)",
                marginBottom: "3px",
                letterSpacing: "0.1em",
              }}
            >
              AI ADVISOR · {ts()}
            </div>
            <div
              style={{
                background: "var(--bg-ai-msg)",
                border: "1px solid var(--border-ai)",
                borderLeft: "2px solid var(--amber)",
                padding: "8px 10px",
                fontSize: "12px",
                color: "var(--amber)",
                lineHeight: "1.5",
                letterSpacing: "0.05em",
              }}
            >
              ADVISOR THINKING...
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Suggested prompts */}
      <div
        style={{
          padding: m("6px 12px", "4px 16px"),
          display: "flex",
          gap: "6px",
          flexWrap: m("nowrap", "wrap"),
          overflowX: m("auto", undefined),
          scrollbarWidth: m("none", undefined),
          WebkitOverflowScrolling: m("touch", undefined),
          flexShrink: m(0, undefined),
        }}
      >
        {SUGGESTED_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            onClick={() => handleSend(prompt)}
            disabled={chatLoading}
            style={{
              fontSize: m("12px", "11px"),
              padding: m("8px 12px", "3px 8px"),
              minHeight: m("36px", undefined),
              whiteSpace: m("nowrap", undefined),
              flexShrink: m(0, undefined),
              color: chatLoading ? "var(--text-disabled)" : "var(--text-muted)",
              border: "1px solid var(--border-default)",
              background: "transparent",
              cursor: chatLoading ? "not-allowed" : "pointer",
            }}
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Input */}
      <div
        style={{
          padding: m("8px 12px", "8px 16px"),
          borderTop: "1px solid var(--border-ai)",
          display: "flex",
          gap: "8px",
          flexShrink: m(0, undefined),
          background: m("var(--bg-ai-head)", undefined),
        }}
      >
        <input
          type="text"
          placeholder="Ask about your finances..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleSend()}
          disabled={chatLoading}
          style={{
            flex: 1,
            minWidth: m(0, undefined),
            minHeight: m("44px", undefined),
            background: "var(--bg-page)",
            border: "1px solid var(--border-ai)",
            color: "var(--text-primary)",
            fontSize: "12px",
            padding: m("8px 12px", "6px 10px"),
            letterSpacing: "0.03em",
          }}
        />
        <button
          onClick={() => handleSend()}
          disabled={chatLoading}
          style={{
            fontSize: m("12px", "11px"),
            letterSpacing: "0.1em",
            padding: m("8px 16px", "6px 14px"),
            minHeight: m("44px", undefined),
            minWidth: m("76px", undefined),
            flexShrink: m(0, undefined),
            color: chatLoading ? "var(--amber-disabled)" : "var(--amber)",
            border: "1px solid var(--border-amber)",
            background: "var(--bg-amber)",
            cursor: chatLoading ? "not-allowed" : "pointer",
          }}
        >
          {chatLoading ? "SENDING..." : "SEND"}
        </button>
      </div>
    </>
  );

  const PRIORITY_COLORS: Record<string, string> = {
    HIGH: "#cc3333",
    MEDIUM: "#d4a010",
    LOW: "#4a6a4a",
  };

  const renderTax = () => {
    const taxData = taxQuery.data;

    if (taxQuery.isLoading) {
      return (
        <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div style={{ fontSize: "12px", color: "var(--text-muted)", letterSpacing: m("0.08em", "0.15em"), padding: m("0 16px", undefined), textAlign: m("center", undefined) }}>
            ANALYZING TAX OPTIMIZATION OPPORTUNITIES...
          </div>
        </div>
      );
    }

    if (taxQuery.isError) {
      return (
        <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column", gap: "12px" }}>
          <div style={{ fontSize: "12px", color: "var(--red)", padding: m("0 16px", undefined), textAlign: m("center", undefined) }}>
            Failed to load tax insights. Please try again.
          </div>
          <button
            onClick={() => taxQuery.refetch()}
            style={{
              fontSize: "11px",
              letterSpacing: "0.1em",
              padding: "6px 14px",
              minHeight: m("42px", undefined),
              color: "var(--amber)",
              border: "1px solid var(--border-amber)",
              background: "var(--bg-amber)",
              cursor: "pointer",
            }}
          >
            RETRY
          </button>
        </div>
      );
    }

    if (!taxData) return null;

    const summary = taxData.estimated_tax_summary;
    const updatedAt = taxData.generated_at
      ? new Date(taxData.generated_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
      : "";

    return (
      <div style={{ flex: 1, minHeight: m(0, undefined), overflow: "auto", padding: m("16px 12px", "20px 24px") }}>
        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", gap: m("10px", undefined) }}>
          <div style={{ minWidth: m(0, undefined) }}>
            <div style={{ fontSize: m("13px", "14px"), fontWeight: 800, color: "var(--amber)", letterSpacing: m("0.06em", "0.15em") }}>
              TAX OPTIMIZATION — {taxData.tax_year}
            </div>
            <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "4px" }}>
              Last updated: {updatedAt}
            </div>
          </div>
          <button
            onClick={() => taxQuery.refetch()}
            disabled={taxQuery.isFetching}
            style={{
              fontSize: "11px",
              letterSpacing: m("0.06em", "0.1em"),
              padding: m("8px 12px", "5px 12px"),
              minHeight: m("40px", undefined),
              flexShrink: m(0, undefined),
              color: "var(--text-muted)",
              border: "1px solid var(--border-default)",
              background: "transparent",
              cursor: taxQuery.isFetching ? "not-allowed" : "pointer",
            }}
          >
            {taxQuery.isFetching ? "REFRESHING..." : "REFRESH"}
          </button>
        </div>

        {/* Estimated Tax Summary */}
        {summary && (
          <div
            style={{
              background: "var(--bg-ai-msg)",
              border: "1px solid var(--border-ai)",
              borderLeft: "2px solid var(--amber)",
              padding: m("12px", "14px 16px"),
              marginBottom: "20px",
            }}
          >
            <div style={{ fontSize: "11px", letterSpacing: m("0.08em", "0.15em"), color: "var(--amber)", marginBottom: "12px", fontWeight: 800 }}>
              ESTIMATED TAX SUMMARY
            </div>
            <div style={{ display: "grid", gridTemplateColumns: m("repeat(3, minmax(0, 1fr))", "1fr 1fr 1fr"), gap: m("8px", "12px"), marginBottom: "12px" }}>
              <div>
                <div style={{ fontSize: "11px", color: "var(--text-muted)", marginBottom: "4px" }}>Annual Income (est)</div>
                <div style={{ fontSize: m("14px", "16px"), fontWeight: 800, whiteSpace: m("nowrap", undefined), color: "var(--text-primary)" }}>
                  ${summary.estimated_annual_income?.toLocaleString() ?? "—"}
                </div>
              </div>
              <div>
                <div style={{ fontSize: "11px", color: "var(--text-muted)", marginBottom: "4px" }}>Federal Tax (est)</div>
                <div style={{ fontSize: m("14px", "16px"), fontWeight: 800, whiteSpace: m("nowrap", undefined), color: "var(--red)" }}>
                  ${summary.estimated_federal_tax?.toLocaleString() ?? "—"}
                </div>
              </div>
              <div>
                <div style={{ fontSize: "11px", color: "var(--text-muted)", marginBottom: "4px" }}>Effective Rate</div>
                <div style={{ fontSize: m("14px", "16px"), fontWeight: 800, whiteSpace: m("nowrap", undefined), color: "var(--text-primary)" }}>
                  {summary.estimated_effective_rate?.toFixed(1) ?? "—"}%
                </div>
              </div>
            </div>
            <div style={{ fontSize: "11px", color: "var(--amber)", opacity: 0.8 }}>
              {summary.disclaimer}
            </div>
          </div>
        )}

        {/* Tax Insights */}
        {taxData.insights.map((insight, idx) => {
          const dotColor = PRIORITY_COLORS[insight.priority] || "var(--text-muted)";
          return (
            <div
              key={idx}
              style={{
                background: "var(--bg-ai-msg)",
                border: "1px solid var(--border-ai)",
                borderLeft: `2px solid ${dotColor}`,
                padding: m("12px", "14px 16px"),
                marginBottom: "12px",
              }}
            >
              {/* Category + Priority */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px", gap: m("8px", undefined) }}>
                <span style={{ fontSize: "11px", letterSpacing: m("0.06em", "0.15em"), color: "var(--text-muted)", minWidth: m(0, undefined) }}>
                  {insight.category}
                </span>
                <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>{insight.priority}</span>
                  <span style={{
                    width: "8px",
                    height: "8px",
                    borderRadius: "50%",
                    background: dotColor,
                    display: "inline-block",
                  }} />
                </div>
              </div>

              {/* Title */}
              <div style={{ fontSize: "13px", fontWeight: 800, color: "var(--text-primary)", marginBottom: "6px" }}>
                {insight.title}
              </div>

              {/* Detail */}
              <div style={{ fontSize: m("13px", "12px"), color: "var(--text-muted)", lineHeight: "1.5", marginBottom: "10px" }}>
                {insight.detail}
              </div>

              {/* Estimated Savings */}
              {insight.estimated_savings != null && (
                <div style={{ fontSize: "12px", color: "var(--green)", marginBottom: "10px", fontWeight: 800 }}>
                  Estimated savings: ~${insight.estimated_savings.toLocaleString()}
                </div>
              )}

              {/* Action button */}
              {insight.action && (
                <div
                  style={{
                    fontSize: "11px",
                    letterSpacing: "0.1em",
                    color: "var(--amber)",
                    cursor: "default",
                    display: "inline-block",
                    padding: "4px 0",
                  }}
                >
                  {insight.action}
                </div>
              )}
            </div>
          );
        })}

        {/* Disclaimer */}
        <div
          style={{
            fontSize: "11px",
            color: "var(--amber)",
            opacity: 0.7,
            padding: "12px 0",
            borderTop: "1px solid var(--border-default)",
            marginTop: "8px",
          }}
        >
          This is not professional tax advice. Consult a CPA or tax professional for personalized guidance.
        </div>
      </div>
    );
  };

  const renderMonthlyReview = () => {
    const generating = review === null && reviewGenerate.isPending;

    if (reviewQuery.isLoading || generating || (review === null && !reviewQuery.isError && !reviewGenerate.isError)) {
      return (
        <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div style={{ fontSize: "12px", color: "var(--text-muted)", letterSpacing: m("0.08em", "0.15em"), padding: m("0 16px", undefined), textAlign: m("center", undefined) }}>
            REVIEWING LAST MONTH'S SPENDING...
          </div>
        </div>
      );
    }

    if (reviewQuery.isError || (review === null && reviewGenerate.isError)) {
      return (
        <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column", gap: "12px" }}>
          <div style={{ fontSize: "12px", color: "var(--red)", padding: m("0 16px", undefined), textAlign: m("center", undefined) }}>
            Failed to load the monthly review. Please try again.
          </div>
          <button
            onClick={() => {
              if (reviewQuery.isError) reviewQuery.refetch();
              else reviewGenerate.mutate();
            }}
            style={{
              fontSize: "11px",
              letterSpacing: "0.1em",
              padding: "6px 14px",
              minHeight: m("42px", undefined),
              color: "var(--amber)",
              border: "1px solid var(--border-amber)",
              background: "var(--bg-amber)",
              cursor: "pointer",
            }}
          >
            RETRY
          </button>
        </div>
      );
    }

    if (!review) return null;

    const { stats, review: rev } = review.content;
    const allZero = stats.total_income === 0 && stats.total_spending === 0 && stats.net === 0;
    const sectionLabel = (color = "var(--text-muted)"): React.CSSProperties => ({
      fontSize: "11px",
      letterSpacing: m("0.08em", "0.15em"),
      color,
      marginBottom: "8px",
    });

    return (
      <div style={{ flex: 1, minHeight: m(0, undefined), overflow: "auto", padding: m("16px 12px", "20px 24px") }}>
        {/* Header */}
        <div style={{ marginBottom: "16px" }}>
          <div style={{ fontSize: m("13px", "14px"), fontWeight: 800, color: "var(--amber)", letterSpacing: m("0.06em", "0.15em") }}>
            {monthLabelToText(review.month_label)} // REVIEW
          </div>
          <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "4px" }}>
            Generated:{" "}
            {new Date(review.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
          </div>
        </div>

        {/* Headline + summary */}
        <div style={{ fontSize: "16px", color: "var(--text-primary)", lineHeight: "1.4", marginBottom: "8px" }}>
          {rev.headline}
        </div>
        <div style={{ fontSize: m("13px", "12px"), color: "var(--text-muted)", lineHeight: "1.6", marginBottom: "16px", maxWidth: "680px" }}>
          {rev.summary}
        </div>

        {/* Empty-data honesty */}
        {allZero && (
          <div
            style={{
              fontSize: "11px",
              color: "var(--text-muted)",
              border: "1px solid var(--border-default)",
              padding: "8px 12px",
              marginBottom: "16px",
              maxWidth: "680px",
              lineHeight: "1.5",
              letterSpacing: "0.03em",
            }}
          >
            NO TRANSACTIONS WERE RECORDED FOR THIS MONTH — the numbers below are real zeros, not estimates.
          </div>
        )}

        {/* Stat cells */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: m("repeat(3, minmax(0, 1fr))", "1fr 1fr 1fr"),
            gap: "1px",
            background: "var(--border-subtle)",
            border: "1px solid var(--border-default)",
            maxWidth: "520px",
            marginBottom: "20px",
          }}
        >
          <div style={{ background: "var(--bg-page)", padding: m("10px 8px", "10px 12px") }}>
            <div style={{ fontSize: "11px", letterSpacing: m("0.06em", "0.1em"), color: "var(--text-muted)", marginBottom: "4px" }}>INCOME</div>
            <div style={{ fontSize: m("15px", "18px"), whiteSpace: m("nowrap", undefined), color: "var(--green)" }}>{fmtFull(stats.total_income)}</div>
          </div>
          <div style={{ background: "var(--bg-page)", padding: m("10px 8px", "10px 12px") }}>
            <div style={{ fontSize: "11px", letterSpacing: m("0.06em", "0.1em"), color: "var(--text-muted)", marginBottom: "4px" }}>SPENDING</div>
            <div style={{ fontSize: m("15px", "18px"), whiteSpace: m("nowrap", undefined), color: "var(--red)" }}>{fmtFull(stats.total_spending)}</div>
          </div>
          <div style={{ background: "var(--bg-page)", padding: m("10px 8px", "10px 12px") }}>
            <div style={{ fontSize: "11px", letterSpacing: m("0.06em", "0.1em"), color: "var(--text-muted)", marginBottom: "4px" }}>NET</div>
            <div style={{ fontSize: m("15px", "18px"), whiteSpace: m("nowrap", undefined), color: stats.net >= 0 ? "var(--green)" : "var(--red)" }}>
              {stats.net >= 0 ? "+" : "-"}{fmtFull(Math.abs(stats.net))}
            </div>
          </div>
        </div>

        {/* Overspending */}
        {rev.overspending.length > 0 && (
          <div style={{ marginBottom: "20px", maxWidth: "680px" }}>
            <div style={sectionLabel("var(--red)")}>OVERSPENDING</div>
            {rev.overspending.map((o, i) => (
              <div
                key={i}
                style={{
                  border: "1px solid #cc333344",
                  borderLeft: "2px solid var(--red)",
                  background: "#cc333311",
                  padding: "10px 12px",
                  marginBottom: "8px",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "4px", flexWrap: m("wrap", undefined), gap: m("2px 8px", undefined) }}>
                  <span style={{ fontSize: "12px", color: "var(--text-primary)", letterSpacing: "0.05em" }}>
                    {o.category.toUpperCase()}
                  </span>
                  <span style={{ fontSize: "12px", color: "var(--red)" }}>
                    {fmtFull(o.spent)}{" "}
                    <span style={{ fontSize: "11px" }}>
                      ({o.vs_prior >= 0 ? "+" : "-"}{fmtFull(Math.abs(o.vs_prior))} vs prior)
                    </span>
                  </span>
                </div>
                <div style={{ fontSize: "12px", color: "var(--text-muted)", lineHeight: "1.5" }}>{o.advice}</div>
              </div>
            ))}
          </div>
        )}

        {/* Cut backs */}
        {rev.cut_backs.length > 0 && (
          <div style={{ marginBottom: "20px", maxWidth: "680px" }}>
            <div style={sectionLabel("var(--amber)")}>WHERE TO CUT BACK</div>
            {rev.cut_backs.map((c, i) => (
              <div
                key={i}
                style={{
                  border: "1px solid var(--border-amber)",
                  borderLeft: "2px solid var(--amber)",
                  background: "var(--bg-amber)",
                  padding: "10px 12px",
                  marginBottom: "8px",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "4px", flexWrap: m("wrap", undefined), gap: m("2px 8px", undefined) }}>
                  <span style={{ fontSize: "12px", color: "var(--text-primary)", letterSpacing: "0.05em" }}>
                    {c.area.toUpperCase()}
                  </span>
                  <span style={{ fontSize: "12px", color: "var(--amber)" }}>~{fmtFull(c.monthly_savings_estimate)}/MO</span>
                </div>
                <div style={{ fontSize: "12px", color: "var(--text-muted)", lineHeight: "1.5" }}>{c.how}</div>
              </div>
            ))}
          </div>
        )}

        {/* Repeated charges */}
        {rev.repeated_charges.length > 0 && (
          <div style={{ marginBottom: "20px", maxWidth: "680px" }}>
            <div style={sectionLabel()}>REPEATED CHARGES</div>
            <div style={{ border: "1px solid var(--border-default)" }}>
              <div
                style={{
                  background: "var(--bg-card)",
                  padding: "5px 12px",
                  borderBottom: "1px solid var(--border-default)",
                  display: isMobile ? "none" : "grid",
                  gridTemplateColumns: "180px 60px 90px 1fr",
                  gap: "8px",
                  fontSize: "11px",
                  letterSpacing: "0.1em",
                  color: "var(--text-muted)",
                }}
              >
                <span>NAME</span>
                <span>COUNT</span>
                <span>TOTAL</span>
                <span>NOTE</span>
              </div>
              {rev.repeated_charges.map((r, i) => isMobile ? (
                <div
                  key={i}
                  style={{
                    padding: "8px 12px",
                    borderBottom: i < rev.repeated_charges.length - 1 ? "1px solid var(--border-subtle)" : "none",
                    fontSize: "12px",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "8px" }}>
                    <span style={{ color: "var(--text-primary)", minWidth: 0, overflowWrap: "anywhere" }}>{r.name}</span>
                    <span style={{ whiteSpace: "nowrap", flexShrink: 0 }}>
                      <span style={{ color: "var(--amber)" }}>×{r.count}</span>{" "}
                      <span style={{ color: "var(--text-primary)" }}>{fmtFull(r.total)}</span>
                    </span>
                  </div>
                  {r.note && (
                    <div style={{ color: "var(--text-muted)", lineHeight: "1.5", fontSize: "11px", marginTop: "2px" }}>{r.note}</div>
                  )}
                </div>
              ) : (
                <div
                  key={i}
                  style={{
                    padding: "6px 12px",
                    borderBottom: i < rev.repeated_charges.length - 1 ? "1px solid var(--border-subtle)" : "none",
                    display: "grid",
                    gridTemplateColumns: "180px 60px 90px 1fr",
                    gap: "8px",
                    fontSize: "11px",
                    alignItems: "baseline",
                  }}
                >
                  <span style={{ color: "var(--text-primary)" }}>{r.name}</span>
                  <span style={{ color: "var(--amber)" }}>×{r.count}</span>
                  <span style={{ color: "var(--text-primary)" }}>{fmtFull(r.total)}</span>
                  <span style={{ color: "var(--text-muted)", lineHeight: "1.5" }}>{r.note}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Possible duplicates — only when present */}
        {rev.possible_duplicates.length > 0 && (
          <div style={{ marginBottom: "20px", maxWidth: "680px" }}>
            <div style={sectionLabel("var(--red)")}>POSSIBLE DUPLICATE CHARGES</div>
            {rev.possible_duplicates.map((d, i) => (
              <div
                key={i}
                style={{
                  border: "1px solid #cc333344",
                  borderLeft: "2px solid var(--red)",
                  padding: "10px 12px",
                  marginBottom: "8px",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "4px", flexWrap: m("wrap", undefined), gap: m("2px 8px", undefined) }}>
                  <span style={{ fontSize: "12px", color: "var(--text-primary)" }}>{d.name}</span>
                  <span style={{ fontSize: "12px", color: "var(--red)" }}>{fmtFull(d.amount)}</span>
                </div>
                <div style={{ fontSize: "11px", color: "var(--red)", letterSpacing: "0.05em", marginBottom: "4px" }}>
                  {d.dates.join(" · ")}
                </div>
                <div style={{ fontSize: "12px", color: "var(--text-muted)", lineHeight: "1.5" }}>{d.note}</div>
              </div>
            ))}
          </div>
        )}

        {/* Wins — always last */}
        {rev.wins.length > 0 && (
          <div style={{ marginBottom: "20px", maxWidth: "680px" }}>
            <div style={sectionLabel("var(--green)")}>WINS</div>
            {rev.wins.map((w, i) => (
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
                {w}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  // One-click fix button (or its receipt) under an insight in the list.
  const renderApplyAction = (insight: AIInsight, idx: number) => {
    const action = insight.action;
    if (!action) return null;
    const applyKey = insight.id || String(idx);
    const state = applyState[applyKey];
    if (state?.status === "done") {
      return (
        <div
          style={{
            marginTop: "6px",
            fontSize: "11px",
            letterSpacing: "0.05em",
            padding: "3px 8px",
            color: "var(--green)",
            border: "1px solid #05966944",
            background: "#05966911",
            display: "inline-block",
            lineHeight: "1.4",
            maxWidth: m("100%", undefined),
          }}
        >
          ✓ {state.summary}
        </div>
      );
    }
    return (
      <div style={{ marginTop: "6px" }}>
        <button
          onClick={(e) => {
            e.stopPropagation();
            handleApplyAction(insight, applyKey);
          }}
          disabled={state?.status === "pending"}
          style={{
            fontSize: "11px",
            letterSpacing: "0.08em",
            padding: m("8px 10px", "3px 8px"),
            minHeight: m("36px", undefined),
            maxWidth: m("100%", undefined),
            color:
              state?.status === "error" ? "var(--red)" : "var(--green)",
            border: `1px solid ${
              state?.status === "error" ? "#cc333344" : "var(--border-active)"
            }`,
            background: "transparent",
            cursor: state?.status === "pending" ? "wait" : "pointer",
            textAlign: "left",
          }}
          title={
            state?.status === "error" && state.detail
              ? state.detail
              : undefined
          }
        >
          {state?.status === "pending"
            ? "APPLYING..."
            : state?.status === "error"
            ? "✗ FAILED — RETRY"
            : `► ${action.label}`}
        </button>
        {state?.status === "error" && state.detail && (
          <div
            style={{
              marginTop: "3px",
              fontSize: "11px",
              color: "var(--text-muted)",
              lineHeight: "1.4",
            }}
          >
            {state.detail}
          </div>
        )}
      </div>
    );
  };

  // Mobile: the desktop insights sidebar becomes a horizontally scrollable
  // strip of compact cards above the chat. Tapping a card opens its detail.
  const renderMobileInsightStrip = () => {
    const stateLine = (text: string, color = "var(--text-muted)") => (
      <div style={{ padding: "12px", fontSize: "11px", letterSpacing: "0.06em", color }}>{text}</div>
    );
    return (
      <div
        style={{
          flexShrink: 0,
          borderBottom: "1px solid var(--border-default)",
          background: "var(--bg-ai)",
        }}
      >
        <div
          style={{
            background: "var(--bg-ai-head)",
            borderBottom: insightStripOpen ? "1px solid var(--border-subtle)" : "none",
            padding: "0 12px",
            minHeight: "40px",
            fontSize: "11px",
            letterSpacing: "0.08em",
            color: "var(--amber)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "8px",
          }}
        >
          <button
            onClick={() => setInsightStripOpen((v) => !v)}
            style={{
              fontSize: "11px",
              letterSpacing: "0.08em",
              color: "var(--amber)",
              background: "transparent",
              border: "none",
              padding: "10px 0",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "8px",
              minWidth: 0,
              textAlign: "left",
            }}
          >
            <span>{insightStripOpen ? "▾" : "▸"}</span>
            <span>{insightsLoading ? "GENERATING INSIGHTS..." : "LIVE INSIGHTS"}</span>
            <span style={{ color: "var(--amber-dark)" }}>{insights.length}</span>
          </button>
          {!insightsLoading && (
            <button
              onClick={refreshInsights}
              style={{
                fontSize: "11px",
                color: "var(--text-muted)",
                background: "transparent",
                border: "1px solid var(--border-default)",
                padding: "6px 10px",
                minHeight: "32px",
                cursor: "pointer",
                letterSpacing: "0.06em",
                flexShrink: 0,
              }}
            >
              REFRESH
            </button>
          )}
        </div>

        {insightStripOpen &&
          (insightsLoading ? (
            stateLine("ANALYZING FINANCIAL DATA...")
          ) : insightsQuery.isError ? (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", padding: "8px 12px" }}>
              <span style={{ fontSize: "11px", color: "var(--red)", letterSpacing: "0.06em" }}>FAILED TO LOAD INSIGHTS</span>
              <button
                onClick={refreshInsights}
                style={{
                  fontSize: "11px",
                  letterSpacing: "0.08em",
                  padding: "6px 12px",
                  minHeight: "32px",
                  color: "var(--amber)",
                  border: "1px solid var(--border-amber)",
                  background: "var(--bg-amber)",
                  cursor: "pointer",
                  flexShrink: 0,
                }}
              >
                RETRY
              </button>
            </div>
          ) : insights.length === 0 ? (
            stateLine("NO INSIGHTS AVAILABLE")
          ) : (
            <div
              style={{
                display: "flex",
                gap: "8px",
                overflowX: "auto",
                padding: "10px 12px",
                scrollSnapType: "x proximity",
                scrollPaddingLeft: "12px",
                scrollbarWidth: "none",
              }}
            >
              {insights.map((insight, idx) => {
                const tag = TAG_COLORS[insight.tag] || TAG_FALLBACK;
                return (
                  <div
                    key={insight.id || idx}
                    onClick={() => handleSelectInsight(insight, idx)}
                    style={{
                      flex: "0 0 auto",
                      width: "min(250px, 72vw)",
                      padding: "10px",
                      border: "1px solid var(--border-ai)",
                      borderLeft: `2px solid ${tag.color}`,
                      background: "var(--bg-ai-msg)",
                      cursor: "pointer",
                      scrollSnapAlign: "start",
                      display: "flex",
                      flexDirection: "column",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "4px" }}>
                      <span
                        style={{
                          fontSize: "11px",
                          padding: "1px 4px",
                          color: tag.color,
                          border: `1px solid ${tag.border}`,
                        }}
                      >
                        {insight.tag}
                      </span>
                      <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>{insight.priority}</span>
                    </div>
                    <div
                      style={{
                        fontSize: "13px",
                        color: "var(--text-primary)",
                        lineHeight: "1.35",
                        display: "-webkit-box",
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: "vertical",
                        overflow: "hidden",
                      }}
                    >
                      {insight.title}
                    </div>
                    {insight.subtitle && (
                      <div
                        style={{
                          fontSize: "11px",
                          color: "var(--text-muted)",
                          marginTop: "2px",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {insight.subtitle}
                      </div>
                    )}
                    {insight.action && renderApplyAction(insight, idx)}
                  </div>
                );
              })}
            </div>
          ))}
      </div>
    );
  };

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: m("100%", "calc(100vh - 90px)"),
        minHeight: m(0, undefined),
        overflowWrap: m("break-word", undefined),
      }}
    >
      {/* Tab bar */}
      <div
        style={{
          display: "flex",
          borderBottom: "1px solid var(--border-default)",
          background: "var(--bg-card)",
          overflowX: m("auto", undefined),
          scrollbarWidth: m("none", undefined),
          flexShrink: m(0, undefined),
        }}
      >
        {(["insights", "scenarios", "tax", "review"] as TabType[]).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            style={{
              fontSize: "11px",
              letterSpacing: m("0.06em", "0.15em"),
              padding: m("0 14px", "8px 20px"),
              minHeight: m("44px", undefined),
              whiteSpace: m("nowrap", undefined),
              flex: m("1 0 auto", undefined),
              color: activeTab === tab ? "var(--amber)" : "var(--text-muted)",
              background: "transparent",
              border: "none",
              borderBottom: activeTab === tab ? "2px solid var(--amber)" : "2px solid transparent",
              cursor: "pointer",
              transition: "all 0.15s",
            }}
          >
            {isMobile && tab === "review" ? "REVIEW" : TAB_LABELS[tab]}
          </button>
        ))}
      </div>

      {/* Tab content */}
      {activeTab === "insights" && isMobile ? (
        <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0, overflow: "hidden" }}>
          {!selectedInsight && renderMobileInsightStrip()}
          <div
            style={{
              flex: 1,
              minHeight: 0,
              display: "flex",
              flexDirection: "column",
              background: "var(--bg-ai)",
            }}
          >
            {selectedInsight ? renderInsightDetail() : renderGeneralChat()}
          </div>
        </div>
      ) : activeTab === "insights" ? (
        <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
          {/* Left: Insights panel */}
          <div
            style={{
              width: "240px",
              borderRight: "1px solid var(--border-default)",
              display: "flex",
              flexDirection: "column",
            }}
          >
            <div
              style={{
                background: "var(--bg-ai-head)",
                borderBottom: "1px solid var(--border-subtle)",
                padding: "5px 12px",
                fontSize: "11px",
                letterSpacing: "0.15em",
                color: "var(--amber)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <span>
                {insightsLoading ? "GENERATING INSIGHTS..." : "LIVE INSIGHTS"}
              </span>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <span style={{ color: "var(--amber-dark)" }}>{insights.length}</span>
                {!insightsLoading && (
                  <button
                    onClick={refreshInsights}
                    style={{
                      fontSize: "11px",
                      color: "var(--text-muted)",
                      background: "transparent",
                      border: "1px solid var(--border-default)",
                      padding: "1px 5px",
                      cursor: "pointer",
                      letterSpacing: "0.1em",
                    }}
                  >
                    REFRESH
                  </button>
                )}
              </div>
            </div>

            <div style={{ flex: 1, overflow: "auto" }}>
              {insightsLoading ? (
                <div
                  style={{
                    padding: "20px 12px",
                    fontSize: "11px",
                    color: "var(--text-muted)",
                    textAlign: "center",
                  }}
                >
                  ANALYZING FINANCIAL DATA...
                </div>
              ) : insightsQuery.isError ? (
                <div
                  style={{
                    padding: "20px 12px",
                    textAlign: "center",
                    display: "flex",
                    flexDirection: "column",
                    gap: "10px",
                    alignItems: "center",
                  }}
                >
                  <div style={{ fontSize: "11px", color: "var(--red)", lineHeight: "1.5" }}>
                    FAILED TO LOAD INSIGHTS
                  </div>
                  <button
                    onClick={refreshInsights}
                    style={{
                      fontSize: "11px",
                      letterSpacing: "0.1em",
                      padding: "3px 10px",
                      color: "var(--amber)",
                      border: "1px solid var(--border-amber)",
                      background: "var(--bg-amber)",
                      cursor: "pointer",
                    }}
                  >
                    RETRY
                  </button>
                </div>
              ) : insights.length === 0 ? (
                <div
                  style={{
                    padding: "20px 12px",
                    fontSize: "11px",
                    color: "var(--text-muted)",
                    textAlign: "center",
                  }}
                >
                  NO INSIGHTS AVAILABLE
                </div>
              ) : (
                insights.map((insight, idx) => (
                  <div
                    key={insight.id || idx}
                    onClick={() => handleSelectInsight(insight, idx)}
                    style={{
                      padding: "8px 12px",
                      borderBottom: "1px solid var(--border-subtle)",
                      borderLeft:
                        selectedInsightIdx === idx
                          ? "2px solid var(--amber)"
                          : "2px solid transparent",
                      background:
                        selectedInsightIdx === idx ? "var(--bg-ai-selected)" : "transparent",
                      cursor: "pointer",
                      transition: "background 0.15s",
                    }}
                    onMouseEnter={(e) => {
                      if (selectedInsightIdx !== idx) {
                        e.currentTarget.style.background = "var(--bg-ai-hover)";
                        e.currentTarget.style.borderLeft = "2px solid #d4a01066";
                      }
                    }}
                    onMouseLeave={(e) => {
                      if (selectedInsightIdx !== idx) {
                        e.currentTarget.style.background = "transparent";
                        e.currentTarget.style.borderLeft = "2px solid transparent";
                      }
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "6px",
                        marginBottom: "3px",
                      }}
                    >
                      <span
                        style={{
                          fontSize: "11px",
                          padding: "1px 4px",
                          color: (TAG_COLORS[insight.tag] || TAG_FALLBACK).color,
                          border: `1px solid ${(TAG_COLORS[insight.tag] || TAG_FALLBACK).border}`,
                        }}
                      >
                        {insight.tag}
                      </span>
                      <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                        {insight.priority}
                      </span>
                    </div>
                    <div
                      style={{
                        fontSize: "12px",
                        color: "var(--text-primary)",
                        lineHeight: "1.4",
                      }}
                    >
                      {insight.title}
                    </div>
                    <div
                      style={{
                        fontSize: "11px",
                        color: "var(--text-muted)",
                        marginTop: "2px",
                      }}
                    >
                      {insight.subtitle}
                    </div>
                    {insight.action && renderApplyAction(insight, idx)}
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Right: Chat or Insight Detail */}
          <div
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              background: "var(--bg-ai)",
            }}
          >
            {selectedInsight ? renderInsightDetail() : renderGeneralChat()}
          </div>
        </div>
      ) : activeTab === "scenarios" ? (
        <div
          style={{
            flex: 1,
            minHeight: m(0, undefined),
            display: "flex",
            flexDirection: "column",
            background: "var(--bg-ai)",
          }}
        >
          {renderScenarios()}
        </div>
      ) : activeTab === "tax" ? (
        <div
          style={{
            flex: 1,
            minHeight: m(0, undefined),
            display: "flex",
            flexDirection: "column",
            background: "var(--bg-ai)",
          }}
        >
          {renderTax()}
        </div>
      ) : (
        <div
          style={{
            flex: 1,
            minHeight: m(0, undefined),
            display: "flex",
            flexDirection: "column",
            background: "var(--bg-ai)",
          }}
        >
          {renderMonthlyReview()}
        </div>
      )}
    </div>
  );
}
