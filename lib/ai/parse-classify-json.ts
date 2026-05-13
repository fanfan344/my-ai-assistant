import type { ItemType } from "@/lib/types/item";

export type ClassifyPayload = {
  type: ItemType;
  task_title: string | null;
  due_hint: string | null;
  due_iso: string | null;
  amount: number | null;
  category: string | null;
  title: string | null;
};

const ALLOWED: ItemType[] = ["note", "todo", "expense", "project"];

function stripCodeFence(raw: string): string {
  const trimmed = raw.trim();
  const fence = /^```(?:json)?\s*([\s\S]*?)```$/i.exec(trimmed);
  if (fence) return fence[1].trim();
  return trimmed;
}

export function parseClassifyJson(content: string): ClassifyPayload {
  const text = stripCodeFence(content);
  let data: unknown;
  try {
    data = JSON.parse(text) as unknown;
  } catch {
    throw new Error("模型返回不是合法 JSON");
  }

  if (!data || typeof data !== "object") {
    throw new Error("分类结果格式错误");
  }

  const o = data as Record<string, unknown>;
  const type = o.type;
  if (typeof type !== "string" || !ALLOWED.includes(type as ItemType)) {
    throw new Error(`无效的类型: ${String(type)}`);
  }

  const str = (v: unknown): string | null =>
    v == null ? null : typeof v === "string" ? v : String(v);

  const num = (v: unknown): number | null => {
    if (v == null || v === "") return null;
    const n = typeof v === "number" ? v : Number(v);
    return Number.isFinite(n) ? n : null;
  };

  return {
    type: type as ItemType,
    task_title: str(o.task_title),
    due_hint: str(o.due_hint),
    due_iso: str(o.due_iso),
    amount: num(o.amount),
    category: str(o.category),
    title: str(o.title),
  };
}
