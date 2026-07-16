import { useState, useEffect, useRef, useMemo } from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
} from "recharts";
import {
  useMarketNews,
  useIndices,
  useWatchlist,
  useStockDetail,
  useAddToWatchlist,
  useRemoveFromWatchlist,
  useSymbolLookup,
  useAIStockAnalysis,
} from "../hooks/useMarkets";
import { useHoldings, useAllocation } from "../hooks/useInvestments";
import type {
  WatchlistItemData,
  AIStockAnalysis,
  SymbolLookupResult,
  AllocationEntry,
} from "../services/api";
import { fmtCurrency } from "../lib/format";

/* ── helpers ─────────────────────────────────────────────────── */

const pctColor = (v: number | null | undefined) => ((v ?? 0) >= 0 ? "var(--green)" : "var(--red)");
const pctArrow = (v: number | null | undefined) => ((v ?? 0) >= 0 ? "▲" : "▼");
const timeAgo = (ts: number) => {
  const diff = Math.floor(Date.now() / 1000 - ts);
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
};

// US market holidays keyed by year (month-day). Unknown years fall back
// to weekend/hours-only checks.
const MARKET_HOLIDAYS: Record<number, string[]> = {
  2026: [
    "01-01", "01-19", "02-16", "04-03", "05-25", "06-19",
    "07-03", "09-07", "11-26", "12-25",
  ],
  2027: [
    "01-01", "01-18", "02-15", "03-26", "05-31", "06-18",
    "07-05", "09-06", "11-25", "12-24",
  ],
};

const OPEN_MINS = 9 * 60 + 30; // 9:30 AM ET
const CLOSE_MINS = 16 * 60; // 4:00 PM ET

const isHolidayDate = (d: Date) => {
  const table = MARKET_HOLIDAYS[d.getFullYear()];
  if (!table) return false; // unknown year — graceful fallback
  const mmdd = `${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return table.includes(mmdd);
};

const isTradingDay = (d: Date) => d.getDay() >= 1 && d.getDay() <= 5 && !isHolidayDate(d);

const getMarketStatus = () => {
  const now = new Date();
  const et = new Date(now.toLocaleString("en-US", { timeZone: "America/New_York" }));
  const mins = et.getHours() * 60 + et.getMinutes();
  const isHoliday = isHolidayDate(et);
  const isOpen = isTradingDay(et) && mins >= OPEN_MINS && mins <= CLOSE_MINS;

  let nextOpen: string;
  if (isTradingDay(et) && mins < OPEN_MINS) {
    nextOpen = "Today 9:30 AM ET";
  } else {
    const next = new Date(et.getFullYear(), et.getMonth(), et.getDate());
    do {
      next.setDate(next.getDate() + 1);
    } while (!isTradingDay(next));
    const today = new Date(et.getFullYear(), et.getMonth(), et.getDate());
    const dayDiff = Math.round((next.getTime() - today.getTime()) / 86_400_000);
    nextOpen =
      dayDiff === 1
        ? "Tomorrow 9:30 AM ET"
        : `${next.toLocaleDateString("en-US", { weekday: "short" })} 9:30 AM ET`;
  }

  return { isOpen, nextOpen, isHoliday };
};

const nowStamp = () =>
  new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });

/* ── Sparkline ───────────────────────────────────────────────── */

function Sparkline({ data, width = 80, height = 28 }: { data: number[]; width?: number; height?: number }) {
  if (!data || data.length < 2) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const isUp = data[data.length - 1] >= data[0];
  const color = isUp ? "#059669" : "#cc3333";

  const points = data.map((v, i) => {
    const x = (i / (data.length - 1)) * width;
    const y = height - ((v - min) / range) * (height - 4) - 2;
    return `${x},${y}`;
  });

  return (
    <svg width={width} height={height} style={{ display: "block" }}>
      <polyline
        points={points.join(" ")}
        fill="none"
        stroke={color}
        strokeWidth="1.5"
      />
    </svg>
  );
}

/* ── News Ticker ─────────────────────────────────────────────── */

function NewsTicker({ headlines }: { headlines: { headline: string; url: string }[] }) {
  if (!headlines.length) return null;
  const items = [...headlines, ...headlines];
  return (
    <div
      style={{
        background: "var(--bg-brand)",
        borderTop: "1px solid var(--border-default)",
        borderBottom: "1px solid var(--border-default)",
        overflow: "hidden",
        whiteSpace: "nowrap",
        padding: "10px 0",
      }}
    >
      <div
        style={{
          display: "inline-block",
          animation: "ticker-scroll 120s linear infinite",
        }}
      >
        {items.map((h, i) => (
          <span key={i} style={{ marginRight: "60px" }}>
            <span style={{ color: "var(--green)", marginRight: "8px", fontSize: "16px" }}>●</span>
            <a
              href={h.url}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                color: "var(--text-primary)",
                textDecoration: "none",
                fontSize: "13px",
                fontWeight: 800,
                letterSpacing: "0.04em",
                fontFamily: "'Courier New', monospace",
              }}
            >
              {h.headline}
            </a>
            <span style={{ color: "var(--green)", margin: "0 60px 0 0", fontSize: "16px" }}>·</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/* ── Indices Bar ─────────────────────────────────────────────── */

function IndicesBar({ indices }: { indices: { symbol: string; name: string; price: number; change_pct: number }[] }) {
  return (
    <div
      style={{
        background: "var(--bg-surface)",
        padding: "8px 20px",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: "8px",
        borderBottom: "1px solid var(--border-default)",
        flexWrap: "wrap",
      }}
    >
      {indices.map((idx, i) => (
        <span key={idx.symbol} style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
          <span style={{ color: "var(--text-muted)", fontSize: "10px", letterSpacing: "0.1em", textTransform: "uppercase" }}>
            {idx.name}
          </span>
          <span style={{ color: "var(--text-primary)", fontSize: "12px", fontFamily: "monospace" }}>
            {fmtCurrency(idx.price)}
          </span>
          <span style={{ color: pctColor(idx.change_pct), fontSize: "11px", fontFamily: "monospace" }}>
            {pctArrow(idx.change_pct)} {(idx.change_pct ?? 0) >= 0 ? "+" : ""}{idx.change_pct?.toFixed(2)}%
          </span>
          {i < indices.length - 1 && (
            <span style={{ color: "var(--border-default)", margin: "0 6px" }}>|</span>
          )}
        </span>
      ))}
    </div>
  );
}

/* ── Search Modal ────────────────────────────────────────────── */

function SearchModal({
  open,
  onClose,
  onAdd,
}: {
  open: boolean;
  onClose: () => void;
  onAdd: (symbol: string) => void;
}) {
  const [ticker, setTicker] = useState("");
  const [result, setResult] = useState<SymbolLookupResult | null>(null);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const lookupMut = useSymbolLookup();

  useEffect(() => {
    if (open) {
      setTicker("");
      setResult(null);
      setError("");
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [open]);

  const handleSearch = () => {
    const sym = ticker.trim().toUpperCase();
    if (!sym) return;
    setError("");
    setResult(null);
    lookupMut.mutate(sym, {
      onSuccess: (data) => setResult(data),
      onError: () => setError(`No data found for "${sym}". Check the ticker and try again.`),
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") handleSearch();
  };

  if (!open) return null;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.8)",
        zIndex: 1000,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
      onClick={onClose}
    >
      <div
        style={{
          background: "var(--bg-dropdown)",
          border: "1px solid var(--border-default)",
          padding: "24px",
          width: "480px",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ fontSize: "11px", letterSpacing: "0.1em", color: "var(--text-muted)", marginBottom: "12px" }}>
          ADD TO WATCHLIST
        </div>

        {/* Ticker input + search button */}
        <div style={{ display: "flex", gap: "8px" }}>
          <input
            ref={inputRef}
            value={ticker}
            onChange={(e) => setTicker(e.target.value.replace(/[^a-zA-Z.]/g, "").toUpperCase())}
            onKeyDown={handleKeyDown}
            placeholder="Enter ticker symbol (e.g. AAPL)"
            style={{
              flex: 1,
              background: "var(--bg-page)",
              border: "1px solid var(--border-brand)",
              color: "var(--text-primary)",
              padding: "8px 12px",
              fontSize: "13px",
              fontFamily: "monospace",
              outline: "none",
              letterSpacing: "0.08em",
              boxSizing: "border-box",
            }}
          />
          <button
            onClick={handleSearch}
            disabled={lookupMut.isPending || !ticker.trim()}
            style={{
              background: "transparent",
              border: "1px solid var(--green)",
              color: "var(--green)",
              padding: "8px 16px",
              fontSize: "11px",
              letterSpacing: "0.1em",
              cursor: lookupMut.isPending || !ticker.trim() ? "not-allowed" : "pointer",
              opacity: lookupMut.isPending || !ticker.trim() ? 0.5 : 1,
              whiteSpace: "nowrap",
            }}
          >
            {lookupMut.isPending ? "..." : "SEARCH"}
          </button>
        </div>

        {/* Error message */}
        {error && (
          <div style={{ marginTop: "12px", fontSize: "11px", color: "var(--red)", padding: "8px", background: "var(--bg-danger)", border: "1px solid #cc333322" }}>
            {error}
          </div>
        )}

        {/* Result card */}
        {result && (
          <div style={{ marginTop: "16px", border: "1px solid var(--border-brand)", padding: "16px", background: "var(--bg-card)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "12px" }}>
              <div>
                <span style={{ fontSize: "16px", color: "var(--green)", fontWeight: 700, letterSpacing: "0.05em" }}>
                  {result.symbol}
                </span>
                <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "2px" }}>
                  {result.name}
                  {result.exchange && <span style={{ marginLeft: "8px", color: "var(--text-disabled)" }}>{result.exchange}</span>}
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div style={{ fontSize: "18px", color: "var(--text-primary)", fontFamily: "monospace", fontWeight: 600 }}>
                  {fmtCurrency(result.price)}
                </div>
                <div style={{ fontSize: "12px", color: pctColor(result.change_pct), fontFamily: "monospace" }}>
                  {pctArrow(result.change_pct)} {(result.change ?? 0) >= 0 ? "+" : ""}{fmtCurrency(result.change)}
                  {" "}({(result.change_pct ?? 0) >= 0 ? "+" : ""}{(result.change_pct ?? 0).toFixed(2)}%)
                </div>
              </div>
            </div>

            <div style={{ display: "flex", gap: "16px", marginBottom: "12px" }}>
              <div>
                <span style={{ fontSize: "9px", color: "var(--text-muted)", letterSpacing: "0.1em" }}>HIGH</span>
                <div style={{ fontSize: "11px", color: "var(--text-primary)", fontFamily: "monospace" }}>{fmtCurrency(result.high)}</div>
              </div>
              <div>
                <span style={{ fontSize: "9px", color: "var(--text-muted)", letterSpacing: "0.1em" }}>LOW</span>
                <div style={{ fontSize: "11px", color: "var(--text-primary)", fontFamily: "monospace" }}>{fmtCurrency(result.low)}</div>
              </div>
              {result.industry && (
                <div>
                  <span style={{ fontSize: "9px", color: "var(--text-muted)", letterSpacing: "0.1em" }}>INDUSTRY</span>
                  <div style={{ fontSize: "11px", color: "var(--text-primary)" }}>{result.industry}</div>
                </div>
              )}
            </div>

            <button
              onClick={() => {
                onAdd(result.symbol);
                onClose();
              }}
              style={{
                width: "100%",
                background: "transparent",
                border: "1px solid var(--green)",
                color: "var(--green)",
                padding: "8px",
                fontSize: "11px",
                letterSpacing: "0.1em",
                cursor: "pointer",
              }}
            >
              ADD {result.symbol} TO WATCHLIST
            </button>
          </div>
        )}

        <div style={{ marginTop: "16px", textAlign: "right" }}>
          <button
            onClick={onClose}
            style={{
              background: "transparent",
              border: "1px solid var(--border-brand)",
              color: "var(--text-muted)",
              padding: "4px 16px",
              fontSize: "11px",
              cursor: "pointer",
              letterSpacing: "0.08em",
            }}
          >
            CANCEL
          </button>
        </div>
      </div>
    </div>
  );
}

/* ── Main Markets Page ───────────────────────────────────────── */

export default function Markets() {
  const [selectedSymbol, setSelectedSymbol] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(nowStamp());
  const [analysis, setAnalysis] = useState<AIStockAnalysis | null>(null);
  const [showAllocation, setShowAllocation] = useState(false);

  const newsQ = useMarketNews();
  const indicesQ = useIndices();
  const watchlistQ = useWatchlist();
  const detailQ = useStockDetail(selectedSymbol);
  const addMut = useAddToWatchlist();
  const removeMut = useRemoveFromWatchlist();
  const aiMut = useAIStockAnalysis();
  const holdingsQ = useHoldings();
  const allocationQ = useAllocation();

  const holdings = holdingsQ.data?.holdings || [];
  const sortedHoldings = [...holdings].sort((a, b) => b.value - a.value);
  const totalValue = holdingsQ.data?.total_portfolio_value || 0;
  const totalGainLoss = holdingsQ.data?.total_gain_loss || 0;
  const totalGainLossPct = holdingsQ.data?.total_gain_loss_pct || 0;
  const allocation = allocationQ.data?.allocation || {};

  const headlines = newsQ.data?.headlines || [];
  const indices = indicesQ.data?.indices || [];
  const watchlist = watchlistQ.data?.watchlist || [];

  // Tracks the most recently removed symbol so the auto-select effect
  // can't re-select it from a stale (pre-refetch) watchlist cache.
  const removedSymbolRef = useRef<string | null>(null);

  // Auto-select first item
  useEffect(() => {
    if (!selectedSymbol && watchlist.length > 0) {
      const first = watchlist.find((w) => w.symbol !== removedSymbolRef.current);
      if (first) setSelectedSymbol(first.symbol);
    }
  }, [watchlist, selectedSymbol]);

  // Update timestamp on refetch
  useEffect(() => {
    if (indicesQ.dataUpdatedAt) setLastUpdated(nowStamp());
  }, [indicesQ.dataUpdatedAt]);

  // Clear analysis when symbol changes
  useEffect(() => {
    setAnalysis(null);
  }, [selectedSymbol]);

  const detail = detailQ.data;
  const marketStatus = getMarketStatus();
  const marketOpen = marketStatus.isOpen;

  const chartData = useMemo(() => {
    if (!detail?.candles?.closes) return [];
    return detail.candles.closes.map((c, i) => {
      const prev = i > 0 ? detail.candles.closes[i - 1] : c;
      const isUp = c >= prev;
      return {
        price: c,
        volume: detail.candles.volumes?.[i] || 0,
        volUp: isUp ? (detail.candles.volumes?.[i] || 0) : 0,
        volDown: !isUp ? (detail.candles.volumes?.[i] || 0) : 0,
        time: detail.candles.timestamps?.[i]
          ? new Date(detail.candles.timestamps[i] * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric" })
          : "",
      };
    });
  }, [detail]);

  const chartColor = useMemo(() => {
    if (!chartData.length) return "#059669";
    return chartData[chartData.length - 1].price >= chartData[0].price ? "#059669" : "#cc3333";
  }, [chartData]);

  const handleAskClaude = () => {
    if (!selectedSymbol) return;
    aiMut.mutate(selectedSymbol, {
      onSuccess: (data) => setAnalysis(data),
    });
  };

  const handleAdd = (symbol: string) => {
    addMut.mutate(symbol);
  };

  const handleRemove = (symbol: string) => {
    removedSymbolRef.current = symbol;
    removeMut.mutate(symbol, {
      onSuccess: () => {
        if (selectedSymbol === symbol) {
          // Fall back to the first remaining item, or the empty state —
          // never leave detail polling running for the removed symbol.
          setSelectedSymbol(watchlist.find((w) => w.symbol !== symbol)?.symbol ?? null);
        }
      },
    });
  };

  return (
    <div style={{ minHeight: "100vh", background: "var(--bg-page)" }}>
      {/* Ticker + flash animation CSS */}
      <style>{`
        @keyframes ticker-scroll {
          0% { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
        @keyframes flash-green {
          0% { background-color: rgba(5, 150, 105, 0.3); }
          100% { background-color: transparent; }
        }
        @keyframes flash-red {
          0% { background-color: rgba(204, 51, 51, 0.3); }
          100% { background-color: transparent; }
        }
        .price-flash-green { animation: flash-green 600ms ease-out; }
        .price-flash-red { animation: flash-red 600ms ease-out; }
      `}</style>

      {/* News Ticker */}
      <NewsTicker headlines={headlines} />

      {/* Indices Bar */}
      {indices.length > 0 && <IndicesBar indices={indices} />}

      {/* Status Bar */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "8px 20px",
          borderBottom: "1px solid var(--border-subtle)",
          background: "var(--bg-surface)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <span
            style={{
              display: "inline-block",
              width: "8px",
              height: "8px",
              borderRadius: "50%",
              background: marketOpen ? "var(--green)" : "var(--red)",
              boxShadow: marketOpen ? "0 0 6px #05966966" : "0 0 6px #cc333366",
            }}
          />
          <span
            style={{
              fontSize: "11px",
              fontWeight: 700,
              letterSpacing: "0.1em",
              color: marketOpen ? "var(--green)" : "var(--red)",
              fontFamily: "monospace",
            }}
          >
            {marketOpen ? "MARKET OPEN" : "MARKET CLOSED"}
          </span>
          <span style={{ fontSize: "10px", color: "var(--text-muted)", fontFamily: "monospace" }}>
            {marketOpen ? "9:30 AM – 4:00 PM ET" : `Opens ${marketStatus.nextOpen}`}
          </span>
        </div>
        <span style={{ fontSize: "10px", color: "var(--text-muted)", fontFamily: "monospace" }}>
          {marketOpen ? "LAST UPDATED" : "AS OF CLOSE"} {lastUpdated}
        </span>
      </div>

      {/* Main Content */}
      <div style={{ display: "flex", minHeight: "calc(100vh - 140px)" }}>
        {/* Left Panel — Watchlist */}
        <div
          style={{
            width: "38%",
            borderRight: "1px solid var(--border-subtle)",
            overflow: "auto",
          }}
        >
          {/* Watchlist Header */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              padding: "10px 16px",
              borderBottom: "1px solid var(--border-subtle)",
              background: "var(--bg-panel)",
            }}
          >
            <span style={{ fontSize: "11px", letterSpacing: "0.1em", color: "var(--text-muted)" }}>
              WATCHLIST
            </span>
            <button
              onClick={() => setSearchOpen(true)}
              style={{
                background: "transparent",
                border: "1px solid var(--border-brand)",
                color: "var(--green)",
                fontSize: "13px",
                padding: "2px 10px",
                cursor: "pointer",
                lineHeight: 1,
              }}
            >
              +
            </button>
          </div>

          {/* Watchlist Items */}
          {watchlistQ.isLoading && (
            <div style={{ padding: "40px", textAlign: "center", color: "var(--text-muted)", fontSize: "11px" }}>
              LOADING WATCHLIST...
            </div>
          )}
          {watchlistQ.isError && (
            <div style={{ padding: "40px", textAlign: "center", color: "var(--red)", fontSize: "11px" }}>
              {watchlistQ.error?.message?.includes("503")
                ? "FINNHUB API KEY NOT CONFIGURED"
                : "ERROR LOADING WATCHLIST"}
            </div>
          )}
          {watchlist.map((item) => (
            <WatchlistRow
              key={item.symbol}
              item={item}
              selected={selectedSymbol === item.symbol}
              onClick={() => setSelectedSymbol(item.symbol)}
              onRemove={() => handleRemove(item.symbol)}
            />
          ))}

          {/* ── MY PORTFOLIO ────────────────────────────────── */}
          {sortedHoldings.length > 0 ? (
            <div>
              <div
                style={{
                  padding: "10px 12px 6px",
                  color: "var(--text-muted)",
                  fontSize: "11px",
                  fontWeight: 800,
                  letterSpacing: "0.1em",
                  borderTop: "1px solid var(--border-default)",
                  marginTop: "8px",
                }}
              >
                MY PORTFOLIO
              </div>

              {/* Summary row */}
              <div style={{ padding: "6px 12px 10px", borderBottom: "1px solid var(--border-default)" }}>
                <div style={{ color: "var(--text-primary)", fontWeight: 800, fontSize: "13px" }}>
                  ${totalValue.toLocaleString()}
                </div>
                <div
                  style={{
                    color: totalGainLoss >= 0 ? "var(--green)" : "var(--red)",
                    fontSize: "11px",
                  }}
                >
                  {totalGainLoss >= 0 ? "▲" : "▼"} {totalGainLoss >= 0 ? "+" : ""}${Math.abs(totalGainLoss).toLocaleString()}{" "}
                  ({totalGainLossPct >= 0 ? "+" : ""}{totalGainLossPct.toFixed(1)}%)
                </div>
              </div>

              {/* Holdings list (top 5 by value) */}
              {sortedHoldings.slice(0, 5).map((h) => (
                <div
                  key={h.ticker || h.name}
                  onClick={() => h.ticker && setSelectedSymbol(h.ticker)}
                  style={{
                    padding: "8px 12px",
                    cursor: h.ticker ? "pointer" : "default",
                    borderBottom: "1px solid var(--border-subtle)",
                    backgroundColor:
                      h.ticker && selectedSymbol === h.ticker ? "var(--green)" : "transparent",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <div>
                    <span
                      style={{
                        color:
                          h.ticker && selectedSymbol === h.ticker ? "var(--text-white)" : "var(--text-primary)",
                        fontWeight: 800,
                        fontSize: "12px",
                      }}
                    >
                      {h.ticker || h.name}
                    </span>
                    <span
                      style={{
                        color:
                          h.ticker && selectedSymbol === h.ticker ? "#d4f4e8" : "var(--text-muted)",
                        fontSize: "11px",
                        marginLeft: "6px",
                      }}
                    >
                      {h.quantity.toFixed(1)}sh
                    </span>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div
                      style={{
                        color:
                          h.ticker && selectedSymbol === h.ticker ? "var(--text-white)" : "var(--text-primary)",
                        fontSize: "12px",
                      }}
                    >
                      ${h.value.toLocaleString()}
                    </div>
                    <div
                      style={{
                        color:
                          h.ticker && selectedSymbol === h.ticker
                            ? "#d4f4e8"
                            : (h.gain_loss_pct ?? 0) >= 0
                            ? "var(--green)"
                            : "var(--red)",
                        fontSize: "11px",
                      }}
                    >
                      {(h.gain_loss_pct ?? 0) >= 0 ? "▲" : "▼"} {Math.abs(h.gain_loss_pct ?? 0).toFixed(1)}%
                    </div>
                  </div>
                </div>
              ))}

              {/* View full allocation toggle */}
              <div
                onClick={() => setShowAllocation(!showAllocation)}
                style={{
                  padding: "8px 12px",
                  color: "var(--text-muted)",
                  fontSize: "11px",
                  cursor: "pointer",
                  letterSpacing: "0.05em",
                  borderTop: "1px solid var(--border-default)",
                }}
              >
                {showAllocation ? "HIDE ALLOCATION ↑" : "VIEW FULL ALLOCATION →"}
              </div>

              {/* Allocation breakdown */}
              {showAllocation && Object.keys(allocation).length > 0 && (
                <div style={{ padding: "8px 12px 12px", borderTop: "1px solid var(--border-subtle)" }}>
                  <div
                    style={{
                      fontSize: "10px",
                      letterSpacing: "0.1em",
                      color: "var(--text-muted)",
                      marginBottom: "8px",
                      fontWeight: 700,
                    }}
                  >
                    ASSET ALLOCATION
                  </div>
                  {Object.entries(allocation).map(([name, entry]: [string, AllocationEntry]) => {
                    const diff = entry.pct - entry.target;
                    const diffIcon = Math.abs(diff) <= 2 ? "✓" : diff > 0 ? "↑" : "⚠";
                    const diffColor = Math.abs(diff) <= 2 ? "var(--green)" : diff > 0 ? "var(--amber)" : "var(--red)";
                    return (
                      <div key={name} style={{ marginBottom: "6px" }}>
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            fontSize: "10px",
                            marginBottom: "3px",
                          }}
                        >
                          <span style={{ color: "var(--text-primary)", letterSpacing: "0.06em", textTransform: "uppercase" }}>
                            {name}
                          </span>
                          <span style={{ color: "var(--text-muted)" }}>
                            {entry.pct.toFixed(0)}%{" "}
                            <span style={{ color: "var(--text-disabled)" }}>/ {entry.target}%</span>{" "}
                            <span style={{ color: diffColor }}>{diffIcon}</span>
                          </span>
                        </div>
                        <div
                          style={{
                            height: "4px",
                            background: "var(--bar-track)",
                            position: "relative",
                          }}
                        >
                          <div
                            style={{
                              position: "absolute",
                              height: "100%",
                              width: `${Math.min(100, entry.pct)}%`,
                              background: "var(--green)",
                              opacity: 0.6,
                            }}
                          />
                          <div
                            style={{
                              position: "absolute",
                              height: "100%",
                              left: `${Math.min(100, entry.target)}%`,
                              width: "1px",
                              background: "var(--text-muted)",
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div
              style={{
                padding: "12px",
                color: "var(--text-muted)",
                fontSize: "11px",
                borderTop: "1px solid var(--border-default)",
                marginTop: "8px",
              }}
            >
              <div style={{ fontWeight: 800, letterSpacing: "0.1em", marginBottom: "8px" }}>
                MY PORTFOLIO
              </div>
              No investment accounts connected. Connect a brokerage via Settings.
            </div>
          )}
        </div>

        {/* Right Panel — Stock Detail */}
        <div style={{ flex: 1, overflow: "auto" }}>
          {!selectedSymbol ? (
            <div style={{ padding: "80px 40px", textAlign: "center", color: "var(--text-muted)", fontSize: "12px" }}>
              SELECT A SYMBOL FROM THE WATCHLIST
            </div>
          ) : detailQ.isLoading ? (
            <div style={{ padding: "80px 40px", textAlign: "center", color: "var(--text-muted)", fontSize: "12px" }}>
              LOADING {selectedSymbol}...
            </div>
          ) : detailQ.isError ? (
            <div style={{ padding: "80px 40px", textAlign: "center", color: "var(--red)", fontSize: "12px" }}>
              ERROR LOADING DATA FOR {selectedSymbol}
            </div>
          ) : detail ? (
            <div>
              {/* Stock Header */}
              <div style={{ padding: "16px 24px", borderBottom: "1px solid var(--border-subtle)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <div>
                    <div style={{ fontSize: "11px", color: "var(--text-muted)", letterSpacing: "0.08em", marginBottom: "4px" }}>
                      {detail.profile?.name || selectedSymbol}
                      <span style={{ marginLeft: "12px", color: "var(--text-disabled)" }}>
                        {detail.profile?.exchange}
                      </span>
                    </div>
                    <div style={{ display: "flex", alignItems: "baseline", gap: "12px" }}>
                      <span style={{ fontSize: "28px", color: "var(--text-primary)", fontFamily: "monospace", fontWeight: 600 }}>
                        {fmtCurrency(detail.quote.price)}
                      </span>
                      <span style={{ color: pctColor(detail.quote.change_pct), fontSize: "14px", fontFamily: "monospace" }}>
                        {pctArrow(detail.quote.change_pct)} {detail.quote.change >= 0 ? "+" : ""}{fmtCurrency(detail.quote.change)}
                        {" "}({detail.quote.change_pct >= 0 ? "+" : ""}{detail.quote.change_pct?.toFixed(2)}%)
                      </span>
                    </div>
                  </div>
                  <span
                    style={{
                      fontSize: "14px",
                      fontWeight: 700,
                      color: "var(--green)",
                      letterSpacing: "0.05em",
                    }}
                  >
                    {selectedSymbol}
                  </span>
                </div>

                {/* Mini stats */}
                <div style={{ display: "flex", gap: "24px", marginTop: "10px" }}>
                  {[
                    { label: "HIGH", value: fmtCurrency(detail.quote.high) },
                    { label: "LOW", value: fmtCurrency(detail.quote.low) },
                    { label: "OPEN", value: fmtCurrency(detail.quote.open) },
                    { label: "PREV CLOSE", value: fmtCurrency(detail.quote.prev_close) },
                  ].map((s) => (
                    <div key={s.label}>
                      <span style={{ fontSize: "9px", color: "var(--text-muted)", letterSpacing: "0.1em" }}>{s.label}</span>
                      <div style={{ fontSize: "12px", color: "var(--text-primary)", fontFamily: "monospace" }}>{s.value}</div>
                    </div>
                  ))}
                  {detail.profile?.market_cap && (
                    <div>
                      <span style={{ fontSize: "9px", color: "var(--text-muted)", letterSpacing: "0.1em" }}>MKT CAP</span>
                      <div style={{ fontSize: "12px", color: "var(--text-primary)", fontFamily: "monospace" }}>
                        ${(detail.profile.market_cap / 1000).toFixed(1)}B
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Day Range Bar */}
              {detail.quote.high != null && detail.quote.low != null && detail.quote.high > detail.quote.low && (
                <div style={{ padding: "12px 24px", borderBottom: "1px solid var(--border-subtle)" }}>
                  <div style={{ fontSize: "9px", letterSpacing: "0.1em", color: "var(--text-muted)", marginBottom: "8px" }}>
                    DAY RANGE
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                    <span style={{ fontSize: "11px", fontFamily: "monospace", color: "var(--text-muted)", minWidth: "60px" }}>
                      {fmtCurrency(detail.quote.low)}
                    </span>
                    <div style={{ flex: 1, position: "relative", height: "6px" }}>
                      <div
                        style={{
                          position: "absolute",
                          top: "50%",
                          left: 0,
                          right: 0,
                          height: "2px",
                          background: "var(--border-brand)",
                          transform: "translateY(-50%)",
                        }}
                      />
                      <div
                        style={{
                          position: "absolute",
                          top: "50%",
                          left: `${Math.max(0, Math.min(100, ((detail.quote.price - detail.quote.low) / (detail.quote.high - detail.quote.low)) * 100))}%`,
                          width: "8px",
                          height: "8px",
                          borderRadius: "50%",
                          background: detail.quote.change >= 0 ? "var(--green)" : "var(--red)",
                          transform: "translate(-50%, -50%)",
                          boxShadow: `0 0 4px ${detail.quote.change >= 0 ? "#05966966" : "#cc333366"}`,
                        }}
                      />
                    </div>
                    <span style={{ fontSize: "11px", fontFamily: "monospace", color: "var(--text-muted)", minWidth: "60px", textAlign: "right" }}>
                      {fmtCurrency(detail.quote.high)}
                    </span>
                  </div>
                  <div
                    style={{
                      textAlign: "center",
                      fontSize: "10px",
                      fontFamily: "monospace",
                      color: "var(--text-primary)",
                      marginTop: "4px",
                    }}
                  >
                    Current: {fmtCurrency(detail.quote.price)}
                  </div>
                </div>
              )}

              {/* 30-Day Chart */}
              {chartData.length > 0 && (
                <div style={{ padding: "16px 24px", borderBottom: "1px solid var(--border-subtle)" }}>
                  <div style={{ fontSize: "11px", letterSpacing: "0.1em", color: "var(--text-muted)", marginBottom: "8px" }}>
                    30-DAY CHART
                  </div>
                  <ResponsiveContainer width="100%" height={200}>
                    <LineChart data={chartData}>
                      <XAxis
                        dataKey="time"
                        tick={{ fill: "var(--text-disabled)", fontSize: 9 }}
                        axisLine={{ stroke: "var(--border-default)" }}
                        tickLine={false}
                        interval={Math.floor(chartData.length / 5)}
                      />
                      <YAxis
                        domain={["auto", "auto"]}
                        tick={{ fill: "var(--text-disabled)", fontSize: 9 }}
                        axisLine={{ stroke: "var(--border-default)" }}
                        tickLine={false}
                        tickFormatter={(v: number) => `$${v}`}
                        width={60}
                      />
                      <Tooltip
                        contentStyle={{
                          background: "var(--bg-dropdown)",
                          border: "1px solid var(--border-brand)",
                          fontSize: "11px",
                          color: "var(--text-primary)",
                        }}
                        formatter={(v: number) => [fmtCurrency(v), "Price"]}
                      />
                      <Line
                        type="monotone"
                        dataKey="price"
                        stroke={chartColor}
                        strokeWidth={1.5}
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>

                  {/* Volume bars — green on up days, red on down days */}
                  <div style={{ fontSize: "9px", letterSpacing: "0.1em", color: "var(--text-muted)", margin: "8px 0 4px" }}>
                    VOLUME
                  </div>
                  <ResponsiveContainer width="100%" height={40}>
                    <BarChart data={chartData}>
                      <Bar dataKey="volUp" fill="#059669" opacity={0.4} stackId="vol" />
                      <Bar dataKey="volDown" fill="#cc3333" opacity={0.4} stackId="vol" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}

              {/* Recent News */}
              <div style={{ padding: "16px 24px", borderBottom: "1px solid var(--border-subtle)" }}>
                <div style={{ fontSize: "11px", letterSpacing: "0.1em", color: "var(--text-muted)", marginBottom: "12px" }}>
                  RECENT NEWS
                </div>
                {detail.news.length === 0 ? (
                  <div style={{ color: "var(--text-muted)", fontSize: "11px", padding: "8px 0" }}>
                    No recent news available.
                  </div>
                ) : (
                  detail.news.slice(0, 5).map((n, i) => (
                    <div key={i} style={{ marginBottom: "12px", paddingBottom: "12px", borderBottom: i < 4 ? "1px solid var(--border-subtle)" : "none" }}>
                      <div style={{ fontSize: "9px", color: "var(--text-muted)", letterSpacing: "0.06em", marginBottom: "4px" }}>
                        {n.source} · {timeAgo(n.datetime)}
                      </div>
                      <div style={{ fontSize: "12px", color: "var(--text-primary)", lineHeight: 1.4, marginBottom: "4px" }}>
                        {n.headline}
                      </div>
                      <a
                        href={n.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ fontSize: "10px", color: "var(--green)", textDecoration: "none", letterSpacing: "0.06em" }}
                      >
                        READ →
                      </a>
                    </div>
                  ))
                )}
              </div>

              {/* AI Analyst */}
              <div style={{ padding: "16px 24px" }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: "12px",
                  }}
                >
                  <span style={{ fontSize: "11px", letterSpacing: "0.1em", color: "var(--text-muted)" }}>
                    AI ANALYST
                  </span>
                  <span style={{ fontSize: "10px", color: "var(--amber)", letterSpacing: "0.06em" }}>
                    ● CLAUDE
                  </span>
                </div>

                {analysis ? (
                  <div>
                    <div
                      style={{
                        fontSize: "12px",
                        color: "var(--text-primary)",
                        lineHeight: 1.6,
                        padding: "12px",
                        background: "var(--bg-card)",
                        border: "1px solid var(--border-default)",
                        marginBottom: "12px",
                      }}
                    >
                      "{analysis.analysis}"
                    </div>

                    {/* Key Points */}
                    {analysis.key_points.length > 0 && (
                      <div style={{ marginBottom: "12px" }}>
                        {analysis.key_points.map((p, i) => (
                          <div
                            key={i}
                            style={{
                              fontSize: "11px",
                              color: "var(--text-muted)",
                              padding: "4px 0",
                              paddingLeft: "12px",
                              borderLeft: "2px solid var(--border-brand)",
                              marginBottom: "4px",
                            }}
                          >
                            {p}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Sentiment Badge */}
                    <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "12px" }}>
                      <span style={{ fontSize: "10px", color: "var(--text-muted)", letterSpacing: "0.08em" }}>
                        SENTIMENT:
                      </span>
                      <span
                        style={{
                          fontSize: "11px",
                          fontWeight: 700,
                          letterSpacing: "0.1em",
                          padding: "2px 10px",
                          color:
                            analysis.sentiment === "BULLISH"
                              ? "var(--green)"
                              : analysis.sentiment === "BEARISH"
                              ? "var(--red)"
                              : "var(--amber)",
                          border: `1px solid ${
                            analysis.sentiment === "BULLISH"
                              ? "#05966944"
                              : analysis.sentiment === "BEARISH"
                              ? "#cc333344"
                              : "#d4a01044"
                          }`,
                        }}
                      >
                        {analysis.sentiment === "BULLISH" ? "▲" : analysis.sentiment === "BEARISH" ? "▼" : "→"}{" "}
                        {analysis.sentiment}
                      </span>
                    </div>

                    <div style={{ fontSize: "9px", color: "var(--text-disabled)", letterSpacing: "0.04em" }}>
                      {analysis.disclaimer}
                    </div>

                    <button
                      onClick={handleAskClaude}
                      style={{
                        marginTop: "12px",
                        background: "transparent",
                        border: "1px solid var(--border-amber)",
                        color: "var(--amber)",
                        padding: "6px 16px",
                        fontSize: "10px",
                        letterSpacing: "0.1em",
                        cursor: "pointer",
                        width: "100%",
                      }}
                    >
                      REFRESH ANALYSIS
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={handleAskClaude}
                    disabled={aiMut.isPending}
                    style={{
                      width: "100%",
                      background: aiMut.isPending ? "var(--bg-dropdown)" : "transparent",
                      border: "1px solid var(--border-amber)",
                      color: "var(--amber)",
                      padding: "10px",
                      fontSize: "11px",
                      letterSpacing: "0.1em",
                      cursor: aiMut.isPending ? "wait" : "pointer",
                    }}
                  >
                    {aiMut.isPending ? "ANALYZING..." : `ASK CLAUDE ABOUT ${selectedSymbol}`}
                  </button>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Search Modal */}
      <SearchModal open={searchOpen} onClose={() => setSearchOpen(false)} onAdd={handleAdd} />
    </div>
  );
}

/* ── Watchlist Row ───────────────────────────────────────────── */

function WatchlistRow({
  item,
  selected,
  onClick,
  onRemove,
}: {
  item: WatchlistItemData;
  selected: boolean;
  onClick: () => void;
  onRemove: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  const [flashClass, setFlashClass] = useState("");
  const prevPriceRef = useRef(item.price);

  useEffect(() => {
    const prev = prevPriceRef.current;
    if (prev != null && item.price != null && item.price !== prev) {
      setFlashClass(item.price > prev ? "price-flash-green" : "price-flash-red");
      const timer = setTimeout(() => setFlashClass(""), 600);
      prevPriceRef.current = item.price;
      return () => clearTimeout(timer);
    }
    prevPriceRef.current = item.price;
  }, [item.price]);

  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={flashClass}
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "10px 16px",
        cursor: "pointer",
        borderLeft: selected ? "2px solid var(--green)" : "2px solid transparent",
        borderBottom: "1px solid var(--border-subtle)",
        background: selected ? "var(--green)" : hovered ? "var(--bg-hover)" : "transparent",
        transition: "background 0.15s",
      }}
    >
      <div style={{ flex: 1 }}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <span style={{ fontSize: "13px", color: selected ? "var(--text-white)" : "var(--text-primary)", fontWeight: 600 }}>{item.symbol}</span>
          <span style={{ fontSize: "10px", color: selected ? "#d4f4e8" : "var(--text-disabled)" }}>{item.name}</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "2px" }}>
          <span style={{ fontSize: "13px", color: selected ? "var(--text-white)" : "var(--text-primary)", fontFamily: "monospace" }}>
            {fmtCurrency(item.price)}
          </span>
          <span style={{ color: selected ? "#d4f4e8" : pctColor(item.change_pct), fontSize: "11px", fontFamily: "monospace" }}>
            {pctArrow(item.change_pct)} {item.change_pct >= 0 ? "+" : ""}{item.change_pct?.toFixed(2)}%
          </span>
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
        <Sparkline data={item.sparkline} />
        {hovered && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onRemove();
            }}
            style={{
              background: "transparent",
              border: "none",
              color: "var(--red)",
              fontSize: "14px",
              cursor: "pointer",
              padding: "0 4px",
              lineHeight: 1,
            }}
            title="Remove from watchlist"
          >
            ×
          </button>
        )}
      </div>
    </div>
  );
}
