import { useState } from "react";
import { useTransactions, useTransactionSummary, useUpdateTransaction } from "../hooks/useTransactions";
import { useNetworthCurrent } from "../hooks/useNetworth";
import { useNavigate } from "react-router-dom";
import type { Transaction } from "../services/api";

const fmt = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n);

const CATEGORY_COLORS: Record<string, { text: string; border: string }> = {
  Groceries: { text: "#047857", border: "#1a3a1a" },
  Income: { text: "#059669", border: "#1a3a1a" },
  Subscriptions: { text: "#d4a010", border: "#2a2a1a" },
  Transport: { text: "#3d7ab8", border: "#1a1a3a" },
  Shopping: { text: "#9333ea", border: "#2a1a2a" },
};

function getCategoryStyle(cat: string) {
  return CATEGORY_COLORS[cat] || { text: "#4a6a4a", border: "#0f1f0f" };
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

export default function Transactions() {
  const [filter, setFilter] = useState<"all" | "income" | "expenses">("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [editNotes, setEditNotes] = useState("");
  const [editTags, setEditTags] = useState("");
  const navigate = useNavigate();
  const { start_date, end_date } = getMonthRange();

  const networth = useNetworthCurrent();
  const updateTx = useUpdateTransaction();

  const transactions = useTransactions({
    page,
    limit: 20,
    ...(search ? { search } : {}),
    ...(filter === "income" ? { category: "Income" } : {}),
  });

  const summary = useTransactionSummary(start_date, end_date);

  const items = transactions.data?.items ?? [];
  const filteredItems =
    filter === "expenses"
      ? items.filter((t) => t.amount > 0)
      : filter === "income"
      ? items.filter((t) => t.amount <= 0)
      : items;

  const selected = filteredItems.find((t) => t.id === selectedId);

  const handleSelect = (t: Transaction) => {
    setSelectedId(t.id);
    setEditNotes(t.notes || "");
    setEditTags(t.tags || "");
  };

  const handleSaveNotes = () => {
    if (!selectedId) return;
    updateTx.mutate({ id: selectedId, data: { notes: editNotes || undefined } });
  };

  const handleSaveTags = () => {
    if (!selectedId) return;
    updateTx.mutate({ id: selectedId, data: { tags: editTags || undefined } });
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
      {/* Filter bar */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "8px",
          padding: "6px 16px",
          borderBottom: "1px solid #0f1f0f",
          background: "#030303",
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
              setPage(1);
            }}
            style={{
              fontSize: "9px",
              letterSpacing: "0.08em",
              padding: "4px 10px",
              color: filter === f ? "#e8f0e8" : "#4a6a4a",
              background: filter === f ? "#050f05" : "transparent",
              border: filter === f ? "1px solid #1a3a1a" : "1px solid transparent",
              cursor: "pointer",
            }}
          >
            {f.toUpperCase()}
          </button>
        ))}
      </div>

      <div style={{ display: "flex" }}>
        {/* Transaction table */}
        <div style={{ flex: 1, borderRight: "1px solid #0f1f0f" }}>
          {/* Table header */}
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

          {/* Loading */}
          {transactions.isLoading && (
            <div style={{ padding: "40px 16px", textAlign: "center", color: "#4a6a4a", fontSize: "10px" }}>
              FETCHING TRANSACTIONS...
            </div>
          )}

          {/* Error */}
          {transactions.isError && (
            <div style={{ padding: "40px 16px", textAlign: "center", color: "#cc3333", fontSize: "10px" }}>
              ERROR: FAILED TO LOAD TRANSACTIONS
            </div>
          )}

          {/* Rows */}
          {!transactions.isLoading && !transactions.isError && filteredItems.map((t) => (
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
                {t.category && (
                  <span
                    style={{
                      fontSize: "9px",
                      padding: "2px 6px",
                      color: getCategoryStyle(t.category).text,
                      border: `1px solid ${getCategoryStyle(t.category).border}`,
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
          ))}

          {!transactions.isLoading && !transactions.isError && filteredItems.length === 0 && (
            <div
              style={{
                padding: "40px 16px",
                textAlign: "center",
                color: "#4a6a4a",
                fontSize: "10px",
              }}
            >
              NO TRANSACTIONS FOUND
            </div>
          )}

          {/* Pagination */}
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
              {selected.category && (
                <DetailRow label="CATEGORY" value={selected.category.toUpperCase()} />
              )}

              {/* Editable notes */}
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

              {/* Editable tags */}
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
            <div
              style={{
                padding: "40px 12px",
                textAlign: "center",
                color: "#4a6a4a",
                fontSize: "10px",
              }}
            >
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
    </div>
  );
}

function DetailRow({
  label,
  value,
  valueColor,
}: {
  label: string;
  value: string;
  valueColor?: string;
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
