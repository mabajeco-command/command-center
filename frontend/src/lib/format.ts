// Shared formatting helpers.

export function fmtCurrency(
  value: number | null | undefined,
  opts?: { decimals?: number }
): string {
  if (value === null || value === undefined) return "—";
  const decimals = opts?.decimals ?? 2;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

// First day of the current month → today, as LOCAL-timezone YYYY-MM-DD strings.
// (Do not use toISOString here — it shifts to UTC and can move the date by a day.)
export function getMonthRange(): { start_date: string; end_date: string } {
  const toLocalYMD = (d: Date) => {
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };
  const now = new Date();
  return {
    start_date: toLocalYMD(new Date(now.getFullYear(), now.getMonth(), 1)),
    end_date: toLocalYMD(now),
  };
}

// The backend stores naive UTC timestamps ("2026-11-02T05:40:00"); without a
// zone marker the browser would read them as local time. Treat them as UTC.
export function parseServerDate(iso: string): Date {
  return new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`);
}
