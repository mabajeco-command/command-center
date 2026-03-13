import { useState } from "react";
import { useTransactions, useTransactionSummary, useUpdateTransaction, useRecurringTransactions } from "../hooks/useTransactions";
import { useNetworthCurrent } from "../hooks/useNetworth";
import { useNavigate } from "react-router-dom";
import type { Transaction, RecurringItem } from "../services/api";

const fmt = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n);

const ALL_CATEGORIES = [
  "INCOME", "HOUSING", "FOOD", "TRANSPORT", "SHOPPING", "SUBSCRIPTIONS",
  "HEALTH", "TRAVEL", "INVESTMENT", "TRANSFER", "FEES", "OTHER",
] as const;

const CATEGORY_COLORS: Record<string, { bg: string; border: string; text: string }> = {
  INCOME:        { bg: "#050f05", border: "#1a3a1a", text: "#059669" },
  HOUSING:       { bg: "#0d0514", border: "#2a1040", text: "#7c3aed" },
  FOOD:          { bg: "#0f0800", border: "#3a2000", text: "#d97706" },
  TRANSPORT:     { bg: "#030814", border: "#0a1a3a", text: "#3d7ab8" },
  SHOPPING:      { bg: "#0d0514", border: "#2a1040", text: "#9333ea" },
  SUBSCRIPTIONS: { bg: "#0a0800", border: "#2a2000", text: "#d4a010" },
  HEALTH:        { bg: "#0f0305", border: "#3a0a14", text: "#e11d48" },
  TRAVEL:        { bg: "#030a0f", border: "#0a2030", text: "#0891b2" },
  INVESTMENT:    { bg: "#050f05", border: "#1a3a1a", text: "#059669" },
  TRANSFER:      { bg: "#050805", border: "#1a2a1a", text: "#4a6a4a" },
  FEES:          { bg: "#0f0303", border: "#3a0a0a", text: "#cc3333" },
  OTHER:         { bg: "#050805", border: "#1a2a1a", text: "#4a6a4a" },
};

const CONFIDENCE_COLORS: Record<string, string> = {
  HIGH: "#059669",
  MEDIUM: "#d4a010",
  LOW: "#cc3333",
};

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

export default function Transactions() {
  const [tab, setTab] = useState<"transactions" | "recurring">("transactions");
  const [filter, setFilter] = useState<"all" | "income" | "expenses">("all");
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [editNotes, setEditNotes] = useState("");
  const [editTags, setEditTags] = useState("");
  const [showCategoryDropdown, setShowCategoryDropdown] = useState(false);
  const navigate = useNavigate();
  const { start_date, end_date } = getMonthRange();

  const networth = useNetworthCurrent();
  const updateTx = useUpdateTransaction();

  const transactions = useTransactions({
    page,
    limit: 20,
    ...(search ? { search } : {}),
    ...(categoryFilter ? { category: categoryFilter } : {}),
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

  const activeCategories = Array.from(
    new Set(items.map((t) => t.category?.toUpperCase()).filter(Boolean) as string[])
  ).sort((a, b) => ALL_CATEGORIES.indexOf(a as any) - ALL_CATEGORIES.indexOf(b as any));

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
        <div style={{ border: "1px solid #1a3a1a", padding: "40px 20px", maxWidth: "400px", margin: "0 auto" }}>
          <div style={{ fontSize: "12px", letterSpacing: "0.15em", color: "#e8f0e8", marginBottom: "8px" }}>
            NO ACCOUNTS LINKED
          </div>
          <div style={{ fontSize: "10px", color: "#4a6a4a", marginBottom: "16px" }}>
            Connect a bank account in Settings to start tracking your finances.
          </div>
          <button
            onClick={() => navigate("/settings")}
            style={{
              fontSize: "9px",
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

  return (
    <div>
      {/* Tab header */}
      <div
        style={{
          padding: "6px 16px",
          borderBottom: "1px solid #0f1f0f",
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
            color: tab === "transactions" ? "#e8f0e8" : "#4a6a4a",
            cursor: "pointer",
            borderBottom: tab === "transactions" ? "2px solid #059669" : "2px solid transparent",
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
            color: tab === "recurring" ? "#e8f0e8" : "#4a6a4a",
            cursor: "pointer",
            borderBottom: tab === "recurring" ? "2px solid #059669" : "2px solid transparent",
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
              borderBottom: "1px solid #0f1f0f",
              background: "#030303",
              flexWrap: "wrap",
            }}
          >
            <input
              type="text"
              placeholder="SEARCH..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              style={{
                background: "#000000",
                border: "1px solid #0f1f0f",
                color: "#e8f0e8",
                fontSize: "10px",
                padding: "4px 8px",
                width: "180px",
                letterSpacing: "0.05em",
              }}
            />
            {(["all", "income", "expenses"] as const).map((f) => (
              <button
                key={f}
                onClick={() => {
                  setFilter(f);
                  setCategoryFilter(null);
                  setPage(1);
                }}
                style={{
                  fontSize: "9px",
                  letterSpacing: "0.08em",
                  padding: "4px 10px",
                  color: filter === f && !categoryFilter ? "#e8f0e8" : "#4a6a4a",
                  background: filter === f && !categoryFilter ? "#050f05" : "transparent",
                  border: filter === f && !categoryFilter ? "1px solid #1a3a1a" : "1px solid transparent",
                  cursor: "pointer",
                }}
              >
                {f.toUpperCase()}
              </button>
            ))}

            {activeCategories.length > 0 && (
              <>
                <span style={{ color: "#1a3a1a", fontSize: "10px" }}>|</span>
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
                        fontSize: "8px",
                        letterSpacing: "0.06em",
                        padding: "3px 8px",
                        color: isActive ? "#e8f0e8" : style.text,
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

          <div style={{ display: "flex" }}>
            {/* Transaction table */}
            <div style={{ flex: 1, borderRight: "1px solid #0f1f0f" }}>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "80px 1fr 120px 100px 90px 70px",
                  padding: "5px 16px",
                  borderBottom: "1px solid #0f1f0f",
                  background: "#030303",
                  fontSize: "9px",
                  letterSpacing: "0.1em",
                  color: "#4a6a4a",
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
                <div style={{ padding: "40px 16px", textAlign: "center", color: "#4a6a4a", fontSize: "10px" }}>
                  FETCHING TRANSACTIONS...
                </div>
              )}

              {transactions.isError && (
                <div style={{ padding: "40px 16px", textAlign: "center", color: "#cc3333", fontSize: "10px" }}>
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
                      borderBottom: "1px solid #080f08",
                      borderLeft:
                        selectedId === t.id
                          ? "2px solid #059669"
                          : "2px solid transparent",
                      cursor: "pointer",
                      alignItems: "center",
                    }}
                  >
                    <span style={{ fontSize: "10px", color: "#4a6a4a" }}>
                      {new Date(t.date).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                      })}
                    </span>
                    <span style={{ fontSize: "11px", color: "#e8f0e8" }}>
                      {t.merchant_name || t.name}
                    </span>
                    <span style={{ fontSize: "10px", color: "#4a6a4a" }}>
                      #{t.account_id}
                    </span>
                    <span>
                      {t.category && catStyle && (
                        <span
                          style={{
                            fontSize: "8px",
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
                        color: t.amount > 0 ? "#cc3333" : "#059669",
                      }}
                    >
                      {t.amount > 0 ? "-" : "+"}
                      {fmt(Math.abs(t.amount))}
                    </span>
                    <span
                      style={{
                        fontSize: "9px",
                        textAlign: "right",
                        color: t.pending ? "#d4a010" : "#047857",
                      }}
                    >
                      {t.pending ? "PENDING" : "CLEARED"}
                    </span>
                  </div>
                );
              })}

              {!transactions.isLoading && !transactions.isError && filteredItems.length === 0 && (
                <div style={{ padding: "40px 16px", textAlign: "center", color: "#4a6a4a", fontSize: "10px" }}>
                  NO TRANSACTIONS FOUND
                </div>
              )}

              {transactions.data && transactions.data.pages > 1 && (
                <div
                  style={{
                    display: "flex",
                    justifyContent: "center",
                    gap: "8px",
                    padding: "8px 16px",
                    borderTop: "1px solid #0f1f0f",
                  }}
                >
                  <button
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page <= 1}
                    style={{
                      fontSize: "9px",
                      padding: "3px 8px",
                      color: page <= 1 ? "#3a5a3a" : "#4a6a4a",
                      border: "1px solid #0f1f0f",
                      background: "transparent",
                      cursor: page <= 1 ? "default" : "pointer",
                    }}
                  >
                    ◀ PREV
                  </button>
                  <span style={{ fontSize: "9px", color: "#4a6a4a", padding: "3px 0" }}>
                    PAGE {page} / {transactions.data.pages}
                  </span>
                  <button
                    onClick={() => setPage((p) => Math.min(transactions.data!.pages, p + 1))}
                    disabled={page >= transactions.data.pages}
                    style={{
                      fontSize: "9px",
                      padding: "3px 8px",
                      color: page >= transactions.data.pages ? "#3a5a3a" : "#4a6a4a",
                      border: "1px solid #0f1f0f",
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
                  <div style={{ fontSize: "13px", color: "#e8f0e8", marginBottom: "8px" }}>
                    {selected.merchant_name || selected.name}
                  </div>
                  <div
                    style={{
                      fontSize: "20px",
                      color: selected.amount > 0 ? "#cc3333" : "#059669",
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
                    valueColor={selected.pending ? "#d4a010" : "#047857"}
                  />

                  <div style={{ marginBottom: "8px", position: "relative" }}>
                    <div style={{ fontSize: "9px", color: "#4a6a4a", letterSpacing: "0.1em", marginBottom: "2px" }}>
                      CATEGORY
                    </div>
                    <div
                      onClick={() => setShowCategoryDropdown(!showCategoryDropdown)}
                      style={{ cursor: "pointer", display: "inline-block" }}
                    >
                      {selected.category ? (
                        <span
                          style={{
                            fontSize: "9px",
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
                        <span style={{ fontSize: "9px", color: "#4a6a4a", cursor: "pointer" }}>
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
                          background: "#0a0a0a",
                          border: "1px solid #1a3a1a",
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
                                fontSize: "9px",
                                color: style.text,
                                cursor: "pointer",
                                borderBottom: "1px solid #080f08",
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
                    <div style={{ fontSize: "9px", color: "#4a6a4a", letterSpacing: "0.1em", marginBottom: "2px" }}>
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
                        background: "#000000",
                        border: "1px solid #0f1f0f",
                        color: "#e8f0e8",
                        fontSize: "10px",
                        padding: "3px 6px",
                      }}
                    />
                  </div>

                  <div style={{ marginBottom: "8px" }}>
                    <div style={{ fontSize: "9px", color: "#4a6a4a", letterSpacing: "0.1em", marginBottom: "2px" }}>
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
                        background: "#000000",
                        border: "1px solid #0f1f0f",
                        color: "#e8f0e8",
                        fontSize: "10px",
                        padding: "3px 6px",
                      }}
                    />
                  </div>

                  {updateTx.isPending && (
                    <div style={{ fontSize: "9px", color: "#4a6a4a" }}>SAVING...</div>
                  )}
                  {updateTx.isSuccess && (
                    <div style={{ fontSize: "9px", color: "#059669" }}>SAVED</div>
                  )}
                </div>
              ) : (
                <div style={{ padding: "40px 12px", textAlign: "center", color: "#4a6a4a", fontSize: "10px" }}>
                  SELECT A TRANSACTION
                </div>
              )}
            </div>
          </div>

          {/* Footer bar */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              padding: "5px 16px",
              borderTop: "1px solid #0f1f0f",
              background: "#030303",
              fontSize: "9px",
              color: "#4a6a4a",
              letterSpacing: "0.08em",
            }}
          >
            <span>
              {summary.isLoading
                ? "FETCHING..."
                : summary.isError
                ? "ERROR"
                : summary.data
                ? `${summary.data.transaction_count} TRANSACTIONS`
                : "—"}
            </span>
            <div style={{ display: "flex", gap: "16px" }}>
              <span>
                IN:{" "}
                <span style={{ color: "#059669" }}>
                  {summary.data ? fmt(summary.data.total_income) : "—"}
                </span>
              </span>
              <span>
                OUT:{" "}
                <span style={{ color: "#cc3333" }}>
                  {summary.data ? fmt(summary.data.total_spending) : "—"}
                </span>
              </span>
              <span>
                NET:{" "}
                <span style={{ color: summary.data && summary.data.net >= 0 ? "#059669" : "#cc3333" }}>
                  {summary.data ? fmt(summary.data.net) : "—"}
                </span>
              </span>
            </div>
          </div>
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
      <div style={{ padding: "60px 16px", textAlign: "center", color: "#4a6a4a", fontSize: "10px" }}>
        DETECTING RECURRING TRANSACTIONS...
      </div>
    );
  }

  if (recurring.isError) {
    return (
      <div style={{ padding: "60px 16px", textAlign: "center", color: "#cc3333", fontSize: "10px" }}>
        ERROR: FAILED TO DETECT RECURRING TRANSACTIONS
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div style={{ padding: "60px 16px", textAlign: "center", color: "#4a6a4a", fontSize: "10px" }}>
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
          borderBottom: "1px solid #0f1f0f",
          background: "#030303",
          fontSize: "10px",
        }}
      >
        <span style={{ fontSize: "9px", letterSpacing: "0.15em", color: "#4a6a4a" }}>
          RECURRING TRANSACTIONS
        </span>
        <div style={{ display: "flex", gap: "20px" }}>
          {summary && (
            <>
              <span style={{ color: "#4a6a4a" }}>
                MONTHLY COST:{" "}
                <span style={{ color: "#cc3333" }}>
                  -{fmt(summary.total_monthly_recurring_expenses)}
                </span>
              </span>
              <span style={{ color: "#4a6a4a" }}>
                MONTHLY INCOME:{" "}
                <span style={{ color: "#059669" }}>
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
          borderBottom: "1px solid #0f1f0f",
          background: "#030303",
          fontSize: "9px",
          letterSpacing: "0.1em",
          color: "#4a6a4a",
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
          borderBottom: "1px solid #080f08",
          fontSize: "8px",
          letterSpacing: "0.1em",
          color: "#3a5a3a",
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
        const confColor = CONFIDENCE_COLORS[r.confidence] || "#4a6a4a";
        return (
          <div
            key={`${r.normalized_name}-${idx}`}
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 90px 70px 90px 90px 90px 100px",
              padding: "7px 16px",
              borderBottom: "1px solid #080f08",
              alignItems: "center",
            }}
          >
            <span style={{ fontSize: "11px", color: "#e8f0e8" }}>{r.name}</span>
            <span style={{ fontSize: "9px", color: "#4a6a4a", letterSpacing: "0.05em" }}>
              {r.frequency}
            </span>
            <span
              style={{
                fontSize: "8px",
                padding: "1px 5px",
                color: confColor,
                border: `1px solid ${confColor}44`,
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
                color: isIncome ? "#059669" : "#cc3333",
              }}
            >
              {isIncome ? "+" : "-"}{fmt(r.avg_amount)}
            </span>
            <span style={{ fontSize: "10px", textAlign: "right", color: "#4a6a4a" }}>
              {formatShortDate(r.last_date)}
            </span>
            <span style={{ fontSize: "10px", textAlign: "right", color: "#e8f0e8" }}>
              {formatShortDate(r.next_expected)}
            </span>
            <span style={{ textAlign: "right" }}>
              <span
                style={{
                  fontSize: "8px",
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
      <div style={{ fontSize: "9px", color: "#4a6a4a", letterSpacing: "0.1em", marginBottom: "2px" }}>
        {label}
      </div>
      <div style={{ fontSize: "10px", color: valueColor || "#e8f0e8" }}>{value}</div>
    </div>
  );
}
