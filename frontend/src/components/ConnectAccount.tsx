import { useEffect } from "react";
import { Landmark, Loader2, CheckCircle2, AlertCircle, X } from "lucide-react";
import { usePlaidLink } from "../hooks/usePlaidLink";

interface ConnectAccountProps {
  /** Render a larger CTA for empty states vs a compact button */
  variant?: "default" | "cta";
}

export default function ConnectAccount({
  variant = "default",
}: ConnectAccountProps) {
  const { open, loading, error, success, clearMessages } = usePlaidLink();

  // Auto-dismiss success toast after 5 seconds
  useEffect(() => {
    if (!success) return;
    const timer = setTimeout(clearMessages, 5000);
    return () => clearTimeout(timer);
  }, [success, clearMessages]);

  if (variant === "cta") {
    return (
      <div className="flex flex-col items-center justify-center py-12 px-6">
        <div className="p-4 rounded-full bg-brand-gold/10 mb-4">
          <Landmark className="w-8 h-8 text-brand-gold" />
        </div>
        <h3 className="text-lg font-semibold text-white mb-2">
          Connect Your First Account
        </h3>
        <p className="text-sm text-slate-400 text-center max-w-sm mb-6">
          Link a bank account to start tracking your balances, transactions, and
          net worth automatically.
        </p>
        <button
          onClick={open}
          disabled={loading}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-brand-gold text-brand-navy font-semibold rounded-lg hover:bg-brand-gold/90 transition disabled:opacity-50"
        >
          {loading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Landmark className="w-4 h-4" />
          )}
          {loading ? "Connecting..." : "Connect Bank Account"}
        </button>

        <Toast
          error={error}
          success={success}
          onDismiss={clearMessages}
        />
      </div>
    );
  }

  return (
    <div>
      <button
        onClick={open}
        disabled={loading}
        className="inline-flex items-center gap-2 px-4 py-2 bg-brand-gold text-brand-navy font-semibold rounded-lg text-sm hover:bg-brand-gold/90 transition disabled:opacity-50"
      >
        {loading ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <Landmark className="w-4 h-4" />
        )}
        {loading ? "Connecting..." : "Connect Account"}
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
      className={`fixed bottom-6 right-6 z-50 flex items-center gap-3 px-4 py-3 rounded-lg shadow-lg border ${
        isError
          ? "bg-red-950 border-red-800 text-red-300"
          : "bg-emerald-950 border-emerald-800 text-emerald-300"
      }`}
    >
      {isError ? (
        <AlertCircle className="w-5 h-5 shrink-0" />
      ) : (
        <CheckCircle2 className="w-5 h-5 shrink-0" />
      )}
      <span className="text-sm">{error || success}</span>
      <button onClick={onDismiss} className="ml-2 hover:opacity-70">
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
