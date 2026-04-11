import { useState, useEffect } from "react";

interface Bill {
  id: string;
  name: string;
  amount: number | null;
}

const DEFAULT_BILLS: Bill[] = [
  { id: "rent", name: "Rent", amount: 2230 },
  { id: "light", name: "Light Bill", amount: null },
  { id: "wifi", name: "Wifi", amount: null },
  { id: "apple-cloud", name: "Apple Cloud", amount: 9.99 },
  { id: "crunchyroll", name: "Crunchy Roll", amount: 13.99 },
  { id: "storage", name: "Storage Unit", amount: 132 },
  { id: "phone", name: "Phone Bill", amount: 370 },
  { id: "apple-music", name: "Apple Music", amount: 10.99 },
  { id: "x", name: "X", amount: 11.0 },
  { id: "paramount", name: "Paramount +", amount: 9.53 },
  { id: "amex-platinum", name: "Amex Platinum", amount: 160 },
  { id: "amex-gold", name: "Amex Gold", amount: 50 },
  { id: "chase", name: "Chase", amount: 380 },
  { id: "patreon", name: "Patreon", amount: 10.6 },
];

const STORAGE_KEY = "command-center-bills";

function loadBills(): Bill[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return JSON.parse(saved);
  } catch {}
  return DEFAULT_BILLS;
}

function saveBills(bills: Bill[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(bills));
}

const fmt = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n);

export default function Bills() {
  const [bills, setBills] = useState<Bill[]>(loadBills);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editAmount, setEditAmount] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState("");
  const [newAmount, setNewAmount] = useState("");

  useEffect(() => {
    saveBills(bills);
  }, [bills]);

  const total = bills.reduce((sum, b) => sum + (b.amount ?? 0), 0);
  const filledCount = bills.filter((b) => b.amount != null).length;

  const startEdit = (bill: Bill) => {
    setEditingId(bill.id);
    setEditName(bill.name);
    setEditAmount(bill.amount != null ? String(bill.amount) : "");
  };

  const saveEdit = () => {
    if (!editingId) return;
    setBills((prev) =>
      prev.map((b) =>
        b.id === editingId
          ? { ...b, name: editName.trim() || b.name, amount: editAmount.trim() ? parseFloat(editAmount) : null }
          : b
      )
    );
    setEditingId(null);
  };

  const cancelEdit = () => setEditingId(null);

  const deleteBill = (id: string) => {
    setBills((prev) => prev.filter((b) => b.id !== id));
    if (editingId === id) setEditingId(null);
  };

  const addBill = () => {
    if (!newName.trim()) return;
    const id = `bill-${Date.now()}`;
    setBills((prev) => [...prev, { id, name: newName.trim(), amount: newAmount.trim() ? parseFloat(newAmount) : null }]);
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
                    onClick={() => deleteBill(bill.id)}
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
                    {bill.amount != null ? fmt(bill.amount) : "—"}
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

        {/* Total */}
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
            TOTAL
          </span>
          <span
            style={{
              fontSize: 18,
              fontWeight: 600,
              fontFamily: "var(--font-mono, monospace)",
              color: "var(--text-primary)",
            }}
          >
            {fmt(total)}
          </span>
        </div>
      </div>
    </div>
  );
}
