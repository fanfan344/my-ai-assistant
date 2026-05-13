import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase-server";
import type { ClassifyPayload } from "@/lib/ai/parse-classify-json";
import type { ItemRow, ItemType } from "@/lib/types/item";

const ITEM_TYPES: ItemType[] = ["note", "todo", "expense", "project"];

function isItemType(v: unknown): v is ItemType {
  return typeof v === "string" && ITEM_TYPES.includes(v as ItemType);
}

function isClassifyPayload(v: unknown): v is ClassifyPayload {
  if (!v || typeof v !== "object") return false;
  const o = v as Record<string, unknown>;
  return isItemType(o.type);
}

export async function GET() {
  try {
    const supabase = createServiceRoleClient();
    const { data, error } = await supabase
      .from("items")
      .select(
        "id,user_id,content,type,created_at,updated_at,due_date,is_completed,amount,category",
      )
      .order("created_at", { ascending: false })
      .limit(300);

    if (error) {
      return NextResponse.json(
        { ok: false, message: "读取 items 失败", error: error.message },
        { status: 400 },
      );
    }

    return NextResponse.json({ ok: true, items: data as ItemRow[] });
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

export async function POST(request: Request) {
  const userId = process.env.ITEMS_DEFAULT_USER_ID?.trim();
  if (!userId) {
    return NextResponse.json(
      {
        ok: false,
        message:
          "未配置 ITEMS_DEFAULT_USER_ID。请在 Supabase Auth 创建一个用户，将其 UUID 写入 .env.local（阶段2 尚未接入登录时使用）。",
      },
      { status: 500 },
    );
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
  const content = typeof o.content === "string" ? o.content.trim() : "";
  if (!content) {
    return NextResponse.json(
      { ok: false, message: "请提供非空的 content" },
      { status: 400 },
    );
  }

  if (!isClassifyPayload(o.classification)) {
    return NextResponse.json(
      { ok: false, message: "请提供有效的 classification 对象（含 type）" },
      { status: 400 },
    );
  }

  const c = o.classification;

  let due_date: string | null = null;
  const manualDue =
    typeof o.due_date === "string" && o.due_date.trim()
      ? o.due_date.trim()
      : null;
  if (c.type === "todo" && manualDue) {
    const d = new Date(manualDue);
    if (!Number.isNaN(d.getTime())) {
      due_date = d.toISOString();
    }
  } else if (c.type === "todo" && c.due_iso) {
    const d = new Date(c.due_iso);
    if (!Number.isNaN(d.getTime())) {
      due_date = d.toISOString();
    }
  }

  const amount =
    c.type === "expense" && c.amount != null ? Number(c.amount) : null;
  const category =
    c.type === "expense" && c.category ? c.category : null;

  const row = {
    user_id: userId,
    content,
    type: c.type,
    due_date,
    is_completed: false,
    amount: amount != null && Number.isFinite(amount) ? amount : null,
    category,
  };

  try {
    const supabase = createServiceRoleClient();
    const { data, error } = await supabase
      .from("items")
      .insert(row)
      .select(
        "id,user_id,content,type,created_at,updated_at,due_date,is_completed,amount,category",
      )
      .single();

    if (error) {
      return NextResponse.json(
        { ok: false, message: "写入 items 失败", error: error.message },
        { status: 400 },
      );
    }

    return NextResponse.json({ ok: true, item: data as ItemRow });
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
