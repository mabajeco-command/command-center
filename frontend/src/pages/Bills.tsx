import { useEffect, useRef, useState } from "react";
import type { Bill } from "../services/api";
import { createBill } from "../services/api";
import { useBills, useCreateBill, useUpdateBill, useDeleteBill } from "../hooks/useBills";
import { fmtCurrency } from "../lib/format";

const LEGACY_STORAGE_KEY = "command-center-bills";

interface LegacyBill {
  id: string;
  name: string;
  amount: number | null;
}

export default function Bills() {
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
    padding: "4px 10px",
    border: "1px solid var(--border-default)",
    background: "var(--bg-surface)",
    color: "var(--text-muted)",
    cursor: "pointer",
  };

  return (
    <div style={{ padding: "24px 32px", maxWidth: 900 }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 24 }}>
        <div>
          <h1 style={{ fontSize: 13, letterSpacing: "0.12em", color: "var(--text-primary)", margin: 0, fontWeight: 500 }}>
            MONTHLY BILLS
          </h1>
          <div style={{ fontSize: 11, color: "var(--text-muted)", letterSpacing: "0.08em", marginTop: 4 }}>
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
            padding: 16,
            marginBottom: 20,
            display: "flex",
            gap: 12,
            alignItems: "center",
          }}
        >
          <input
            style={{ ...inputStyle, flex: 1 }}
            placeholder="Bill name"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addBill()}
            autoFocus
          />
          <input
            style={{ ...inputStyle, width: 120 }}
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
            padding: "10px 16px",
            borderBottom: "1px solid var(--border-default)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <span style={{ fontSize: 11, letterSpacing: "0.1em", color: "var(--text-muted)" }}>BILL</span>
          <span style={{ fontSize: 11, letterSpacing: "0.1em", color: "var(--text-muted)" }}>AMOUNT</span>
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
              padding: "12px 16px",
              borderBottom: "1px solid var(--border-default)",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            {editingId === bill.id ? (
              <>
                <input
                  style={{ ...inputStyle, flex: 1, marginRight: 12 }}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") saveEdit();
                    if (e.key === "Escape") cancelEdit();
                  }}
                  autoFocus
                />
                <input
                  style={{ ...inputStyle, width: 120, marginRight: 12 }}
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
                  style={{ fontSize: 13, color: "var(--text-primary)", fontWeight: 500, cursor: "pointer", flex: 1 }}
                  onClick={() => startEdit(bill)}
                >
                  {bill.name.toUpperCase()}
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <span
                    style={{
                      fontSize: 14,
                      fontFamily: "var(--font-mono, monospace)",
                      color: bill.amount != null ? "var(--text-primary)" : "var(--text-muted)",
                    }}
                  >
                    {fmtCurrency(bill.amount)}
                  </span>
                  <button
                    onClick={() => startEdit(bill)}
                    style={{ ...btnStyle, fontSize: 9, padding: "2px 8px" }}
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
            padding: "14px 16px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            background: "rgba(5,150,105,0.04)",
          }}
        >
          <span style={{ fontSize: 12, letterSpacing: "0.1em", color: "var(--text-primary)", fontWeight: 600 }}>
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
  );
}
