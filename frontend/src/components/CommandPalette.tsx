import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getTransactions, takeSnapshot, syncAccounts, type Transaction } from "../services/api";
import { useTheme } from "../context/ThemeContext";

// ── Static command sources ─────────────────────────────────────────

const PAGES: { label: string; path: string; keywords: string }[] = [
  { label: "OVERVIEW", path: "/", keywords: "overview dashboard home" },
  { label: "ACCOUNTS", path: "/accounts", keywords: "accounts banks balances" },
  { label: "TRANSACTIONS", path: "/transactions", keywords: "transactions spending history" },
  { label: "CALENDAR", path: "/calendar", keywords: "calendar monthly pnl" },
  { label: "NET WORTH", path: "/networth", keywords: "net worth networth snapshots milestones" },
  { label: "GOALS", path: "/goals", keywords: "goals targets savings" },
  { label: "BILLS", path: "/bills", keywords: "bills payments due" },
  { label: "BUSINESS", path: "/business", keywords: "business homewick mrr contractors" },
  { label: "AI ADVISOR", path: "/advisor", keywords: "ai advisor chat insights claude" },
  { label: "SETTINGS", path: "/settings", keywords: "settings plaid link configuration" },
];

type ActionId = "sync" | "snapshot" | "theme";

const ACTIONS: { id: ActionId; label: string; keywords: string }[] = [
  { id: "sync", label: "SYNC ACCOUNTS NOW", keywords: "sync accounts now plaid refresh pull update" },
  { id: "snapshot", label: "TAKE NET WORTH SNAPSHOT", keywords: "take net worth snapshot save record" },
  { id: "theme", label: "TOGGLE THEME", keywords: "toggle theme dark light mode switch" },
];

// Substring first, then loose subsequence fallback
function matches(query: string, text: string): boolean {
  const q = query.toLowerCase().trim();
  if (!q) return true;
  const t = text.toLowerCase();
  if (t.includes(q)) return true;
  let i = 0;
  for (const ch of t) {
    if (ch === q[i]) i++;
    if (i >= q.length) return true;
  }
  return false;
}

type ResultItem =
  | { kind: "page"; label: string; path: string }
  | { kind: "action"; id: ActionId; label: string }
  | { kind: "tx"; tx: Transaction }
  | { kind: "ask" };

type ActionPhase = { id: ActionId; phase: "running" | "done" | "error" } | null;

const fmtAmt = (amount: number) => {
  const abs = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.abs(amount));
  // Convention: amount < 0 = money in
  return amount < 0 ? `+${abs}` : `-${abs}`;
};

export default function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [selected, setSelected] = useState(0);
  const [actionState, setActionState] = useState<ActionPhase>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const closeTimer = useRef<number | null>(null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toggle: toggleTheme } = useTheme();

  const close = useCallback(() => {
    setOpen(false);
    setQuery("");
    setDebounced("");
    setSelected(0);
    setActionState(null);
    if (closeTimer.current !== null) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  }, []);

  // Global Cmd+K / Ctrl+K toggle, Escape closes
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => {
          if (o) {
            // closing: reset state
            setQuery("");
            setDebounced("");
            setSelected(0);
            setActionState(null);
          }
          return !o;
        });
      } else if (e.key === "Escape") {
        close();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [close]);

  // Clear any pending close timer on unmount
  useEffect(() => {
    return () => {
      if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
    };
  }, []);

  // Focus input when opened
  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  // Debounce query evaluation (250ms)
  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(query), 250);
    return () => window.clearTimeout(t);
  }, [query]);

  // Reset selection when results change
  useEffect(() => {
    setSelected(0);
  }, [debounced]);

  const txEnabled = open && debounced.trim().length >= 3;
  const txQuery = useQuery({
    queryKey: ["command-palette", "tx-search", debounced.trim()],
    queryFn: () => getTransactions({ search: debounced.trim(), limit: 6 }),
    enabled: txEnabled,
    staleTime: 30_000,
  });

  // ── Build grouped + flat results ─────────────────────────────────
  const { groups, flat } = useMemo(() => {
    const q = debounced.trim();
    const pageItems: ResultItem[] = PAGES.filter(
      (p) => matches(q, p.label) || matches(q, p.keywords)
    ).map((p) => ({ kind: "page", label: p.label, path: p.path }));

    const actionItems: ResultItem[] = ACTIONS.filter(
      (a) => matches(q, a.label) || matches(q, a.keywords)
    ).map((a) => ({ kind: "action", id: a.id, label: a.label }));

    const txItems: ResultItem[] =
      txEnabled && txQuery.data
        ? txQuery.data.items.map((tx) => ({ kind: "tx" as const, tx }))
        : [];

    const askItems: ResultItem[] = q.length > 0 ? [{ kind: "ask" }] : [];

    const g: { label: string; items: ResultItem[] }[] = [];
    if (pageItems.length) g.push({ label: "PAGES", items: pageItems });
    if (actionItems.length) g.push({ label: "ACTIONS", items: actionItems });
    if (txItems.length) g.push({ label: "TRANSACTIONS", items: txItems });
    if (askItems.length) g.push({ label: "ASK ADVISOR", items: askItems });

    return { groups: g, flat: g.flatMap((grp) => grp.items) };
  }, [debounced, txEnabled, txQuery.data]);

  const runAction = useCallback(
    async (id: ActionId) => {
      if (id === "theme") {
        toggleTheme();
        close();
        return;
      }
      if (actionState?.phase === "running") return;
      setActionState({ id, phase: "running" });
      try {
        if (id === "sync") {
          await syncAccounts();
        } else {
          await takeSnapshot();
        }
        queryClient.invalidateQueries();
        setActionState({ id, phase: "done" });
        closeTimer.current = window.setTimeout(() => close(), 900);
      } catch {
        setActionState({ id, phase: "error" });
      }
    },
    [actionState, close, queryClient, toggleTheme]
  );

  const execute = useCallback(
    (item: ResultItem) => {
      if (item.kind === "page") {
        navigate(item.path);
        close();
      } else if (item.kind === "action") {
        void runAction(item.id);
      } else if (item.kind === "tx") {
        navigate(`/transactions?search=${encodeURIComponent(debounced.trim())}`);
        close();
      } else {
        navigate(`/advisor?ask=${encodeURIComponent(query.trim())}`);
        close();
      }
    },
    [navigate, close, runAction, debounced, query]
  );

  const onInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelected((s) => (flat.length ? (s + 1) % flat.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelected((s) => (flat.length ? (s - 1 + flat.length) % flat.length : 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const item = flat[selected];
      if (item) execute(item);
    }
  };

  if (!open) return null;

  const actionRowLabel = (item: Extract<ResultItem, { kind: "action" }>) => {
    if (actionState && actionState.id === item.id) {
      if (actionState.phase === "running")
        return item.id === "sync" ? "SYNCING..." : "TAKING SNAPSHOT...";
      if (actionState.phase === "done")
        return item.id === "sync" ? "✓ SYNC DONE" : "✓ SNAPSHOT SAVED";
      return "✗ FAILED — RETRY?";
    }
    return item.label;
  };

  let flatIndex = -1;

  return (
    <div
      onMouseDown={close}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1000,
        background: "rgba(0, 0, 0, 0.6)",
        display: "flex",
        justifyContent: "center",
        alignItems: "flex-start",
        paddingTop: "25vh",
      }}
    >
      <div
        onMouseDown={(e) => e.stopPropagation()}
        style={{
          width: "560px",
          maxWidth: "90vw",
          background: "var(--bg-dropdown)",
          border: "1px solid var(--border-default)",
          boxShadow: "0 8px 40px rgba(0,0,0,0.5)",
        }}
      >
        {/* Input */}
        <div style={{ display: "flex", alignItems: "center", borderBottom: "1px solid var(--border-default)" }}>
          <span style={{ padding: "0 0 0 12px", color: "var(--green)", fontSize: "13px" }}>&gt;</span>
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onInputKeyDown}
            placeholder="TYPE A COMMAND OR SEARCH..."
            spellCheck={false}
            style={{
              flex: 1,
              background: "transparent",
              border: "none",
              padding: "10px 12px",
              fontSize: "13px",
              letterSpacing: "0.05em",
              color: "var(--text-primary)",
            }}
          />
          <span style={{ padding: "0 12px", fontSize: "10px", color: "var(--text-ghost)", letterSpacing: "0.1em" }}>
            ESC
          </span>
        </div>

        {/* Results */}
        <div style={{ maxHeight: "340px", overflowY: "auto" }}>
          {flat.length === 0 && (
            <div style={{ padding: "16px 12px", fontSize: "12px", color: "var(--text-muted)", textAlign: "center" }}>
              {txEnabled && txQuery.isLoading ? "SEARCHING..." : "NO RESULTS"}
            </div>
          )}
          {groups.map((group) => (
            <div key={group.label}>
              <div
                style={{
                  padding: "5px 12px 3px",
                  fontSize: "10px",
                  letterSpacing: "0.15em",
                  color: "var(--text-ghost)",
                  background: "var(--bg-panel)",
                  borderBottom: "1px solid var(--border-subtle)",
                }}
              >
                {group.label}
                {group.label === "TRANSACTIONS" && txQuery.isFetching ? " · SEARCHING..." : ""}
              </div>
              {group.items.map((item) => {
                flatIndex += 1;
                const idx = flatIndex;
                const isSel = idx === selected;
                const rowBase: React.CSSProperties = {
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "8px",
                  padding: "6px 12px",
                  fontSize: "12px",
                  cursor: "pointer",
                  background: isSel ? "var(--bg-active)" : "transparent",
                  borderLeft: isSel ? "2px solid var(--green)" : "2px solid transparent",
                };
                const key =
                  item.kind === "page"
                    ? `page-${item.path}`
                    : item.kind === "action"
                    ? `action-${item.id}`
                    : item.kind === "tx"
                    ? `tx-${item.tx.id}`
                    : "ask";
                return (
                  <div
                    key={key}
                    ref={isSel ? (el) => el?.scrollIntoView({ block: "nearest" }) : undefined}
                    onMouseEnter={() => setSelected(idx)}
                    onClick={() => execute(item)}
                    style={rowBase}
                  >
                    {item.kind === "page" && (
                      <>
                        <span style={{ color: isSel ? "var(--text-primary)" : "var(--text-muted)" }}>
                          → {item.label}
                        </span>
                        <span style={{ fontSize: "10px", color: "var(--text-ghost)" }}>{item.path}</span>
                      </>
                    )}
                    {item.kind === "action" && (
                      <>
                        <span
                          style={{
                            color:
                              actionState?.id === item.id && actionState.phase === "done"
                                ? "var(--green)"
                                : actionState?.id === item.id && actionState.phase === "error"
                                ? "var(--red)"
                                : actionState?.id === item.id
                                ? "var(--amber)"
                                : isSel
                                ? "var(--text-primary)"
                                : "var(--text-muted)",
                          }}
                        >
                          ▶ {actionRowLabel(item)}
                        </span>
                        <span style={{ fontSize: "10px", color: "var(--text-ghost)" }}>ACTION</span>
                      </>
                    )}
                    {item.kind === "tx" && (
                      <>
                        <span
                          style={{
                            color: isSel ? "var(--text-primary)" : "var(--text-muted)",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {new Date(item.tx.date).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                          {" · "}
                          {(item.tx.merchant_name || item.tx.name).toUpperCase()}
                        </span>
                        <span
                          style={{
                            color: item.tx.amount < 0 ? "var(--green)" : "var(--red)",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {fmtAmt(item.tx.amount)}
                        </span>
                      </>
                    )}
                    {item.kind === "ask" && (
                      <>
                        <span style={{ color: isSel ? "var(--amber-nav)" : "var(--amber-dark)" }}>
                          ASK ADVISOR: '{query.trim()}' ↵
                        </span>
                        <span style={{ fontSize: "10px", color: "var(--text-ghost)" }}>AI</span>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        {/* Footer hints */}
        <div
          style={{
            display: "flex",
            gap: "12px",
            padding: "5px 12px",
            borderTop: "1px solid var(--border-default)",
            fontSize: "10px",
            letterSpacing: "0.1em",
            color: "var(--text-ghost)",
          }}
        >
          <span>↑↓ NAVIGATE</span>
          <span>↵ SELECT</span>
          <span>ESC CLOSE</span>
        </div>
      </div>
    </div>
  );
}
