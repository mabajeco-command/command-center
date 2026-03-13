import { useState, useEffect, useRef } from "react";
import {
  getAIInsights,
  sendAIChat,
  sendInsightChat,
  type AIInsight,
} from "../services/api";

interface Message {
  id: number;
  role: "ai" | "user";
  text: string;
  timestamp: string;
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

const SUGGESTED_PROMPTS = [
  "How is my net worth trending?",
  "Where am I overspending?",
  "Am I on track for my goals?",
  "What should I pay off first?",
  "How much can I save this month?",
];

const ts = () =>
  new Date().toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

export default function AIAdvisor() {
  const [selectedInsight, setSelectedInsight] = useState<AIInsight | null>(null);
  const [selectedInsightIdx, setSelectedInsightIdx] = useState<number | null>(null);
  const [insights, setInsights] = useState<AIInsight[]>([]);
  const [insightsLoading, setInsightsLoading] = useState(true);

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

  // Load insights on mount
  useEffect(() => {
    loadInsights();
  }, []);

  const loadInsights = async () => {
    setInsightsLoading(true);
    // Clear selection when refreshing
    setSelectedInsight(null);
    setSelectedInsightIdx(null);
    setInsightMessages([]);
    try {
      const data = await getAIInsights();
      setInsights(data.insights);
    } catch {
      setInsights([]);
    } finally {
      setInsightsLoading(false);
    }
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
      let data;
      if (selectedInsight) {
        data = await sendInsightChat(
          selectedInsight.id,
          selectedInsight.title,
          selectedInsight.detail,
          msg,
          history,
        );
      } else {
        data = await sendAIChat(msg, history);
      }
      const aiMsg: Message = {
        id: nextId.current++,
        role: "ai",
        text: data.response,
        timestamp: ts(),
      };
      if (selectedInsight) {
        setInsightMessages((prev) => [...prev, aiMsg]);
      } else {
        setGeneralMessages((prev) => [...prev, aiMsg]);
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
            padding: "6px 16px",
            display: "flex",
            alignItems: "center",
            gap: "12px",
          }}
        >
          <button
            onClick={handleBack}
            style={{
              fontSize: "11px",
              letterSpacing: "0.1em",
              color: "var(--text-muted)",
              background: "transparent",
              border: "none",
              cursor: "pointer",
              padding: 0,
            }}
            onMouseEnter={(e) => (e.currentTarget.style.color = "var(--text-primary)")}
            onMouseLeave={(e) => (e.currentTarget.style.color = "var(--text-muted)")}
          >
            ← BACK TO INSIGHTS
          </button>
        </div>

        {/* Scrollable content area */}
        <div style={{ flex: 1, overflow: "auto", padding: "16px" }}>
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
              fontSize: "16px",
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
              fontSize: "11px",
              color: "var(--text-primary)",
              lineHeight: "1.7",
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
                  letterSpacing: "0.15em",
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
                        width: "140px",
                        flexShrink: 0,
                      }}
                    >
                      {kn.label}
                    </span>
                    <span
                      style={{
                        fontSize: "11px",
                        color: (KEY_NUMBER_COLORS[kn.type] || KN_FALLBACK).color,
                        fontWeight: 600,
                        width: "100px",
                        flexShrink: 0,
                      }}
                    >
                      {kn.value}
                    </span>
                    <div
                      style={{
                        flex: 1,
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
              letterSpacing: "0.15em",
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
                marginBottom: "10px",
                maxWidth: "90%",
                marginLeft: msg.role === "user" ? "auto" : "0",
                marginRight: msg.role === "ai" ? "auto" : "0",
              }}
            >
              <div
                style={{
                  fontSize: "12px",
                  color: msg.role === "ai" ? "var(--amber-dark)" : "var(--text-muted)",
                  marginBottom: "3px",
                  letterSpacing: "0.1em",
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
                  padding: "8px 10px",
                  fontSize: "12px",
                  color: "var(--text-primary)",
                  lineHeight: "1.5",
                  whiteSpace: "pre-wrap",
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
            padding: "8px 16px",
            borderTop: "1px solid var(--border-ai)",
            display: "flex",
            gap: "8px",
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
              background: "var(--bg-page)",
              border: "1px solid var(--border-ai)",
              color: "var(--text-primary)",
              fontSize: "12px",
              padding: "6px 10px",
              letterSpacing: "0.03em",
            }}
          />
          <button
            onClick={() => handleSend()}
            disabled={chatLoading}
            style={{
              fontSize: "11px",
              letterSpacing: "0.1em",
              padding: "6px 14px",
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

  const renderGeneralChat = () => (
    <>
      {/* Chat header */}
      <div
        style={{
          background: "var(--bg-ai-head)",
          borderBottom: "1px solid var(--border-ai)",
          padding: "6px 16px",
          fontSize: "11px",
          letterSpacing: "0.1em",
          color: "var(--text-muted)",
        }}
      >
        ASK ADVISOR // POWERED BY{" "}
        <span style={{ color: "var(--amber)" }}>CLAUDE</span> · READS YOUR LIVE DATA
      </div>

      {/* Messages */}
      <div style={{ flex: 1, overflow: "auto", padding: "12px 16px" }}>
        {generalMessages.map((msg) => (
          <div
            key={msg.id}
            style={{
              marginBottom: "10px",
              maxWidth: "80%",
              marginLeft: msg.role === "user" ? "auto" : "0",
              marginRight: msg.role === "ai" ? "auto" : "0",
            }}
          >
            <div
              style={{
                fontSize: "12px",
                color: msg.role === "ai" ? "var(--amber-dark)" : "var(--text-muted)",
                marginBottom: "3px",
                letterSpacing: "0.1em",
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
                padding: "8px 10px",
                fontSize: "12px",
                color: "var(--text-primary)",
                lineHeight: "1.5",
                whiteSpace: "pre-wrap",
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
          padding: "4px 16px",
          display: "flex",
          gap: "6px",
          flexWrap: "wrap",
        }}
      >
        {SUGGESTED_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            onClick={() => handleSend(prompt)}
            disabled={chatLoading}
            style={{
              fontSize: "11px",
              padding: "3px 8px",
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
          padding: "8px 16px",
          borderTop: "1px solid var(--border-ai)",
          display: "flex",
          gap: "8px",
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
            background: "var(--bg-page)",
            border: "1px solid var(--border-ai)",
            color: "var(--text-primary)",
            fontSize: "12px",
            padding: "6px 10px",
            letterSpacing: "0.03em",
          }}
        />
        <button
          onClick={() => handleSend()}
          disabled={chatLoading}
          style={{
            fontSize: "11px",
            letterSpacing: "0.1em",
            padding: "6px 14px",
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

  return (
    <div style={{ display: "flex", height: "calc(100vh - 90px)" }}>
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
                onClick={loadInsights}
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
  );
}
