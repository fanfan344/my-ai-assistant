import type { ItemRow } from "@/lib/types/item";

export function itemMatchesTerms(row: ItemRow, terms: string[]): boolean {
  const hay = `${row.content}\n${row.category ?? ""}`;
  return terms.some((t) => t && hay.includes(t));
}
