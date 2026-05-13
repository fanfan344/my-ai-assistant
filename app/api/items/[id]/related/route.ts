import { NextResponse } from "next/server";
import { expandQueryTerms } from "@/lib/ai/expand-query-terms";
import { createServiceRoleClient } from "@/lib/supabase-server";
import { itemMatchesTerms } from "@/lib/search/item-matches-terms";
import { overlapScore } from "@/lib/related/text-similarity";
import type { ItemRow } from "@/lib/types/item";

function isUuid(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    id,
  );
}

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  if (!isUuid(id)) {
    return NextResponse.json({ ok: false, message: "无效 id" }, { status: 400 });
  }

  try {
    const supabase = createServiceRoleClient();
    const { data: self, error: e1 } = await supabase
      .from("items")
      .select("id,content,type")
      .eq("id", id)
      .maybeSingle();

    if (e1 || !self) {
      return NextResponse.json(
        { ok: false, message: e1?.message ?? "记录不存在" },
        { status: e1 ? 400 : 404 },
      );
    }

    const { data: others, error: e2 } = await supabase
      .from("items")
      .select(
        "id,user_id,content,type,created_at,updated_at,due_date,is_completed,amount,category",
      )
      .neq("id", id)
      .limit(400);

    if (e2) {
      return NextResponse.json(
        { ok: false, message: e2.message },
        { status: 400 },
      );
    }

    const rows = (others ?? []) as ItemRow[];
    const base = String(self.content);
    const seed = base.slice(0, 120).trim() || "记录";

    let terms: string[] = [seed];
    try {
      terms = await expandQueryTerms(seed);
    } catch {
      terms = [seed];
    }

    const scored = rows
      .map((row) => {
        let score = overlapScore(base, row.content) * 0.45;
        if (itemMatchesTerms(row, terms)) {
          score += 0.55;
        }
        return { row, score };
      })
      .filter((x) => x.score > 0.1)
      .sort((a, b) => b.score - a.score)
      .slice(0, 12);

    return NextResponse.json({
      ok: true,
      method: "expand_terms+overlap",
      items: scored.map((s) => s.row),
      scores: scored.map((s) => ({ id: s.row.id, score: s.score })),
      termsUsed: terms.slice(0, 8),
    });
  } catch (e) {
    return NextResponse.json(
      { ok: false, message: e instanceof Error ? e.message : "错误" },
      { status: 500 },
    );
  }
}
