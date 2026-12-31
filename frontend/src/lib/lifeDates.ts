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

/** A yearly date's day in the given year; Feb 29 falls back to Feb 28, as on the server. */
export function occurrenceInYear(ymd: string, year: number): string {
  const md = ymd.slice(5);
  const leap = new Date(year, 1, 29).getMonth() === 1;
  return `${year}-${md === "02-29" && !leap ? "02-28" : md}`;
}

/** "Jan 6–9, 2027", "Jan 31 – Feb 3, 2027", or a single day. */
export function rangeLabel(start: string, end: string): string {
  if (start === end) return longDate(start);
  const s = parseLocalDate(start);
  const e = parseLocalDate(end);
  const short = s.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  if (s.getFullYear() !== e.getFullYear()) return `${longDate(start)} – ${longDate(end)}`;
  if (s.getMonth() !== e.getMonth()) return `${short} – ${longDate(end)}`;
  return `${short}–${e.getDate()}, ${e.getFullYear()}`;
}
