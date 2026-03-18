import { useState, useEffect } from "react";
import { getAccounts, AccountDetail } from "../services/api";

const fmt = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(n);

const LIABILITY_TYPES = new Set(["credit", "loan"]);

export default function DebtPayoff() {
  const [debts, setDebts] = useState<AccountDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getAccounts()
      .then((accounts) => {
        const liabilities = accounts.filter((a) => LIABILITY_TYPES.has(a.type));
        setDebts(liabilities);
      })
      .catch((err) => setError(err.message || "Failed to load accounts"))
      .finally(() => setLoading(false));
  }, []);

  const totalDebt = debts.reduce((s, d) => s + Math.abs(d.current_balance ?? 0), 0);
  const totalMin = debts.reduce((s, d) => s + (d.min_payment ?? 0), 0);

  if (loading) {
    return (
      <div style={{ padding: "24px 32px", color: "var(--text-muted)", fontSize: 12, letterSpacing: "0.08em" }}>
        LOADING DEBT DATA...
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ padding: "24px 32px", color: "var(--red)", fontSize: 12 }}>
        ERROR: {error}
      </div>
    );
  }

  if (debts.length === 0) {
    return (
      <div style={{ padding: "24px 32px" }}>
        <h1 style={{
          fontSize: 13, letterSpacing: "0.12em", color: "var(--text-primary)",
          margin: 0, fontWeight: 500,
        }}>
          DEBT PAYOFF
        </h1>
        <div style={{
          marginTop: 24, padding: 40, textAlign: "center",
          border: "1px solid var(--border-default)", background: "var(--bg-panel)",
        }}>
          <div style={{ fontSize: 22, color: "var(--green)", fontWeight: 600, marginBottom: 8 }}>
            NO DEBT ACCOUNTS
          </div>
          <div style={{ fontSize: 12, color: "var(--text-muted)", letterSpacing: "0.06em" }}>
            No credit cards or loans found. Connect accounts via Plaid or add them manually on the Accounts page.
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ padding: "24px 32px", maxWidth: 1100 }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 24 }}>
        <div>
          <h1 style={{
            fontSize: 13, letterSpacing: "0.12em", color: "var(--text-primary)",
            margin: 0, fontWeight: 500,
          }}>
            DEBT PAYOFF
          </h1>
          <div style={{ fontSize: 11, color: "var(--text-muted)", letterSpacing: "0.08em", marginTop: 4 }}>
            {debts.length} ACCOUNT{debts.length !== 1 ? "S" : ""} — LIVE DATA
          </div>
        </div>
        <div style={{ textAlign: "right" }}>
          <span style={{ fontSize: 11, color: "var(--text-muted)", letterSpacing: "0.08em" }}>TOTAL DEBT </span>
          <span style={{ fontSize: 18, color: "var(--red)", fontWeight: 600, fontFamily: "var(--font-mono, monospace)" }}>
            {fmt(totalDebt)}
          </span>
        </div>
      </div>

      {/* ─── Debt Accounts ─── */}
      <div style={{
        border: "1px solid var(--border-default)", background: "var(--bg-panel)",
        marginBottom: 20,
      }}>
        <div style={{
          padding: "10px 16px", borderBottom: "1px solid var(--border-default)",
          display: "flex", justifyContent: "space-between", alignItems: "center",
        }}>
          <span style={{ fontSize: 11, letterSpacing: "0.1em", color: "var(--text-muted)" }}>DEBT ACCOUNTS</span>
          {totalMin > 0 && (
            <span style={{ fontSize: 11, letterSpacing: "0.08em", color: "var(--text-muted)" }}>
              MIN PAYMENTS: <span style={{ color: "var(--text-primary)", fontFamily: "var(--font-mono, monospace)" }}>{fmt(totalMin)}/MO</span>
            </span>
          )}
        </div>
        {debts.map((debt) => (
          <div
            key={debt.id}
            style={{
              padding: "12px 16px",
              borderBottom: "1px solid var(--border-default)",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 13, color: "var(--text-primary)", fontWeight: 500 }}>
                {debt.name.toUpperCase()}
              </div>
              <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>
                {(debt.subtype || debt.type).toUpperCase()}
                {debt.institution_name && ` — ${debt.institution_name.toUpperCase()}`}
              </div>
            </div>
            <div style={{ display: "flex", gap: 32, alignItems: "center" }}>
              <div style={{ textAlign: "right" }}>
                <div style={{ fontSize: 14, color: "var(--red)", fontFamily: "var(--font-mono, monospace)" }}>
                  {fmt(Math.abs(debt.current_balance ?? 0))}
                </div>
              </div>
              {debt.min_payment != null && debt.min_payment > 0 && (
                <div style={{ textAlign: "right", minWidth: 80 }}>
                  <div style={{ fontSize: 12, color: "var(--text-primary)", fontFamily: "var(--font-mono, monospace)" }}>
                    {fmt(debt.min_payment)}/mo
                  </div>
                  <div style={{ fontSize: 10, color: "var(--text-muted)" }}>MIN PAYMENT</div>
                </div>
              )}
              {debt.interest_rate != null && debt.interest_rate > 0 && (
                <div style={{ textAlign: "right", minWidth: 60 }}>
                  <div style={{ fontSize: 12, color: "var(--amber)", fontFamily: "var(--font-mono, monospace)" }}>
                    {debt.interest_rate}%
                  </div>
                  <div style={{ fontSize: 10, color: "var(--text-muted)" }}>APR</div>
                </div>
              )}
              <div style={{ textAlign: "right", minWidth: 80 }}>
                <div style={{
                  fontSize: 10, letterSpacing: "0.06em",
                  padding: "3px 8px",
                  background: debt.source === "plaid" ? "rgba(5,150,105,0.12)" : "rgba(212,160,16,0.12)",
                  color: debt.source === "plaid" ? "var(--green)" : "var(--amber)",
                  border: `1px solid ${debt.source === "plaid" ? "rgba(5,150,105,0.25)" : "rgba(212,160,16,0.25)"}`,
                }}>
                  {debt.source === "plaid" ? "LINKED" : "MANUAL"}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* ─── Summary ─── */}
      <div style={{
        border: "1px solid var(--border-default)", background: "var(--bg-panel)",
        padding: 20,
      }}>
        <div style={{ fontSize: 11, letterSpacing: "0.1em", color: "var(--text-muted)", marginBottom: 16 }}>
          DEBT SUMMARY
        </div>
        <div style={{ display: "flex", gap: 40, flexWrap: "wrap" }}>
          <div>
            <div style={{ fontSize: 10, color: "var(--text-muted)", letterSpacing: "0.08em" }}>TOTAL OWED</div>
            <div style={{ fontSize: 22, color: "var(--red)", fontWeight: 600, fontFamily: "var(--font-mono, monospace)" }}>
              {fmt(totalDebt)}
            </div>
          </div>
          {totalMin > 0 && (
            <div>
              <div style={{ fontSize: 10, color: "var(--text-muted)", letterSpacing: "0.08em" }}>MONTHLY MINIMUMS</div>
              <div style={{ fontSize: 22, color: "var(--amber)", fontWeight: 600, fontFamily: "var(--font-mono, monospace)" }}>
                {fmt(totalMin)}
              </div>
            </div>
          )}
          <div>
            <div style={{ fontSize: 10, color: "var(--text-muted)", letterSpacing: "0.08em" }}>ACCOUNTS</div>
            <div style={{ fontSize: 22, color: "var(--text-primary)", fontWeight: 600 }}>
              {debts.length}
            </div>
          </div>
          <div>
            <div style={{ fontSize: 10, color: "var(--text-muted)", letterSpacing: "0.08em" }}>CREDIT CARDS</div>
            <div style={{ fontSize: 22, color: "var(--text-primary)", fontWeight: 600 }}>
              {debts.filter((d) => d.type === "credit").length}
            </div>
          </div>
          <div>
            <div style={{ fontSize: 10, color: "var(--text-muted)", letterSpacing: "0.08em" }}>LOANS</div>
            <div style={{ fontSize: 22, color: "var(--text-primary)", fontWeight: 600 }}>
              {debts.filter((d) => d.type === "loan").length}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
