import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { useBusinessSummary, useBusinessContractors, useBusinessPnl } from "../hooks/useBusiness";
import { fmtCurrency } from "../lib/format";
import type { BusinessContractor } from "../services/api";
import { useResponsive } from "../hooks/useIsMobile";

// Business summary/contractor figures arrive in CENTS; /business/pnl is dollars.
const fromCents = (cents: number) => cents / 100;

const NEEDS_1099_THRESHOLD = 600; // $600 — 1099-NEC reporting threshold

function monthLabel(month: string): string {
  // "2026-03" → "MAR"
  const [y, m] = month.split("-").map(Number);
  if (!y || !m) return month.toUpperCase();
  return new Date(y, m - 1, 1)
    .toLocaleDateString("en-US", { month: "short" })
    .toUpperCase();
}

// ── Shared bits ────────────────────────────────────────────────────

function PanelHeader({
  title,
  right,
  rightColor,
}: {
  title: string;
  right?: string;
  rightColor?: string;
}) {
  const { isMobile, m } = useResponsive();
  return (
    <div
      style={{
        background: "var(--bg-panel)",
        borderBottom: "1px solid var(--border-default)",
        padding: m("8px 12px", "5px 12px"),
        fontSize: "11px",
        letterSpacing: m("0.06em", "0.15em"),
        color: "var(--text-muted)",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        ...(isMobile ? { flexWrap: "wrap" as const, gap: "4px 12px" } : {}),
      }}
    >
      <span>{title}</span>
      {right && <span style={{ color: rightColor || "var(--green)" }}>{right}</span>}
    </div>
  );
}

function SectionLoading({ label }: { label: string }) {
  return (
    <div style={{ padding: "20px 0", color: "var(--text-muted)", fontSize: "12px", textAlign: "center" }}>
      FETCHING {label}...
    </div>
  );
}

function SectionError({ label }: { label: string }) {
  return (
    <div style={{ padding: "20px 0", color: "var(--red)", fontSize: "12px", textAlign: "center" }}>
      ERROR: FAILED TO LOAD {label}
    </div>
  );
}

function EmptyNote({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        padding: "20px 12px",
        color: "var(--text-muted)",
        fontSize: "12px",
        textAlign: "center",
        lineHeight: "1.6",
      }}
    >
      {children}
    </div>
  );
}

function MetricCell({
  label,
  value,
  sub,
  color,
  noBorder,
  isError,
  mobileNoBorder,
  mobileBottomBorder,
}: {
  label: string;
  value: string;
  sub?: string;
  color: string;
  noBorder?: boolean;
  isError?: boolean;
  /** Mobile 2x2 grid: right-column cells drop the right border. */
  mobileNoBorder?: boolean;
  /** Mobile 2x2 grid: top-row cells get a bottom border. */
  mobileBottomBorder?: boolean;
}) {
  const { isMobile, m } = useResponsive();
  const hideRight = isMobile ? mobileNoBorder : noBorder;
  return (
    <div
      style={{
        borderRight: hideRight ? "none" : "1px solid var(--border-default)",
        padding: m("10px 12px", "10px 14px"),
        ...(isMobile
          ? { minWidth: 0, borderBottom: mobileBottomBorder ? "1px solid var(--border-default)" : "none" }
          : {}),
      }}
    >
      <div
        style={{
          fontSize: "11px",
          color: "var(--text-muted)",
          letterSpacing: m("0.06em", "0.12em"),
          marginBottom: "4px",
        }}
      >
        {label}
      </div>
      {isError ? (
        <div style={{ fontSize: "12px", color: "var(--red)" }}>ERROR</div>
      ) : (
        <div style={{ fontSize: m("19px", "22px"), letterSpacing: "0.02em", color, whiteSpace: m("nowrap", undefined) }}>{value}</div>
      )}
      {!isError && sub && (
        <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "2px", letterSpacing: m("0.04em", "0.08em") }}>
          {sub}
        </div>
      )}
    </div>
  );
}

function CountCell({
  label,
  value,
  color,
  noBorder,
  mobileNoBorder,
  mobileBottomBorder,
}: {
  label: string;
  value: number;
  color: string;
  noBorder?: boolean;
  mobileNoBorder?: boolean;
  mobileBottomBorder?: boolean;
}) {
  const { isMobile, m } = useResponsive();
  const hideRight = isMobile ? mobileNoBorder : noBorder;
  return (
    <div
      style={{
        borderRight: hideRight ? "none" : "1px solid var(--border-subtle)",
        padding: "8px 12px",
        ...(isMobile
          ? { minWidth: 0, borderBottom: mobileBottomBorder ? "1px solid var(--border-subtle)" : "none" }
          : {}),
      }}
    >
      <div style={{ fontSize: "10px", color: "var(--text-muted)", letterSpacing: m("0.05em", "0.1em"), marginBottom: "3px" }}>
        {label}
      </div>
      <div style={{ fontSize: "18px", color }}>{value}</div>
    </div>
  );
}

const tooltipStyle: React.CSSProperties = {
  backgroundColor: "var(--bg-dropdown)",
  border: "1px solid var(--border-default)",
  fontSize: "11px",
};

// ── Main Page ──────────────────────────────────────────────────────

export default function Business() {
  const summary = useBusinessSummary();
  const contractors = useBusinessContractors();
  const pnl = useBusinessPnl();
  const { isMobile, m } = useResponsive();

  const s = summary.data;
  const p = pnl.data;

  const businessCash = p?.accounts.reduce((sum, a) => sum + a.balance, 0) ?? 0;

  const revenueChartData = (s?.revenue_by_month ?? []).slice(-6).map((m) => ({
    month: monthLabel(m.month),
    membership: fromCents(m.membership_cents),
    one_off: fromCents(m.one_off_cents),
  }));

  const pnlChartData = (p?.monthly ?? []).slice(-6).map((m) => ({
    month: monthLabel(m.month),
    income: m.income,
    expenses: m.expenses,
  }));

  const dbUnreachable = summary.isSuccess && s !== undefined && !s.available;

  return (
    <div>
      {/* ── DB unreachable banner ─────────────────────────────────── */}
      {dbUnreachable && (
        <div
          style={{
            padding: "6px 12px",
            fontSize: "11px",
            letterSpacing: m("0.05em", "0.1em"),
            color: "var(--amber)",
            background: "var(--bg-amber)",
            ...(isMobile ? { overflowWrap: "anywhere" as const } : {}),
            borderBottom: "1px solid var(--border-amber)",
          }}
        >
          [!] HOMEWICK DB UNREACHABLE{s?.error ? ` — ${s.error.toUpperCase()}` : ""}
        </div>
      )}

      {/* ── Metric Grid (4 columns) ───────────────────────────────── */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: m("minmax(0, 1fr) minmax(0, 1fr)", "1fr 1fr 1fr 1fr"),
          borderBottom: "1px solid var(--border-default)",
        }}
      >
        <MetricCell
          mobileBottomBorder
          label="MRR"
          value={summary.isLoading ? "..." : s && s.available ? fmtCurrency(fromCents(s.mrr_cents)) : "—"}
          sub="MONTHLY RECURRING"
          color="var(--green)"
          isError={summary.isError}
        />
        <MetricCell
          mobileNoBorder
          mobileBottomBorder
          label="ACTIVE MEMBERS"
          value={summary.isLoading ? "..." : s && s.available ? String(s.active_members) : "—"}
          sub={s && s.available ? `+${s.new_members_this_month} THIS MONTH` : undefined}
          color="var(--text-primary)"
          isError={summary.isError}
        />
        <MetricCell
          label="YTD REVENUE"
          value={summary.isLoading ? "..." : s && s.available ? fmtCurrency(fromCents(s.ytd_revenue_cents)) : "—"}
          color="var(--amber)"
          isError={summary.isError}
        />
        <MetricCell
          label="BUSINESS CASH"
          value={pnl.isLoading ? "..." : p ? (p.has_business_accounts ? fmtCurrency(businessCash) : "—") : "—"}
          sub={p && !p.has_business_accounts ? "NO ACCOUNT TAGGED" : undefined}
          color="var(--blue)"
          noBorder
          mobileNoBorder
          isError={pnl.isError}
        />
      </div>

      {/* ── Body: Members + Contractors ───────────────────────────── */}
      <div style={{ display: "grid", gridTemplateColumns: m("minmax(0, 1fr)", "1fr 1fr") }}>
        {/* HOMEWICK // MEMBERS */}
        <div style={isMobile ? { borderBottom: "1px solid var(--border-default)", minWidth: 0 } : { borderRight: "1px solid var(--border-default)" }}>
          <PanelHeader
            title="HOMEWICK // MEMBERS"
            right={s && s.available ? `${s.active_members} ACTIVE` : ""}
          />
          {summary.isLoading ? (
            <SectionLoading label="MEMBERS" />
          ) : summary.isError ? (
            <SectionError label="MEMBERS" />
          ) : s && !s.available ? (
            <EmptyNote>MEMBER DATA UNAVAILABLE — HOMEWICK DB UNREACHABLE</EmptyNote>
          ) : s ? (
            <>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: m("minmax(0, 1fr) minmax(0, 1fr)", "1fr 1fr 1fr 1fr"),
                  borderBottom: "1px solid var(--border-subtle)",
                }}
              >
                <CountCell label="ACTIVE" value={s.active_members} color="var(--green)" mobileBottomBorder />
                <CountCell label="PAUSED" value={s.paused_members} color="var(--amber)" mobileNoBorder mobileBottomBorder />
                <CountCell label="PENDING CANCEL" value={s.pending_cancellation} color="var(--amber-dark)" />
                <CountCell label="CANCELED" value={s.canceled_members} color="var(--red)" noBorder mobileNoBorder />
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  padding: "6px 12px",
                  fontSize: "11px",
                  borderBottom: "1px solid var(--border-subtle)",
                }}
              >
                <span style={{ color: "var(--text-muted)", letterSpacing: m("0.05em", "0.1em") }}>NEW THIS MONTH</span>
                <span style={{ color: s.new_members_this_month > 0 ? "var(--green)" : "var(--text-primary)" }}>
                  {s.new_members_this_month > 0 ? `▲ ${s.new_members_this_month}` : s.new_members_this_month}
                </span>
              </div>
              <div style={{ padding: "6px 12px 0", fontSize: "10px", letterSpacing: m("0.06em", "0.12em"), color: "var(--text-muted)" }}>
                REVENUE // LAST 6 MONTHS
              </div>
              {revenueChartData.length > 0 ? (
                <div style={{ padding: "8px 12px 12px" }}>
                  <ResponsiveContainer width="100%" height={170}>
                    <BarChart data={revenueChartData}>
                      <XAxis
                        dataKey="month"
                        tick={{ fill: "var(--text-muted)", fontSize: 10 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fill: "var(--text-muted)", fontSize: 9 }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(v: number) => `$${v.toLocaleString()}`}
                        width={50}
                      />
                      <Tooltip
                        cursor={{ fill: "var(--bg-hover)" }}
                        contentStyle={tooltipStyle}
                        formatter={(value: number) => [fmtCurrency(value), ""]}
                      />
                      <Legend wrapperStyle={{ fontSize: "10px" }} />
                      <Bar dataKey="membership" stackId="rev" fill="var(--green)" name="Membership" />
                      <Bar dataKey="one_off" stackId="rev" fill="var(--amber)" name="One-off" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <EmptyNote>NO REVENUE RECORDED YET — CHART APPEARS AFTER FIRST PAYMENT</EmptyNote>
              )}
            </>
          ) : null}
        </div>

        {/* CONTRACTORS // 1099 */}
        <div style={isMobile ? { minWidth: 0 } : undefined}>
          <PanelHeader
            title="CONTRACTORS // 1099"
            right={
              contractors.data?.available
                ? `${contractors.data.contractors.filter((c) => c.is_active).length} ACTIVE`
                : ""
            }
          />
          {contractors.isLoading ? (
            <SectionLoading label="CONTRACTORS" />
          ) : contractors.isError ? (
            <SectionError label="CONTRACTORS" />
          ) : contractors.data && !contractors.data.available ? (
            <EmptyNote>CONTRACTOR DATA UNAVAILABLE — HOMEWICK DB UNREACHABLE</EmptyNote>
          ) : contractors.data ? (
            contractors.data.contractors.length === 0 ? (
              <EmptyNote>NO CONTRACTORS YET</EmptyNote>
            ) : (
              <>
                {/* Header row (desktop only; mobile rows are self-labelled cards) */}
                {!isMobile && <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1.4fr 0.9fr 0.6fr 1fr 1fr 1.1fr",
                    gap: "8px",
                    padding: "5px 12px",
                    fontSize: "10px",
                    letterSpacing: "0.1em",
                    color: "var(--text-muted)",
                    borderBottom: "1px solid var(--border-subtle)",
                  }}
                >
                  <span>NAME</span>
                  <span>STATUS</span>
                  <span style={{ textAlign: "right" }}>PAY %</span>
                  <span style={{ textAlign: "right" }}>YTD PAID</span>
                  <span style={{ textAlign: "right" }}>UNPAID</span>
                  <span style={{ textAlign: "right" }}>1099</span>
                </div>}
                {contractors.data.contractors.map((c) => (
                  <ContractorRow key={c.id} contractor={c} />
                ))}
                {/* Footer */}
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    padding: "7px 12px",
                    fontSize: "11px",
                    borderBottom: "1px solid var(--border-subtle)",
                    ...(isMobile ? { flexDirection: "column" as const, gap: "4px" } : {}),
                  }}
                >
                  <span style={{ color: "var(--text-muted)", letterSpacing: m("0.05em", "0.08em") }}>
                    TOTAL YTD CONTRACTOR PAY{" "}
                    <span style={{ color: "var(--text-primary)" }}>
                      {fmtCurrency(fromCents(contractors.data.total_ytd_paid_cents))}
                    </span>
                  </span>
                  <span
                    style={{
                      color: contractors.data.count_needing_1099 > 0 ? "var(--amber)" : "var(--text-muted)",
                      letterSpacing: "0.05em",
                    }}
                  >
                    {contractors.data.count_needing_1099} CONTRACTOR
                    {contractors.data.count_needing_1099 === 1 ? "" : "S"} NEED
                    {contractors.data.count_needing_1099 === 1 ? "S" : ""} A 1099-NEC THIS YEAR
                  </span>
                </div>
              </>
            )
          ) : null}
        </div>
      </div>

      {/* ── BUSINESS P&L ──────────────────────────────────────────── */}
      <div style={{ borderTop: "1px solid var(--border-default)" }}>
        <PanelHeader
          title="BUSINESS P&L"
          right={p?.has_business_accounts ? `${p.accounts.length} ACCOUNT${p.accounts.length === 1 ? "" : "S"} TAGGED` : ""}
        />
        {pnl.isLoading ? (
          <SectionLoading label="P&L" />
        ) : pnl.isError ? (
          <SectionError label="P&L" />
        ) : p && !p.has_business_accounts ? (
          <EmptyNote>
            NO BUSINESS BANK ACCOUNT TAGGED.
            <br />
            Link it via CONNECT ACCOUNT on the Accounts page, then flag it BUSINESS in Settings.
          </EmptyNote>
        ) : p ? (
          <div style={{ display: "grid", gridTemplateColumns: m("minmax(0, 1fr)", "1fr 1fr") }}>
            {/* Left: MTD stats + chart */}
            <div style={isMobile ? { borderBottom: "1px solid var(--border-default)", minWidth: 0 } : { borderRight: "1px solid var(--border-default)" }}>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: m("repeat(3, minmax(0, 1fr))", "1fr 1fr 1fr"),
                  borderBottom: "1px solid var(--border-subtle)",
                }}
              >
                <div style={{ padding: m("8px 10px", "8px 12px"), borderRight: "1px solid var(--border-subtle)" }}>
                  <div style={{ fontSize: "10px", color: "var(--text-muted)", letterSpacing: m("0.05em", "0.1em"), marginBottom: "3px" }}>
                    MTD IN
                  </div>
                  <div style={{ fontSize: m("14px", "16px"), color: "var(--green)", whiteSpace: m("nowrap", undefined) }}>{fmtCurrency(p.mtd_income)}</div>
                </div>
                <div style={{ padding: m("8px 10px", "8px 12px"), borderRight: "1px solid var(--border-subtle)" }}>
                  <div style={{ fontSize: "10px", color: "var(--text-muted)", letterSpacing: m("0.05em", "0.1em"), marginBottom: "3px" }}>
                    MTD OUT
                  </div>
                  <div style={{ fontSize: m("14px", "16px"), color: "var(--red)", whiteSpace: m("nowrap", undefined) }}>{fmtCurrency(p.mtd_expenses)}</div>
                </div>
                <div style={{ padding: m("8px 10px", "8px 12px") }}>
                  <div style={{ fontSize: "10px", color: "var(--text-muted)", letterSpacing: m("0.05em", "0.1em"), marginBottom: "3px" }}>
                    MTD NET
                  </div>
                  <div style={{ fontSize: m("14px", "16px"), color: p.mtd_net >= 0 ? "var(--green)" : "var(--red)", whiteSpace: m("nowrap", undefined) }}>
                    {fmtCurrency(p.mtd_net)}
                  </div>
                </div>
              </div>
              <div style={{ padding: "6px 12px 0", fontSize: "10px", letterSpacing: m("0.06em", "0.12em"), color: "var(--text-muted)" }}>
                INCOME VS EXPENSES // LAST 6 MONTHS
              </div>
              {pnlChartData.length > 0 ? (
                <div style={{ padding: "8px 12px 12px" }}>
                  <ResponsiveContainer width="100%" height={150}>
                    <BarChart data={pnlChartData}>
                      <XAxis
                        dataKey="month"
                        tick={{ fill: "var(--text-muted)", fontSize: 10 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fill: "var(--text-muted)", fontSize: 9 }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(v: number) => `$${v.toLocaleString()}`}
                        width={50}
                      />
                      <Tooltip
                        cursor={{ fill: "var(--bg-hover)" }}
                        contentStyle={tooltipStyle}
                        formatter={(value: number) => [fmtCurrency(value), ""]}
                      />
                      <Legend wrapperStyle={{ fontSize: "10px" }} />
                      <Bar dataKey="income" fill="var(--green)" name="Income" />
                      <Bar dataKey="expenses" fill="var(--red)" name="Expenses" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <EmptyNote>NO MONTHLY ACTIVITY YET</EmptyNote>
              )}
            </div>

            {/* Right: recent business transactions */}
            <div style={isMobile ? { minWidth: 0 } : undefined}>
              <div
                style={{
                  padding: "6px 12px",
                  fontSize: "10px",
                  letterSpacing: m("0.06em", "0.12em"),
                  color: "var(--text-muted)",
                  borderBottom: "1px solid var(--border-subtle)",
                }}
              >
                RECENT BUSINESS TRANSACTIONS
              </div>
              {p.recent.length === 0 ? (
                <EmptyNote>NO BUSINESS TRANSACTIONS YET</EmptyNote>
              ) : (
                <div style={{ padding: "0 12px" }}>
                  {p.recent.map((t) => (
                    <div
                      key={t.id}
                      style={{
                        borderBottom: "1px solid var(--border-subtle)",
                        padding: "6px 0",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        ...(isMobile ? { gap: "10px", minHeight: "40px" } : {}),
                      }}
                    >
                      <div style={isMobile ? { minWidth: 0, overflowWrap: "anywhere" } : undefined}>
                        <div style={{ fontSize: "13px", color: "var(--text-primary)" }}>{t.name}</div>
                        <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                          {new Date(t.date + "T00:00:00").toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                          })}
                          {t.category && ` · ${t.category}`}
                        </div>
                      </div>
                      <span
                        style={{
                          fontSize: "13px",
                          color: t.amount < 0 ? "var(--green)" : "var(--red)",
                          whiteSpace: m("nowrap", undefined),
                        }}
                      >
                        {t.amount < 0 ? "+" : "-"}
                        {fmtCurrency(Math.abs(t.amount))}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

// ── Contractor row ─────────────────────────────────────────────────

function ContractorRow({ contractor: c }: { contractor: BusinessContractor }) {
  const ytdPaid = fromCents(c.ytd_paid_cents);
  const { isMobile } = useResponsive();

  const badge1099 = c.needs_1099 ? (
    <span
      style={{
        justifySelf: "end",
        fontSize: "9px",
        letterSpacing: isMobile ? "0.05em" : "0.1em",
        padding: "2px 5px",
        color: "var(--amber)",
        border: "1px solid var(--border-amber)",
        background: "var(--bg-amber)",
        ...(isMobile ? { whiteSpace: "nowrap" as const } : {}),
      }}
    >
      1099 REQUIRED
    </span>
  ) : (
    <span
      style={{
        textAlign: "right",
        fontSize: "10px",
        color: "var(--text-muted)",
        letterSpacing: "0.05em",
        ...(isMobile ? { whiteSpace: "nowrap" as const } : {}),
      }}
      title={`${fmtCurrency(ytdPaid)} paid toward the $${NEEDS_1099_THRESHOLD} 1099-NEC threshold`}
    >
      {fmtCurrency(ytdPaid, { decimals: 0 })} / ${NEEDS_1099_THRESHOLD}
    </span>
  );

  if (isMobile) {
    // Two-line card: name + YTD paid, then status · pay % · unpaid + 1099 status.
    return (
      <div style={{ padding: "8px 12px", borderBottom: "1px solid var(--border-subtle)", minHeight: "40px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "10px" }}>
          <span style={{ fontSize: "13px", color: "var(--text-primary)", minWidth: 0, overflowWrap: "anywhere" }}>
            {c.name}
          </span>
          <span style={{ fontSize: "13px", color: "var(--text-primary)", whiteSpace: "nowrap" }}>
            {fmtCurrency(ytdPaid)} <span style={{ fontSize: "10px", color: "var(--text-muted)" }}>YTD</span>
          </span>
        </div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "10px",
            marginTop: "4px",
            fontSize: "11px",
            letterSpacing: "0.05em",
          }}
        >
          <span style={{ color: "var(--text-muted)", minWidth: 0 }}>
            <span style={{ color: c.is_active ? "var(--green)" : "var(--text-muted)" }}>
              {c.is_active ? "ACTIVE" : "INACTIVE"}
            </span>
            {" · "}
            {c.pay_percent !== null ? `${c.pay_percent}%` : "—"} PAY
            {" · "}
            <span style={{ color: c.unpaid_cents > 0 ? "var(--amber)" : "var(--text-muted)", whiteSpace: "nowrap" }}>
              {fmtCurrency(fromCents(c.unpaid_cents))} UNPAID
            </span>
          </span>
          {badge1099}
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "1.4fr 0.9fr 0.6fr 1fr 1fr 1.1fr",
        gap: "8px",
        padding: "7px 12px",
        fontSize: "12px",
        borderBottom: "1px solid var(--border-subtle)",
        alignItems: "center",
      }}
    >
      <span style={{ color: "var(--text-primary)" }}>{c.name}</span>
      <span
        style={{
          color: c.is_active ? "var(--green)" : "var(--text-muted)",
          fontSize: "10px",
          letterSpacing: "0.1em",
        }}
      >
        {c.is_active ? "ACTIVE" : "INACTIVE"}
      </span>
      <span style={{ textAlign: "right", color: "var(--text-primary)" }}>
        {c.pay_percent !== null ? `${c.pay_percent}%` : "—"}
      </span>
      <span style={{ textAlign: "right", color: "var(--text-primary)" }}>{fmtCurrency(ytdPaid)}</span>
      <span
        style={{
          textAlign: "right",
          color: c.unpaid_cents > 0 ? "var(--amber)" : "var(--text-muted)",
        }}
      >
        {fmtCurrency(fromCents(c.unpaid_cents))}
      </span>
      {badge1099}
    </div>
  );
}
