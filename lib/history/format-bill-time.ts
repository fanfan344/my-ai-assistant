/** 账单式时间：今天/昨天 + 时分，否则 MM-DD HH:mm */

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function formatBillPrimary(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;

  const now = new Date();
  const yest = new Date(now);
  yest.setDate(yest.getDate() - 1);

  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;

  if (sameDay(d, now)) return `今天 ${hm}`;
  if (sameDay(d, yest)) return `昨天 ${hm}`;

  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${hm}`;
}

export function formatBillSecondary(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
}
