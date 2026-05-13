import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase-server";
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
    const { data: rows, error } = await supabase
      .from("item_links")
      .select("target_item_id")
      .eq("source_item_id", id);

    if (error) {
      return NextResponse.json(
        { ok: false, message: error.message },
        { status: 400 },
      );
    }

    const ids = (rows ?? []).map((r) => r.target_item_id as string);
    if (ids.length === 0) {
      return NextResponse.json({ ok: true, items: [] as ItemRow[] });
    }

    const { data: items, error: e2 } = await supabase
      .from("items")
      .select(
        "id,user_id,content,type,created_at,updated_at,due_date,is_completed,amount,category",
      )
      .in("id", ids);

    if (e2) {
      return NextResponse.json(
        { ok: false, message: e2.message },
        { status: 400 },
      );
    }

    return NextResponse.json({ ok: true, items: (items ?? []) as ItemRow[] });
  } catch (e) {
    return NextResponse.json(
      { ok: false, message: e instanceof Error ? e.message : "错误" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  if (!isUuid(id)) {
    return NextResponse.json({ ok: false, message: "无效 id" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, message: "请求体必须是 JSON" },
      { status: 400 },
    );
  }

  const targetId =
    body &&
    typeof body === "object" &&
    typeof (body as { target_item_id?: unknown }).target_item_id === "string"
      ? (body as { target_item_id: string }).target_item_id.trim()
      : "";

  if (!isUuid(targetId)) {
    return NextResponse.json(
      { ok: false, message: "请提供有效 target_item_id" },
      { status: 400 },
    );
  }

  if (targetId === id) {
    return NextResponse.json(
      { ok: false, message: "不能关联自己" },
      { status: 400 },
    );
  }

  try {
    const supabase = createServiceRoleClient();
    const { error } = await supabase.from("item_links").insert({
      source_item_id: id,
      target_item_id: targetId,
    });

    if (error) {
      return NextResponse.json(
        { ok: false, message: error.message },
        { status: 400 },
      );
    }

    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json(
      { ok: false, message: e instanceof Error ? e.message : "错误" },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  if (!isUuid(id)) {
    return NextResponse.json({ ok: false, message: "无效 id" }, { status: 400 });
  }

  const url = new URL(request.url);
  const targetId = url.searchParams.get("target_item_id")?.trim() ?? "";

  if (!isUuid(targetId)) {
    return NextResponse.json(
      { ok: false, message: "请提供 query: target_item_id" },
      { status: 400 },
    );
  }

  try {
    const supabase = createServiceRoleClient();
    const { error } = await supabase
      .from("item_links")
      .delete()
      .eq("source_item_id", id)
      .eq("target_item_id", targetId);

    if (error) {
      return NextResponse.json(
        { ok: false, message: error.message },
        { status: 400 },
      );
    }

    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json(
      { ok: false, message: e instanceof Error ? e.message : "错误" },
      { status: 500 },
    );
  }
}
