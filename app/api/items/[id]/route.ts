import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase-server";
import type { ItemType } from "@/lib/types/item";

const ITEM_TYPES: ItemType[] = ["note", "todo", "expense", "project"];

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
    const { data, error } = await supabase
      .from("items")
      .select(
        "id,user_id,content,type,created_at,updated_at,due_date,is_completed,amount,category",
      )
      .eq("id", id)
      .maybeSingle();

    if (error) {
      return NextResponse.json(
        { ok: false, message: error.message },
        { status: 400 },
      );
    }
    if (!data) {
      return NextResponse.json({ ok: false, message: "记录不存在" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, item: data });
  } catch (e) {
    return NextResponse.json(
      { ok: false, message: e instanceof Error ? e.message : "错误" },
      { status: 500 },
    );
  }
}

export async function PUT(request: Request, ctx: Ctx) {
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

  if (!body || typeof body !== "object") {
    return NextResponse.json({ ok: false, message: "无效请求体" }, { status: 400 });
  }

  const o = body as Record<string, unknown>;
  const content = typeof o.content === "string" ? o.content.trim() : undefined;
  const typeRaw = o.type;
  const type =
    typeof typeRaw === "string" && ITEM_TYPES.includes(typeRaw as ItemType)
      ? (typeRaw as ItemType)
      : undefined;

  if (content !== undefined && !content) {
    return NextResponse.json(
      { ok: false, message: "content 不能为空" },
      { status: 400 },
    );
  }

  if (!content && !type) {
    return NextResponse.json(
      { ok: false, message: "至少提供 content 或 type" },
      { status: 400 },
    );
  }

  try {
    const supabase = createServiceRoleClient();
    const { data: existing, error: fetchErr } = await supabase
      .from("items")
      .select(
        "id,type,content,due_date,amount,category,is_completed",
      )
      .eq("id", id)
      .maybeSingle();

    if (fetchErr || !existing) {
      return NextResponse.json(
        { ok: false, message: fetchErr?.message ?? "记录不存在" },
        { status: fetchErr ? 400 : 404 },
      );
    }

    const nextType = type ?? (existing.type as ItemType);
    const patch: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (content !== undefined) patch.content = content;
    if (type !== undefined) patch.type = type;

    if (nextType !== "todo") {
      patch.due_date = null;
      patch.is_completed = false;
    } else {
      if (typeof o.due_date === "string" && o.due_date.trim()) {
        const d = new Date(o.due_date);
        if (!Number.isNaN(d.getTime())) {
          patch.due_date = d.toISOString();
        }
      } else if (o.due_date === null) {
        patch.due_date = null;
      }

      if (o.is_completed !== undefined) {
        patch.is_completed = Boolean(o.is_completed);
      }
    }

    if (nextType === "expense") {
      if (o.amount !== undefined) {
        const n = o.amount === null ? null : Number(o.amount);
        patch.amount = n != null && Number.isFinite(n) ? n : null;
      }
      if (o.category !== undefined) {
        patch.category =
          o.category === null ? null : String(o.category).trim() || null;
      }
    } else if (type !== undefined) {
      patch.amount = null;
      patch.category = null;
    }

    const { data, error } = await supabase
      .from("items")
      .update(patch)
      .eq("id", id)
      .select(
        "id,user_id,content,type,created_at,updated_at,due_date,is_completed,amount,category",
      )
      .single();

    if (error) {
      return NextResponse.json(
        { ok: false, message: "更新失败", error: error.message },
        { status: 400 },
      );
    }

    return NextResponse.json({ ok: true, item: data });
  } catch (e) {
    return NextResponse.json(
      { ok: false, message: e instanceof Error ? e.message : "错误" },
      { status: 500 },
    );
  }
}

export async function DELETE(_request: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  if (!isUuid(id)) {
    return NextResponse.json({ ok: false, message: "无效 id" }, { status: 400 });
  }

  try {
    const supabase = createServiceRoleClient();
    const { error } = await supabase.from("items").delete().eq("id", id);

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
