import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  ResponsiveContainer,
} from "recharts";
import api from "../services/api";
import ConnectAccount from "../components/ConnectAccount";

interface NetWorthCurrent {
  total_assets: number;
  total_liabilities: number;
  net_worth: number;
  breakdown: {
    assets: { account_id: number; name: string; type: string; balance: number }[];
    liabilities: { account_id: number; name: string; type: string; balance: number }[];
  };
}

interface Transaction {
  id: number;
  amount: number;
  date: string;
  name: string;
  merchant_name: string | null;
  category: string | null;
  pending: boolean;
}

interface TransactionPage {
  items: Transaction[];
  total: number;
}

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

export default function Accounts() {
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const networth = useQuery<NetWorthCurrent>({
    queryKey: ["networth", "current"],
    queryFn: () => api.get("/networth/current").then((r) => r.data),
  });

  const transactions = useQuery<TransactionPage>({
    queryKey: ["transactions", "account", selectedId],
    queryFn: () =>
      api
        .get("/transactions", {
          params: { account_id: selectedId, limit: 5 },
        })
        .then((r) => r.data),
    enabled: !!selectedId,
  });

  const history = useQuery({
    queryKey: ["networth", "history", "30d"],
    queryFn: () =>
      api.get("/networth/history", { params: { period: "30d" } }).then((r) => r.data),
  });

  const nw = networth.data;
  const allAccounts = [
    ...(nw?.breakdown.assets ?? []).map((a) => ({ ...a, kind: "asset" as const })),
    ...(nw?.breakdown.liabilities ?? []).map((l) => ({ ...l, kind: "liability" as const })),
  ];

  const selected = allAccounts.find((a) => a.account_id === selectedId) || allAccounts[0];
  const effectiveId = selected?.account_id;

  const sparkData = (history.data ?? []).map((s: any) => ({
    date: new Date(s.date).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
    value: s.net_worth,
  }));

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
          {/* Assets section */}
          <div
            style={{
              background: "#030303",
              borderBottom: "1px solid #0f1f0f",
              padding: "5px 12px",
              fontSize: "9px",
              letterSpacing: "0.15em",
              color: "#2a4a2a",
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
              color: "#2a4a2a",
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

          {allAccounts.length === 0 && (
            <div style={{ padding: "40px 12px", textAlign: "center", color: "#2a4a2a", fontSize: "10px" }}>
              NO ACCOUNTS LINKED
            </div>
          )}
        </div>

        {/* Right panel: detail */}
        <div style={{ flex: 1 }}>
          {selected ? (
            <>
              {/* Detail header */}
              <div style={{ padding: "12px 16px", borderBottom: "1px solid #0f1f0f" }}>
                <div style={{ fontSize: "9px", color: "#2a4a2a", letterSpacing: "0.1em", marginBottom: "4px" }}>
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
              </div>

              {/* Balance history sparkline */}
              <div
                style={{
                  background: "#030303",
                  borderBottom: "1px solid #0f1f0f",
                  padding: "5px 12px",
                  fontSize: "9px",
                  letterSpacing: "0.15em",
                  color: "#2a4a2a",
                }}
              >
                BALANCE HISTORY // 30D
              </div>
              <div style={{ padding: "8px 16px" }}>
                {sparkData.length > 0 ? (
                  <ResponsiveContainer width="100%" height={120}>
                    <LineChart data={sparkData}>
                      <XAxis
                        dataKey="date"
                        tick={{ fill: "#1a3a1a", fontSize: 8 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fill: "#1a3a1a", fontSize: 8 }}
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
                  <div style={{ height: "120px", display: "flex", alignItems: "center", justifyContent: "center", color: "#2a4a2a", fontSize: "10px" }}>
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
                  color: "#2a4a2a",
                }}
              >
                RECENT TRANSACTIONS
              </div>
              <div style={{ padding: "0 16px" }}>
                {(transactions.data?.items ?? []).map((t) => (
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
                      <div style={{ fontSize: "9px", color: "#1a3a1a" }}>
                        {new Date(t.date).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                        {t.category && ` · ${t.category}`}
                      </div>
                    </div>
                    <span style={{ fontSize: "11px", color: t.amount > 0 ? "#cc3333" : "#059669" }}>
                      {t.amount > 0 ? "-" : "+"}{fmtDecimal(Math.abs(t.amount))}
                    </span>
                  </div>
                ))}
                {(!transactions.data?.items || transactions.data.items.length === 0) && (
                  <div style={{ padding: "20px 0", color: "#2a4a2a", fontSize: "10px", textAlign: "center" }}>
                    NO TRANSACTIONS
                  </div>
                )}
              </div>
            </>
          ) : (
            <div style={{ padding: "40px 16px", textAlign: "center", color: "#2a4a2a", fontSize: "10px" }}>
              SELECT AN ACCOUNT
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
        <span style={{ fontSize: "9px", color: "#1a3a1a" }}>{type.toUpperCase()}</span>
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
