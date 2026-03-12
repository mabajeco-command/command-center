import { useEffect } from "react";
import { usePlaidLink } from "../hooks/usePlaidLink";

interface ConnectAccountProps {
  variant?: "default" | "cta";
}

export default function ConnectAccount({
  variant = "default",
}: ConnectAccountProps) {
  const { open, loading, error, success, clearMessages } = usePlaidLink();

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
            fontSize: "12px",
            color: "#e8f0e8",
            letterSpacing: "0.15em",
            marginBottom: "8px",
          }}
        >
          CONNECT YOUR FIRST ACCOUNT
        </div>
        <div
          style={{
            fontSize: "10px",
            color: "#2a4a2a",
            marginBottom: "16px",
            maxWidth: "400px",
            margin: "0 auto 16px",
          }}
        >
          Link a bank account to start tracking balances, transactions, and net worth.
        </div>
        <button
          onClick={open}
          disabled={loading}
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
          {loading ? "CONNECTING..." : "+ CONNECT BANK ACCOUNT"}
        </button>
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
          fontSize: "9px",
          letterSpacing: "0.1em",
          padding: "4px 12px",
          color: "#059669",
          border: "1px solid #1a3a1a",
          background: "transparent",
          cursor: "pointer",
        }}
      >
        {loading ? "CONNECTING..." : "+ CONNECT ACCOUNT"}
      </button>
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
        fontSize: "10px",
        color: isError ? "#cc3333" : "#059669",
        background: "#030303",
        border: `1px solid ${isError ? "#3a1a1a" : "#1a3a1a"}`,
      }}
    >
      <span>{error || success}</span>
      <button
        onClick={onDismiss}
        style={{
          color: "#2a4a2a",
          background: "transparent",
          border: "none",
          cursor: "pointer",
          fontSize: "10px",
        }}
      >
        ✕
      </button>
    </div>
  );
}
