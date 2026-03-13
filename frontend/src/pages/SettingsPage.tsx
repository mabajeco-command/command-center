import { useState, useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { syncAccounts, deleteAccount, recategorizeTransactions, updateManualAccount } from "../services/api";
import { useNetworthCurrent, useSchedulerStatus, useSnapshot } from "../hooks/useNetworth";
import ConnectAccount from "../components/ConnectAccount";

type SettingsTab =
  | "accounts"
  | "profile"
  | "sync"
  | "ai"
  | "notifications"
  | "export"
  | "danger";

const NAV_ITEMS: { id: SettingsTab; label: string; danger?: boolean }[] = [
  { id: "accounts", label: "CONNECTED ACCOUNTS" },
  { id: "profile", label: "PROFILE" },
  { id: "sync", label: "SYNC SETTINGS" },
  { id: "ai", label: "AI ADVISOR" },
  { id: "notifications", label: "NOTIFICATIONS" },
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
          borderRight: "1px solid #0f1f0f",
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
                  ? "#cc3333"
                  : activeTab === item.id
                  ? "#e8f0e8"
                  : "#4a6a4a",
              borderLeft:
                activeTab === item.id
                  ? `2px solid ${item.danger ? "#cc3333" : "#059669"}`
                  : "2px solid transparent",
              background: activeTab === item.id ? "#050f05" : "transparent",
              borderBottom: "1px solid #080f08",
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
                background: "#030303",
                borderBottom: "1px solid #0f1f0f",
                padding: "5px 12px",
                fontSize: "11px",
                letterSpacing: "0.15em",
                color: "#4a6a4a",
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
                    borderBottom: "1px solid #080f08",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                      <span
                        style={{
                          width: "6px",
                          height: "6px",
                          background: isManual ? "#d4a010" : sync.isPending ? "#d4a010" : "#059669",
                          display: "inline-block",
                        }}
                      />
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                          <span style={{ fontSize: "11px", color: "#e8f0e8" }}>{account.name}</span>
                          <span
                            style={{
                              fontSize: "12px",
                              letterSpacing: "0.1em",
                              padding: "1px 4px",
                              color: isManual ? "#d4a010" : "#059669",
                              border: `1px solid ${isManual ? "#2a2000" : "#1a3a1a"}`,
                            }}
                          >
                            {isManual ? "MANUAL" : "PLAID"}
                          </span>
                        </div>
                        <div style={{ fontSize: "11px", color: "#4a6a4a", marginTop: "2px" }}>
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
                            color: "#d4a010",
                            border: "1px solid #2a2000",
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
                            color: "#4a6a4a",
                            border: "1px solid #1a3a1a",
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
                          color: "#cc3333",
                          border: "1px solid #3a1a1a",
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
                        border: "1px solid #3a1a1a",
                        background: "#0a0505",
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        fontSize: "11px",
                      }}
                    >
                      <span style={{ color: "#cc3333" }}>CONFIRM {isManual ? "DELETE" : "UNLINK"}?</span>
                      <button
                        onClick={() => unlink.mutate(account.account_id)}
                        disabled={unlink.isPending}
                        style={{
                          fontSize: "11px",
                          padding: "2px 8px",
                          color: "#cc3333",
                          border: "1px solid #3a1a1a",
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
                          color: "#4a6a4a",
                          border: "1px solid #0f1f0f",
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
              <div style={{ padding: "40px 12px", textAlign: "center", color: "#4a6a4a", fontSize: "12px" }}>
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
                background: "#030303",
                borderBottom: "1px solid #0f1f0f",
                padding: "5px 12px",
                fontSize: "11px",
                letterSpacing: "0.15em",
                color: "#4a6a4a",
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
                background: "#030303",
                borderBottom: "1px solid #0f1f0f",
                padding: "5px 12px",
                fontSize: "11px",
                letterSpacing: "0.15em",
                color: "#4a6a4a",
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
                background: "#030303",
                borderBottom: "1px solid #0f1f0f",
                padding: "5px 12px",
                fontSize: "11px",
                letterSpacing: "0.15em",
                color: "#4a6a4a",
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
          </>
        )}

        {activeTab === "export" && (
          <>
            <div
              style={{
                background: "#030303",
                borderBottom: "1px solid #0f1f0f",
                padding: "5px 12px",
                fontSize: "11px",
                letterSpacing: "0.15em",
                color: "#4a6a4a",
              }}
            >
              EXPORT DATA
            </div>
            <div style={{ padding: "12px" }}>
              <div style={{ fontSize: "12px", color: "#4a6a4a", marginBottom: "12px" }}>
                EXPORT YOUR FINANCIAL DATA IN CSV FORMAT
              </div>
              <div style={{ display: "flex", gap: "8px" }}>
                <button
                  style={{
                    fontSize: "11px",
                    padding: "5px 12px",
                    color: "#059669",
                    border: "1px solid #1a3a1a",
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
                    color: "#059669",
                    border: "1px solid #1a3a1a",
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
                background: "#030303",
                borderBottom: "1px solid #0f1f0f",
                padding: "5px 12px",
                fontSize: "11px",
                letterSpacing: "0.15em",
                color: "#cc3333",
              }}
            >
              DANGER ZONE
            </div>
            <div style={{ padding: "12px" }}>
              <div style={{ marginBottom: "16px" }}>
                <div style={{ fontSize: "12px", color: "#cc3333", marginBottom: "4px" }}>
                  DISCONNECT ALL ACCOUNTS
                </div>
                <div style={{ fontSize: "11px", color: "#4a6a4a", marginBottom: "6px" }}>
                  This will remove all linked bank accounts and their data.
                </div>
                <button
                  style={{
                    fontSize: "11px",
                    padding: "5px 12px",
                    color: "#cc3333",
                    border: "1px solid #3a1a1a",
                    background: "transparent",
                    cursor: "pointer",
                    letterSpacing: "0.08em",
                  }}
                >
                  DISCONNECT ALL
                </button>
              </div>
              <div>
                <div style={{ fontSize: "12px", color: "#cc3333", marginBottom: "4px" }}>
                  RESET DATABASE
                </div>
                <div style={{ fontSize: "11px", color: "#4a6a4a", marginBottom: "6px" }}>
                  Permanently delete all data including accounts, transactions, goals, and snapshots.
                </div>
                <button
                  style={{
                    fontSize: "11px",
                    padding: "5px 12px",
                    color: "#cc3333",
                    border: "1px solid #3a1a1a",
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
          background: "#030303",
          borderBottom: "1px solid #0f1f0f",
          padding: "5px 12px",
          fontSize: "11px",
          letterSpacing: "0.15em",
          color: "#4a6a4a",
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
          border: "1px solid #0f1f0f",
          background: "#020802",
          marginBottom: "12px",
        }}
      >
        <div style={{ fontSize: "12px", color: "#e8f0e8", letterSpacing: "0.08em", marginBottom: "4px" }}>
          AUTO NET WORTH SNAPSHOT
        </div>
        <div style={{ fontSize: "11px", color: "#4a6a4a", marginBottom: "10px" }}>
          Takes a daily snapshot at midnight to build your history chart.
        </div>

        {schedulerStatus.data && (
          <div style={{ display: "flex", flexDirection: "column", gap: "4px", marginBottom: "10px" }}>
            <div style={{ display: "flex", gap: "8px", fontSize: "11px" }}>
              <span style={{ color: "#4a6a4a", width: "70px" }}>STATUS</span>
              <span style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                <span
                  style={{
                    width: "6px",
                    height: "6px",
                    background: schedulerStatus.data.enabled ? "#059669" : "#cc3333",
                    display: "inline-block",
                  }}
                />
                <span style={{ color: schedulerStatus.data.enabled ? "#059669" : "#cc3333", letterSpacing: "0.08em" }}>
                  {schedulerStatus.data.enabled ? "ACTIVE" : "INACTIVE"}
                </span>
              </span>
            </div>
            <div style={{ display: "flex", gap: "8px", fontSize: "11px" }}>
              <span style={{ color: "#4a6a4a", width: "70px" }}>NEXT RUN</span>
              <span style={{ color: "#e8f0e8" }}>{formatDate(schedulerStatus.data.next_run)}</span>
            </div>
            {schedulerStatus.data.last_run && (
              <div style={{ display: "flex", gap: "8px", fontSize: "11px" }}>
                <span style={{ color: "#4a6a4a", width: "70px" }}>LAST RUN</span>
                <span style={{ color: "#e8f0e8" }}>{formatDate(schedulerStatus.data.last_run)}</span>
              </div>
            )}
            <div style={{ display: "flex", gap: "8px", fontSize: "11px" }}>
              <span style={{ color: "#4a6a4a", width: "70px" }}>SNAPSHOTS</span>
              <span style={{ color: "#e8f0e8" }}>{schedulerStatus.data.total_snapshots} total</span>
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
            color: "#059669",
            border: "1px solid #1a3a1a",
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
            color: "#059669",
            border: "1px solid #1a3a1a",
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
            color: "#d4a010",
            border: "1px solid #2a2000",
            background: "transparent",
            cursor: "pointer",
          }}
        >
          {recategorize.isPending ? "RECATEGORIZING..." : "\u21ba RECATEGORIZE ALL TRANSACTIONS"}
        </button>
        {recatResult && (
          <span style={{ fontSize: "11px", color: "#059669", letterSpacing: "0.08em" }}>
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
        borderBottom: "1px solid #080f08",
      }}
    >
      <span style={{ fontSize: "12px", color: "#e8f0e8", letterSpacing: "0.05em" }}>
        {label}
      </span>
      <div
        onClick={() => setOn(!on)}
        style={{
          width: "32px",
          height: "16px",
          background: on ? "#059669" : "#1a3a1a",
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
            background: "#ffffff",
            position: "absolute",
            left: on ? "18px" : "2px",
            transition: "left 0.15s",
          }}
        />
      </div>
    </div>
  );
}

function InputRow({ label, defaultValue }: { label: string; defaultValue: string }) {
  const [value, setValue] = useState(defaultValue);
  return (
    <div style={{ marginBottom: "8px" }}>
      <div style={{ fontSize: "11px", color: "#4a6a4a", letterSpacing: "0.1em", marginBottom: "3px" }}>
        {label}
      </div>
      <input
        type="text"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        style={{
          width: "250px",
          background: "#000000",
          border: "1px solid #0f1f0f",
          color: "#e8f0e8",
          fontSize: "12px",
          padding: "4px 6px",
        }}
      />
    </div>
  );
}
