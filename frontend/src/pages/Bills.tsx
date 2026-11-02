import { useEffect, useRef, useState } from "react";
import type { Bill, Subscription } from "../services/api";
import { createBill } from "../services/api";
import { useBills, useCreateBill, useUpdateBill, useDeleteBill } from "../hooks/useBills";
import { useSubscriptions } from "../hooks/useSubscriptions";
import { fmtCurrency } from "../lib/format";
import { useResponsive } from "../hooks/useIsMobile";

const LEGACY_STORAGE_KEY = "command-center-bills";

interface LegacyBill {
  id: string;
  name: string;
  amount: number | null;
}

export default function Bills() {
  const [tab, setTab] = useState<"bills" | "subscriptions">("bills");
  const { isMobile, m } = useResponsive();
  const billsQuery = useBills();
  const createMut = useCreateBill();
  const updateMut = useUpdateBill();
  const deleteMut = useDeleteBill();

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [editAmount, setEditAmount] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState("");
  const [newAmount, setNewAmount] = useState("");
  const [migrating, setMigrating] = useState(false);

  const bills = billsQuery.data ?? [];
  const migrationRef = useRef(false);

  // One-time migration: if the API has no bills but localStorage does,
  // push the local bills to the API and clear the localStorage key.
  useEffect(() => {
    if (migrationRef.current) return;
    if (!billsQuery.isSuccess || (billsQuery.data ?? []).length > 0) {
      // API already has bills — drop any stale local copy.
      if (billsQuery.isSuccess) localStorage.removeItem(LEGACY_STORAGE_KEY);
      return;
    }
    let legacy: LegacyBill[] = [];
    try {
      const saved = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (saved) legacy = JSON.parse(saved);
    } catch {
      legacy = [];
    }
    if (!Array.isArray(legacy) || legacy.length === 0) return;

    migrationRef.current = true;
    setMigrating(true);
    Promise.all(
      legacy.map((b) =>
        createBill({ name: String(b.name), amount: b.amount ?? null })
      )
    )
      .then(() => {
        localStorage.removeItem(LEGACY_STORAGE_KEY);
      })
      .finally(() => {
        setMigrating(false);
        billsQuery.refetch();
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [billsQuery.isSuccess, billsQuery.data]);

  const total = bills.reduce((sum, b) => sum + (b.amount ?? 0), 0);
  const filledCount = bills.filter((b) => b.amount != null).length;

  const startEdit = (bill: Bill) => {
    setEditingId(bill.id);
    setEditName(bill.name);
    setEditAmount(bill.amount != null ? String(bill.amount) : "");
  };

  const saveEdit = () => {
    if (editingId == null) return;
    const current = bills.find((b) => b.id === editingId);
    updateMut.mutate({
      id: editingId,
      data: {
        name: editName.trim() || current?.name,
        amount: editAmount.trim() ? parseFloat(editAmount) : null,
      },
    });
    setEditingId(null);
  };

  const cancelEdit = () => setEditingId(null);

  const removeBill = (id: number) => {
    deleteMut.mutate(id);
    if (editingId === id) setEditingId(null);
  };

  const addBill = () => {
    if (!newName.trim()) return;
    createMut.mutate({
      name: newName.trim(),
      amount: newAmount.trim() ? parseFloat(newAmount) : null,
    });
    setNewName("");
    setNewAmount("");
    setShowAdd(false);
  };

  const inputStyle: React.CSSProperties = {
    background: "var(--bg-surface)",
    border: "1px solid var(--border-default)",
    color: "var(--text-primary)",
    fontSize: 13,
    padding: "4px 8px",
    outline: "none",
    fontFamily: "inherit",
  };

  const btnStyle: React.CSSProperties = {
    fontSize: 10,
    letterSpacing: "0.08em",
    padding: m("10px 12px", "4px 10px"),
    minHeight: m(40, undefined),
    border: "1px solid var(--border-default)",
    background: "var(--bg-surface)",
    color: "var(--text-muted)",
    cursor: "pointer",
  };

  const tabStyle = (active: boolean): React.CSSProperties => ({
    fontSize: "12px",
    letterSpacing: m("0.08em", "0.15em"),
    color: active ? "var(--text-primary)" : "var(--text-muted)",
    cursor: "pointer",
    borderBottom: active ? "2px solid var(--green)" : "2px solid transparent",
    paddingBottom: "2px",
    ...(isMobile ? { padding: "10px 0 6px" } : {}),
  });

  return (
    <div>
      {/* Sub-tabs: BILLS | SUBSCRIPTIONS */}
      <div
        style={{
          padding: m("2px 12px", "8px 16px"),
          borderBottom: "1px solid var(--border-default)",
          display: "flex",
          gap: "16px",
          alignItems: "center",
        }}
      >
        <span onClick={() => setTab("bills")} style={tabStyle(tab === "bills")}>
          BILLS
        </span>
        <span style={{ color: "var(--border-default)", fontSize: "12px" }}>|</span>
        <span onClick={() => setTab("subscriptions")} style={tabStyle(tab === "subscriptions")}>
          SUBSCRIPTIONS
        </span>
      </div>

      {tab === "subscriptions" ? (
        <SubscriptionsTab isMobile={isMobile} />
      ) : (
    <div style={{ padding: m("16px 12px", "24px 32px"), maxWidth: 900 }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: m("center", "baseline"), gap: m(12, undefined), marginBottom: m(16, 24) }}>
        <div style={{ minWidth: 0 }}>
          <h1 style={{ fontSize: 13, letterSpacing: m("0.06em", "0.12em"), color: "var(--text-primary)", margin: 0, fontWeight: 500 }}>
            MONTHLY BILLS
          </h1>
          <div style={{ fontSize: 11, color: "var(--text-muted)", letterSpacing: m("0.05em", "0.08em"), marginTop: 4 }}>
            {bills.length} BILL{bills.length !== 1 ? "S" : ""} — {filledCount} WITH AMOUNTS
          </div>
        </div>
        <button
          onClick={() => setShowAdd(!showAdd)}
          style={{
            ...btnStyle,
            color: "var(--green)",
            borderColor: "rgba(5,150,105,0.3)",
            background: "rgba(5,150,105,0.08)",
            ...(isMobile ? { flexShrink: 0, whiteSpace: "nowrap" } : {}),
          }}
        >
          {showAdd ? "CANCEL" : "+ ADD BILL"}
        </button>
      </div>

      {/* Add Bill Form */}
      {showAdd && (
        <div
          style={{
            border: "1px solid rgba(5,150,105,0.3)",
            background: "rgba(5,150,105,0.04)",
            padding: m(12, 16),
            marginBottom: 20,
            display: "flex",
            gap: m(8, 12),
            alignItems: "center",
            flexWrap: m("wrap", undefined),
          }}
        >
          <input
            style={{ ...inputStyle, flex: 1, ...(isMobile ? { flexBasis: "100%", minWidth: 0, padding: "8px" } : {}) }}
            placeholder="Bill name"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addBill()}
            autoFocus
          />
          <input
            style={{ ...inputStyle, width: 120, ...(isMobile ? { flex: 1, width: "auto", minWidth: 0, padding: "8px" } : {}) }}
            placeholder="Amount"
            type="number"
            step="0.01"
            value={newAmount}
            onChange={(e) => setNewAmount(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addBill()}
          />
          <button onClick={addBill} style={{ ...btnStyle, color: "var(--green)", borderColor: "rgba(5,150,105,0.3)" }}>
            SAVE
          </button>
        </div>
      )}

      {/* Bills List */}
      <div style={{ border: "1px solid var(--border-default)", background: "var(--bg-panel)" }}>
        {/* Column header */}
        <div
          style={{
            padding: m("10px 12px", "10px 16px"),
            borderBottom: "1px solid var(--border-default)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <span style={{ fontSize: 11, letterSpacing: m("0.06em", "0.1em"), color: "var(--text-muted)" }}>BILL</span>
          <span style={{ fontSize: 11, letterSpacing: m("0.06em", "0.1em"), color: "var(--text-muted)" }}>AMOUNT</span>
        </div>

        {(billsQuery.isLoading || migrating) && (
          <div style={{ padding: "24px 16px", textAlign: "center", fontSize: 11, color: "var(--text-muted)", letterSpacing: "0.08em" }}>
            {migrating ? "MIGRATING LOCAL BILLS..." : "LOADING BILLS..."}
          </div>
        )}

        {billsQuery.isError && (
          <div style={{ padding: "24px 16px", textAlign: "center", fontSize: 11, color: "var(--red)", letterSpacing: "0.08em" }}>
            FAILED TO LOAD BILLS —{" "}
            <span style={{ cursor: "pointer", textDecoration: "underline" }} onClick={() => billsQuery.refetch()}>
              RETRY
            </span>
          </div>
        )}

        {billsQuery.isSuccess && !migrating && bills.length === 0 && (
          <div style={{ padding: "24px 16px", textAlign: "center", fontSize: 11, color: "var(--text-muted)", letterSpacing: "0.08em" }}>
            NO BILLS YET — ADD YOUR FIRST ONE
          </div>
        )}

        {bills.map((bill) => (
          <div
            key={bill.id}
            style={{
              padding: m("10px 12px", "12px 16px"),
              borderBottom: "1px solid var(--border-default)",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              ...(isMobile ? { minHeight: 44, gap: 8, flexWrap: editingId === bill.id ? "wrap" : "nowrap" } : {}),
            }}
          >
            {editingId === bill.id ? (
              <>
                <input
                  style={{ ...inputStyle, flex: 1, marginRight: 12, ...(isMobile ? { flexBasis: "100%", minWidth: 0, marginRight: 0, padding: "8px" } : {}) }}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") saveEdit();
                    if (e.key === "Escape") cancelEdit();
                  }}
                  autoFocus
                />
                <input
                  style={{ ...inputStyle, width: 120, marginRight: 12, ...(isMobile ? { flex: 1, width: "auto", minWidth: 0, marginRight: 0, padding: "8px" } : {}) }}
                  type="number"
                  step="0.01"
                  placeholder="Amount"
                  value={editAmount}
                  onChange={(e) => setEditAmount(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") saveEdit();
                    if (e.key === "Escape") cancelEdit();
                  }}
                />
                <div style={{ display: "flex", gap: 6 }}>
                  <button onClick={saveEdit} style={{ ...btnStyle, color: "var(--green)" }}>
                    SAVE
                  </button>
                  <button onClick={cancelEdit} style={btnStyle}>
                    ESC
                  </button>
                  <button
                    onClick={() => removeBill(bill.id)}
                    style={{ ...btnStyle, color: "var(--red)", borderColor: "rgba(220,38,38,0.3)" }}
                  >
                    DEL
                  </button>
                </div>
              </>
            ) : (
              <>
                <div
                  style={{ fontSize: 13, color: "var(--text-primary)", fontWeight: 500, cursor: "pointer", flex: 1, ...(isMobile ? { minWidth: 0, overflowWrap: "anywhere" } : {}) }}
                  onClick={() => startEdit(bill)}
                >
                  {bill.name.toUpperCase()}
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: m(8, 12), flexShrink: m(0, undefined) }}>
                  <span
                    style={{
                      fontSize: 14,
                      whiteSpace: m("nowrap", undefined),
                      fontFamily: "var(--font-mono, monospace)",
                      color: bill.amount != null ? "var(--text-primary)" : "var(--text-muted)",
                    }}
                  >
                    {fmtCurrency(bill.amount)}
                  </span>
                  <button
                    onClick={() => startEdit(bill)}
                    style={{ ...btnStyle, fontSize: 9, padding: m("8px 10px", "2px 8px") }}
                  >
                    EDIT
                  </button>
                </div>
              </>
            )}
          </div>
        ))}

        {/* Monthly total */}
        <div
          style={{
            padding: m("14px 12px", "14px 16px"),
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            background: "rgba(5,150,105,0.04)",
          }}
        >
          <span style={{ fontSize: 12, letterSpacing: m("0.06em", "0.1em"), color: "var(--text-primary)", fontWeight: 600 }}>
            MONTHLY TOTAL
          </span>
          <span
            style={{
              fontSize: 18,
              fontWeight: 600,
              fontFamily: "var(--font-mono, monospace)",
              color: "var(--text-primary)",
            }}
          >
            {fmtCurrency(total)}
          </span>
        </div>
      </div>
    </div>
      )}
    </div>
  );
}

// ── Subscriptions tab ───────────────────────────────────────────────

function SubscriptionsTab({ isMobile = false }: { isMobile?: boolean }) {
  const subsQuery = useSubscriptions();
  const [expandedName, setExpandedName] = useState<string | null>(null);

  const data = subsQuery.data;
  const subs = data?.subscriptions ?? []; // rendered in delivered order
  const totals = data?.totals;

  const GRID_COLUMNS = "minmax(140px, 1fr) 100px 100px 110px 110px 220px";

  const fmtDate = (d: string) => {
    const parsed = new Date(d);
    return isNaN(parsed.getTime())
      ? d
      : parsed.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }).toUpperCase();
  };

  return (
    <div>
      {/* Totals strip */}
      <div
        style={{
          padding: isMobile ? "8px 12px" : "8px 16px",
          borderBottom: "1px solid var(--border-default)",
          fontSize: "11px",
          letterSpacing: isMobile ? "0.05em" : "0.08em",
          color: "var(--text-muted)",
          display: "flex",
          gap: "6px",
          flexWrap: "wrap",
          alignItems: "baseline",
        }}
      >
        {totals ? (
          <>
            <span>
              MONTHLY <span style={{ color: "var(--text-primary)" }}>{fmtCurrency(totals.monthly)}</span>
            </span>
            <span>·</span>
            <span>
              ANNUAL <span style={{ color: "var(--text-primary)" }}>{fmtCurrency(totals.annual)}</span>
            </span>
            <span>·</span>
            <span>
              <span style={{ color: "var(--text-primary)" }}>{totals.count}</span> ACTIVE
            </span>
            <span>·</span>
            <span>
              <span style={{ color: totals.price_increases > 0 ? "var(--amber)" : "var(--text-primary)" }}>
                {totals.price_increases}
              </span>{" "}
              PRICE INCREASES
            </span>
            <span>·</span>
            <span>
              <span style={{ color: totals.new_count > 0 ? "var(--green)" : "var(--text-primary)" }}>
                {totals.new_count}
              </span>{" "}
              NEW
            </span>
          </>
        ) : (
          <span>{subsQuery.isLoading ? "SCANNING TRANSACTIONS..." : "—"}</span>
        )}
      </div>

      {/* Table header (hidden on mobile — rows become two-line blocks) */}
      {!isMobile && (
      <div
        style={{
          background: "var(--bg-panel)",
          padding: "5px 16px",
          borderBottom: "1px solid var(--border-default)",
          display: "grid",
          gridTemplateColumns: GRID_COLUMNS,
          gap: "8px",
          fontSize: "11px",
          letterSpacing: "0.1em",
          color: "var(--text-muted)",
        }}
      >
        <span>NAME</span>
        <span>CADENCE</span>
        <span>AMOUNT</span>
        <span>MONTHLY EST</span>
        <span>LAST CHARGED</span>
        <span></span>
      </div>
      )}

      {subsQuery.isLoading ? (
        <div style={{ padding: "40px 16px", textAlign: "center", color: "var(--text-muted)", fontSize: "12px", letterSpacing: "0.08em" }}>
          DETECTING SUBSCRIPTIONS...
        </div>
      ) : subsQuery.isError ? (
        <div style={{ padding: "40px 16px", textAlign: "center", fontSize: "12px", color: "var(--red)", letterSpacing: "0.08em" }}>
          FAILED TO LOAD SUBSCRIPTIONS —{" "}
          <span style={{ cursor: "pointer", textDecoration: "underline" }} onClick={() => subsQuery.refetch()}>
            RETRY
          </span>
        </div>
      ) : subs.length === 0 ? (
        <div style={{ padding: "40px 16px", textAlign: "center", color: "var(--text-muted)", fontSize: "12px", letterSpacing: "0.08em" }}>
          NO RECURRING SUBSCRIPTIONS DETECTED YET
        </div>
      ) : (
        subs.map((s) => (
          <SubscriptionRow
            key={s.name}
            sub={s}
            gridColumns={GRID_COLUMNS}
            isMobile={isMobile}
            expanded={expandedName === s.name}
            onToggle={() => setExpandedName(expandedName === s.name ? null : s.name)}
            fmtDate={fmtDate}
          />
        ))
      )}
    </div>
  );
}

function SubscriptionRow({
  sub,
  gridColumns,
  expanded,
  onToggle,
  fmtDate,
  isMobile = false,
}: {
  sub: Subscription;
  gridColumns: string;
  isMobile?: boolean;
  expanded: boolean;
  onToggle: () => void;
  fmtDate: (d: string) => string;
}) {
  const pc = sub.price_change;
  const pctSevere = pc != null && pc.pct > 20;
  const chipColor = pctSevere ? "var(--red)" : "var(--amber)";
  const chipBorder = pctSevere ? "var(--border-red)" : "var(--border-amber)";
  // Most recent charges first, keep it light.
  const lastCharges = [...sub.history].slice(-8).reverse();

  const chips = (
    <>
      {pc && (
        <span
          style={{
            fontSize: "11px",
            padding: "1px 6px",
            color: chipColor,
            border: `1px solid ${chipBorder}`,
            letterSpacing: "0.03em",
            whiteSpace: "nowrap",
          }}
        >
          ▲ {fmtCurrency(pc.from)}→{fmtCurrency(pc.to)} (+{pc.pct}%)
        </span>
      )}
      {sub.is_new && (
        <span
          style={{
            fontSize: "11px",
            padding: "1px 6px",
            color: "var(--green)",
            border: "1px solid var(--border-active)",
            letterSpacing: isMobile ? "0.05em" : "0.08em",
          }}
        >
          NEW
        </span>
      )}
    </>
  );

  return (
    <div style={{ borderBottom: "1px solid var(--border-subtle)" }}>
      {isMobile ? (
      <div
        onClick={onToggle}
        style={{
          padding: "10px 12px",
          minHeight: 44,
          boxSizing: "border-box",
          cursor: "pointer",
          background: expanded ? "var(--bg-panel)" : "transparent",
          fontSize: "12px",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "8px" }}>
          <span style={{ color: "var(--text-primary)", display: "flex", alignItems: "baseline", gap: "6px", minWidth: 0, overflowWrap: "anywhere" }}>
            <span style={{ color: "var(--text-muted)" }}>{expanded ? "▾" : "▸"}</span>
            {sub.name.toUpperCase()}
          </span>
          <span style={{ color: "var(--text-primary)", whiteSpace: "nowrap", flexShrink: 0 }}>{fmtCurrency(sub.current_amount)}</span>
        </div>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: "4px 6px",
            marginTop: "4px",
            paddingLeft: "16px",
            fontSize: "11px",
            color: "var(--text-muted)",
            letterSpacing: "0.04em",
          }}
        >
          <span>{sub.cadence.toUpperCase()}</span>
          <span>·</span>
          <span style={{ whiteSpace: "nowrap" }}>{fmtCurrency(sub.monthly_cost_estimate)}/MO</span>
          <span>·</span>
          <span style={{ whiteSpace: "nowrap" }}>{fmtDate(sub.last_charged)}</span>
          {chips}
        </div>
      </div>
      ) : (
      <div
        onClick={onToggle}
        style={{
          padding: "7px 16px",
          display: "grid",
          gridTemplateColumns: gridColumns,
          gap: "8px",
          fontSize: "11px",
          alignItems: "center",
          cursor: "pointer",
          background: expanded ? "var(--bg-panel)" : "transparent",
        }}
      >
        <span style={{ color: "var(--text-primary)", display: "flex", alignItems: "center", gap: "6px" }}>
          <span style={{ color: "var(--text-muted)" }}>{expanded ? "▾" : "▸"}</span>
          {sub.name.toUpperCase()}
        </span>
        <span style={{ color: "var(--text-muted)", letterSpacing: "0.05em" }}>{sub.cadence.toUpperCase()}</span>
        <span style={{ color: "var(--text-primary)" }}>{fmtCurrency(sub.current_amount)}</span>
        <span style={{ color: "var(--text-primary)" }}>{fmtCurrency(sub.monthly_cost_estimate)}</span>
        <span style={{ color: "var(--text-muted)" }}>{fmtDate(sub.last_charged)}</span>
        <span style={{ display: "flex", gap: "6px", justifyContent: "flex-end", flexWrap: "wrap" }}>
          {chips}
        </span>
      </div>
      )}

      {expanded && (
        <div style={{ padding: isMobile ? "4px 12px 10px 28px" : "6px 16px 10px 38px", background: "var(--bg-panel)" }}>
          <div
            style={{
              display: "flex",
              flexWrap: isMobile ? "wrap" : undefined,
              gap: isMobile ? "4px 12px" : "16px",
              fontSize: "11px",
              color: "var(--text-muted)",
              letterSpacing: "0.05em",
              marginBottom: "6px",
            }}
          >
            <span>CATEGORY: {sub.category.toUpperCase()}</span>
            <span>FIRST SEEN: {fmtDate(sub.first_seen)}</span>
            <span>CHARGED ×{sub.times_charged}</span>
            <span>ANNUAL EST: {fmtCurrency(sub.annual_cost_estimate)}</span>
          </div>
          {lastCharges.length === 0 ? (
            <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>NO CHARGE HISTORY</div>
          ) : (
            <div style={{ maxWidth: "320px" }}>
              {lastCharges.map((h, i) => (
                <div
                  key={`${h.date}-${i}`}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    fontSize: "11px",
                    padding: "2px 0",
                    borderBottom: i < lastCharges.length - 1 ? "1px solid var(--border-subtle)" : "none",
                  }}
                >
                  <span style={{ color: "var(--text-muted)" }}>{fmtDate(h.date)}</span>
                  <span style={{ color: "var(--text-primary)" }}>{fmtCurrency(h.amount)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
