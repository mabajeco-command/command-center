import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import { useNetworthCurrent, useNetworthHistory } from "../hooks/useNetworth";
import { useTransactions, useTransactionSummary } from "../hooks/useTransactions";
import ConnectAccount from "../components/ConnectAccount";
import { useNavigate } from "react-router-dom";
import {
  createManualAccount,
  updateManualAccount,
  getAccounts,
  ManualAccountCreate,
  ManualAccountUpdate,
} from "../services/api";
import { getMonthRange } from "../lib/format";
import { useIsMobile, useResponsive } from "../hooks/useIsMobile";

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

function timeAgo(dateStr: string | null | undefined): string {
  if (!dateStr) return "";
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

const LIABILITY_TYPES = ["loan", "credit"];

const ACCOUNT_TYPE_OPTIONS = [
  { label: "CHECKING", type: "depository", subtype: "checking" },
  { label: "SAVINGS", type: "depository", subtype: "savings" },
  { label: "CASH", type: "depository", subtype: "cash" },
  { label: "HSA", type: "depository", subtype: "hsa" },
  { label: "INVESTMENT", type: "investment", subtype: "brokerage" },
  { label: "401K", type: "investment", subtype: "401k" },
  { label: "IRA", type: "investment", subtype: "ira" },
  { label: "ROTH IRA", type: "investment", subtype: "roth" },
  { label: "CRYPTO", type: "investment", subtype: "crypto" },
  { label: "REAL ESTATE", type: "investment", subtype: "real_estate" },
  { label: "STUDENT LOAN", type: "loan", subtype: "student" },
  { label: "AUTO LOAN", type: "loan", subtype: "auto" },
  { label: "MORTGAGE", type: "loan", subtype: "mortgage" },
  { label: "PERSONAL LOAN", type: "loan", subtype: "personal" },
  { label: "CREDIT CARD", type: "credit", subtype: "credit_card" },
  { label: "OTHER", type: "other", subtype: "other" },
];

export default function Accounts() {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [updateBalanceId, setUpdateBalanceId] = useState<number | null>(null);
  // Mobile only: list view vs. full-width detail view.
  const [mobileDetail, setMobileDetail] = useState(false);
  const listScrollRef = useRef(0);
  const { isMobile, m } = useResponsive();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const scrollContainer = (): HTMLElement | null =>
    (document.querySelector("main") as HTMLElement | null) ?? document.scrollingElement as HTMLElement | null;

  // Mobile: open the detail view, remembering the list scroll position.
  const openMobileDetail = () => {
    if (!isMobile) return;
    const el = scrollContainer();
    if (!mobileDetail) listScrollRef.current = el?.scrollTop ?? 0;
    setMobileDetail(true);
    requestAnimationFrame(() => scrollContainer()?.scrollTo(0, 0));
  };

  // Mobile: back to the account list, restoring its scroll position.
  const backToList = () => {
    setMobileDetail(false);
    setShowAddForm(false);
    setUpdateBalanceId(null);
    const top = listScrollRef.current;
    requestAnimationFrame(() => scrollContainer()?.scrollTo(0, top));
  };
  const { start_date, end_date } = getMonthRange();

  const networth = useNetworthCurrent();
  const history = useNetworthHistory("30d");

  // Account details carry the is_business flag (breakdown rows do not).
  const accountsDetail = useQuery({
    queryKey: ["accounts"],
    queryFn: getAccounts,
  });
  const businessIds = new Set(
    (accountsDetail.data ?? []).filter((a) => a.is_business).map((a) => a.id),
  );

  const nw = networth.data;
  const allAccounts = [
    ...(nw?.breakdown.assets ?? []).map((a) => ({ ...a, kind: "asset" as const })),
    ...(nw?.breakdown.liabilities ?? []).map((l) => ({ ...l, kind: "liability" as const })),
  ];

  const selected = allAccounts.find((a) => a.account_id === selectedId) || allAccounts[0];
  const effectiveId = selected?.account_id;

  // Keyed off the effective selection (falls back to the first account),
  // so the detail panel never shows whole-portfolio data.
  const transactions = useTransactions(
    { account_id: effectiveId, limit: 5 },
    effectiveId != null
  );

  const accountSummary = useTransactionSummary(
    start_date,
    end_date,
    effectiveId,
    effectiveId != null
  );

  const sparkData = (history.data ?? []).map((s) => ({
    date: new Date(s.date).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
    value: s.net_worth,
  }));

  // Empty state
  if (networth.isSuccess && allAccounts.length === 0 && !showAddForm) {
    return (
      <div style={{ padding: "60px 16px", textAlign: "center" }}>
        <div style={{ border: "1px solid var(--border-active)", padding: "40px 20px", maxWidth: "400px", margin: "0 auto" }}>
          <div style={{ fontSize: "12px", letterSpacing: "0.15em", color: "var(--text-primary)", marginBottom: "8px" }}>
            NO ACCOUNTS LINKED
          </div>
          <div style={{ fontSize: "12px", color: "var(--text-muted)", marginBottom: "16px" }}>
            Connect a bank account or add one manually to start tracking your finances.
          </div>
          <div style={{ display: "flex", gap: "8px", justifyContent: "center", flexWrap: m("wrap", undefined) }}>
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
                minHeight: m("44px", undefined),
              }}
            >
              → CONNECT ACCOUNT
            </button>
            <button
              onClick={() => setShowAddForm(true)}
              style={{
                fontSize: "11px",
                letterSpacing: "0.1em",
                padding: "6px 16px",
                color: "var(--amber)",
                border: "1px solid var(--border-amber)",
                background: "transparent",
                cursor: "pointer",
                minHeight: m("44px", undefined),
              }}
            >
              + ADD MANUAL
            </button>
          </div>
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
          flexDirection: m("column", undefined),
          justifyContent: "space-between",
          alignItems: m("stretch", "center"),
          gap: m("8px", undefined),
          padding: m("10px 12px", "8px 16px"),
          borderBottom: "1px solid var(--border-default)",
        }}
      >
        <span style={{ fontSize: "12px", letterSpacing: m("0.08em", "0.15em"), color: "var(--text-primary)" }}>
          ACCOUNTS
        </span>
        <div style={{ display: "flex", gap: m("8px", "6px"), alignItems: m("flex-start", "center") }}>
          <button
            onClick={() => { setShowAddForm(true); setUpdateBalanceId(null); openMobileDetail(); }}
            style={{
              fontSize: "11px",
              letterSpacing: m("0.05em", "0.08em"),
              padding: "4px 10px",
              color: "var(--amber)",
              border: "1px solid var(--border-amber)",
              background: "transparent",
              cursor: "pointer",
              flex: m(1, undefined),
              minHeight: m("44px", undefined),
            }}
          >
            + ADD MANUAL ACCOUNT
          </button>
          {isMobile ? (
            <div style={{ flex: 1, minWidth: 0 }}>
              <ConnectAccount />
            </div>
          ) : (
            <ConnectAccount />
          )}
        </div>
      </div>

      <div style={{ display: "flex" }}>
        {/* Left panel: account list */}
        <div
          style={{
            width: m("100%", "280px"),
            borderRight: m("none", "1px solid var(--border-default)"),
            minHeight: m(undefined, "calc(100vh - 140px)"),
            display: isMobile && mobileDetail ? "none" : undefined,
          }}
        >
          {networth.isLoading ? (
            <div style={{ padding: "40px 12px", textAlign: "center", color: "var(--text-muted)", fontSize: "12px" }}>
              FETCHING ACCOUNTS...
            </div>
          ) : networth.isError ? (
            <div style={{ padding: "40px 12px", textAlign: "center", color: "var(--red)", fontSize: "12px" }}>
              ERROR: FAILED TO LOAD ACCOUNTS
            </div>
          ) : (
            <>
              {/* Assets section */}
              <div
                style={{
                  background: "var(--bg-panel)",
                  borderBottom: "1px solid var(--border-default)",
                  padding: m("8px 12px", "5px 12px"),
                  fontSize: "11px",
                  letterSpacing: m("0.08em", "0.15em"),
                  color: "var(--text-muted)",
                  display: "flex",
                  justifyContent: "space-between",
                }}
              >
                <span>ASSETS</span>
                <span style={{ color: "var(--green)" }}>{nw ? fmt(nw.total_assets) : "—"}</span>
              </div>
              {(nw?.breakdown.assets ?? []).map((a) => (
                <AccountListItem
                  key={a.account_id}
                  name={a.name}
                  type={a.type}
                  balance={a.balance}
                  kind="asset"
                  source={a.source}
                  lastUpdated={a.last_updated}
                  isBusiness={businessIds.has(a.account_id)}
                  isSelected={(isMobile ? selectedId : effectiveId) === a.account_id}
                  onClick={() => { setSelectedId(a.account_id); setShowAddForm(false); setUpdateBalanceId(null); openMobileDetail(); }}
                />
              ))}

              {/* Liabilities section */}
              <div
                style={{
                  background: "var(--bg-panel)",
                  borderBottom: "1px solid var(--border-default)",
                  padding: m("8px 12px", "5px 12px"),
                  fontSize: "11px",
                  letterSpacing: m("0.08em", "0.15em"),
                  color: "var(--text-muted)",
                  display: "flex",
                  justifyContent: "space-between",
                }}
              >
                <span>LIABILITIES</span>
                <span style={{ color: "var(--red)" }}>{nw ? fmt(nw.total_liabilities) : "—"}</span>
              </div>
              {(nw?.breakdown.liabilities ?? []).map((l) => (
                <AccountListItem
                  key={l.account_id}
                  name={l.name}
                  type={l.type}
                  balance={l.balance}
                  kind="liability"
                  source={l.source}
                  lastUpdated={l.last_updated}
                  isBusiness={businessIds.has(l.account_id)}
                  isSelected={(isMobile ? selectedId : effectiveId) === l.account_id}
                  onClick={() => { setSelectedId(l.account_id); setShowAddForm(false); setUpdateBalanceId(null); openMobileDetail(); }}
                />
              ))}
            </>
          )}
        </div>

        {/* Right panel: detail or add form */}
        <div
          style={{
            flex: 1,
            minWidth: m(0, undefined),
            display: isMobile && !mobileDetail ? "none" : undefined,
          }}
        >
          {isMobile && (
            <button
              onClick={backToList}
              style={{
                display: "flex",
                alignItems: "center",
                width: "100%",
                minHeight: "44px",
                padding: "0 12px",
                fontSize: "12px",
                letterSpacing: "0.08em",
                color: "var(--green)",
                background: "var(--bg-panel)",
                border: "none",
                borderBottom: "1px solid var(--border-default)",
                cursor: "pointer",
                textAlign: "left",
              }}
            >
              ← ACCOUNTS
            </button>
          )}
          {showAddForm ? (
            <AddManualAccountForm
              onClose={() => { setShowAddForm(false); if (isMobile) backToList(); }}
              onSuccess={() => {
                setShowAddForm(false);
                if (isMobile) backToList();
                queryClient.invalidateQueries();
              }}
            />
          ) : updateBalanceId !== null ? (
            <UpdateBalanceForm
              accountId={updateBalanceId}
              account={selected}
              onClose={() => setUpdateBalanceId(null)}
              onSuccess={() => {
                setUpdateBalanceId(null);
                queryClient.invalidateQueries();
              }}
            />
          ) : selected ? (
            <>
              {/* Detail header */}
              <div style={{ padding: m("12px", "12px 16px"), borderBottom: "1px solid var(--border-default)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: m("8px", undefined) }}>
                  <div style={{ minWidth: m(0, undefined) }}>
                    <div style={{ fontSize: "11px", color: "var(--text-muted)", letterSpacing: "0.1em", marginBottom: "4px" }}>
                      {selected.type.toUpperCase()}
                    </div>
                    <div style={{ fontSize: "16px", color: "var(--text-primary)", marginBottom: "4px", overflowWrap: m("anywhere", undefined) }}>
                      {selected.name}
                    </div>
                    <div
                      style={{
                        fontSize: "24px",
                        color: selected.kind === "asset" ? "var(--green)" : "var(--red)",
                      }}
                    >
                      {fmt(Math.abs(selected.balance))}
                    </div>
                  </div>
                  <div
                    style={{
                      display: "flex",
                      gap: "6px",
                      alignItems: m("flex-end", "center"),
                      flexDirection: m("column", undefined),
                      flexShrink: m(0, undefined),
                    }}
                  >
                    <SourceBadge source={selected.source} />
                    {selected.source === "manual" && (
                      <button
                        onClick={() => setUpdateBalanceId(selected.account_id)}
                        style={{
                          fontSize: "11px",
                          letterSpacing: "0.08em",
                          padding: "3px 8px",
                          color: "var(--amber)",
                          border: "1px solid var(--border-amber)",
                          background: "transparent",
                          cursor: "pointer",
                          minHeight: m("44px", undefined),
                        }}
                      >
                        UPDATE BALANCE
                      </button>
                    )}
                  </div>
                </div>
                {/* Sync/update time */}
                <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "4px" }}>
                  {selected.source === "manual"
                    ? `✎ UPDATED ${timeAgo(selected.last_updated)}`
                    : `↻ SYNCED ${timeAgo(selected.last_updated)}`}
                </div>
                {/* Monthly summary */}
                {accountSummary.data && (
                  <div style={{ display: "flex", gap: m("6px 12px", "12px"), marginTop: "8px", fontSize: "11px", flexWrap: m("wrap", undefined) }}>
                    <span style={{ color: "var(--text-muted)" }}>
                      MTD IN: <span style={{ color: "var(--green)" }}>{fmt(accountSummary.data.total_income)}</span>
                    </span>
                    <span style={{ color: "var(--text-muted)" }}>
                      OUT: <span style={{ color: "var(--red)" }}>{fmt(accountSummary.data.total_spending)}</span>
                    </span>
                    <span style={{ color: "var(--text-muted)" }}>
                      NET:{" "}
                      <span style={{ color: accountSummary.data.net >= 0 ? "var(--green)" : "var(--red)" }}>
                        {fmt(accountSummary.data.net)}
                      </span>
                    </span>
                  </div>
                )}
              </div>

              {/* Net worth sparkline — history endpoint is portfolio-wide,
                  so label it honestly instead of implying per-account data */}
              <div
                style={{
                  background: "var(--bg-panel)",
                  borderBottom: "1px solid var(--border-default)",
                  padding: "5px 12px",
                  fontSize: "11px",
                  letterSpacing: m("0.08em", "0.15em"),
                  color: "var(--text-muted)",
                }}
              >
                NET WORTH // 30D
              </div>
              <div style={{ padding: m("8px 12px", "8px 16px") }}>
                {history.isLoading ? (
                  <div style={{ height: "120px", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text-muted)", fontSize: "12px" }}>
                    FETCHING HISTORY...
                  </div>
                ) : sparkData.length > 0 ? (
                  <ResponsiveContainer width="100%" height={m(160, 120)}>
                    <LineChart data={sparkData}>
                      <XAxis
                        dataKey="date"
                        tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        interval={m("preserveStartEnd" as const, undefined)}
                        minTickGap={m(24, undefined)}
                      />
                      <YAxis
                        tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`}
                        width={45}
                      />
                      <Tooltip
                        cursor={{ stroke: "var(--border-default)", strokeDasharray: "4 4" }}
                        contentStyle={{
                          backgroundColor: "var(--bg-dropdown)",
                          border: "1px solid var(--border-default)",
                          fontSize: "11px",
                        }}
                        labelStyle={{ color: "var(--text-muted)" }}
                        formatter={(value: number) => [
                          new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(value),
                          "NET WORTH",
                        ]}
                      />
                      <Line
                        type="monotone"
                        dataKey="value"
                        stroke="var(--green)"
                        strokeWidth={1.5}
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <div style={{ height: "120px", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text-muted)", fontSize: "12px" }}>
                    NO HISTORY DATA
                  </div>
                )}
              </div>

              {/* Recent transactions for account */}
              <div
                style={{
                  background: "var(--bg-panel)",
                  borderBottom: "1px solid var(--border-default)",
                  padding: "5px 12px",
                  fontSize: "11px",
                  letterSpacing: m("0.08em", "0.15em"),
                  color: "var(--text-muted)",
                }}
              >
                RECENT TRANSACTIONS
              </div>
              <div style={{ padding: m("0 12px", "0 16px") }}>
                {transactions.isLoading ? (
                  <div style={{ padding: "20px 0", color: "var(--text-muted)", fontSize: "12px", textAlign: "center" }}>
                    FETCHING TRANSACTIONS...
                  </div>
                ) : transactions.isError ? (
                  <div style={{ padding: "20px 0", color: "var(--red)", fontSize: "12px", textAlign: "center" }}>
                    ERROR: FAILED TO LOAD TRANSACTIONS
                  </div>
                ) : (transactions.data?.items ?? []).length === 0 ? (
                  <div style={{ padding: "20px 0", color: "var(--text-muted)", fontSize: "12px", textAlign: "center" }}>
                    NO TRANSACTIONS
                  </div>
                ) : (
                  (transactions.data?.items ?? []).map((t) => (
                    <div
                      key={t.id}
                      style={{
                        borderBottom: "1px solid var(--border-subtle)",
                        padding: m("8px 0", "6px 0"),
                        display: "flex",
                        justifyContent: "space-between",
                        gap: m("12px", undefined),
                        minHeight: m("44px", undefined),
                        boxSizing: m("border-box" as const, undefined),
                      }}
                    >
                      <div style={{ minWidth: m(0, undefined) }}>
                        <div style={{ fontSize: m("12px", "11px"), color: "var(--text-primary)", overflowWrap: m("anywhere", undefined) }}>
                          {t.merchant_name || t.name}
                        </div>
                        <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                          {new Date(t.date).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                          {t.category && ` · ${t.category}`}
                        </div>
                      </div>
                      <span style={{ fontSize: m("12px", "11px"), color: t.amount > 0 ? "var(--red)" : "var(--green)", whiteSpace: m("nowrap", undefined), flexShrink: m(0, undefined) }}>
                        {t.amount > 0 ? "-" : "+"}{fmtDecimal(Math.abs(t.amount))}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </>
          ) : (
            <div style={{ padding: "40px 16px", textAlign: "center", color: "var(--text-muted)", fontSize: "12px" }}>
              {networth.isLoading ? "FETCHING DATA..." : "SELECT AN ACCOUNT"}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function SourceBadge({ source }: { source?: string }) {
  const isManual = source === "manual";
  return (
    <span
      style={{
        fontSize: "12px",
        letterSpacing: "0.1em",
        padding: "2px 5px",
        color: isManual ? "var(--amber)" : "var(--green)",
        border: `1px solid ${isManual ? "var(--border-amber)" : "var(--border-active)"}`,
        background: isManual ? "var(--bg-amber)" : "var(--bg-plaid-badge)",
      }}
    >
      {isManual ? "MANUAL" : "PLAID"}
    </span>
  );
}

function AccountListItem({
  name,
  type,
  balance,
  kind,
  source,
  lastUpdated,
  isBusiness,
  isSelected,
  onClick,
}: {
  name: string;
  type: string;
  balance: number;
  kind: "asset" | "liability";
  source?: string;
  lastUpdated?: string | null;
  isBusiness?: boolean;
  isSelected: boolean;
  onClick: () => void;
}) {
  const borderColor = kind === "asset" ? "var(--green)" : "var(--red)";
  const isManual = source === "manual";
  const isMobile = useIsMobile();

  // Mobile: one full-width row, name + meta on the left, balance right-aligned.
  if (isMobile) {
    return (
      <div
        onClick={onClick}
        role="button"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "12px",
          minHeight: "56px",
          boxSizing: "border-box",
          padding: "8px 12px",
          borderBottom: "1px solid var(--border-subtle)",
          borderLeft: isSelected ? `2px solid ${borderColor}` : "2px solid transparent",
          background: isSelected ? "var(--bg-active)" : "transparent",
          cursor: "pointer",
        }}
      >
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: "5px", flexWrap: "wrap" }}>
            <span style={{ fontSize: "13px", color: "var(--text-primary)", overflowWrap: "anywhere" }}>{name}</span>
            {isBusiness && (
              <span
                style={{
                  fontSize: "9px",
                  letterSpacing: "0.05em",
                  padding: "1px 4px",
                  color: "var(--green)",
                  border: "1px solid var(--border-active)",
                }}
              >
                BIZ
              </span>
            )}
          </div>
          <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "3px" }}>
            {type.toUpperCase()}
            {" · "}
            {isManual
              ? `✎ ${timeAgo(lastUpdated) || "JUST NOW"}`
              : `↻ ${timeAgo(lastUpdated) || "SYNCED"}`}
            {" · "}
            <span style={{ color: isManual ? "var(--amber)" : "var(--green)" }}>
              {isManual ? "MANUAL" : "PLAID"}
            </span>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexShrink: 0 }}>
          <span
            style={{
              fontSize: "14px",
              whiteSpace: "nowrap",
              color: kind === "asset" ? "var(--green)" : "var(--red)",
            }}
          >
            {fmt(Math.abs(balance))}
          </span>
          <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>›</span>
        </div>
      </div>
    );
  }

  return (
    <div
      onClick={onClick}
      style={{
        padding: "8px 12px",
        borderBottom: "1px solid var(--border-subtle)",
        borderLeft: isSelected ? `2px solid ${borderColor}` : "2px solid transparent",
        background: isSelected ? "var(--bg-active)" : "transparent",
        cursor: "pointer",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "5px" }}>
          <div style={{ fontSize: "11px", color: "var(--text-primary)" }}>{name}</div>
          {isBusiness && (
            <span
              style={{
                fontSize: "9px",
                letterSpacing: "0.1em",
                padding: "1px 4px",
                color: "var(--green)",
                border: "1px solid var(--border-active)",
              }}
            >
              BIZ
            </span>
          )}
        </div>
        <SourceBadge source={source} />
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: "2px" }}>
        <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
          {type.toUpperCase()}
          {" · "}
          {isManual
            ? `✎ ${timeAgo(lastUpdated) || "JUST NOW"}`
            : `↻ ${timeAgo(lastUpdated) || "SYNCED"}`}
        </span>
        <span
          style={{
            fontSize: "11px",
            color: kind === "asset" ? "var(--green)" : "var(--red)",
          }}
        >
          {fmt(Math.abs(balance))}
        </span>
      </div>
    </div>
  );
}

function AddManualAccountForm({
  onClose,
  onSuccess,
}: {
  onClose: () => void;
  onSuccess: () => void;
}) {
  const { m } = useResponsive();
  const [name, setName] = useState("");
  const [typeIndex, setTypeIndex] = useState(0);
  const [institution, setInstitution] = useState("");
  const [balanceStr, setBalanceStr] = useState("");
  const [interestRate, setInterestRate] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");

  const selectedType = ACCOUNT_TYPE_OPTIONS[typeIndex];
  const isLiability = LIABILITY_TYPES.includes(selectedType.type);

  const create = useMutation({
    mutationFn: createManualAccount,
    onSuccess: () => onSuccess(),
    onError: (err: any) => {
      setError(err.response?.data?.detail || "Failed to create account");
    },
  });

  const handleSubmit = () => {
    setError("");
    if (!name.trim()) { setError("Name is required"); return; }
    const bal = parseFloat(balanceStr);
    if (isNaN(bal)) { setError("Balance must be a valid number"); return; }

    const finalBalance = isLiability ? -Math.abs(bal) : Math.abs(bal);

    const data: ManualAccountCreate = {
      name: name.trim(),
      type: selectedType.type,
      subtype: selectedType.subtype,
      balance: finalBalance,
      institution_name: institution.trim() || "Manual Entry",
      interest_rate: interestRate ? parseFloat(interestRate) : undefined,
      notes: notes.trim() || undefined,
    };
    create.mutate(data);
  };

  return (
    <div style={{ padding: m("12px", "16px") }}>
      <div style={{ fontSize: "12px", letterSpacing: m("0.08em", "0.15em"), color: "var(--text-primary)", marginBottom: "4px", overflowWrap: m("anywhere", undefined) }}>
        ADD MANUAL ACCOUNT
      </div>
      <div style={{ width: "100%", height: "1px", background: "var(--border-default)", marginBottom: "16px" }} />

      <FormField label="NAME" value={name} onChange={setName} placeholder="e.g. Federal Student Loan" />

      <div style={{ marginBottom: "10px" }}>
        <div style={{ fontSize: "11px", color: "var(--text-muted)", letterSpacing: "0.1em", marginBottom: "3px" }}>TYPE</div>
        <select
          value={typeIndex}
          onChange={(e) => setTypeIndex(Number(e.target.value))}
          style={{
            width: m("100%", "320px"),
            boxSizing: m("border-box" as const, undefined),
            minHeight: m("44px", undefined),
            background: "var(--bg-page)",
            border: "1px solid var(--border-default)",
            color: "var(--text-primary)",
            fontSize: "12px",
            padding: "4px 6px",
          }}
        >
          {ACCOUNT_TYPE_OPTIONS.map((opt, i) => (
            <option key={i} value={i}>{opt.label}</option>
          ))}
        </select>
      </div>

      <FormField label="INSTITUTION" value={institution} onChange={setInstitution} placeholder="e.g. Navient" />

      <div style={{ marginBottom: "10px" }}>
        <div style={{ fontSize: "11px", color: "var(--text-muted)", letterSpacing: "0.1em", marginBottom: "3px" }}>BALANCE</div>
        <input
          type="text"
          value={balanceStr}
          onChange={(e) => setBalanceStr(e.target.value)}
          placeholder={isLiability ? "e.g. 24500.00" : "e.g. 12000.00"}
          style={{
            width: m("100%", "320px"),
            boxSizing: m("border-box" as const, undefined),
            minHeight: m("44px", undefined),
            background: "var(--bg-page)",
            border: "1px solid var(--border-default)",
            color: isLiability ? "var(--red)" : "var(--green)",
            fontSize: "12px",
            padding: "4px 6px",
          }}
        />
        <div style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "2px" }}>
          {isLiability
            ? "Enter as positive — will be stored as negative (liability)"
            : "Positive value = asset"}
        </div>
      </div>

      <div style={{ marginBottom: "10px" }}>
        <div style={{ fontSize: "11px", color: "var(--text-muted)", letterSpacing: "0.1em", marginBottom: "3px" }}>
          INTEREST RATE % (optional)
        </div>
        <input
          type="text"
          value={interestRate}
          onChange={(e) => setInterestRate(e.target.value)}
          placeholder="e.g. 5.05"
          style={{
            width: m("100%", "120px"),
            boxSizing: m("border-box" as const, undefined),
            minHeight: m("44px", undefined),
            background: "var(--bg-page)",
            border: "1px solid var(--border-default)",
            color: "var(--text-primary)",
            fontSize: "12px",
            padding: "4px 6px",
          }}
        />
      </div>

      <FormField label="NOTES (optional)" value={notes} onChange={setNotes} placeholder="e.g. Subsidized federal loan" />

      {error && (
        <div style={{ fontSize: "11px", color: "var(--red)", marginBottom: "8px" }}>{error}</div>
      )}

      <div style={{ display: "flex", gap: "8px", marginTop: "16px" }}>
        <button
          onClick={onClose}
          style={{
            fontSize: "11px",
            letterSpacing: "0.08em",
            padding: "5px 12px",
            flex: m(1, undefined),
            minHeight: m("44px", undefined),
            color: "var(--text-muted)",
            border: "1px solid var(--border-default)",
            background: "transparent",
            cursor: "pointer",
          }}
        >
          CANCEL
        </button>
        <button
          onClick={handleSubmit}
          disabled={create.isPending}
          style={{
            fontSize: "11px",
            letterSpacing: "0.08em",
            padding: "5px 12px",
            flex: m(1, undefined),
            minHeight: m("44px", undefined),
            color: "var(--amber)",
            border: "1px solid var(--border-amber)",
            background: "transparent",
            cursor: "pointer",
          }}
        >
          {create.isPending ? "ADDING..." : "+ ADD ACCOUNT"}
        </button>
      </div>
    </div>
  );
}

function UpdateBalanceForm({
  accountId,
  account,
  onClose,
  onSuccess,
}: {
  accountId: number;
  account: { name: string; balance: number; kind: string } | undefined;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const { m } = useResponsive();
  const [balanceStr, setBalanceStr] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  const update = useMutation({
    mutationFn: (data: ManualAccountUpdate) => updateManualAccount(accountId, data),
    onSuccess: () => onSuccess(),
    onError: (err: any) => {
      setError(err.response?.data?.detail || "Failed to update balance");
    },
  });

  const isLiability = account?.kind === "liability";

  const handleSubmit = () => {
    setError("");
    const bal = parseFloat(balanceStr);
    if (isNaN(bal)) { setError("Balance must be a valid number"); return; }

    // Same normalization as the create form: enter as positive,
    // stored negative for liabilities.
    const finalBalance = isLiability ? -Math.abs(bal) : Math.abs(bal);

    const data: ManualAccountUpdate = {
      balance: finalBalance,
      notes: note.trim() || undefined,
    };
    update.mutate(data);
  };

  return (
    <div style={{ padding: m("12px", "16px") }}>
      <div style={{ fontSize: "12px", letterSpacing: m("0.08em", "0.15em"), color: "var(--text-primary)", marginBottom: "4px", overflowWrap: m("anywhere", undefined) }}>
        {account?.name?.toUpperCase() || "UPDATE BALANCE"}
      </div>
      <div style={{ fontSize: "12px", color: "var(--text-muted)", marginBottom: "12px" }}>
        Current balance: <span style={{ color: account?.kind === "asset" ? "var(--green)" : "var(--red)" }}>
          {account ? fmtDecimal(Math.abs(account.balance)) : "—"}
        </span>
      </div>
      <div style={{ width: "100%", height: "1px", background: "var(--border-default)", marginBottom: "16px" }} />

      <div style={{ marginBottom: "10px" }}>
        <div style={{ fontSize: "11px", color: "var(--text-muted)", letterSpacing: "0.1em", marginBottom: "3px" }}>
          NEW BALANCE
        </div>
        <input
          type="text"
          value={balanceStr}
          onChange={(e) => setBalanceStr(e.target.value)}
          placeholder="e.g. 23800.00"
          style={{
            width: m("100%", "320px"),
            boxSizing: m("border-box" as const, undefined),
            minHeight: m("44px", undefined),
            background: "var(--bg-page)",
            border: "1px solid var(--border-default)",
            color: isLiability ? "var(--red)" : "var(--green)",
            fontSize: "12px",
            padding: "4px 6px",
          }}
        />
        <div style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "2px" }}>
          {isLiability
            ? "Enter as positive — will be stored as negative (liability)"
            : "Positive value = asset"}
        </div>
      </div>

      <FormField label="NOTE (optional)" value={note} onChange={setNote} placeholder="e.g. Made $700 payment" />

      {error && (
        <div style={{ fontSize: "11px", color: "var(--red)", marginBottom: "8px" }}>{error}</div>
      )}

      <div style={{ display: "flex", gap: "8px", marginTop: "16px" }}>
        <button
          onClick={onClose}
          style={{
            fontSize: "11px",
            letterSpacing: "0.08em",
            padding: "5px 12px",
            flex: m(1, undefined),
            minHeight: m("44px", undefined),
            color: "var(--text-muted)",
            border: "1px solid var(--border-default)",
            background: "transparent",
            cursor: "pointer",
          }}
        >
          CANCEL
        </button>
        <button
          onClick={handleSubmit}
          disabled={update.isPending}
          style={{
            fontSize: "11px",
            letterSpacing: "0.08em",
            padding: "5px 12px",
            flex: m(1, undefined),
            minHeight: m("44px", undefined),
            color: "var(--green)",
            border: "1px solid var(--border-active)",
            background: "transparent",
            cursor: "pointer",
          }}
        >
          {update.isPending ? "SAVING..." : "SAVE"}
        </button>
      </div>
    </div>
  );
}

function FormField({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  const { m } = useResponsive();
  return (
    <div style={{ marginBottom: "10px" }}>
      <div style={{ fontSize: "11px", color: "var(--text-muted)", letterSpacing: "0.1em", marginBottom: "3px" }}>
        {label}
      </div>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        style={{
          width: m("100%", "320px"),
          boxSizing: m("border-box" as const, undefined),
          minHeight: m("44px", undefined),
          background: "var(--bg-page)",
          border: "1px solid var(--border-default)",
          color: "var(--text-primary)",
          fontSize: "12px",
          padding: "4px 6px",
        }}
      />
    </div>
  );
}
