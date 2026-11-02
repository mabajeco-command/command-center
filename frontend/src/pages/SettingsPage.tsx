import { useState, useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  syncAccounts,
  deleteAccount,
  recategorizeTransactions,
  updateManualAccount,
  getTransactions,
  getNetworthHistory,
  getAccounts,
} from "../services/api";
import type { Transaction } from "../services/api";
import { useNetworthCurrent, useSchedulerStatus, useSnapshot } from "../hooks/useNetworth";
import { useSetAccountBusiness } from "../hooks/useBusiness";
import { useDigestHistory, useDigestDetail, useGenerateDigest } from "../hooks/useDigest";
import ConnectAccount from "../components/ConnectAccount";
import { useResponsive } from "../hooks/useIsMobile";

type SettingsTab =
  | "accounts"
  | "profile"
  | "sync"
  | "ai"
  | "notifications"
  | "digest"
  | "export"
  | "danger";

const NAV_ITEMS: { id: SettingsTab; label: string; danger?: boolean }[] = [
  { id: "accounts", label: "CONNECTED ACCOUNTS" },
  { id: "profile", label: "PROFILE" },
  { id: "sync", label: "SYNC SETTINGS" },
  { id: "ai", label: "AI ADVISOR" },
  { id: "notifications", label: "NOTIFICATIONS" },
  { id: "digest", label: "DIGEST HISTORY" },
  { id: "export", label: "EXPORT DATA" },
  { id: "danger", label: "DANGER ZONE", danger: true },
];

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState<SettingsTab>("accounts");
  const [confirmUnlink, setConfirmUnlink] = useState<number | null>(null);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const { isMobile, m } = useResponsive();

  const networth = useNetworthCurrent();

  // Account details carry the is_business flag (breakdown rows do not).
  const accountsDetail = useQuery({
    queryKey: ["accounts"],
    queryFn: getAccounts,
  });
  const setBusiness = useSetAccountBusiness();
  const businessIds = new Set(
    (accountsDetail.data ?? []).filter((a) => a.is_business).map((a) => a.id),
  );

  const sync = useMutation({
    mutationFn: syncAccounts,
    onSuccess: () => {
      queryClient.invalidateQueries();
    },
  });

  const unlink = useMutation({
    mutationFn: deleteAccount,
    onSuccess: () => {
      setConfirmUnlink(null);
      queryClient.invalidateQueries();
    },
  });

  const allAccounts = [
    ...(networth.data?.breakdown.assets ?? []).map((a) => ({ ...a, kind: "asset" as const })),
    ...(networth.data?.breakdown.liabilities ?? []).map((l) => ({ ...l, kind: "liability" as const })),
  ];

  return (
    <div style={{ display: "flex", ...(isMobile ? { flexDirection: "column" as const } : {}) }}>
      {/* Left sidenav (mobile: 2-column grid of section buttons above the content) */}
      <div
        style={
          isMobile
            ? {
                display: "grid",
                gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)",
                borderBottom: "1px solid var(--border-default)",
              }
            : {
                width: "180px",
                borderRight: "1px solid var(--border-default)",
                minHeight: "calc(100vh - 90px)",
              }
        }
      >
        {NAV_ITEMS.map((item) => (
          <div
            key={item.id}
            onClick={() => setActiveTab(item.id)}
            style={{
              padding: m("12px 10px", "8px 12px"),
              fontSize: m("11px", "12px"),
              letterSpacing: m("0.04em", "0.08em"),
              cursor: "pointer",
              ...(isMobile
                ? { minHeight: "44px", display: "flex", alignItems: "center", minWidth: 0 }
                : {}),
              color:
                item.danger
                  ? "var(--red)"
                  : activeTab === item.id
                  ? "var(--text-primary)"
                  : "var(--text-muted)",
              borderLeft:
                activeTab === item.id
                  ? `2px solid ${item.danger ? "var(--red)" : "var(--green)"}`
                  : "2px solid transparent",
              background: activeTab === item.id ? "var(--bg-active)" : "transparent",
              borderBottom: "1px solid var(--border-subtle)",
            }}
          >
            {item.label}
          </div>
        ))}
      </div>

      {/* Content area */}
      <div style={{ flex: 1, ...(isMobile ? { minWidth: 0 } : {}) }}>
        {activeTab === "accounts" && (
          <>
            <div
              style={{
                background: "var(--bg-panel)",
                borderBottom: "1px solid var(--border-default)",
                padding: m("10px 12px", "5px 12px"),
                fontSize: "11px",
                letterSpacing: m("0.06em", "0.15em"),
                color: "var(--text-muted)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                ...(isMobile ? { flexWrap: "wrap" as const, gap: "6px 12px" } : {}),
              }}
            >
              <span>CONNECTED ACCOUNTS</span>
              <ConnectAccount />
            </div>
            {updateError && (
              <div
                style={{
                  margin: "8px 12px 0",
                  padding: "6px 8px",
                  fontSize: "11px",
                  color: "var(--red)",
                  border: "1px solid var(--border-red)",
                  background: "var(--bg-danger)",
                }}
              >
                {updateError}
              </div>
            )}
            {allAccounts.map((account) => {
              const isManual = account.source === "manual";
              return (
                <div
                  key={account.account_id}
                  style={{
                    padding: m("10px 12px", "8px 12px"),
                    borderBottom: "1px solid var(--border-subtle)",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      ...(isMobile ? { flexDirection: "column" as const, alignItems: "stretch", gap: "8px" } : {}),
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: "6px", ...(isMobile ? { minWidth: 0 } : {}) }}>
                      <span
                        style={{
                          width: "6px",
                          height: "6px",
                          background: isManual ? "var(--amber)" : sync.isPending ? "var(--amber)" : "var(--green)",
                          display: "inline-block",
                        }}
                      />
                      <div style={isMobile ? { minWidth: 0 } : undefined}>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px", ...(isMobile ? { flexWrap: "wrap" as const } : {}) }}>
                          <span style={{ fontSize: m("13px", "11px"), color: "var(--text-primary)", ...(isMobile ? { overflowWrap: "anywhere" as const } : {}) }}>{account.name}</span>
                          <span
                            style={{
                              fontSize: m("10px", "12px"),
                              letterSpacing: m("0.05em", "0.1em"),
                              padding: "1px 4px",
                              color: isManual ? "var(--amber)" : "var(--green)",
                              border: `1px solid ${isManual ? "var(--border-amber)" : "var(--border-active)"}`,
                            }}
                          >
                            {isManual ? "MANUAL" : "PLAID"}
                          </span>
                        </div>
                        <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "2px" }}>
                          {account.type.toUpperCase()} · {account.kind.toUpperCase()}
                        </div>
                      </div>
                    </div>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "6px",
                        ...(isMobile ? { width: "100%" } : {}),
                      }}
                    >
                      {(() => {
                        const isBiz = businessIds.has(account.account_id);
                        const pendingThis =
                          setBusiness.isPending && setBusiness.variables?.id === account.account_id;
                        return (
                          <button
                            onClick={() =>
                              setBusiness.mutate({ id: account.account_id, is_business: !isBiz })
                            }
                            disabled={pendingThis}
                            title={
                              isBiz
                                ? "Counted in Homewick business P&L — click to unmark"
                                : "Mark this account as a business account for Homewick P&L"
                            }
                            style={{
                              fontSize: "11px",
                              padding: m("10px 12px", "3px 8px"),
                              color: isBiz ? "var(--green)" : "var(--text-muted)",
                              border: `1px solid ${isBiz ? "var(--green)" : "var(--border-default)"}`,
                              background: "transparent",
                              cursor: "pointer",
                              letterSpacing: m("0.05em", "0.08em"),
                              ...(isMobile ? { flex: "1 1 auto", whiteSpace: "nowrap" as const } : {}),
                            }}
                          >
                            {pendingThis ? "SAVING..." : isBiz ? "BUSINESS" : "MARK BUSINESS"}
                          </button>
                        );
                      })()}
                      {isManual ? (
                        <button
                          onClick={() => {
                            const isLiabilityAccount = account.kind === "liability";
                            const newBal = prompt(
                              isLiabilityAccount
                                ? "Enter new balance (positive number — stored as amount owed):"
                                : "Enter new balance:",
                              String(Math.abs(account.balance)),
                            );
                            if (newBal !== null && !isNaN(parseFloat(newBal))) {
                              const parsed = parseFloat(newBal);
                              // Same sign convention as account creation:
                              // liabilities are stored negative.
                              const balance = isLiabilityAccount ? -Math.abs(parsed) : Math.abs(parsed);
                              setUpdateError(null);
                              updateManualAccount(account.account_id, { balance })
                                .then(() => {
                                  queryClient.invalidateQueries();
                                })
                                .catch(() => {
                                  setUpdateError(`FAILED TO UPDATE BALANCE FOR ${account.name.toUpperCase()}. PLEASE TRY AGAIN.`);
                                });
                            }
                          }}
                          style={{
                            fontSize: "11px",
                            padding: m("10px 12px", "3px 8px"),
                            color: "var(--amber)",
                            border: "1px solid var(--border-amber)",
                            background: "transparent",
                            cursor: "pointer",
                            letterSpacing: m("0.05em", "0.08em"),
                            ...(isMobile ? { flex: "1 1 auto", whiteSpace: "nowrap" as const } : {}),
                          }}
                        >
                          UPDATE
                        </button>
                      ) : (
                        <button
                          onClick={() => sync.mutate()}
                          disabled={sync.isPending}
                          style={{
                            fontSize: "11px",
                            padding: m("10px 12px", "3px 8px"),
                            color: "var(--text-muted)",
                            border: "1px solid var(--border-active)",
                            background: "transparent",
                            cursor: "pointer",
                            letterSpacing: m("0.05em", "0.08em"),
                            ...(isMobile ? { flex: "1 1 auto", whiteSpace: "nowrap" as const } : {}),
                          }}
                        >
                          {sync.isPending ? "SYNCING..." : "SYNC"}
                        </button>
                      )}
                      <button
                        onClick={() => setConfirmUnlink(account.account_id)}
                        style={{
                          fontSize: "11px",
                          padding: m("10px 12px", "3px 8px"),
                          color: "var(--red)",
                          border: "1px solid var(--border-red)",
                          background: "transparent",
                          cursor: "pointer",
                          letterSpacing: m("0.05em", "0.08em"),
                          ...(isMobile ? { flex: "1 1 auto", whiteSpace: "nowrap" as const } : {}),
                        }}
                      >
                        {isManual ? "DELETE" : "UNLINK"}
                      </button>
                    </div>
                  </div>
                  {confirmUnlink === account.account_id && (
                    <div
                      style={{
                        marginTop: "6px",
                        padding: "6px 8px",
                        border: "1px solid var(--border-red)",
                        background: "var(--bg-danger)",
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        fontSize: "11px",
                        ...(isMobile ? { flexWrap: "wrap" as const, padding: "8px" } : {}),
                      }}
                    >
                      <span style={{ color: "var(--red)", ...(isMobile ? { flexBasis: "100%" } : {}) }}>CONFIRM {isManual ? "DELETE" : "UNLINK"}?</span>
                      <button
                        onClick={() => unlink.mutate(account.account_id)}
                        disabled={unlink.isPending}
                        style={{
                          fontSize: "11px",
                          padding: m("10px 16px", "2px 8px"),
                          color: "var(--red)",
                          border: "1px solid var(--border-red)",
                          background: "transparent",
                          cursor: "pointer",
                        }}
                      >
                        {unlink.isPending ? "REMOVING..." : "YES"}
                      </button>
                      <button
                        onClick={() => setConfirmUnlink(null)}
                        style={{
                          fontSize: "11px",
                          padding: m("10px 16px", "2px 8px"),
                          color: "var(--text-muted)",
                          border: "1px solid var(--border-default)",
                          background: "transparent",
                          cursor: "pointer",
                        }}
                      >
                        NO
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
            {allAccounts.length === 0 && (
              <div style={{ padding: "40px 12px", textAlign: "center", color: "var(--text-muted)", fontSize: "12px" }}>
                NO ACCOUNTS CONNECTED
              </div>
            )}
          </>
        )}

        {activeTab === "sync" && <SyncSettingsTab sync={sync} queryClient={queryClient} />}

        {activeTab === "profile" && (
          <>
            <div
              style={{
                background: "var(--bg-panel)",
                borderBottom: "1px solid var(--border-default)",
                padding: m("10px 12px", "5px 12px"),
                fontSize: "11px",
                letterSpacing: m("0.06em", "0.15em"),
                color: "var(--text-muted)",
              }}
            >
              PROFILE
            </div>
            <div style={{ padding: "12px" }}>
              <InputRow label="DISPLAY NAME" defaultValue="Mabaje Family" storageKey="cc-setting-display-name" />
              <InputRow label="CURRENCY" defaultValue="USD" storageKey="cc-setting-currency" />
              <InputRow label="TIMEZONE" defaultValue="America/New_York" storageKey="cc-setting-timezone" />
            </div>
          </>
        )}

        {activeTab === "ai" && (
          <>
            <div
              style={{
                background: "var(--bg-panel)",
                borderBottom: "1px solid var(--border-default)",
                padding: m("10px 12px", "5px 12px"),
                fontSize: "11px",
                letterSpacing: m("0.06em", "0.15em"),
                color: "var(--text-muted)",
              }}
            >
              AI ADVISOR SETTINGS
            </div>
            <div style={{ padding: "12px" }}>
              <ToggleRow label="ENABLE AI INSIGHTS" defaultOn storageKey="cc-setting-ai-insights" />
              <ToggleRow label="SPENDING ALERTS" defaultOn storageKey="cc-setting-spending-alerts" />
              <ToggleRow label="GOAL PROGRESS NOTIFICATIONS" defaultOn storageKey="cc-setting-goal-progress" />
              <ToggleRow label="INVESTMENT SUGGESTIONS" defaultOn={false} storageKey="cc-setting-investment-suggestions" />
            </div>
          </>
        )}

        {activeTab === "notifications" && (
          <>
            <div
              style={{
                background: "var(--bg-panel)",
                borderBottom: "1px solid var(--border-default)",
                padding: m("10px 12px", "5px 12px"),
                fontSize: "11px",
                letterSpacing: m("0.06em", "0.15em"),
                color: "var(--text-muted)",
              }}
            >
              NOTIFICATIONS
            </div>
            <div style={{ padding: "12px" }}>
              <ToggleRow label="LARGE TRANSACTION ALERTS" defaultOn storageKey="cc-setting-large-tx-alerts" />
              <ToggleRow label="LOW BALANCE WARNINGS" defaultOn storageKey="cc-setting-low-balance-warnings" />
              <ToggleRow label="GOAL MILESTONE ALERTS" defaultOn storageKey="cc-setting-goal-milestone-alerts" />
              <ToggleRow label="WEEKLY SUMMARY" defaultOn={false} storageKey="cc-setting-weekly-summary" />
            </div>

            {/* Weekly Digest Email Preference */}
            <div
              style={{
                margin: "0 12px",
                padding: "10px",
                border: "1px solid var(--border-default)",
                background: "var(--bg-plaid-badge)",
                marginBottom: "12px",
              }}
            >
              <div style={{ fontSize: "12px", color: "var(--text-primary)", letterSpacing: "0.08em", marginBottom: "4px" }}>
                WEEKLY DIGEST EMAIL
              </div>
              <div style={{ fontSize: "11px", color: "var(--text-muted)", marginBottom: "10px" }}>
                Receive your Monday morning financial summary by email.
              </div>
              <div style={{ marginBottom: "8px" }}>
                <InputRow label="EMAIL" defaultValue="" storageKey="cc-setting-digest-email" />
              </div>
              <ToggleRow label="ENABLE WEEKLY DIGEST EMAIL" defaultOn={false} storageKey="cc-setting-digest-email-enabled" />
              <div style={{ fontSize: "10px", color: "var(--text-muted)", marginTop: "6px", letterSpacing: "0.05em" }}>
                EMAIL DELIVERY COMING SOON — PREFERENCE STORED LOCALLY IN THIS BROWSER
              </div>
            </div>
          </>
        )}

        {activeTab === "digest" && <DigestHistoryTab />}

        {activeTab === "export" && <ExportTab />}

        {activeTab === "danger" && (
          <>
            <div
              style={{
                background: "var(--bg-panel)",
                borderBottom: "1px solid var(--border-default)",
                padding: m("10px 12px", "5px 12px"),
                fontSize: "11px",
                letterSpacing: m("0.06em", "0.15em"),
                color: "var(--red)",
              }}
            >
              DANGER ZONE
            </div>
            <div style={{ padding: "12px" }}>
              <div style={{ marginBottom: "16px" }}>
                <div style={{ fontSize: "12px", color: "var(--red)", marginBottom: "4px" }}>
                  DISCONNECT ALL ACCOUNTS
                </div>
                <div style={{ fontSize: "11px", color: "var(--text-muted)", marginBottom: "6px" }}>
                  This will remove all linked bank accounts and their data.
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", ...(isMobile ? { flexWrap: "wrap" as const } : {}) }}>
                  <button
                    disabled
                    style={{
                      fontSize: "11px",
                      padding: m("10px 12px", "5px 12px"),
                      color: "var(--text-disabled)",
                      border: "1px solid var(--border-default)",
                      background: "transparent",
                      cursor: "not-allowed",
                      letterSpacing: m("0.05em", "0.08em"),
                      opacity: 0.6,
                      ...(isMobile ? { flex: "1 1 auto" } : {}),
                    }}
                  >
                    DISCONNECT ALL
                  </button>
                  <span
                    style={{
                      fontSize: "10px",
                      letterSpacing: "0.1em",
                      padding: "2px 6px",
                      color: "var(--amber)",
                      border: "1px solid var(--border-amber)",
                    }}
                  >
                    NOT WIRED
                  </span>
                </div>
                <div style={{ fontSize: "10px", color: "var(--text-muted)", marginTop: "4px", letterSpacing: "0.05em" }}>
                  NO BACKEND SUPPORT YET — UNLINK ACCOUNTS INDIVIDUALLY FROM CONNECTED ACCOUNTS
                </div>
              </div>
              <div>
                <div style={{ fontSize: "12px", color: "var(--red)", marginBottom: "4px" }}>
                  RESET DATABASE
                </div>
                <div style={{ fontSize: "11px", color: "var(--text-muted)", marginBottom: "6px" }}>
                  Permanently delete all data including accounts, transactions, goals, and snapshots.
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", ...(isMobile ? { flexWrap: "wrap" as const } : {}) }}>
                  <button
                    disabled
                    style={{
                      fontSize: "11px",
                      padding: m("10px 12px", "5px 12px"),
                      color: "var(--text-disabled)",
                      border: "1px solid var(--border-default)",
                      background: "transparent",
                      cursor: "not-allowed",
                      letterSpacing: m("0.05em", "0.08em"),
                      opacity: 0.6,
                      ...(isMobile ? { flex: "1 1 auto" } : {}),
                    }}
                  >
                    RESET ALL DATA
                  </button>
                  <span
                    style={{
                      fontSize: "10px",
                      letterSpacing: "0.1em",
                      padding: "2px 6px",
                      color: "var(--amber)",
                      border: "1px solid var(--border-amber)",
                    }}
                  >
                    NOT WIRED
                  </span>
                </div>
                <div style={{ fontSize: "10px", color: "var(--text-muted)", marginTop: "4px", letterSpacing: "0.05em" }}>
                  NO BACKEND SUPPORT YET
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function SyncSettingsTab({ sync, queryClient }: { sync: ReturnType<typeof useMutation<{ accounts_updated: number; transactions_added: number }>>; queryClient: ReturnType<typeof useQueryClient> }) {
  const schedulerStatus = useSchedulerStatus();
  const snapshot = useSnapshot();
  const [snapshotSaved, setSnapshotSaved] = useState(false);
  const [recatResult, setRecatResult] = useState<{ updated: number; total: number } | null>(null);
  const { isMobile, m } = useResponsive();

  const recategorize = useMutation({
    mutationFn: recategorizeTransactions,
    onSuccess: (data) => {
      setRecatResult(data);
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
    },
  });

  useEffect(() => {
    if (snapshotSaved) {
      const timer = setTimeout(() => setSnapshotSaved(false), 2000);
      return () => clearTimeout(timer);
    }
  }, [snapshotSaved]);

  const formatDate = (iso: string | null) => {
    if (!iso) return "—";
    const d = new Date(iso);
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }).toUpperCase()
      + " // "
      + d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true }).toUpperCase();
  };

  return (
    <>
      <div
        style={{
          background: "var(--bg-panel)",
          borderBottom: "1px solid var(--border-default)",
          padding: m("10px 12px", "5px 12px"),
          fontSize: "11px",
          letterSpacing: m("0.06em", "0.15em"),
          color: "var(--text-muted)",
        }}
      >
        SYNC SETTINGS
      </div>
      <div style={{ padding: "12px" }}>
        <ToggleRow label="AUTO-SYNC ON LAUNCH" defaultOn storageKey="cc-setting-autosync-on-launch" />
        <ToggleRow label="SYNC TRANSACTIONS DAILY" defaultOn storageKey="cc-setting-sync-daily" />
        <ToggleRow label="SYNC NOTIFICATIONS" defaultOn={false} storageKey="cc-setting-sync-notifications" />
      </div>

      {/* Auto Net Worth Snapshot section */}
      <div
        style={{
          margin: "0 12px",
          padding: "10px",
          border: "1px solid var(--border-default)",
          background: "var(--bg-plaid-badge)",
          marginBottom: "12px",
        }}
      >
        <div style={{ fontSize: "12px", color: "var(--text-primary)", letterSpacing: "0.08em", marginBottom: "4px" }}>
          AUTO NET WORTH SNAPSHOT
        </div>
        <div style={{ fontSize: "11px", color: "var(--text-muted)", marginBottom: "10px" }}>
          Takes a daily snapshot at midnight to build your history chart.
        </div>

        {schedulerStatus.data && (
          <div style={{ display: "flex", flexDirection: "column", gap: "4px", marginBottom: "10px" }}>
            <div style={{ display: "flex", gap: "8px", fontSize: "11px", ...(isMobile ? { flexWrap: "wrap" as const } : {}) }}>
              <span style={{ color: "var(--text-muted)", width: "70px" }}>STATUS</span>
              <span style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                <span
                  style={{
                    width: "6px",
                    height: "6px",
                    background: schedulerStatus.data.enabled ? "var(--green)" : "var(--red)",
                    display: "inline-block",
                  }}
                />
                <span style={{ color: schedulerStatus.data.enabled ? "var(--green)" : "var(--red)", letterSpacing: "0.08em" }}>
                  {schedulerStatus.data.enabled ? "ACTIVE" : "INACTIVE"}
                </span>
              </span>
            </div>
            <div style={{ display: "flex", gap: "8px", fontSize: "11px", ...(isMobile ? { flexWrap: "wrap" as const } : {}) }}>
              <span style={{ color: "var(--text-muted)", width: "70px" }}>NEXT RUN</span>
              <span style={{ color: "var(--text-primary)" }}>{formatDate(schedulerStatus.data.next_run)}</span>
            </div>
            {schedulerStatus.data.last_run && (
              <div style={{ display: "flex", gap: "8px", fontSize: "11px", ...(isMobile ? { flexWrap: "wrap" as const } : {}) }}>
                <span style={{ color: "var(--text-muted)", width: "70px" }}>LAST RUN</span>
                <span style={{ color: "var(--text-primary)" }}>{formatDate(schedulerStatus.data.last_run)}</span>
              </div>
            )}
            <div style={{ display: "flex", gap: "8px", fontSize: "11px", ...(isMobile ? { flexWrap: "wrap" as const } : {}) }}>
              <span style={{ color: "var(--text-muted)", width: "70px" }}>SNAPSHOTS</span>
              <span style={{ color: "var(--text-primary)" }}>{schedulerStatus.data.total_snapshots} total</span>
            </div>
          </div>
        )}

        <button
          onClick={() => {
            snapshot.mutate(undefined, {
              onSuccess: () => setSnapshotSaved(true),
            });
          }}
          disabled={snapshot.isPending}
          style={{
            fontSize: "11px",
            letterSpacing: m("0.05em", "0.1em"),
            ...(isMobile ? { width: "100%" } : {}),
            padding: m("10px 12px", "5px 12px"),
            color: "var(--green)",
            border: "1px solid var(--border-active)",
            background: "transparent",
            cursor: "pointer",
          }}
        >
          {snapshot.isPending ? "SAVING..." : snapshotSaved ? "SNAPSHOT SAVED \u2713" : "TAKE SNAPSHOT NOW"}
        </button>
      </div>

      <div
        style={{
          padding: "0 12px",
          display: "flex",
          gap: "8px",
          alignItems: "center",
          flexWrap: "wrap",
          ...(isMobile ? { flexDirection: "column" as const, alignItems: "stretch", paddingBottom: "12px" } : {}),
        }}
      >
        <button
          onClick={() => sync.mutate()}
          disabled={sync.isPending}
          style={{
            fontSize: "11px",
            letterSpacing: m("0.05em", "0.1em"),
            padding: m("10px 12px", "5px 12px"),
            color: "var(--green)",
            border: "1px solid var(--border-active)",
            background: "transparent",
            cursor: "pointer",
          }}
        >
          {sync.isPending ? "SYNCING..." : "\u25b6 SYNC ALL NOW"}
        </button>
        <button
          onClick={() => {
            setRecatResult(null);
            recategorize.mutate();
          }}
          disabled={recategorize.isPending}
          style={{
            fontSize: "11px",
            letterSpacing: m("0.05em", "0.1em"),
            padding: m("10px 12px", "5px 12px"),
            color: "var(--amber)",
            border: "1px solid var(--border-amber)",
            background: "transparent",
            cursor: "pointer",
          }}
        >
          {recategorize.isPending ? "RECATEGORIZING..." : "\u21ba RECATEGORIZE ALL TRANSACTIONS"}
        </button>
        {recatResult && (
          <span style={{ fontSize: "11px", color: "var(--green)", letterSpacing: "0.08em" }}>
            UPDATED {recatResult.updated} OF {recatResult.total} TRANSACTIONS
          </span>
        )}
      </div>
    </>
  );
}

function ExportTab() {
  const [exporting, setExporting] = useState<"transactions" | "networth" | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const { isMobile, m } = useResponsive();

  const downloadCsv = (filename: string, rows: (string | number | boolean | null)[][]) => {
    const escapeCell = (v: string | number | boolean | null) => {
      const s = v == null ? "" : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csv = rows.map((r) => r.map(escapeCell).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const today = () => new Date().toISOString().slice(0, 10);

  const exportTransactions = async () => {
    setExporting("transactions");
    setExportError(null);
    try {
      const all: Transaction[] = [];
      let page = 1;
      for (;;) {
        const res = await getTransactions({ page, limit: 500 });
        all.push(...res.items);
        if (page >= res.pages || res.items.length === 0) break;
        page += 1;
      }
      downloadCsv(`transactions-${today()}.csv`, [
        ["id", "date", "name", "merchant_name", "amount", "category", "subcategory", "pending", "account_id", "notes", "tags"],
        ...all.map((t) => [
          t.id,
          t.date,
          t.name,
          t.merchant_name,
          t.amount,
          t.category,
          t.subcategory,
          t.pending,
          t.account_id,
          t.notes,
          t.tags,
        ]),
      ]);
    } catch {
      setExportError("TRANSACTION EXPORT FAILED. CHECK THAT THE BACKEND IS RUNNING AND TRY AGAIN.");
    } finally {
      setExporting(null);
    }
  };

  const exportNetWorth = async () => {
    setExporting("networth");
    setExportError(null);
    try {
      const history = await getNetworthHistory("all");
      downloadCsv(`networth-${today()}.csv`, [
        ["date", "total_assets", "total_liabilities", "net_worth"],
        ...history.map((s) => [s.date, s.total_assets, s.total_liabilities, s.net_worth]),
      ]);
    } catch {
      setExportError("NET WORTH EXPORT FAILED. CHECK THAT THE BACKEND IS RUNNING AND TRY AGAIN.");
    } finally {
      setExporting(null);
    }
  };

  const exportBtnStyle = (disabled: boolean): React.CSSProperties => ({
    fontSize: "11px",
    padding: m("10px 12px", "5px 12px"),
    color: disabled ? "var(--text-disabled)" : "var(--green)",
    border: "1px solid var(--border-active)",
    background: "transparent",
    cursor: disabled ? "not-allowed" : "pointer",
    letterSpacing: m("0.05em", "0.08em"),
    ...(isMobile ? { width: "100%" } : {}),
  });

  return (
    <>
      <div
        style={{
          background: "var(--bg-panel)",
          borderBottom: "1px solid var(--border-default)",
          padding: m("10px 12px", "5px 12px"),
          fontSize: "11px",
          letterSpacing: m("0.06em", "0.15em"),
          color: "var(--text-muted)",
        }}
      >
        EXPORT DATA
      </div>
      <div style={{ padding: "12px" }}>
        <div style={{ fontSize: "12px", color: "var(--text-muted)", marginBottom: "12px" }}>
          EXPORT YOUR FINANCIAL DATA IN CSV FORMAT
        </div>
        <div style={{ display: "flex", gap: "8px", ...(isMobile ? { flexDirection: "column" as const } : {}) }}>
          <button
            onClick={exportTransactions}
            disabled={exporting !== null}
            style={exportBtnStyle(exporting !== null)}
          >
            {exporting === "transactions" ? "EXPORTING..." : "EXPORT TRANSACTIONS"}
          </button>
          <button
            onClick={exportNetWorth}
            disabled={exporting !== null}
            style={exportBtnStyle(exporting !== null)}
          >
            {exporting === "networth" ? "EXPORTING..." : "EXPORT NET WORTH"}
          </button>
        </div>
        {exportError && (
          <div
            style={{
              marginTop: "10px",
              padding: "6px 8px",
              fontSize: "11px",
              color: "var(--red)",
              border: "1px solid var(--border-red)",
              background: "var(--bg-danger)",
            }}
          >
            {exportError}
          </div>
        )}
      </div>
    </>
  );
}

function ToggleRow({ label, defaultOn, storageKey }: { label: string; defaultOn: boolean; storageKey: string }) {
  const [on, setOn] = useState<boolean>(() => {
    const saved = localStorage.getItem(storageKey);
    return saved === null ? defaultOn : saved === "true";
  });
  const { isMobile } = useResponsive();
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        padding: isMobile ? "10px 0" : "6px 0",
        borderBottom: "1px solid var(--border-subtle)",
        ...(isMobile ? { gap: "12px", minHeight: "44px", boxSizing: "border-box" as const } : {}),
      }}
    >
      <span style={{ fontSize: "12px", color: "var(--text-primary)", letterSpacing: "0.05em", ...(isMobile ? { minWidth: 0 } : {}) }}>
        {label}
      </span>
      <div
        onClick={() =>
          setOn((prev) => {
            const next = !prev;
            localStorage.setItem(storageKey, String(next));
            return next;
          })
        }
        style={{
          width: isMobile ? "44px" : "32px",
          height: isMobile ? "24px" : "16px",
          background: on ? "var(--green)" : "var(--border-active)",
          cursor: "pointer",
          position: "relative",
          display: "flex",
          alignItems: "center",
          ...(isMobile ? { flexShrink: 0 } : {}),
        }}
      >
        <div
          style={{
            width: isMobile ? "18px" : "12px",
            height: isMobile ? "18px" : "12px",
            background: "var(--text-white)",
            position: "absolute",
            left: on ? (isMobile ? "23px" : "18px") : isMobile ? "3px" : "2px",
            transition: "left 0.15s",
          }}
        />
      </div>
    </div>
  );
}

function DigestHistoryTab() {
  const digestHistory = useDigestHistory(12);
  const generateDigest = useGenerateDigest();
  const [selectedDigestId, setSelectedDigestId] = useState<number | null>(null);
  const digestDetail = useDigestDetail(selectedDigestId);
  const { isMobile, m } = useResponsive();

  return (
    <>
      <div
        style={{
          background: "var(--bg-panel)",
          borderBottom: "1px solid var(--border-default)",
          padding: m("10px 12px", "5px 12px"),
          fontSize: "11px",
          letterSpacing: m("0.06em", "0.15em"),
          color: "var(--text-muted)",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          ...(isMobile ? { padding: "6px 12px" } : {}),
        }}
      >
        <span>DIGEST HISTORY</span>
        <button
          onClick={() => generateDigest.mutate()}
          disabled={generateDigest.isPending}
          style={{
            fontSize: "10px",
            letterSpacing: "0.08em",
            padding: m("10px 12px", "3px 8px"),
            color: "var(--green)",
            border: "1px solid var(--border-active)",
            background: "transparent",
            cursor: "pointer",
          }}
        >
          {generateDigest.isPending ? "GENERATING..." : "GENERATE NOW"}
        </button>
      </div>

      {digestHistory.isLoading ? (
        <div style={{ padding: "20px 12px", color: "var(--text-muted)", fontSize: "12px", textAlign: "center" }}>
          LOADING DIGEST HISTORY...
        </div>
      ) : digestHistory.isError ? (
        <div style={{ padding: "20px 12px", color: "var(--red)", fontSize: "12px", textAlign: "center" }}>
          FAILED TO LOAD DIGEST HISTORY
        </div>
      ) : (digestHistory.data ?? []).length === 0 ? (
        <div style={{ padding: "20px 12px", color: "var(--text-muted)", fontSize: "12px", textAlign: "center" }}>
          NO DIGESTS YET — GENERATE YOUR FIRST ONE
        </div>
      ) : (
        <div>
          {(digestHistory.data ?? []).map((d) => (
            <div
              key={d.id}
              onClick={() => setSelectedDigestId(selectedDigestId === d.id ? null : d.id)}
              style={{
                padding: m("10px 12px", "8px 12px"),
                borderBottom: "1px solid var(--border-subtle)",
                cursor: "pointer",
                background: selectedDigestId === d.id ? "var(--bg-active)" : "transparent",
                ...(isMobile ? { minHeight: "44px" } : {}),
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", ...(isMobile ? { gap: "10px" } : {}) }}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  {!d.is_read && (
                    <span
                      style={{
                        width: "6px",
                        height: "6px",
                        background: "var(--green)",
                        display: "inline-block",
                      }}
                    />
                  )}
                  <span style={{ fontSize: "12px", color: "var(--text-primary)" }}>{d.week_label}</span>
                </div>
                <span style={{ fontSize: "10px", color: "var(--text-muted)", letterSpacing: "0.05em" }}>
                  {d.generated_at
                    ? new Date(d.generated_at).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                      }).toUpperCase()
                    : "—"}
                </span>
              </div>
              <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "2px" }}>
                {d.headline || "—"}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Expanded digest detail */}
      {selectedDigestId && digestDetail.data && (
        <div
          style={{
            margin: "12px",
            border: "1px solid var(--border-default)",
            background: "var(--bg-panel)",
          }}
        >
          <div
            style={{
              padding: "8px 12px",
              borderBottom: "1px solid var(--border-default)",
              background: "var(--bg-ai-head)",
              fontSize: "11px",
              letterSpacing: m("0.06em", "0.12em"),
              color: "var(--green)",
            }}
          >
            {digestDetail.data.week_label}
          </div>
          <div style={{ padding: "10px 12px" }}>
            <div style={{ fontSize: "13px", color: "var(--text-primary)", lineHeight: "1.5", marginBottom: "10px" }}>
              {digestDetail.data.sections.headline}
            </div>

            <DigestDetailRow label="NET WORTH" color={digestDetail.data.sections.net_worth.change >= 0 ? "var(--green)" : "var(--red)"}>
              {digestDetail.data.sections.net_worth.change >= 0 ? "+" : ""}${digestDetail.data.sections.net_worth.change.toLocaleString()}
              {" "}({digestDetail.data.sections.net_worth.change_pct >= 0 ? "+" : ""}{digestDetail.data.sections.net_worth.change_pct}%)
              {" "}— Now ${digestDetail.data.sections.net_worth.current.toLocaleString()}
            </DigestDetailRow>

            <DigestDetailRow label="SPENDING" color="var(--amber)">
              ${digestDetail.data.sections.spending.total.toLocaleString()} total
              {" "}({digestDetail.data.sections.spending.vs_weekly_avg <= 0 ? "" : "+"}
              ${digestDetail.data.sections.spending.vs_weekly_avg.toLocaleString()} vs avg)
            </DigestDetailRow>

            <DigestDetailRow label="BIGGEST TX" color="var(--blue)">
              {digestDetail.data.sections.biggest_transaction.name} — ${digestDetail.data.sections.biggest_transaction.amount.toLocaleString()}
            </DigestDetailRow>

            <DigestDetailRow label="GOALS" color="var(--amber)">
              {digestDetail.data.sections.goals.summary}
            </DigestDetailRow>

            <div
              style={{
                marginTop: "8px",
                padding: "8px",
                background: "var(--bg-ai-head)",
                border: "1px solid var(--border-ai)",
              }}
            >
              <div style={{ fontSize: "10px", letterSpacing: "0.1em", color: "var(--amber)", marginBottom: "4px" }}>
                ACTION ITEM — {digestDetail.data.sections.action_item.priority}
              </div>
              <div style={{ fontSize: "12px", color: "var(--text-primary)", marginBottom: "2px" }}>
                {digestDetail.data.sections.action_item.title}
              </div>
              <div style={{ fontSize: "11px", color: "var(--text-muted)", lineHeight: "1.5" }}>
                {digestDetail.data.sections.action_item.detail}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function DigestDetailRow({ label, color, children }: { label: string; color: string; children: React.ReactNode }) {
  const { isMobile } = useResponsive();
  return (
    <div
      style={{
        display: "flex",
        gap: isMobile ? "2px" : "8px",
        marginBottom: isMobile ? "8px" : "6px",
        fontSize: "11px",
        alignItems: "baseline",
        ...(isMobile ? { flexDirection: "column" as const } : {}),
      }}
    >
      <span style={{ color, letterSpacing: isMobile ? "0.05em" : "0.08em", minWidth: "80px" }}>{label}</span>
      <span style={{ color: "var(--text-primary)", ...(isMobile ? { overflowWrap: "anywhere" as const } : {}) }}>{children}</span>
    </div>
  );
}

function InputRow({ label, defaultValue, storageKey }: { label: string; defaultValue: string; storageKey: string }) {
  const [value, setValue] = useState<string>(() => localStorage.getItem(storageKey) ?? defaultValue);
  const { isMobile } = useResponsive();
  return (
    <div style={{ marginBottom: isMobile ? "12px" : "8px" }}>
      <div style={{ fontSize: "11px", color: "var(--text-muted)", letterSpacing: isMobile ? "0.05em" : "0.1em", marginBottom: isMobile ? "5px" : "3px" }}>
        {label}
      </div>
      <input
        type="text"
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          localStorage.setItem(storageKey, e.target.value);
        }}
        style={{
          width: isMobile ? "100%" : "250px",
          background: "var(--bg-page)",
          border: "1px solid var(--border-default)",
          color: "var(--text-primary)",
          fontSize: "12px",
          padding: isMobile ? "10px 8px" : "4px 6px",
          ...(isMobile ? { boxSizing: "border-box" as const, minHeight: "44px" } : {}),
        }}
      />
    </div>
  );
}
