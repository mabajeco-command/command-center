import { useState, useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { syncAccounts, deleteAccount, recategorizeTransactions, updateManualAccount } from "../services/api";
import type { WeeklyDigest } from "../services/api";
import { useNetworthCurrent, useSchedulerStatus, useSnapshot } from "../hooks/useNetworth";
import { useDigestHistory, useDigestDetail, useGenerateDigest } from "../hooks/useDigest";
import ConnectAccount from "../components/ConnectAccount";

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
  const queryClient = useQueryClient();

  const networth = useNetworthCurrent();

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
    <div style={{ display: "flex" }}>
      {/* Left sidenav */}
      <div
        style={{
          width: "180px",
          borderRight: "1px solid var(--border-default)",
          minHeight: "calc(100vh - 90px)",
        }}
      >
        {NAV_ITEMS.map((item) => (
          <div
            key={item.id}
            onClick={() => setActiveTab(item.id)}
            style={{
              padding: "8px 12px",
              fontSize: "12px",
              letterSpacing: "0.08em",
              cursor: "pointer",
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
      <div style={{ flex: 1 }}>
        {activeTab === "accounts" && (
          <>
            <div
              style={{
                background: "var(--bg-panel)",
                borderBottom: "1px solid var(--border-default)",
                padding: "5px 12px",
                fontSize: "11px",
                letterSpacing: "0.15em",
                color: "var(--text-muted)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <span>CONNECTED ACCOUNTS</span>
              <ConnectAccount />
            </div>
            {allAccounts.map((account) => {
              const isManual = account.source === "manual";
              return (
                <div
                  key={account.account_id}
                  style={{
                    padding: "8px 12px",
                    borderBottom: "1px solid var(--border-subtle)",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                      <span
                        style={{
                          width: "6px",
                          height: "6px",
                          background: isManual ? "var(--amber)" : sync.isPending ? "var(--amber)" : "var(--green)",
                          display: "inline-block",
                        }}
                      />
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                          <span style={{ fontSize: "11px", color: "var(--text-primary)" }}>{account.name}</span>
                          <span
                            style={{
                              fontSize: "12px",
                              letterSpacing: "0.1em",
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
                    <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                      {isManual ? (
                        <button
                          onClick={() => {
                            const newBal = prompt("Enter new balance:", String(account.balance));
                            if (newBal !== null && !isNaN(parseFloat(newBal))) {
                              updateManualAccount(account.account_id, { balance: parseFloat(newBal) }).then(() => {
                                queryClient.invalidateQueries();
                              });
                            }
                          }}
                          style={{
                            fontSize: "11px",
                            padding: "3px 8px",
                            color: "var(--amber)",
                            border: "1px solid var(--border-amber)",
                            background: "transparent",
                            cursor: "pointer",
                            letterSpacing: "0.08em",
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
                            padding: "3px 8px",
                            color: "var(--text-muted)",
                            border: "1px solid var(--border-active)",
                            background: "transparent",
                            cursor: "pointer",
                            letterSpacing: "0.08em",
                          }}
                        >
                          {sync.isPending ? "SYNCING..." : "SYNC"}
                        </button>
                      )}
                      <button
                        onClick={() => setConfirmUnlink(account.account_id)}
                        style={{
                          fontSize: "11px",
                          padding: "3px 8px",
                          color: "var(--red)",
                          border: "1px solid var(--border-red)",
                          background: "transparent",
                          cursor: "pointer",
                          letterSpacing: "0.08em",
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
                      }}
                    >
                      <span style={{ color: "var(--red)" }}>CONFIRM {isManual ? "DELETE" : "UNLINK"}?</span>
                      <button
                        onClick={() => unlink.mutate(account.account_id)}
                        disabled={unlink.isPending}
                        style={{
                          fontSize: "11px",
                          padding: "2px 8px",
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
                          padding: "2px 8px",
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
                padding: "5px 12px",
                fontSize: "11px",
                letterSpacing: "0.15em",
                color: "var(--text-muted)",
              }}
            >
              PROFILE
            </div>
            <div style={{ padding: "12px" }}>
              <InputRow label="DISPLAY NAME" defaultValue="Mabaje Family" />
              <InputRow label="CURRENCY" defaultValue="USD" />
              <InputRow label="TIMEZONE" defaultValue="America/New_York" />
            </div>
          </>
        )}

        {activeTab === "ai" && (
          <>
            <div
              style={{
                background: "var(--bg-panel)",
                borderBottom: "1px solid var(--border-default)",
                padding: "5px 12px",
                fontSize: "11px",
                letterSpacing: "0.15em",
                color: "var(--text-muted)",
              }}
            >
              AI ADVISOR SETTINGS
            </div>
            <div style={{ padding: "12px" }}>
              <ToggleRow label="ENABLE AI INSIGHTS" defaultOn />
              <ToggleRow label="SPENDING ALERTS" defaultOn />
              <ToggleRow label="GOAL PROGRESS NOTIFICATIONS" defaultOn />
              <ToggleRow label="INVESTMENT SUGGESTIONS" defaultOn={false} />
            </div>
          </>
        )}

        {activeTab === "notifications" && (
          <>
            <div
              style={{
                background: "var(--bg-panel)",
                borderBottom: "1px solid var(--border-default)",
                padding: "5px 12px",
                fontSize: "11px",
                letterSpacing: "0.15em",
                color: "var(--text-muted)",
              }}
            >
              NOTIFICATIONS
            </div>
            <div style={{ padding: "12px" }}>
              <ToggleRow label="LARGE TRANSACTION ALERTS" defaultOn />
              <ToggleRow label="LOW BALANCE WARNINGS" defaultOn />
              <ToggleRow label="GOAL MILESTONE ALERTS" defaultOn />
              <ToggleRow label="WEEKLY SUMMARY" defaultOn={false} />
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
                <InputRow label="EMAIL" defaultValue="" />
              </div>
              <ToggleRow label="ENABLE WEEKLY DIGEST EMAIL" defaultOn={false} />
              <div style={{ fontSize: "10px", color: "var(--text-muted)", marginTop: "6px", letterSpacing: "0.05em" }}>
                EMAIL DELIVERY COMING SOON — PREFERENCE SAVED FOR FUTURE USE
              </div>
            </div>
          </>
        )}

        {activeTab === "digest" && <DigestHistoryTab />}

        {activeTab === "export" && (
          <>
            <div
              style={{
                background: "var(--bg-panel)",
                borderBottom: "1px solid var(--border-default)",
                padding: "5px 12px",
                fontSize: "11px",
                letterSpacing: "0.15em",
                color: "var(--text-muted)",
              }}
            >
              EXPORT DATA
            </div>
            <div style={{ padding: "12px" }}>
              <div style={{ fontSize: "12px", color: "var(--text-muted)", marginBottom: "12px" }}>
                EXPORT YOUR FINANCIAL DATA IN CSV FORMAT
              </div>
              <div style={{ display: "flex", gap: "8px" }}>
                <button
                  style={{
                    fontSize: "11px",
                    padding: "5px 12px",
                    color: "var(--green)",
                    border: "1px solid var(--border-active)",
                    background: "transparent",
                    cursor: "pointer",
                    letterSpacing: "0.08em",
                  }}
                >
                  EXPORT TRANSACTIONS
                </button>
                <button
                  style={{
                    fontSize: "11px",
                    padding: "5px 12px",
                    color: "var(--green)",
                    border: "1px solid var(--border-active)",
                    background: "transparent",
                    cursor: "pointer",
                    letterSpacing: "0.08em",
                  }}
                >
                  EXPORT NET WORTH
                </button>
              </div>
            </div>
          </>
        )}

        {activeTab === "danger" && (
          <>
            <div
              style={{
                background: "var(--bg-panel)",
                borderBottom: "1px solid var(--border-default)",
                padding: "5px 12px",
                fontSize: "11px",
                letterSpacing: "0.15em",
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
                <button
                  style={{
                    fontSize: "11px",
                    padding: "5px 12px",
                    color: "var(--red)",
                    border: "1px solid var(--border-red)",
                    background: "transparent",
                    cursor: "pointer",
                    letterSpacing: "0.08em",
                  }}
                >
                  DISCONNECT ALL
                </button>
              </div>
              <div>
                <div style={{ fontSize: "12px", color: "var(--red)", marginBottom: "4px" }}>
                  RESET DATABASE
                </div>
                <div style={{ fontSize: "11px", color: "var(--text-muted)", marginBottom: "6px" }}>
                  Permanently delete all data including accounts, transactions, goals, and snapshots.
                </div>
                <button
                  style={{
                    fontSize: "11px",
                    padding: "5px 12px",
                    color: "var(--red)",
                    border: "1px solid var(--border-red)",
                    background: "transparent",
                    cursor: "pointer",
                    letterSpacing: "0.08em",
                  }}
                >
                  RESET ALL DATA
                </button>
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
          padding: "5px 12px",
          fontSize: "11px",
          letterSpacing: "0.15em",
          color: "var(--text-muted)",
        }}
      >
        SYNC SETTINGS
      </div>
      <div style={{ padding: "12px" }}>
        <ToggleRow label="AUTO-SYNC ON LAUNCH" defaultOn />
        <ToggleRow label="SYNC TRANSACTIONS DAILY" defaultOn />
        <ToggleRow label="SYNC NOTIFICATIONS" defaultOn={false} />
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
            <div style={{ display: "flex", gap: "8px", fontSize: "11px" }}>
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
            <div style={{ display: "flex", gap: "8px", fontSize: "11px" }}>
              <span style={{ color: "var(--text-muted)", width: "70px" }}>NEXT RUN</span>
              <span style={{ color: "var(--text-primary)" }}>{formatDate(schedulerStatus.data.next_run)}</span>
            </div>
            {schedulerStatus.data.last_run && (
              <div style={{ display: "flex", gap: "8px", fontSize: "11px" }}>
                <span style={{ color: "var(--text-muted)", width: "70px" }}>LAST RUN</span>
                <span style={{ color: "var(--text-primary)" }}>{formatDate(schedulerStatus.data.last_run)}</span>
              </div>
            )}
            <div style={{ display: "flex", gap: "8px", fontSize: "11px" }}>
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
            letterSpacing: "0.1em",
            padding: "5px 12px",
            color: "var(--green)",
            border: "1px solid var(--border-active)",
            background: "transparent",
            cursor: "pointer",
          }}
        >
          {snapshot.isPending ? "SAVING..." : snapshotSaved ? "SNAPSHOT SAVED \u2713" : "TAKE SNAPSHOT NOW"}
        </button>
      </div>

      <div style={{ padding: "0 12px", display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
        <button
          onClick={() => sync.mutate()}
          disabled={sync.isPending}
          style={{
            fontSize: "11px",
            letterSpacing: "0.1em",
            padding: "5px 12px",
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
            letterSpacing: "0.1em",
            padding: "5px 12px",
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

function ToggleRow({ label, defaultOn }: { label: string; defaultOn: boolean }) {
  const [on, setOn] = useState(defaultOn);
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        padding: "6px 0",
        borderBottom: "1px solid var(--border-subtle)",
      }}
    >
      <span style={{ fontSize: "12px", color: "var(--text-primary)", letterSpacing: "0.05em" }}>
        {label}
      </span>
      <div
        onClick={() => setOn(!on)}
        style={{
          width: "32px",
          height: "16px",
          background: on ? "var(--green)" : "var(--border-active)",
          cursor: "pointer",
          position: "relative",
          display: "flex",
          alignItems: "center",
        }}
      >
        <div
          style={{
            width: "12px",
            height: "12px",
            background: "var(--text-white)",
            position: "absolute",
            left: on ? "18px" : "2px",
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

  return (
    <>
      <div
        style={{
          background: "var(--bg-panel)",
          borderBottom: "1px solid var(--border-default)",
          padding: "5px 12px",
          fontSize: "11px",
          letterSpacing: "0.15em",
          color: "var(--text-muted)",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <span>DIGEST HISTORY</span>
        <button
          onClick={() => generateDigest.mutate()}
          disabled={generateDigest.isPending}
          style={{
            fontSize: "10px",
            letterSpacing: "0.08em",
            padding: "3px 8px",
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
                padding: "8px 12px",
                borderBottom: "1px solid var(--border-subtle)",
                cursor: "pointer",
                background: selectedDigestId === d.id ? "var(--bg-active)" : "transparent",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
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
              letterSpacing: "0.12em",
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
  return (
    <div style={{ display: "flex", gap: "8px", marginBottom: "6px", fontSize: "11px", alignItems: "baseline" }}>
      <span style={{ color, letterSpacing: "0.08em", minWidth: "80px" }}>{label}</span>
      <span style={{ color: "var(--text-primary)" }}>{children}</span>
    </div>
  );
}

function InputRow({ label, defaultValue }: { label: string; defaultValue: string }) {
  const [value, setValue] = useState(defaultValue);
  return (
    <div style={{ marginBottom: "8px" }}>
      <div style={{ fontSize: "11px", color: "var(--text-muted)", letterSpacing: "0.1em", marginBottom: "3px" }}>
        {label}
      </div>
      <input
        type="text"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        style={{
          width: "250px",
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
