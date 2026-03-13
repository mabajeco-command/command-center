import { useEffect } from "react";
import { usePlaidLink } from "../hooks/usePlaidLink";
import type { PlaidStatus } from "../hooks/usePlaidLink";

interface ConnectAccountProps {
  variant?: "default" | "cta";
}

const STATUS_COLORS: Record<string, string> = {
  "INITIALIZING PLAID LINK...": "#4a6a4a",
  "EXCHANGING TOKEN...": "#4a6a4a",
  "SYNCING ACCOUNTS...": "#d4a010",
  "CONNECTED": "#059669",
};

function StatusLine({ status }: { status: PlaidStatus }) {
  if (!status) return null;
  const color = STATUS_COLORS[status] || "#4a6a4a";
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
            border: "1px solid #1a3a1a",
            padding: "40px 20px",
            maxWidth: "420px",
            margin: "0 auto",
          }}
        >
          <div
            style={{
              fontSize: "12px",
              color: "#e8f0e8",
              letterSpacing: "0.15em",
              marginBottom: "8px",
            }}
          >
            NO ACCOUNTS LINKED
          </div>
          <div
            style={{
              fontSize: "12px",
              color: "#4a6a4a",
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
              color: "#059669",
              border: "1px solid #1a3a1a",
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
              color: "#4a6a4a",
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
          color: "#059669",
          border: "1px solid #1a3a1a",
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
        zIndex: 50,
        display: "flex",
        alignItems: "center",
        gap: "8px",
        padding: "6px 12px",
        fontSize: "12px",
        color: isError ? "#cc3333" : "#059669",
        background: "#030303",
        border: `1px solid ${isError ? "#3a1a1a" : "#1a3a1a"}`,
      }}
    >
      <span>{error || success}</span>
      <button
        onClick={onDismiss}
        style={{
          color: "#4a6a4a",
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
