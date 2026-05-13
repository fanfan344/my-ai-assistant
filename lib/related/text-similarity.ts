/** 简单字符 bigram 重叠，用于无向量时的「相关笔记」 */
export function bigrams(s: string): Set<string> {
  const set = new Set<string>();
  const cleaned = s.replace(/\s+/g, "");
  if (cleaned.length < 2) {
    if (cleaned.length === 1) set.add(cleaned);
    return set;
  }
  for (let i = 0; i < cleaned.length - 1; i++) {
    set.add(cleaned.slice(i, i + 2));
  }
  return set;
}

export function overlapScore(a: string, b: string): number {
  const A = bigrams(a);
  const B = bigrams(b);
  if (A.size === 0 || B.size === 0) return 0;
  let inter = 0;
  for (const x of A) {
    if (B.has(x)) inter++;
  }
  return inter / Math.sqrt(A.size * B.size);
}
