import { useEffect } from "react";
import { usePlaidLink } from "../hooks/usePlaidLink";
import type { PlaidStatus } from "../hooks/usePlaidLink";

interface ConnectAccountProps {
  variant?: "default" | "cta";
}

const STATUS_COLORS: Record<string, string> = {
  "INITIALIZING PLAID LINK...": "var(--text-muted)",
  "EXCHANGING TOKEN...": "var(--text-muted)",
  "SYNCING ACCOUNTS...": "var(--amber)",
  "CONNECTED": "var(--green)",
};

function StatusLine({ status }: { status: PlaidStatus }) {
  if (!status) return null;
  const color = STATUS_COLORS[status] || "var(--text-muted)";
  return (
    <div style={{ fontSize: "11px", color, letterSpacing: "0.08em", marginTop: "6px" }}>
      {status === "CONNECTED" ? "●" : "◌"} {status}
    </div>
  );
}

export default function ConnectAccount({
  variant = "default",
}: ConnectAccountProps) {
  const { open, loading, error, success, status, clearMessages } = usePlaidLink();

  useEffect(() => {
    if (!success) return;
    const timer = setTimeout(clearMessages, 5000);
    return () => clearTimeout(timer);
  }, [success, clearMessages]);

  if (variant === "cta") {
    return (
      <div style={{ textAlign: "center", padding: "40px 16px" }}>
        <div
          style={{
            border: "1px solid var(--border-active)",
            padding: "40px 20px",
            maxWidth: "420px",
            margin: "0 auto",
          }}
        >
          <div
            style={{
              fontSize: "12px",
              color: "var(--text-primary)",
              letterSpacing: "0.15em",
              marginBottom: "8px",
            }}
          >
            NO ACCOUNTS LINKED
          </div>
          <div
            style={{
              fontSize: "12px",
              color: "var(--text-muted)",
              marginBottom: "16px",
              maxWidth: "300px",
              margin: "0 auto 16px",
            }}
          >
            Connect a bank account to start tracking balances, transactions, and net worth.
          </div>
          <button
            onClick={open}
            disabled={loading}
            style={{
              fontSize: "11px",
              letterSpacing: "0.1em",
              padding: "6px 16px",
              color: "var(--green)",
              border: "1px solid var(--border-active)",
              background: "transparent",
              cursor: loading ? "default" : "pointer",
            }}
          >
            {loading ? "INITIALIZING..." : "→ CONNECT BANK ACCOUNT"}
          </button>
          <StatusLine status={status} />
          <div
            style={{
              fontSize: "11px",
              color: "var(--text-muted)",
              marginTop: "12px",
              letterSpacing: "0.05em",
            }}
          >
            Sandbox: user_good / pass_good
          </div>
        </div>
        <Toast error={error} success={success} onDismiss={clearMessages} />
      </div>
    );
  }

  return (
    <div>
      <button
        onClick={open}
        disabled={loading}
        style={{
          fontSize: "11px",
          letterSpacing: "0.1em",
          padding: "4px 12px",
          color: "var(--green)",
          border: "1px solid var(--border-active)",
          background: "transparent",
          cursor: loading ? "default" : "pointer",
        }}
      >
        {loading ? "CONNECTING..." : "+ CONNECT ACCOUNT"}
      </button>
      <StatusLine status={status} />
      <Toast error={error} success={success} onDismiss={clearMessages} />
    </div>
  );
}

function Toast({
  error,
  success,
  onDismiss,
}: {
  error: string | null;
  success: string | null;
  onDismiss: () => void;
}) {
  if (!error && !success) return null;

  const isError = !!error;
  return (
    <div
      style={{
        position: "fixed",
        bottom: "40px",
        right: "16px",
        maxWidth: "min(640px, calc(100vw - 32px))",
        zIndex: 50,
        display: "flex",
        alignItems: "center",
        gap: "8px",
        padding: "6px 12px",
        fontSize: "12px",
        color: isError ? "var(--red)" : "var(--green)",
        background: "var(--bg-surface)",
        border: `1px solid ${isError ? "var(--border-red)" : "var(--border-active)"}`,
      }}
    >
      <span>{error || success}</span>
      <button
        onClick={onDismiss}
        style={{
          color: "var(--text-muted)",
          background: "transparent",
          border: "none",
          cursor: "pointer",
          fontSize: "12px",
        }}
      >
        ✕
      </button>
    </div>
  );
}
