import type { ItemRow } from "@/lib/types/item";

export type TimeFilter =
  | { mode: "all" }
  | { mode: "today" }
  | { mode: "week" }
  | { mode: "thisMonth" }
  | { mode: "month"; year: number; month: number }
  | { mode: "range"; from: string; to: string }
  | { mode: "day"; date: string };

function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function endOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
}

/** 当周：周一至周日（与常见账单习惯一致） */
export function startOfWeekMonday(ref: Date): Date {
  const x = new Date(ref);
  const day = x.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  x.setDate(x.getDate() + diff);
  return startOfDay(x);
}

export function endOfWeekMonday(ref: Date): Date {
  const s = startOfWeekMonday(ref);
  const e = new Date(s);
  e.setDate(s.getDate() + 6);
  return endOfDay(e);
}

export function itemMatchesTimeFilter(row: ItemRow, f: TimeFilter): boolean {
  const t = new Date(row.created_at).getTime();
  if (f.mode === "all") return true;

  const now = new Date();

  if (f.mode === "today") {
    const a = startOfDay(now);
    const b = endOfDay(now);
    return t >= a.getTime() && t <= b.getTime();
  }

  if (f.mode === "week") {
    const a = startOfWeekMonday(now);
    const b = endOfWeekMonday(now);
    return t >= a.getTime() && t <= b.getTime();
  }

  if (f.mode === "thisMonth") {
    const a = new Date(now.getFullYear(), now.getMonth(), 1);
    const b = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    return t >= a.getTime() && t <= b.getTime();
  }

  if (f.mode === "month") {
    const a = new Date(f.year, f.month - 1, 1);
    const b = new Date(f.year, f.month, 0, 23, 59, 59, 999);
    return t >= a.getTime() && t <= b.getTime();
  }

  if (f.mode === "range") {
    const from = new Date(`${f.from}T00:00:00`);
    const to = new Date(`${f.to}T23:59:59.999`);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return true;
    return t >= from.getTime() && t <= to.getTime();
  }

  if (f.mode === "day") {
    const from = new Date(`${f.date}T00:00:00`);
    const to = new Date(`${f.date}T23:59:59.999`);
    return t >= from.getTime() && t <= to.getTime();
  }

  return true;
}

export function monthKeyFromItem(row: ItemRow): string {
  const d = new Date(row.created_at);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function formatMonthTitle(key: string): string {
  const [y, m] = key.split("-").map(Number);
  if (!y || !m) return key;
  return `${y}年${m}月`;
}
