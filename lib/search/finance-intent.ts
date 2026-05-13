/** 是否按「花销问句」走旧版模拟筛选（上月/金额等） */
export function isFinanceSemanticQuery(q: string): boolean {
  const s = q.trim();
  if (!s) return false;
  if (/多少|几块|几元|多少钱|总计|一共|共花|开销|支出|花费/.test(s)) {
    return true;
  }
  if (/(上个月|上月|本月|这个月|最近).{0,6}(吃|饭|餐|花)/.test(s)) {
    return true;
  }
  return false;
}
