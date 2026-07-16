import { useState, useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getSyncStatus } from "../services/api";

const relativeTime = (iso: string) => {
  const diffSec = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diffSec < 60) return "JUST NOW";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}M AGO`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}H AGO`;
  return `${Math.floor(diffSec / 86400)}D AGO`;
};

export default function Footer() {
  const queryClient = useQueryClient();

  const syncStatus = useQuery({
    queryKey: ["plaid", "sync-status"],
    queryFn: getSyncStatus,
    refetchInterval: 30_000,
    staleTime: 15_000,
  });

  // When a poll observes the sync finishing (true -> false), refresh all
  // queries so every page picks up the post-sync data.
  const prevSyncingRef = useRef<boolean | null>(null);
  useEffect(() => {
    const syncing = syncStatus.data?.syncing;
    if (syncing === undefined) return;
    if (prevSyncingRef.current === true && syncing === false) {
      queryClient.invalidateQueries();
    }
    prevSyncingRef.current = syncing;
  }, [syncStatus.data?.syncing, queryClient]);

  const [plaidEnv, setPlaidEnv] = useState("...");
  useEffect(() => {
    fetch(`${import.meta.env.VITE_API_BASE ?? "http://localhost:8101"}/health`)
      .then((r) => r.json())
      .then((d) => setPlaidEnv((d.plaid_env || "unknown").toUpperCase()))
      .catch(() => setPlaidEnv("OFFLINE"));
  }, []);

  const itemStyle = { marginRight: "16px" };
  const highlight: React.CSSProperties = { color: "var(--green-dark)" };

  const status = syncStatus.data;
  const relinkNames = status?.items_needing_relink ?? [];

  let syncLabel: React.ReactNode;
  if (syncStatus.isError) {
    syncLabel = <span style={{ color: "var(--red)" }}>UNAVAILABLE</span>;
  } else if (!status) {
    syncLabel = <span style={highlight}>...</span>;
  } else if (status.syncing) {
    syncLabel = <span style={{ color: "var(--amber)" }}>SYNCING...</span>;
  } else if (status.last_synced) {
    syncLabel = <span style={highlight}>{relativeTime(status.last_synced)}</span>;
  } else {
    syncLabel = <span style={highlight}>NEVER</span>;
  }

  return (
    <div
      style={{
        background: "var(--bg-surface)",
        borderTop: "1px solid var(--border-default)",
        padding: "4px 14px",
        fontSize: "11px",
        color: "var(--text-ghost)",
        letterSpacing: "0.05em",
        display: "flex",
        alignItems: "center",
      }}
    >
      <span style={itemStyle}>LAST SYNC: {syncLabel}</span>
      <span style={itemStyle}>
        PLAID:{" "}
        {relinkNames.length > 0 ? (
          <span style={{ color: "var(--red)" }}>
            RELINK NEEDED: {relinkNames.join(", ").toUpperCase()}
          </span>
        ) : syncStatus.isError ? (
          <span style={{ color: "var(--red)" }}>OFFLINE</span>
        ) : (
          <span style={highlight}>OK</span>
        )}{" "}
        // {plaidEnv}
      </span>
      <span style={itemStyle}>
        DB: <span style={highlight}>mabajeco.db</span>
      </span>
      <span>
        PORT <span style={highlight}>8100</span> //{" "}
        <span style={highlight}>8101</span>
      </span>
    </div>
  );
}
