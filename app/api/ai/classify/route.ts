import { NextResponse } from "next/server";
import { CLASSIFY_JSON_SYSTEM } from "@/lib/ai/classify-prompt";
import { parseClassifyJson } from "@/lib/ai/parse-classify-json";

type DeepSeekMessage = { role: "system" | "user" | "assistant"; content: string };

type DeepSeekChatResponse = {
  choices?: Array<{
    message?: { content?: string };
  }>;
  error?: { message?: string };
};

export async function POST(request: Request) {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      {
        ok: false,
        message:
          "未配置 DEEPSEEK_API_KEY。请在 .env.local 中设置 DeepSeek API 密钥。",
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

  const text =
    body &&
    typeof body === "object" &&
    "text" in body &&
    typeof (body as { text: unknown }).text === "string"
      ? (body as { text: string }).text.trim()
      : "";

  if (!text) {
    return NextResponse.json(
      { ok: false, message: "请提供非空的 text 字段" },
      { status: 400 },
    );
  }

  const base =
    process.env.DEEPSEEK_API_BASE?.replace(/\/$/, "") ??
    "https://api.deepseek.com/v1";
  const model = process.env.DEEPSEEK_MODEL ?? "deepseek-chat";

  const messages: DeepSeekMessage[] = [
    { role: "system", content: CLASSIFY_JSON_SYSTEM },
    { role: "user", content: text },
  ];

  let res: Response;
  try {
    res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.2,
        response_format: { type: "json_object" },
      }),
    });
  } catch (e) {
    return NextResponse.json(
      {
        ok: false,
        message: "调用 DeepSeek 网络失败",
        error: e instanceof Error ? e.message : "Unknown",
      },
      { status: 502 },
    );
  }

  const raw = (await res.json()) as DeepSeekChatResponse;

  if (!res.ok) {
    return NextResponse.json(
      {
        ok: false,
        message: raw.error?.message ?? `DeepSeek 返回 ${res.status}`,
      },
      { status: res.status >= 400 && res.status < 600 ? res.status : 502 },
    );
  }

  const content = raw.choices?.[0]?.message?.content;
  if (!content) {
    return NextResponse.json(
      { ok: false, message: "DeepSeek 未返回内容" },
      { status: 502 },
    );
  }

  try {
    const classification = parseClassifyJson(content);
    return NextResponse.json({
      ok: true,
      text,
      classification,
      rawModelOutput: content,
    });
  } catch (e) {
    return NextResponse.json(
      {
        ok: false,
        message: e instanceof Error ? e.message : "解析分类结果失败",
        rawModelOutput: content,
      },
      { status: 422 },
    );
  }
}
