import { useState } from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  ResponsiveContainer,
} from "recharts";
import { useNetworthCurrent, useNetworthHistory } from "../hooks/useNetworth";
import { useTransactions, useTransactionSummary } from "../hooks/useTransactions";
import ConnectAccount from "../components/ConnectAccount";
import { useNavigate } from "react-router-dom";

const fmt = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(n);

const fmtDecimal = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n);

function getMonthRange() {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  return {
    start_date: start.toISOString().split("T")[0],
    end_date: end.toISOString().split("T")[0],
  };
}

export default function Accounts() {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const navigate = useNavigate();
  const { start_date, end_date } = getMonthRange();

  const networth = useNetworthCurrent();
  const history = useNetworthHistory("30d");

  const transactions = useTransactions(
    selectedId ? { account_id: selectedId, limit: 5 } : undefined
  );

  const accountSummary = useTransactionSummary(
    start_date,
    end_date,
    selectedId ?? undefined
  );

  const nw = networth.data;
  const allAccounts = [
    ...(nw?.breakdown.assets ?? []).map((a) => ({ ...a, kind: "asset" as const })),
    ...(nw?.breakdown.liabilities ?? []).map((l) => ({ ...l, kind: "liability" as const })),
  ];

  const selected = allAccounts.find((a) => a.account_id === selectedId) || allAccounts[0];
  const effectiveId = selected?.account_id;

  const sparkData = (history.data ?? []).map((s) => ({
    date: new Date(s.date).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
    value: s.net_worth,
  }));

  // Empty state
  if (networth.isSuccess && allAccounts.length === 0) {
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
      {/* Page Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "8px 16px",
          borderBottom: "1px solid #0f1f0f",
        }}
      >
        <span style={{ fontSize: "12px", letterSpacing: "0.15em", color: "#e8f0e8" }}>
          ACCOUNTS
        </span>
        <ConnectAccount />
      </div>

      <div style={{ display: "flex" }}>
        {/* Left panel: account list */}
        <div
          style={{
            width: "260px",
            borderRight: "1px solid #0f1f0f",
            minHeight: "calc(100vh - 140px)",
          }}
        >
          {networth.isLoading ? (
            <div style={{ padding: "40px 12px", textAlign: "center", color: "#4a6a4a", fontSize: "10px" }}>
              FETCHING ACCOUNTS...
            </div>
          ) : networth.isError ? (
            <div style={{ padding: "40px 12px", textAlign: "center", color: "#cc3333", fontSize: "10px" }}>
              ERROR: FAILED TO LOAD ACCOUNTS
            </div>
          ) : (
            <>
              {/* Assets section */}
              <div
                style={{
                  background: "#030303",
                  borderBottom: "1px solid #0f1f0f",
                  padding: "5px 12px",
                  fontSize: "9px",
                  letterSpacing: "0.15em",
                  color: "#4a6a4a",
                  display: "flex",
                  justifyContent: "space-between",
                }}
              >
                <span>ASSETS</span>
                <span style={{ color: "#059669" }}>{nw ? fmt(nw.total_assets) : "—"}</span>
              </div>
              {(nw?.breakdown.assets ?? []).map((a) => (
                <AccountListItem
                  key={a.account_id}
                  name={a.name}
                  type={a.type}
                  balance={a.balance}
                  kind="asset"
                  isSelected={effectiveId === a.account_id}
                  onClick={() => setSelectedId(a.account_id)}
                />
              ))}

              {/* Liabilities section */}
              <div
                style={{
                  background: "#030303",
                  borderBottom: "1px solid #0f1f0f",
                  padding: "5px 12px",
                  fontSize: "9px",
                  letterSpacing: "0.15em",
                  color: "#4a6a4a",
                  display: "flex",
                  justifyContent: "space-between",
                }}
              >
                <span>LIABILITIES</span>
                <span style={{ color: "#cc3333" }}>{nw ? fmt(nw.total_liabilities) : "—"}</span>
              </div>
              {(nw?.breakdown.liabilities ?? []).map((l) => (
                <AccountListItem
                  key={l.account_id}
                  name={l.name}
                  type={l.type}
                  balance={l.balance}
                  kind="liability"
                  isSelected={effectiveId === l.account_id}
                  onClick={() => setSelectedId(l.account_id)}
                />
              ))}
            </>
          )}
        </div>

        {/* Right panel: detail */}
        <div style={{ flex: 1 }}>
          {selected ? (
            <>
              {/* Detail header */}
              <div style={{ padding: "12px 16px", borderBottom: "1px solid #0f1f0f" }}>
                <div style={{ fontSize: "9px", color: "#4a6a4a", letterSpacing: "0.1em", marginBottom: "4px" }}>
                  {selected.type.toUpperCase()}
                </div>
                <div style={{ fontSize: "16px", color: "#e8f0e8", marginBottom: "4px" }}>
                  {selected.name}
                </div>
                <div
                  style={{
                    fontSize: "24px",
                    color: selected.kind === "asset" ? "#059669" : "#cc3333",
                  }}
                >
                  {fmt(Math.abs(selected.balance))}
                </div>
                {/* Monthly summary */}
                {accountSummary.data && (
                  <div style={{ display: "flex", gap: "12px", marginTop: "8px", fontSize: "9px" }}>
                    <span style={{ color: "#4a6a4a" }}>
                      MTD IN: <span style={{ color: "#059669" }}>{fmt(accountSummary.data.total_income)}</span>
                    </span>
                    <span style={{ color: "#4a6a4a" }}>
                      OUT: <span style={{ color: "#cc3333" }}>{fmt(accountSummary.data.total_spending)}</span>
                    </span>
                    <span style={{ color: "#4a6a4a" }}>
                      NET:{" "}
                      <span style={{ color: accountSummary.data.net >= 0 ? "#059669" : "#cc3333" }}>
                        {fmt(accountSummary.data.net)}
                      </span>
                    </span>
                  </div>
                )}
              </div>

              {/* Balance history sparkline */}
              <div
                style={{
                  background: "#030303",
                  borderBottom: "1px solid #0f1f0f",
                  padding: "5px 12px",
                  fontSize: "9px",
                  letterSpacing: "0.15em",
                  color: "#4a6a4a",
                }}
              >
                BALANCE HISTORY // 30D
              </div>
              <div style={{ padding: "8px 16px" }}>
                {history.isLoading ? (
                  <div style={{ height: "120px", display: "flex", alignItems: "center", justifyContent: "center", color: "#4a6a4a", fontSize: "10px" }}>
                    FETCHING HISTORY...
                  </div>
                ) : sparkData.length > 0 ? (
                  <ResponsiveContainer width="100%" height={120}>
                    <LineChart data={sparkData}>
                      <XAxis
                        dataKey="date"
                        tick={{ fill: "#4a6a4a", fontSize: 8 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fill: "#4a6a4a", fontSize: 8 }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`}
                        width={45}
                      />
                      <Line
                        type="monotone"
                        dataKey="value"
                        stroke={selected.kind === "asset" ? "#059669" : "#cc3333"}
                        strokeWidth={1.5}
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <div style={{ height: "120px", display: "flex", alignItems: "center", justifyContent: "center", color: "#4a6a4a", fontSize: "10px" }}>
                    NO HISTORY DATA
                  </div>
                )}
              </div>

              {/* Recent transactions for account */}
              <div
                style={{
                  background: "#030303",
                  borderBottom: "1px solid #0f1f0f",
                  padding: "5px 12px",
                  fontSize: "9px",
                  letterSpacing: "0.15em",
                  color: "#4a6a4a",
                }}
              >
                RECENT TRANSACTIONS
              </div>
              <div style={{ padding: "0 16px" }}>
                {transactions.isLoading ? (
                  <div style={{ padding: "20px 0", color: "#4a6a4a", fontSize: "10px", textAlign: "center" }}>
                    FETCHING TRANSACTIONS...
                  </div>
                ) : transactions.isError ? (
                  <div style={{ padding: "20px 0", color: "#cc3333", fontSize: "10px", textAlign: "center" }}>
                    ERROR: FAILED TO LOAD TRANSACTIONS
                  </div>
                ) : (transactions.data?.items ?? []).length === 0 ? (
                  <div style={{ padding: "20px 0", color: "#4a6a4a", fontSize: "10px", textAlign: "center" }}>
                    NO TRANSACTIONS
                  </div>
                ) : (
                  (transactions.data?.items ?? []).map((t) => (
                    <div
                      key={t.id}
                      style={{
                        borderBottom: "1px solid #080f08",
                        padding: "6px 0",
                        display: "flex",
                        justifyContent: "space-between",
                      }}
                    >
                      <div>
                        <div style={{ fontSize: "11px", color: "#e8f0e8" }}>
                          {t.merchant_name || t.name}
                        </div>
                        <div style={{ fontSize: "9px", color: "#4a6a4a" }}>
                          {new Date(t.date).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                          {t.category && ` · ${t.category}`}
                        </div>
                      </div>
                      <span style={{ fontSize: "11px", color: t.amount > 0 ? "#cc3333" : "#059669" }}>
                        {t.amount > 0 ? "-" : "+"}{fmtDecimal(Math.abs(t.amount))}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </>
          ) : (
            <div style={{ padding: "40px 16px", textAlign: "center", color: "#4a6a4a", fontSize: "10px" }}>
              {networth.isLoading ? "FETCHING DATA..." : "SELECT AN ACCOUNT"}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function AccountListItem({
  name,
  type,
  balance,
  kind,
  isSelected,
  onClick,
}: {
  name: string;
  type: string;
  balance: number;
  kind: "asset" | "liability";
  isSelected: boolean;
  onClick: () => void;
}) {
  const borderColor = kind === "asset" ? "#059669" : "#cc3333";
  return (
    <div
      onClick={onClick}
      style={{
        padding: "8px 12px",
        borderBottom: "1px solid #080f08",
        borderLeft: isSelected ? `2px solid ${borderColor}` : "2px solid transparent",
        background: isSelected ? "#050f05" : "transparent",
        cursor: "pointer",
      }}
    >
      <div style={{ fontSize: "11px", color: "#e8f0e8" }}>{name}</div>
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: "2px" }}>
        <span style={{ fontSize: "9px", color: "#4a6a4a" }}>{type.toUpperCase()}</span>
        <span
          style={{
            fontSize: "11px",
            color: kind === "asset" ? "#059669" : "#cc3333",
          }}
        >
          {fmt(Math.abs(balance))}
        </span>
      </div>
    </div>
  );
}
