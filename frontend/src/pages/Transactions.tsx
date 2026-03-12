import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import api from "../services/api";

interface Transaction {
  id: number;
  account_id: number;
  amount: number;
  date: string;
  name: string;
  merchant_name: string | null;
  category: string | null;
  subcategory: string | null;
  pending: boolean;
  notes: string | null;
  tags: string | null;
}

interface TransactionPage {
  items: Transaction[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

interface TransactionSummary {
  total_income: number;
  total_spending: number;
  net: number;
  transaction_count: number;
}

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
  return CATEGORY_COLORS[cat] || { text: "#2a4a2a", border: "#0f1f0f" };
}

export default function Transactions() {
  const [filter, setFilter] = useState<"all" | "income" | "expenses">("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const transactions = useQuery<TransactionPage>({
    queryKey: ["transactions", filter, search, page],
    queryFn: () => {
      const params: Record<string, any> = { page, limit: 20 };
      if (search) params.search = search;
      if (filter === "income") params.category = "Income";
      return api.get("/transactions", { params }).then((r) => r.data);
    },
  });

  const summary = useQuery<TransactionSummary>({
    queryKey: ["transactions", "summary"],
    queryFn: () => api.get("/transactions/summary").then((r) => r.data),
  });

  const items = transactions.data?.items ?? [];
  const filteredItems =
    filter === "expenses"
      ? items.filter((t) => t.amount > 0)
      : filter === "income"
      ? items.filter((t) => t.amount <= 0)
      : items;

  const selected = filteredItems.find((t) => t.id === selectedId);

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
              color: filter === f ? "#e8f0e8" : "#2a4a2a",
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
              color: "#2a4a2a",
            }}
          >
            <span>DATE</span>
            <span>DESCRIPTION</span>
            <span>ACCOUNT</span>
            <span>CATEGORY</span>
            <span style={{ textAlign: "right" }}>AMOUNT</span>
            <span style={{ textAlign: "right" }}>STATUS</span>
          </div>

          {/* Rows */}
          {filteredItems.map((t) => (
            <div
              key={t.id}
              onClick={() => setSelectedId(t.id)}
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
              <span style={{ fontSize: "10px", color: "#1a3a1a" }}>
                {new Date(t.date).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                })}
              </span>
              <span style={{ fontSize: "11px", color: "#e8f0e8" }}>
                {t.merchant_name || t.name}
              </span>
              <span style={{ fontSize: "10px", color: "#2a4a2a" }}>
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

          {filteredItems.length === 0 && (
            <div
              style={{
                padding: "40px 16px",
                textAlign: "center",
                color: "#2a4a2a",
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
                  color: page <= 1 ? "#1a2a1a" : "#2a4a2a",
                  border: "1px solid #0f1f0f",
                  background: "transparent",
                  cursor: page <= 1 ? "default" : "pointer",
                }}
              >
                ◀ PREV
              </button>
              <span style={{ fontSize: "9px", color: "#2a4a2a", padding: "3px 0" }}>
                PAGE {page} / {transactions.data.pages}
              </span>
              <button
                onClick={() => setPage((p) => Math.min(transactions.data!.pages, p + 1))}
                disabled={page >= transactions.data.pages}
                style={{
                  fontSize: "9px",
                  padding: "3px 8px",
                  color: page >= transactions.data.pages ? "#1a2a1a" : "#2a4a2a",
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
              {selected.notes && (
                <DetailRow label="NOTES" value={selected.notes} />
              )}
            </div>
          ) : (
            <div
              style={{
                padding: "40px 12px",
                textAlign: "center",
                color: "#2a4a2a",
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
          color: "#2a4a2a",
          letterSpacing: "0.08em",
        }}
      >
        <span>
          {summary.data ? `${summary.data.transaction_count} TRANSACTIONS` : "—"}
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
      <div style={{ fontSize: "9px", color: "#2a4a2a", letterSpacing: "0.1em", marginBottom: "2px" }}>
        {label}
      </div>
      <div style={{ fontSize: "10px", color: valueColor || "#e8f0e8" }}>{value}</div>
    </div>
  );
}
