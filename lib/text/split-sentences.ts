/**
 * 按中英文标点分句，用于语音/长文本拆成多条记录。
 */
const SPLIT_RE = /[，,；;。.\n]+/g;

export function splitIntoSegments(raw: string): string[] {
  return raw
    .split(SPLIT_RE)
    .map((s) => s.trim())
    .filter(Boolean);
}
