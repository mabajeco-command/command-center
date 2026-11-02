import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { syncAccounts } from "../services/api";
import { useSyncStatusQuery } from "./SyncStatus";
import { Button } from "./ui";

/** Pulls fresh balances and transactions from every linked bank now. */
export function SyncNowButton({ full }: { full?: boolean }) {
  const queryClient = useQueryClient();
  const status = useSyncStatusQuery();
  const [result, setResult] = useState<string | null>(null);

  const sync = useMutation({
    mutationFn: syncAccounts,
    onSuccess: (r) => {
      setResult(r.transactions_added > 0 ? `${r.transactions_added} new` : "Up to date");
      queryClient.invalidateQueries();
    },
    onError: () => setResult("Sync failed"),
  });

  // Let the result read for a few seconds, then go back to "Sync now".
  useEffect(() => {
    if (!result) return;
    const t = setTimeout(() => setResult(null), 4000);
    return () => clearTimeout(t);
  }, [result]);

  const busy = sync.isPending || !!status.data?.syncing;
  const label = busy ? "Syncing…" : result ?? "Sync now";

  return (
    <Button
      variant="secondary"
      icon={result && !busy ? (sync.isError ? "alert" : "check") : "refresh"}
      onClick={() => {
        setResult(null);
        sync.mutate();
      }}
      disabled={busy}
      full={full}
      title="Pull the latest balances and transactions from every linked bank"
      style={result === "Sync failed" ? { color: "var(--neg)" } : undefined}
    >
      {label}
    </Button>
  );
}
