import { parseLocalDate } from "./format";

/** Whole days from today to a calendar day; negative when it has passed. */
export function daysUntil(ymd: string): number {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((parseLocalDate(ymd).getTime() - today.getTime()) / 86_400_000);
}

export function untilLabel(days: number): string {
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days === -1) return "yesterday";
  const n = Math.abs(days);
  const months = Math.round(n / 30.44);
  const span = n < 60 ? `${n} days` : months < 24 ? `${months} months` : `${Math.floor(n / 365.25)} years`;
  return days > 0 ? `in ${span}` : `${span} ago`;
}

export const longDate = (ymd: string) =>
  parseLocalDate(ymd).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
