import { useState, useEffect, useRef } from "react";
import { getAIInsights, sendAIChat, type AIInsight } from "../services/api";

interface Message {
  id: number;
  role: "ai" | "user";
  text: string;
  timestamp: string;
}

const TAG_COLORS: Record<string, string> = {
  ALERT: "#cc3333",
  WARN: "#d4a010",
  GOOD: "#059669",
  INFO: "#3d7ab8",
};

const SUGGESTED_PROMPTS = [
  "How is my net worth trending?",
  "Where am I overspending?",
  "Am I on track for my goals?",
  "What should I pay off first?",
  "How much can I save this month?",
];

const ts = () =>
  new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false });

export default function AIAdvisor() {
  const [selectedInsight, setSelectedInsight] = useState<number | null>(null);
  const [insights, setInsights] = useState<AIInsight[]>([]);
  const [insightsLoading, setInsightsLoading] = useState(true);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 1,
      role: "ai",
      text: "Welcome to the AI Advisor. I have access to your live financial data including accounts, transactions, goals, and net worth history. Ask me anything about your finances.",
      timestamp: ts(),
    },
  ]);
  const [input, setInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const nextId = useRef(2);

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Load insights on mount
  useEffect(() => {
    loadInsights();
  }, []);

  const loadInsights = async () => {
    setInsightsLoading(true);
    try {
      const data = await getAIInsights();
      setInsights(data.insights);
    } catch {
      setInsights([
        {
          tag: "INFO",
          priority: "HIGH",
          title: "Could not load insights",
          subtitle: "Check that the backend is running and API key is configured.",
        },
      ]);
    } finally {
      setInsightsLoading(false);
    }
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

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setChatLoading(true);

    // Build history from existing messages (excluding welcome message)
    const history = messages
      .filter((m) => m.id > 1)
      .map((m) => ({
        role: m.role === "ai" ? "assistant" : "user",
        content: m.text,
      }));

    try {
      const data = await sendAIChat(msg, history);
      const aiMsg: Message = {
        id: nextId.current++,
        role: "ai",
        text: data.response,
        timestamp: ts(),
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch {
      const errMsg: Message = {
        id: nextId.current++,
        role: "ai",
        text: "Sorry, I was unable to process that request. Please try again.",
        timestamp: ts(),
      };
      setMessages((prev) => [...prev, errMsg]);
    } finally {
      setChatLoading(false);
    }
  };

  return (
    <div style={{ display: "flex", height: "calc(100vh - 90px)" }}>
      {/* Left: Insights panel */}
      <div
        style={{
          width: "240px",
          borderRight: "1px solid #0f1f0f",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div
          style={{
            background: "#030803",
            borderBottom: "1px solid #080f08",
            padding: "5px 12px",
            fontSize: "9px",
            letterSpacing: "0.15em",
            color: "#d4a010",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <span>{insightsLoading ? "GENERATING INSIGHTS..." : "LIVE INSIGHTS"}</span>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span style={{ color: "#7a6020" }}>{insights.length}</span>
            {!insightsLoading && (
              <button
                onClick={loadInsights}
                style={{
                  fontSize: "9px",
                  color: "#4a6a4a",
                  background: "transparent",
                  border: "1px solid #0f1f0f",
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
            <div style={{ padding: "20px 12px", fontSize: "9px", color: "#4a6a4a", textAlign: "center" }}>
              ANALYZING FINANCIAL DATA...
            </div>
          ) : (
            insights.map((insight, idx) => (
              <div
                key={idx}
                onClick={() => setSelectedInsight(idx)}
                style={{
                  padding: "8px 12px",
                  borderBottom: "1px solid #080f08",
                  borderLeft:
                    selectedInsight === idx
                      ? "2px solid #d4a010"
                      : "2px solid transparent",
                  background:
                    selectedInsight === idx ? "#050500" : "transparent",
                  cursor: "pointer",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "3px" }}>
                  <span
                    style={{
                      fontSize: "9px",
                      padding: "1px 4px",
                      color: TAG_COLORS[insight.tag] || "#4a6a4a",
                      border: `1px solid ${(TAG_COLORS[insight.tag] || "#4a6a4a")}33`,
                    }}
                  >
                    {insight.tag}
                  </span>
                  <span style={{ fontSize: "8px", color: "#4a6a4a" }}>
                    {insight.priority}
                  </span>
                </div>
                <div style={{ fontSize: "10px", color: "#e8f0e8", lineHeight: "1.4" }}>
                  {insight.title}
                </div>
                <div style={{ fontSize: "9px", color: "#4a6a4a", marginTop: "2px" }}>
                  {insight.subtitle}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Right: Chat area */}
      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          background: "#030300",
        }}
      >
        {/* Chat header */}
        <div
          style={{
            background: "#030803",
            borderBottom: "1px solid #1a1200",
            padding: "6px 16px",
            fontSize: "9px",
            letterSpacing: "0.1em",
            color: "#4a6a4a",
          }}
        >
          ASK ADVISOR // POWERED BY <span style={{ color: "#d4a010" }}>CLAUDE</span> · READS YOUR LIVE DATA
        </div>

        {/* Messages */}
        <div style={{ flex: 1, overflow: "auto", padding: "12px 16px" }}>
          {messages.map((msg) => (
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
                  fontSize: "8px",
                  color: msg.role === "ai" ? "#7a6020" : "#4a6a4a",
                  marginBottom: "3px",
                  letterSpacing: "0.1em",
                  textAlign: msg.role === "user" ? "right" : "left",
                }}
              >
                {msg.role === "ai" ? "AI ADVISOR" : "YOU"} · {msg.timestamp}
              </div>
              <div
                style={{
                  background: msg.role === "ai" ? "#030300" : "#050f05",
                  border: `1px solid ${msg.role === "ai" ? "#1a1200" : "#1a3a1a"}`,
                  borderLeft: msg.role === "ai" ? "2px solid #d4a010" : undefined,
                  borderRight: msg.role === "user" ? "2px solid #059669" : undefined,
                  padding: "8px 10px",
                  fontSize: "10px",
                  color: "#e8f0e8",
                  lineHeight: "1.5",
                  whiteSpace: "pre-wrap",
                }}
              >
                {msg.text}
              </div>
            </div>
          ))}
          {chatLoading && (
            <div
              style={{
                marginBottom: "10px",
                maxWidth: "80%",
              }}
            >
              <div
                style={{
                  fontSize: "8px",
                  color: "#7a6020",
                  marginBottom: "3px",
                  letterSpacing: "0.1em",
                }}
              >
                AI ADVISOR · {ts()}
              </div>
              <div
                style={{
                  background: "#030300",
                  border: "1px solid #1a1200",
                  borderLeft: "2px solid #d4a010",
                  padding: "8px 10px",
                  fontSize: "10px",
                  color: "#d4a010",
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
                fontSize: "9px",
                padding: "3px 8px",
                color: chatLoading ? "#2a3a2a" : "#4a6a4a",
                border: "1px solid #0f1f0f",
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
            borderTop: "1px solid #1a1200",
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
              background: "#000000",
              border: "1px solid #1a1200",
              color: "#e8f0e8",
              fontSize: "10px",
              padding: "6px 10px",
              letterSpacing: "0.03em",
            }}
          />
          <button
            onClick={() => handleSend()}
            disabled={chatLoading}
            style={{
              fontSize: "9px",
              letterSpacing: "0.1em",
              padding: "6px 14px",
              color: chatLoading ? "#4a3a00" : "#d4a010",
              border: "1px solid #2a2000",
              background: "#0a0800",
              cursor: chatLoading ? "not-allowed" : "pointer",
            }}
          >
            {chatLoading ? "SENDING..." : "SEND"}
          </button>
        </div>
      </div>
    </div>
  );
}
