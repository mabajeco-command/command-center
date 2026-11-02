import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTransactions, useUpdateTransaction, useRecurringTransactions } from "../hooks/useTransactions";
import { useNetworthCurrent } from "../hooks/useNetworth";
import { useNavigate, useSearchParams } from "react-router-dom";
import type { Transaction, RecurringItem } from "../services/api";
import { getAccounts } from "../services/api";
import { CATEGORIES, getCategoryStyle } from "../lib/categories";
import { useResponsive } from "../hooks/useIsMobile";

const fmt = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n);

const CONFIDENCE_COLORS: Record<string, { color: string; border: string }> = {
  HIGH: { color: "var(--green)", border: "#05966944" },
  MEDIUM: { color: "var(--amber)", border: "#d4a01044" },
  LOW: { color: "var(--red)", border: "#cc333344" },
};

const CONFIDENCE_FALLBACK = { color: "var(--text-muted)", border: "#4a6a4a44" };

const SUBSCRIPTION_CATEGORIES = new Set(["SUBSCRIPTIONS"]);

function formatShortDate(dateStr: string) {
  const d = new Date(dateStr + "T00:00:00");
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function highlightMatch(text: string, query: string) {
  if (!query || !text) return text;
  try {
    const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`(${escaped})`, "gi");
    const parts = text.split(regex);
    return parts.map((part, i) =>
      part.toLowerCase() === query.toLowerCase() ? (
        <mark key={i} style={{ backgroundColor: "var(--green)", color: "var(--bg-page)", padding: "0 2px" }}>
          {part}
        </mark>
      ) : (
        part
      )
    );
  } catch {
    return text;
  }
}

export default function Transactions() {
  const [tab, setTab] = useState<"transactions" | "recurring">("transactions");
  const [filter, setFilter] = useState<"all" | "income" | "expenses">("all");
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  // Seed search from ?search= (e.g. the Cmd+K palette), then own it locally
  const [searchParams, setSearchParams] = useSearchParams();
  const initialSearch = searchParams.get("search") ?? "";
  const [searchInput, setSearchInput] = useState(initialSearch);
  const [search, setSearch] = useState(initialSearch);
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (searchParams.has("search")) {
      setSearchParams({}, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounce search by 300ms
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);
  const [selectedAccountId, setSelectedAccountId] = useState<number | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [editNotes, setEditNotes] = useState("");
  const [editTags, setEditTags] = useState("");
  const [showCategoryDropdown, setShowCategoryDropdown] = useState(false);
  const navigate = useNavigate();
  const { isMobile, m } = useResponsive();

  const { data: accounts = [] } = useQuery({
    queryKey: ["accounts"],
    queryFn: getAccounts,
  });

  const networth = useNetworthCurrent();
  const updateTx = useUpdateTransaction();

  const transactions = useTransactions({
    page,
    limit: 20,
    ...(search ? { search } : {}),
    ...(categoryFilter ? { category: categoryFilter } : {}),
    ...(selectedAccountId ? { account_id: selectedAccountId } : {}),
    ...(filter !== "all" ? { flow: filter === "income" ? ("income" as const) : ("expense" as const) } : {}),
  });

  const recurring = useRecurringTransactions();

  const items = transactions.data?.items ?? [];

  const activeCategories = CATEGORIES.filter((c) => c !== "INCOME");

  const selected = items.find((t) => t.id === selectedId);

  const accountName = (id: number) =>
    accounts.find((a) => a.id === id)?.name ?? `#${id}`;

  const handleSelect = (t: Transaction) => {
    setSelectedId(t.id);
    setEditNotes(t.notes || "");
    setEditTags(t.tags || "");
    setShowCategoryDropdown(false);
    updateTx.reset();
    if (isMobile) document.querySelector("main")?.scrollTo({ top: 0 });
  };

  const handleSaveNotes = () => {
    if (!selectedId || !selected) return;
    if (editNotes === (selected.notes || "")) return; // unchanged — don't save
    updateTx.mutate({ id: selectedId, data: { notes: editNotes } });
  };

  const handleSaveTags = () => {
    if (!selectedId || !selected) return;
    if (editTags === (selected.tags || "")) return; // unchanged — don't save
    updateTx.mutate({ id: selectedId, data: { tags: editTags } });
  };

  const handleCategoryChange = (newCategory: string) => {
    if (!selectedId) return;
    updateTx.mutate({ id: selectedId, data: { category: newCategory } });
    setShowCategoryDropdown(false);
  };

  // Empty state
  const hasAccounts = networth.data &&
    (networth.data.breakdown.assets.length > 0 || networth.data.breakdown.liabilities.length > 0);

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

  // Detail panel content — right column on desktop, full-width view on mobile
  const detailContent = selected ? (
      <div style={{ padding: "12px" }}>
        <div style={{ fontSize: m("14px", "13px"), color: "var(--text-primary)", marginBottom: "8px", ...(isMobile ? { overflowWrap: "anywhere" } : {}) }}>
          {selected.merchant_name || selected.name}
        </div>
        <div
          style={{
            fontSize: m("24px", "20px"),
            color: selected.amount > 0 ? "var(--red)" : "var(--green)",
            marginBottom: "12px",
          }}
        >
          {selected.amount > 0 ? "-" : "+"}
          {fmt(Math.abs(selected.amount))}
        </div>

        <DetailRow label="DATE" value={new Date(selected.date).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })} />
        <DetailRow label="ACCOUNT" value={accountName(selected.account_id)} />
        <DetailRow
          label="STATUS"
          value={selected.pending ? "PENDING" : "CLEARED"}
          valueColor={selected.pending ? "var(--amber)" : "var(--green-dark)"}
        />

        <div style={{ marginBottom: "8px", position: "relative" }}>
          <div style={{ fontSize: "11px", color: "var(--text-muted)", letterSpacing: "0.1em", marginBottom: "2px" }}>
            CATEGORY
          </div>
          <div
            onClick={() => setShowCategoryDropdown(!showCategoryDropdown)}
            style={{ cursor: "pointer", display: "inline-block", ...(isMobile ? { padding: "8px 0" } : {}) }}
          >
            {selected.category ? (
              <span
                style={{
                  fontSize: "11px",
                  padding: "2px 8px",
                  color: getCategoryStyle(selected.category).text,
                  background: getCategoryStyle(selected.category).bg,
                  border: `1px solid ${getCategoryStyle(selected.category).border}`,
                  cursor: "pointer",
                }}
              >
                {selected.category.toUpperCase()} ▾
              </span>
            ) : (
              <span style={{ fontSize: "11px", color: "var(--text-muted)", cursor: "pointer" }}>
                SET CATEGORY ▾
              </span>
            )}
          </div>
          {showCategoryDropdown && (
            <div
              style={{
                position: "absolute",
                top: "100%",
                left: 0,
                zIndex: 10,
                background: "var(--bg-dropdown)",
                border: "1px solid var(--border-active)",
                maxHeight: "200px",
                overflowY: "auto",
                width: m("100%", "140px"),
                ...(isMobile ? { maxHeight: "280px" } : {}),
              }}
            >
              {CATEGORIES.map((cat) => {
                const style = getCategoryStyle(cat);
                return (
                  <div
                    key={cat}
                    onClick={() => handleCategoryChange(cat)}
                    style={{
                      padding: m("12px 10px", "4px 8px"),
                      fontSize: "11px",
                      color: style.text,
                      cursor: "pointer",
                      borderBottom: "1px solid var(--border-subtle)",
                      letterSpacing: "0.06em",
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.background = style.bg)}
                    onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                  >
                    {cat}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div style={{ marginBottom: "8px" }}>
          <div style={{ fontSize: "11px", color: "var(--text-muted)", letterSpacing: "0.1em", marginBottom: "2px" }}>
            NOTES
          </div>
          <input
            type="text"
            value={editNotes}
            onChange={(e) => setEditNotes(e.target.value)}
            onBlur={handleSaveNotes}
            placeholder="Add notes..."
            style={{
              width: "100%",
              background: "var(--bg-page)",
              border: "1px solid var(--border-default)",
              color: "var(--text-primary)",
              fontSize: "12px",
              padding: m("8px 10px", "3px 6px"),
            }}
          />
        </div>

        <div style={{ marginBottom: "8px" }}>
          <div style={{ fontSize: "11px", color: "var(--text-muted)", letterSpacing: "0.1em", marginBottom: "2px" }}>
            TAGS
          </div>
          <input
            type="text"
            value={editTags}
            onChange={(e) => setEditTags(e.target.value)}
            onBlur={handleSaveTags}
            placeholder="Add tags..."
            style={{
              width: "100%",
              background: "var(--bg-page)",
              border: "1px solid var(--border-default)",
              color: "var(--text-primary)",
              fontSize: "12px",
              padding: m("8px 10px", "3px 6px"),
            }}
          />
        </div>

        {updateTx.isPending && (
          <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>SAVING...</div>
        )}
        {updateTx.isSuccess && (
          <div style={{ fontSize: "11px", color: "var(--green)" }}>SAVED</div>
        )}
      </div>
    ) : (
      <div style={{ padding: "40px 12px", textAlign: "center", color: "var(--text-muted)", fontSize: "12px" }}>
        SELECT A TRANSACTION
      </div>
    );

  return (
    <div>
      {/* Tab header */}
      <div
        style={{
          padding: m("0 12px", "6px 16px"),
          borderBottom: "1px solid var(--border-default)",
          display: "flex",
          gap: m("20px", "16px"),
          alignItems: "center",
        }}
      >
        <span
          onClick={() => setTab("transactions")}
          style={{
            fontSize: "12px",
            letterSpacing: m("0.08em", "0.15em"),
            color: tab === "transactions" ? "var(--text-primary)" : "var(--text-muted)",
            cursor: "pointer",
            borderBottom: tab === "transactions" ? "2px solid var(--green)" : "2px solid transparent",
            paddingBottom: "2px",
            ...(isMobile ? { paddingTop: "12px", paddingBottom: "10px" } : {}),
          }}
        >
          TRANSACTIONS
        </span>
        <span
          onClick={() => setTab("recurring")}
          style={{
            fontSize: "12px",
            letterSpacing: m("0.08em", "0.15em"),
            color: tab === "recurring" ? "var(--text-primary)" : "var(--text-muted)",
            cursor: "pointer",
            borderBottom: tab === "recurring" ? "2px solid var(--green)" : "2px solid transparent",
            paddingBottom: "2px",
            ...(isMobile ? { paddingTop: "12px", paddingBottom: "10px" } : {}),
          }}
        >
          RECURRING
        </span>
      </div>

      {tab === "transactions" ? (
        <>
          {/* Filter bar */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              padding: m("8px 12px", "6px 16px"),
              borderBottom: "1px solid var(--border-default)",
              background: "var(--bg-panel)",
              flexWrap: "wrap",
            }}
          >
            <input
              type="text"
              placeholder="SEARCH..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              style={{
                background: "var(--bg-page)",
                border: "1px solid var(--border-default)",
                color: "var(--text-primary)",
                fontSize: "12px",
                padding: m("8px 10px", "4px 8px"),
                width: m("100%", "180px"),
                letterSpacing: "0.05em",
              }}
            />
            <select
              value={selectedAccountId ?? ""}
              onChange={(e) => {
                setSelectedAccountId(e.target.value ? Number(e.target.value) : null);
                setPage(1);
              }}
              style={{
                background: "var(--bg-page)",
                border: "1px solid var(--border-default)",
                color: selectedAccountId ? "var(--text-primary)" : "var(--text-muted)",
                fontSize: "12px",
                padding: m("8px 10px", "4px 8px"),
                letterSpacing: "0.05em",
                minWidth: m<number | string>(0, "160px"),
                ...(isMobile ? { flex: "1 1 70%", minHeight: "40px" } : {}),
                cursor: "pointer",
                outline: "none",
              }}
            >
              <option value="">ALL ACCOUNTS</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name.toUpperCase()}
                </option>
              ))}
            </select>

            {selectedAccountId && (
              <button
                onClick={() => {
                  setSelectedAccountId(null);
                  setPage(1);
                }}
                style={{
                  background: "none",
                  border: "none",
                  color: "var(--red)",
                  cursor: "pointer",
                  fontSize: "11px",
                  letterSpacing: "0.05em",
                  fontFamily: "'Courier New', monospace",
                  ...(isMobile ? { minHeight: "40px", padding: "0 4px" } : {}),
                }}
              >
                × CLEAR
              </button>
            )}

            {(["all", "income", "expenses"] as const).map((f) => (
              <button
                key={f}
                onClick={() => {
                  setFilter(f);
                  setCategoryFilter(null);
                  setPage(1);
                }}
                style={{
                  fontSize: "11px",
                  letterSpacing: "0.08em",
                  padding: m("0 10px", "4px 10px"),
                  ...(isMobile ? { flex: "1 1 30%", minHeight: "40px" } : {}),
                  color: filter === f && !categoryFilter ? "var(--text-primary)" : "var(--text-muted)",
                  background: filter === f && !categoryFilter ? "var(--bg-active)" : "transparent",
                  border: filter === f && !categoryFilter ? "1px solid var(--border-active)" : "1px solid transparent",
                  cursor: "pointer",
                }}
              >
                {f.toUpperCase()}
              </button>
            ))}

            {activeCategories.length > 0 && (
              <div
                style={
                  isMobile
                    ? {
                        display: "flex",
                        flexWrap: "nowrap",
                        gap: "6px",
                        overflowX: "auto",
                        width: "calc(100% + 24px)",
                        margin: "0 -12px",
                        padding: "0 12px 2px",
                        scrollbarWidth: "none",
                        WebkitOverflowScrolling: "touch",
                      }
                    : { display: "contents" }
                }
              >
                {!isMobile && <span style={{ color: "var(--border-active)", fontSize: "12px" }}>|</span>}
                {activeCategories.map((cat) => {
                  const style = getCategoryStyle(cat);
                  const isActive = categoryFilter === cat;
                  return (
                    <button
                      key={cat}
                      onClick={() => {
                        setCategoryFilter(isActive ? null : cat);
                        setFilter("all");
                        setPage(1);
                      }}
                      style={{
                        fontSize: "12px",
                        letterSpacing: "0.06em",
                        padding: "3px 8px",
                        color: isActive ? "var(--text-primary)" : style.text,
                        background: isActive ? style.bg : "transparent",
                        border: `1px solid ${isActive ? style.text : style.border}`,
                        cursor: "pointer",
                        ...(isMobile ? { flexShrink: 0, whiteSpace: "nowrap", minHeight: "36px", padding: "0 10px" } : {}),
                      }}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {categoryFilter && (
            <div
              style={{
                padding: "6px 16px",
                borderBottom: "1px solid var(--border-default)",
                background: "var(--bg-page)",
                display: "flex",
                justifyContent: "space-between",
                fontSize: "11px",
                letterSpacing: m("0.05em", "0.08em"),
                ...(isMobile ? { padding: "8px 12px", flexWrap: "wrap", gap: "4px 12px" } : {}),
              }}
            >
              <span style={{ color: "var(--text-muted)" }}>
                {categoryFilter} — {transactions.data?.total ?? items.length} TRANSACTION
                {(transactions.data?.total ?? items.length) !== 1 ? "S" : ""}
              </span>
              <span
                style={{
                  color: (transactions.data?.net ?? 0) < 0 ? "var(--red)" : "var(--green)",
                }}
              >
                TOTAL: {fmt(Math.abs(transactions.data?.net ?? 0))}
              </span>
            </div>
          )}

          <div style={isMobile ? {} : { display: "flex" }}>
            {/* Mobile: selected transaction replaces the list, with a back bar */}
            {isMobile && selected && (
              <div>
                <button
                  onClick={() => {
                    setSelectedId(null);
                    setShowCategoryDropdown(false);
                  }}
                  style={{
                    width: "100%",
                    minHeight: "44px",
                    padding: "0 12px",
                    textAlign: "left",
                    fontSize: "11px",
                    letterSpacing: "0.08em",
                    color: "var(--green)",
                    background: "var(--bg-panel)",
                    border: "none",
                    borderBottom: "1px solid var(--border-default)",
                    cursor: "pointer",
                  }}
                >
                  ← BACK TO TRANSACTIONS
                </button>
                {detailContent}
              </div>
            )}

            {/* Transaction table */}
            <div
              style={
                isMobile
                  ? { display: selected ? "none" : "block" }
                  : { flex: 1, borderRight: "1px solid var(--border-default)" }
              }
            >
              {!isMobile && (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "80px 1fr 120px 100px 90px 70px",
                  padding: "5px 16px",
                  borderBottom: "1px solid var(--border-default)",
                  background: "var(--bg-panel)",
                  fontSize: "11px",
                  letterSpacing: "0.1em",
                  color: "var(--text-muted)",
                }}
              >
                <span>DATE</span>
                <span>DESCRIPTION</span>
                <span>ACCOUNT</span>
                <span>CATEGORY</span>
                <span style={{ textAlign: "right" }}>AMOUNT</span>
                <span style={{ textAlign: "right" }}>STATUS</span>
              </div>
              )}

              {transactions.isLoading && (
                <div style={{ padding: "40px 16px", textAlign: "center", color: "var(--text-muted)", fontSize: "12px" }}>
                  FETCHING TRANSACTIONS...
                </div>
              )}

              {transactions.isError && (
                <div style={{ padding: "40px 16px", textAlign: "center", color: "var(--red)", fontSize: "12px" }}>
                  ERROR: FAILED TO LOAD TRANSACTIONS
                </div>
              )}

              {!transactions.isLoading && !transactions.isError && items.map((t) => {
                const catStyle = t.category ? getCategoryStyle(t.category) : null;
                if (isMobile) {
                  return (
                    <div
                      key={t.id}
                      onClick={() => handleSelect(t)}
                      style={{
                        padding: "9px 12px",
                        minHeight: "44px",
                        borderBottom: "1px solid var(--border-subtle)",
                        cursor: "pointer",
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "10px" }}>
                        <span
                          style={{
                            fontSize: "13px",
                            color: "var(--text-primary)",
                            minWidth: 0,
                            overflowWrap: "anywhere",
                          }}
                        >
                          {search ? highlightMatch(t.merchant_name || t.name, search) : (t.merchant_name || t.name)}
                        </span>
                        <span
                          style={{
                            fontSize: "13px",
                            whiteSpace: "nowrap",
                            flexShrink: 0,
                            color: t.amount > 0 ? "var(--red)" : "var(--green)",
                          }}
                        >
                          {t.amount > 0 ? "-" : "+"}
                          {fmt(Math.abs(t.amount))}
                        </span>
                      </div>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          flexWrap: "wrap",
                          gap: "4px 6px",
                          marginTop: "4px",
                          fontSize: "11px",
                          color: "var(--text-muted)",
                        }}
                      >
                        <span style={{ whiteSpace: "nowrap" }}>
                          {new Date(t.date).toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                          })}
                        </span>
                        <span>·</span>
                        <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{accountName(t.account_id)}</span>
                        {t.category && catStyle && (
                          <span
                            style={{
                              fontSize: "10px",
                              padding: "1px 5px",
                              letterSpacing: "0.04em",
                              whiteSpace: "nowrap",
                              color: catStyle.text,
                              background: catStyle.bg,
                              border: `1px solid ${catStyle.border}`,
                            }}
                          >
                            {t.category.toUpperCase()}
                          </span>
                        )}
                        {t.pending && (
                          <span style={{ color: "var(--amber)", letterSpacing: "0.04em" }}>PENDING</span>
                        )}
                      </div>
                    </div>
                  );
                }
                return (
                  <div
                    key={t.id}
                    onClick={() => handleSelect(t)}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "80px 1fr 120px 100px 90px 70px",
                      padding: "7px 16px",
                      borderBottom: "1px solid var(--border-subtle)",
                      borderLeft:
                        selectedId === t.id
                          ? "2px solid var(--green)"
                          : "2px solid transparent",
                      cursor: "pointer",
                      alignItems: "center",
                    }}
                  >
                    <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                      {new Date(t.date).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                      })}
                    </span>
                    <span style={{ fontSize: "11px", color: "var(--text-primary)" }}>
                      {search ? highlightMatch(t.merchant_name || t.name, search) : (t.merchant_name || t.name)}
                    </span>
                    <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                      {accountName(t.account_id)}
                    </span>
                    <span>
                      {t.category && catStyle && (
                        <span
                          style={{
                            fontSize: "12px",
                            padding: "2px 6px",
                            color: catStyle.text,
                            background: catStyle.bg,
                            border: `1px solid ${catStyle.border}`,
                          }}
                        >
                          {t.category.toUpperCase()}
                        </span>
                      )}
                    </span>
                    <span
                      style={{
                        fontSize: "11px",
                        textAlign: "right",
                        color: t.amount > 0 ? "var(--red)" : "var(--green)",
                      }}
                    >
                      {t.amount > 0 ? "-" : "+"}
                      {fmt(Math.abs(t.amount))}
                    </span>
                    <span
                      style={{
                        fontSize: "11px",
                        textAlign: "right",
                        color: t.pending ? "var(--amber)" : "var(--green-dark)",
                      }}
                    >
                      {t.pending ? "PENDING" : "CLEARED"}
                    </span>
                  </div>
                );
              })}

              {!transactions.isLoading && !transactions.isError && items.length === 0 && (
                <div style={{ padding: "40px 16px", textAlign: "center", color: "var(--text-muted)", fontSize: "12px", fontFamily: "'Courier New', monospace" }}>
                  {search
                    ? `NO TRANSACTIONS FOUND FOR "${search.toUpperCase()}"`
                    : "NO TRANSACTIONS FOUND"}
                </div>
              )}

              {/* Fuzzy match indicator — only when results didn't come from an
                  exact substring (or amount) match, mirroring the API's fallback */}
              {(() => {
                if (!search || items.length === 0) return null;
                const q = search.trim().toLowerCase();
                const isAmountSearch = q !== "" && !isNaN(Number(q.replace(/[$,]/g, "")));
                const hasExactMatch = items.some(
                  (t) =>
                    (t.name || "").toLowerCase().includes(q) ||
                    (t.merchant_name || "").toLowerCase().includes(q) ||
                    (t.category || "").toLowerCase().includes(q)
                );
                if (isAmountSearch || hasExactMatch) return null;
                return (
                  <div style={{ padding: "4px 16px", textAlign: "right" }}>
                    <span style={{ color: "var(--text-muted)", fontSize: "11px", letterSpacing: "0.08em" }}>
                      FUZZY MATCH
                    </span>
                  </div>
                );
              })()}

              {transactions.data && transactions.data.pages > 1 && (
                <div
                  style={{
                    display: "flex",
                    justifyContent: "center",
                    gap: "8px",
                    ...(isMobile ? { alignItems: "center" } : {}),
                    padding: m("8px 12px", "8px 16px"),
                    borderTop: "1px solid var(--border-default)",
                  }}
                >
                  <button
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page <= 1}
                    style={{
                      fontSize: "11px",
                      padding: m("0 14px", "3px 8px"),
                      ...(isMobile ? { minHeight: "40px" } : {}),
                      color: page <= 1 ? "var(--text-ghost)" : "var(--text-muted)",
                      border: "1px solid var(--border-default)",
                      background: "transparent",
                      cursor: page <= 1 ? "default" : "pointer",
                    }}
                  >
                    ◀ PREV
                  </button>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)", padding: "3px 0" }}>
                    PAGE {page} / {transactions.data.pages}
                  </span>
                  <button
                    onClick={() => setPage((p) => Math.min(transactions.data!.pages, p + 1))}
                    disabled={page >= transactions.data.pages}
                    style={{
                      fontSize: "11px",
                      padding: m("0 14px", "3px 8px"),
                      ...(isMobile ? { minHeight: "40px" } : {}),
                      color: page >= transactions.data.pages ? "var(--text-ghost)" : "var(--text-muted)",
                      border: "1px solid var(--border-default)",
                      background: "transparent",
                      cursor: page >= transactions.data.pages ? "default" : "pointer",
                    }}
                  >
                    NEXT ▶
                  </button>
                </div>
              )}
            </div>

            {/* Right detail panel */}
            {!isMobile && (
            <div style={{ width: "220px" }}>
              {detailContent}
            </div>
            )}
          </div>

          {/* Footer bar — totals across the entire filtered set (all pages) */}
          {(() => {
            const hasFilter = !!(selectedAccountId || categoryFilter || search || filter !== "all");
            const totalCount = transactions.data?.total ?? items.length;
            const totalIn = transactions.data?.total_in ?? 0;
            const totalOut = transactions.data?.total_out ?? 0;
            const net = transactions.data?.net ?? 0;
            return (
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  padding: m("8px 12px", "5px 16px"),
                  borderTop: "1px solid var(--border-default)",
                  background: "var(--bg-panel)",
                  fontSize: "11px",
                  color: "var(--text-muted)",
                  letterSpacing: m("0.05em", "0.08em"),
                  ...(isMobile ? { flexDirection: "column", gap: "4px" } : {}),
                }}
              >
                <span>
                  {totalCount} TRANSACTION{totalCount !== 1 ? "S" : ""}
                  {hasFilter ? " (FILTERED)" : ""}
                </span>
                <div style={{ display: "flex", gap: m("12px", "16px"), ...(isMobile ? { flexWrap: "wrap" } : {}) }}>
                  <span>
                    IN:{" "}
                    <span style={{ color: "var(--green)" }}>{fmt(totalIn)}</span>
                  </span>
                  <span>
                    OUT:{" "}
                    <span style={{ color: "var(--red)" }}>{fmt(totalOut)}</span>
                  </span>
                  <span>
                    NET:{" "}
                    <span style={{ color: net >= 0 ? "var(--green)" : "var(--red)" }}>{fmt(net)}</span>
                  </span>
                </div>
              </div>
            );
          })()}
        </>
      ) : (
        /* ── RECURRING TAB ─────────────────────────────────────── */
        <RecurringTab recurring={recurring} />
      )}
    </div>
  );
}

// ── Recurring Tab ─────────────────────────────────────────────────

function RecurringTab({ recurring }: { recurring: ReturnType<typeof useRecurringTransactions> }) {
  const items: RecurringItem[] = recurring.data?.recurring ?? [];
  const summary = recurring.data?.summary;
  const { isMobile, m } = useResponsive();

  const subscriptions = items.filter((r) => !r.is_income && SUBSCRIPTION_CATEGORIES.has(r.category));
  const bills = items.filter((r) => !r.is_income && !SUBSCRIPTION_CATEGORIES.has(r.category));
  const income = items.filter((r) => r.is_income);

  const subTotal = subscriptions.reduce((s, r) => s + r.avg_amount, 0);
  const billTotal = bills.reduce((s, r) => s + r.avg_amount, 0);
  const incomeTotal = income.reduce((s, r) => s + r.avg_amount, 0);

  if (recurring.isLoading) {
    return (
      <div style={{ padding: "60px 16px", textAlign: "center", color: "var(--text-muted)", fontSize: "12px" }}>
        DETECTING RECURRING TRANSACTIONS...
      </div>
    );
  }

  if (recurring.isError) {
    return (
      <div style={{ padding: "60px 16px", textAlign: "center", color: "var(--red)", fontSize: "12px" }}>
        ERROR: FAILED TO DETECT RECURRING TRANSACTIONS
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div style={{ padding: "60px 16px", textAlign: "center", color: "var(--text-muted)", fontSize: "12px" }}>
        NO RECURRING TRANSACTIONS DETECTED YET — CONNECT ACCOUNTS AND SYNC
      </div>
    );
  }

  return (
    <div>
      {/* Summary bar */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          padding: m("10px 12px", "8px 16px"),
          borderBottom: "1px solid var(--border-default)",
          background: "var(--bg-panel)",
          fontSize: "12px",
          ...(isMobile ? { flexDirection: "column", gap: "6px" } : {}),
        }}
      >
        <span style={{ fontSize: "11px", letterSpacing: m("0.08em", "0.15em"), color: "var(--text-muted)" }}>
          RECURRING TRANSACTIONS
        </span>
        <div style={{ display: "flex", gap: "20px", ...(isMobile ? { flexDirection: "column", gap: "4px" } : {}) }}>
          {summary && (
            <>
              <span style={{ color: "var(--text-muted)" }}>
                MONTHLY COST:{" "}
                <span style={{ color: "var(--red)" }}>
                  -{fmt(summary.total_monthly_recurring_expenses)}
                </span>
              </span>
              <span style={{ color: "var(--text-muted)" }}>
                MONTHLY INCOME:{" "}
                <span style={{ color: "var(--green)" }}>
                  +{fmt(summary.total_monthly_recurring_income)}
                </span>
              </span>
            </>
          )}
        </div>
      </div>

      {subscriptions.length > 0 && (
        <RecurringSection title="SUBSCRIPTIONS" items={subscriptions} count={subscriptions.length} total={subTotal} />
      )}
      {bills.length > 0 && (
        <RecurringSection title="BILLS & PAYMENTS" items={bills} count={bills.length} total={billTotal} />
      )}
      {income.length > 0 && (
        <RecurringSection title="INCOME" items={income} count={income.length} total={incomeTotal} isIncome />
      )}
    </div>
  );
}

function RecurringSection({
  title, items, count, total, isIncome,
}: {
  title: string; items: RecurringItem[]; count: number; total: number; isIncome?: boolean;
}) {
  const { isMobile, m } = useResponsive();
  return (
    <>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          padding: m("8px 12px", "6px 16px"),
          borderBottom: "1px solid var(--border-default)",
          background: "var(--bg-panel)",
          fontSize: "11px",
          letterSpacing: m("0.05em", "0.1em"),
          color: "var(--text-muted)",
          ...(isMobile ? { gap: "8px" } : {}),
        }}
      >
        <span>{title}</span>
        <span style={isMobile ? { whiteSpace: "nowrap" } : undefined}>{count} items · {isIncome ? "+" : ""}{fmt(total)}/mo</span>
      </div>

      {!isMobile && (
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 90px 70px 90px 90px 90px 100px",
          padding: "4px 16px",
          borderBottom: "1px solid var(--border-subtle)",
          fontSize: "12px",
          letterSpacing: "0.1em",
          color: "var(--text-ghost)",
        }}
      >
        <span>NAME</span>
        <span>FREQUENCY</span>
        <span>CONFIDENCE</span>
        <span style={{ textAlign: "right" }}>AMOUNT</span>
        <span style={{ textAlign: "right" }}>LAST</span>
        <span style={{ textAlign: "right" }}>NEXT</span>
        <span style={{ textAlign: "right" }}>CATEGORY</span>
      </div>
      )}

      {items.map((r, idx) => {
        const catStyle = getCategoryStyle(r.category);
        const conf = CONFIDENCE_COLORS[r.confidence] || CONFIDENCE_FALLBACK;
        if (isMobile) {
          return (
            <div
              key={`${r.normalized_name}-${idx}`}
              style={{
                padding: "9px 12px",
                minHeight: "44px",
                borderBottom: "1px solid var(--border-subtle)",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "10px" }}>
                <span style={{ fontSize: "13px", color: "var(--text-primary)", minWidth: 0, overflowWrap: "anywhere" }}>
                  {r.name}
                </span>
                <span
                  style={{
                    fontSize: "13px",
                    whiteSpace: "nowrap",
                    flexShrink: 0,
                    color: isIncome ? "var(--green)" : "var(--red)",
                  }}
                >
                  {isIncome ? "+" : "-"}{fmt(r.avg_amount)}
                </span>
              </div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "4px 6px",
                  marginTop: "4px",
                  fontSize: "11px",
                  color: "var(--text-muted)",
                }}
              >
                <span>{r.frequency}</span>
                <span>·</span>
                <span style={{ whiteSpace: "nowrap" }}>
                  NEXT <span style={{ color: "var(--text-primary)" }}>{formatShortDate(r.next_expected)}</span>
                </span>
                <span
                  style={{
                    fontSize: "10px",
                    padding: "1px 5px",
                    letterSpacing: "0.04em",
                    whiteSpace: "nowrap",
                    color: catStyle.text,
                    background: catStyle.bg,
                    border: `1px solid ${catStyle.border}`,
                  }}
                >
                  {r.category.toUpperCase()}
                </span>
                <span
                  style={{
                    fontSize: "10px",
                    padding: "1px 5px",
                    letterSpacing: "0.04em",
                    color: conf.color,
                    border: `1px solid ${conf.border}`,
                  }}
                >
                  {r.confidence}
                </span>
              </div>
            </div>
          );
        }
        return (
          <div
            key={`${r.normalized_name}-${idx}`}
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 90px 70px 90px 90px 90px 100px",
              padding: "7px 16px",
              borderBottom: "1px solid var(--border-subtle)",
              alignItems: "center",
            }}
          >
            <span style={{ fontSize: "11px", color: "var(--text-primary)" }}>{r.name}</span>
            <span style={{ fontSize: "11px", color: "var(--text-muted)", letterSpacing: "0.05em" }}>
              {r.frequency}
            </span>
            <span
              style={{
                fontSize: "12px",
                padding: "1px 5px",
                color: conf.color,
                border: `1px solid ${conf.border}`,
                display: "inline-block",
                width: "fit-content",
              }}
            >
              {r.confidence}
            </span>
            <span
              style={{
                fontSize: "11px",
                textAlign: "right",
                color: isIncome ? "var(--green)" : "var(--red)",
              }}
            >
              {isIncome ? "+" : "-"}{fmt(r.avg_amount)}
            </span>
            <span style={{ fontSize: "12px", textAlign: "right", color: "var(--text-muted)" }}>
              {formatShortDate(r.last_date)}
            </span>
            <span style={{ fontSize: "12px", textAlign: "right", color: "var(--text-primary)" }}>
              {formatShortDate(r.next_expected)}
            </span>
            <span style={{ textAlign: "right" }}>
              <span
                style={{
                  fontSize: "12px",
                  padding: "2px 6px",
                  color: catStyle.text,
                  background: catStyle.bg,
                  border: `1px solid ${catStyle.border}`,
                }}
              >
                {r.category.toUpperCase()}
              </span>
            </span>
          </div>
        );
      })}
    </>
  );
}

// ── Sub-components ────────────────────────────────────────────────

function DetailRow({
  label, value, valueColor,
}: {
  label: string; value: string; valueColor?: string;
}) {
  return (
    <div style={{ marginBottom: "8px" }}>
      <div style={{ fontSize: "11px", color: "var(--text-muted)", letterSpacing: "0.1em", marginBottom: "2px" }}>
        {label}
      </div>
      <div style={{ fontSize: "12px", color: valueColor || "var(--text-primary)" }}>{value}</div>
    </div>
  );
}
