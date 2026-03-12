import { useState } from "react";

interface Insight {
  id: number;
  tag: "ALERT" | "WARN" | "GOOD" | "INFO";
  priority: "HIGH" | "MEDIUM" | "LOW";
  title: string;
  detail: string;
}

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

const MOCK_INSIGHTS: Insight[] = [
  { id: 1, tag: "ALERT", priority: "HIGH", title: "Credit utilization approaching 30%", detail: "Card ending 4521 · $2,847 of $10,000 limit" },
  { id: 2, tag: "WARN", priority: "HIGH", title: "Subscription spending up 23% MoM", detail: "3 new recurring charges detected this period" },
  { id: 3, tag: "GOOD", priority: "MEDIUM", title: "Emergency fund on track for Q3 target", detail: "Currently at 67% · $6,700 of $10,000" },
  { id: 4, tag: "INFO", priority: "MEDIUM", title: "Consider high-yield savings migration", detail: "Current APY 0.5% vs available 4.5%" },
  { id: 5, tag: "GOOD", priority: "LOW", title: "Net worth grew 3.2% this month", detail: "Strongest growth in savings category" },
  { id: 6, tag: "WARN", priority: "MEDIUM", title: "Grocery spending above monthly average", detail: "$847 vs $620 average · 37% over" },
];

const SUGGESTED_PROMPTS = [
  "How can I reduce monthly expenses?",
  "What's my savings rate?",
  "Analyze my spending patterns",
  "When will I reach my goal?",
];

export default function AIAdvisor() {
  const [selectedInsight, setSelectedInsight] = useState<number | null>(null);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 1,
      role: "ai",
      text: "Welcome to the AI Advisor. I have access to your live financial data including accounts, transactions, goals, and net worth history. Ask me anything about your finances.",
      timestamp: new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false }),
    },
  ]);
  const [input, setInput] = useState("");

  const handleSend = (text?: string) => {
    const msg = text || input;
    if (!msg.trim()) return;

    const userMsg: Message = {
      id: messages.length + 1,
      role: "user",
      text: msg,
      timestamp: new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false }),
    };

    const aiMsg: Message = {
      id: messages.length + 2,
      role: "ai",
      text: "Analysis in progress. This feature will connect to Claude's API to provide real-time financial insights based on your linked account data, transaction history, and goal progress.",
      timestamp: new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false }),
    };

    setMessages([...messages, userMsg, aiMsg]);
    setInput("");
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
          }}
        >
          <span>LIVE INSIGHTS</span>
          <span style={{ color: "#554400" }}>{MOCK_INSIGHTS.length}</span>
        </div>

        <div style={{ flex: 1, overflow: "auto" }}>
          {MOCK_INSIGHTS.map((insight) => (
            <div
              key={insight.id}
              onClick={() => setSelectedInsight(insight.id)}
              style={{
                padding: "8px 12px",
                borderBottom: "1px solid #080f08",
                borderLeft:
                  selectedInsight === insight.id
                    ? "2px solid #d4a010"
                    : "2px solid transparent",
                background:
                  selectedInsight === insight.id ? "#050500" : "transparent",
                cursor: "pointer",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "3px" }}>
                <span
                  style={{
                    fontSize: "9px",
                    padding: "1px 4px",
                    color: TAG_COLORS[insight.tag],
                    border: `1px solid ${TAG_COLORS[insight.tag]}33`,
                  }}
                >
                  {insight.tag}
                </span>
                <span style={{ fontSize: "8px", color: "#1a3a1a" }}>
                  {insight.priority}
                </span>
              </div>
              <div style={{ fontSize: "10px", color: "#e8f0e8", lineHeight: "1.4" }}>
                {insight.title}
              </div>
              <div style={{ fontSize: "9px", color: "#1a3a1a", marginTop: "2px" }}>
                {insight.detail}
              </div>
            </div>
          ))}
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
            color: "#2a4a2a",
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
                  color: msg.role === "ai" ? "#554400" : "#1a3a1a",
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
                }}
              >
                {msg.text}
              </div>
            </div>
          ))}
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
              style={{
                fontSize: "9px",
                padding: "3px 8px",
                color: "#2a4a2a",
                border: "1px solid #0f1f0f",
                background: "transparent",
                cursor: "pointer",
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
            style={{
              fontSize: "9px",
              letterSpacing: "0.1em",
              padding: "6px 14px",
              color: "#d4a010",
              border: "1px solid #2a2000",
              background: "#0a0800",
              cursor: "pointer",
            }}
          >
            SEND
          </button>
        </div>
      </div>
    </div>
  );
}
