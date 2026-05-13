import { NextResponse } from "next/server";
import { expandQueryTerms } from "@/lib/ai/expand-query-terms";
import { createServiceRoleClient } from "@/lib/supabase-server";
import { isFinanceSemanticQuery } from "@/lib/search/finance-intent";
import { itemMatchesTerms } from "@/lib/search/item-matches-terms";
import type { ItemRow } from "@/lib/types/item";

type Strategy = "auto" | "finance" | "expand";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, message: "请求体必须是 JSON" },
      { status: 400 },
    );
  }

  const o = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const query = typeof o.query === "string" ? o.query.trim() : "";
  const strategyRaw = o.strategy;
  const strategy: Strategy =
    strategyRaw === "finance" || strategyRaw === "expand"
      ? strategyRaw
      : "auto";

  if (!query) {
    return NextResponse.json(
      { ok: false, message: "请提供非空的 query" },
      { status: 400 },
    );
  }

  try {
    const supabase = createServiceRoleClient();
    const { data, error } = await supabase
      .from("items")
      .select(
        "id,user_id,content,type,created_at,updated_at,due_date,is_completed,amount,category",
      )
      .order("created_at", { ascending: false })
      .limit(400);

    if (error) {
      return NextResponse.json(
        { ok: false, message: "读取 items 失败", error: error.message },
        { status: 400 },
      );
    }

    const all = (data ?? []) as ItemRow[];

    const useFinance =
      strategy === "finance" ||
      (strategy === "auto" && isFinanceSemanticQuery(query));

    if (useFinance) {
      let pool = all.filter((i) => i.type === "expense");

      const foodHint = /饭|餐|吃|外卖|午餐|晚餐|早餐|聚餐|食堂|奶茶|咖啡/.test(
        query,
      );
      if (foodHint) {
        pool = pool.filter(
          (i) =>
            /饭|餐|吃|外卖|午餐|晚餐|早餐|聚餐|食堂|奶茶|咖啡/.test(i.content) ||
            (i.category != null &&
              /饭|餐|吃|外卖|餐饮|食品|饮料/.test(i.category)),
        );
      }

      const lastMonthHint = /上个月|上月|最近一个月|近一月/.test(query);
      if (lastMonthHint) {
        const cutoff = new Date();
        cutoff.setMonth(cutoff.getMonth() - 1);
        pool = pool.filter((i) => new Date(i.created_at) >= cutoff);
      }

      const summary =
        pool.length === 0
          ? "花销问句模拟：未匹配到相关记录。"
          : `花销问句模拟：筛选出 ${pool.length} 条花销（非向量检索）。`;

      return NextResponse.json({
        ok: true,
        simulated: true,
        branch: "finance",
        message: summary,
        query,
        items: pool,
      });
    }

    const terms = await expandQueryTerms(query);
    const pool = all.filter((row) => itemMatchesTerms(row, terms));

    const summary =
      pool.length === 0
        ? `语义扩展：根据「${query}」未匹配到正文（扩展词：${terms.slice(0, 6).join("、")}…）。`
        : `语义扩展：用模型生成相关词匹配到 ${pool.length} 条（扩展词示例：${terms.slice(0, 5).join("、")}）。`;

    return NextResponse.json({
      ok: true,
      simulated: true,
      branch: "expand",
      message: summary,
      query,
      terms,
      items: pool,
    });
  } catch (e) {
    return NextResponse.json(
      {
        ok: false,
        message: e instanceof Error ? e.message : "服务器错误",
      },
      { status: 500 },
    );
  }
}
