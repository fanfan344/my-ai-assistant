/**
 * 阶段3：用简单规则区分「关键词」与「自然语言问句」。
 * 后期可改为由模型或向量检索统一判断。
 */
export function isSemanticStyleQuery(raw: string): boolean {
  const q = raw.trim();
  if (q.length < 4) return false;

  if (/多少|多久|几个|哪(?:些|天)|什么时候|为何|为什么|怎么(?:样|办)|能否|可不可以/.test(q)) {
    return true;
  }

  if (q.length >= 8 && /花了|开销|支出|消费|总计|一共/.test(q)) {
    return true;
  }

  if (/[？?]$/.test(q) && q.length >= 6) {
    return true;
  }

  return false;
}
