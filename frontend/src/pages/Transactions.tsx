import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTransactions, useTransactionSummary, useUpdateTransaction, useRecurringTransactions } from "../hooks/useTransactions";
import { useNetworthCurrent } from "../hooks/useNetworth";
import { useNavigate } from "react-router-dom";
import type { Transaction, RecurringItem } from "../services/api";
import { getAccounts } from "../services/api";

const fmt = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n);

const ALL_CATEGORIES = [
  "INCOME", "HOUSING", "FOOD", "TRANSPORT", "SHOPPING", "SUBSCRIPTIONS",
  "BILLS", "HEALTH", "TRAVEL", "INVESTMENT", "TRANSFER", "FEES", "GAMBLING", "OTHER",
] as const;

const CATEGORY_COLORS: Record<string, { bg: string; border: string; text: string }> = {
  INCOME:        { bg: "var(--bg-active)", border: "var(--border-active)", text: "var(--green)" },
  HOUSING:       { bg: "var(--cat-housing-bg)", border: "var(--cat-housing-border)", text: "var(--cat-housing-text)" },
  FOOD:          { bg: "var(--cat-food-bg)", border: "var(--cat-food-border)", text: "var(--cat-food-text)" },
  TRANSPORT:     { bg: "var(--cat-transport-bg)", border: "var(--cat-transport-border)", text: "var(--blue)" },
  SHOPPING:      { bg: "var(--cat-housing-bg)", border: "var(--cat-housing-border)", text: "var(--cat-shopping-text)" },
  SUBSCRIPTIONS: { bg: "var(--bg-amber)", border: "var(--border-amber)", text: "var(--amber)" },
  BILLS:         { bg: "#7c3aed11", border: "#7c3aed44", text: "#7c3aed" },
  HEALTH:        { bg: "var(--cat-health-bg)", border: "var(--cat-health-border)", text: "var(--cat-health-text)" },
  TRAVEL:        { bg: "var(--cat-travel-bg)", border: "var(--cat-travel-border)", text: "var(--cat-travel-text)" },
  INVESTMENT:    { bg: "var(--bg-active)", border: "var(--border-active)", text: "var(--green)" },
  TRANSFER:      { bg: "var(--cat-neutral-bg)", border: "var(--border-brand)", text: "var(--text-muted)" },
  FEES:          { bg: "var(--cat-fees-bg)", border: "var(--cat-fees-border)", text: "var(--red)" },
  GAMBLING:      { bg: "#dc262611", border: "#dc262644", text: "#dc2626" },
  OTHER:         { bg: "var(--cat-neutral-bg)", border: "var(--border-brand)", text: "var(--text-muted)" },
};

const CONFIDENCE_COLORS: Record<string, { color: string; border: string }> = {
  HIGH: { color: "var(--green)", border: "#05966944" },
  MEDIUM: { color: "var(--amber)", border: "#d4a01044" },
  LOW: { color: "var(--red)", border: "#cc333344" },
};

const CONFIDENCE_FALLBACK = { color: "var(--text-muted)", border: "#4a6a4a44" };

const SUBSCRIPTION_CATEGORIES = new Set(["SUBSCRIPTIONS"]);

function getCategoryStyle(cat: string) {
  return CATEGORY_COLORS[cat.toUpperCase()] || CATEGORY_COLORS.OTHER;
}

function getMonthRange() {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  return {
    start_date: start.toISOString().split("T")[0],
    end_date: end.toISOString().split("T")[0],
  };
}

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
      regex.test(part) ? (
        <mark key={i} style={{ backgroundColor: "#059669", color: "#000", padding: "0 2px" }}>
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
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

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

  const { data: accounts = [] } = useQuery({
    queryKey: ["accounts"],
    queryFn: getAccounts,
  });
  const { start_date, end_date } = getMonthRange();

  const networth = useNetworthCurrent();
  const updateTx = useUpdateTransaction();

  const transactions = useTransactions({
    page,
    limit: 20,
    ...(search ? { search } : {}),
    ...(categoryFilter ? { category: categoryFilter } : {}),
    ...(selectedAccountId ? { account_id: selectedAccountId } : {}),
  });

  const summary = useTransactionSummary(start_date, end_date);
  const recurring = useRecurringTransactions();

  const items = transactions.data?.items ?? [];
  const filteredItems =
    filter === "expenses"
      ? items.filter((t) => t.amount > 0)
      : filter === "income"
      ? items.filter((t) => t.amount <= 0)
      : items;

  const activeCategories = ALL_CATEGORIES.filter((c) => c !== "INCOME");

  const selected = filteredItems.find((t) => t.id === selectedId);

  const handleSelect = (t: Transaction) => {
    setSelectedId(t.id);
    setEditNotes(t.notes || "");
    setEditTags(t.tags || "");
    setShowCategoryDropdown(false);
  };

  const handleSaveNotes = () => {
    if (!selectedId) return;
    updateTx.mutate({ id: selectedId, data: { notes: editNotes || undefined } });
  };

  const handleSaveTags = () => {
    if (!selectedId) return;
    updateTx.mutate({ id: selectedId, data: { tags: editTags || undefined } });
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

  return (
    <div>
      {/* Tab header */}
      <div
        style={{
          padding: "6px 16px",
          borderBottom: "1px solid var(--border-default)",
          display: "flex",
          gap: "16px",
          alignItems: "center",
        }}
      >
        <span
          onClick={() => setTab("transactions")}
          style={{
            fontSize: "12px",
            letterSpacing: "0.15em",
            color: tab === "transactions" ? "var(--text-primary)" : "var(--text-muted)",
            cursor: "pointer",
            borderBottom: tab === "transactions" ? "2px solid var(--green)" : "2px solid transparent",
            paddingBottom: "2px",
          }}
        >
          TRANSACTIONS
        </span>
        <span
          onClick={() => setTab("recurring")}
          style={{
            fontSize: "12px",
            letterSpacing: "0.15em",
            color: tab === "recurring" ? "var(--text-primary)" : "var(--text-muted)",
            cursor: "pointer",
            borderBottom: tab === "recurring" ? "2px solid var(--green)" : "2px solid transparent",
            paddingBottom: "2px",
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
              padding: "6px 16px",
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
                padding: "4px 8px",
                width: "180px",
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
                padding: "4px 8px",
                letterSpacing: "0.05em",
                minWidth: "160px",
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
                  padding: "4px 10px",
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
              <>
                <span style={{ color: "var(--border-active)", fontSize: "12px" }}>|</span>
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
                      }}
                    >
                      {cat}
                    </button>
                  );
                })}
              </>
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
                letterSpacing: "0.08em",
              }}
            >
              <span style={{ color: "var(--text-muted)" }}>
                {categoryFilter} — {filteredItems.length} TRANSACTION{filteredItems.length !== 1 ? "S" : ""}
              </span>
              <span
                style={{
                  color: filteredItems.reduce((s, t) => s + t.amount, 0) > 0 ? "var(--red)" : "var(--green)",
                }}
              >
                TOTAL: {fmt(Math.abs(filteredItems.reduce((s, t) => s + t.amount, 0)))}
              </span>
            </div>
          )}

          <div style={{ display: "flex" }}>
            {/* Transaction table */}
            <div style={{ flex: 1, borderRight: "1px solid var(--border-default)" }}>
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

              {!transactions.isLoading && !transactions.isError && filteredItems.map((t) => {
                const catStyle = t.category ? getCategoryStyle(t.category) : null;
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
                      #{t.account_id}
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

              {!transactions.isLoading && !transactions.isError && filteredItems.length === 0 && (
                <div style={{ padding: "40px 16px", textAlign: "center", color: "var(--text-muted)", fontSize: "12px", fontFamily: "'Courier New', monospace" }}>
                  {search
                    ? `NO TRANSACTIONS FOUND FOR "${search.toUpperCase()}"`
                    : "NO TRANSACTIONS FOUND"}
                </div>
              )}

              {/* Fuzzy match indicator */}
              {search && filteredItems.length > 0 && filteredItems.length < 10 && (
                <div style={{ padding: "4px 16px", textAlign: "right" }}>
                  <span style={{ color: "#4a6a4a", fontSize: "11px", letterSpacing: "0.08em" }}>
                    FUZZY MATCH
                  </span>
                </div>
              )}

              {transactions.data && transactions.data.pages > 1 && (
                <div
                  style={{
                    display: "flex",
                    justifyContent: "center",
                    gap: "8px",
                    padding: "8px 16px",
                    borderTop: "1px solid var(--border-default)",
                  }}
                >
                  <button
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page <= 1}
                    style={{
                      fontSize: "11px",
                      padding: "3px 8px",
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
                      padding: "3px 8px",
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
            <div style={{ width: "220px" }}>
              {selected ? (
                <div style={{ padding: "12px" }}>
                  <div style={{ fontSize: "13px", color: "var(--text-primary)", marginBottom: "8px" }}>
                    {selected.merchant_name || selected.name}
                  </div>
                  <div
                    style={{
                      fontSize: "20px",
                      color: selected.amount > 0 ? "var(--red)" : "var(--green)",
                      marginBottom: "12px",
                    }}
                  >
                    {selected.amount > 0 ? "-" : "+"}
                    {fmt(Math.abs(selected.amount))}
                  </div>

                  <DetailRow label="DATE" value={new Date(selected.date).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })} />
                  <DetailRow label="ACCOUNT" value={`#${selected.account_id}`} />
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
                      style={{ cursor: "pointer", display: "inline-block" }}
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
                          width: "140px",
                        }}
                      >
                        {ALL_CATEGORIES.map((cat) => {
                          const style = getCategoryStyle(cat);
                          return (
                            <div
                              key={cat}
                              onClick={() => handleCategoryChange(cat)}
                              style={{
                                padding: "4px 8px",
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
                        padding: "3px 6px",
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
                        padding: "3px 6px",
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
              )}
            </div>
          </div>

          {/* Footer bar — calculated from filtered view */}
          {(() => {
            const hasFilter = !!(selectedAccountId || categoryFilter || search || filter !== "all");
            const totalOut = filteredItems.filter((t) => t.amount > 0).reduce((s, t) => s + t.amount, 0);
            const totalIn = filteredItems.filter((t) => t.amount <= 0).reduce((s, t) => s + Math.abs(t.amount), 0);
            const net = totalIn - totalOut;
            return (
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  padding: "5px 16px",
                  borderTop: "1px solid var(--border-default)",
                  background: "var(--bg-panel)",
                  fontSize: "11px",
                  color: "var(--text-muted)",
                  letterSpacing: "0.08em",
                }}
              >
                <span>
                  {filteredItems.length} TRANSACTION{filteredItems.length !== 1 ? "S" : ""}
                  {hasFilter ? " (FILTERED)" : ""}
                </span>
                <div style={{ display: "flex", gap: "16px" }}>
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

function RecurringTab({ recurring }: { recurring: any }) {
  const items: RecurringItem[] = recurring.data?.recurring ?? [];
  const summary = recurring.data?.summary;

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
          padding: "8px 16px",
          borderBottom: "1px solid var(--border-default)",
          background: "var(--bg-panel)",
          fontSize: "12px",
        }}
      >
        <span style={{ fontSize: "11px", letterSpacing: "0.15em", color: "var(--text-muted)" }}>
          RECURRING TRANSACTIONS
        </span>
        <div style={{ display: "flex", gap: "20px" }}>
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
  return (
    <>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          padding: "6px 16px",
          borderBottom: "1px solid var(--border-default)",
          background: "var(--bg-panel)",
          fontSize: "11px",
          letterSpacing: "0.1em",
          color: "var(--text-muted)",
        }}
      >
        <span>{title}</span>
        <span>{count} items · {isIncome ? "+" : ""}{fmt(total)}/mo</span>
      </div>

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

      {items.map((r, idx) => {
        const catStyle = getCategoryStyle(r.category);
        const conf = CONFIDENCE_COLORS[r.confidence] || CONFIDENCE_FALLBACK;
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
