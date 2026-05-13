type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

type DeepSeekChatResponse = {
  choices?: Array<{ message?: { content?: string } }>;
  error?: { message?: string };
};

export type DeepSeekResult =
  | { ok: true; content: string }
  | { ok: false; message: string; status?: number };

export async function callDeepseekChat(options: {
  messages: ChatMessage[];
  temperature?: number;
  responseFormatJson?: boolean;
}): Promise<DeepSeekResult> {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) {
    return { ok: false, message: "未配置 DEEPSEEK_API_KEY" };
  }

  const base =
    process.env.DEEPSEEK_API_BASE?.replace(/\/$/, "") ??
    "https://api.deepseek.com/v1";
  const model = process.env.DEEPSEEK_MODEL ?? "deepseek-chat";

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
        messages: options.messages,
        temperature: options.temperature ?? 0.2,
        ...(options.responseFormatJson
          ? { response_format: { type: "json_object" as const } }
          : {}),
      }),
    });
  } catch (e) {
    return {
      ok: false,
      message: e instanceof Error ? e.message : "DeepSeek 网络错误",
      status: 502,
    };
  }

  const raw = (await res.json()) as DeepSeekChatResponse;
  if (!res.ok) {
    return {
      ok: false,
      message: raw.error?.message ?? `DeepSeek 返回 ${res.status}`,
      status: res.status,
    };
  }

  const content = raw.choices?.[0]?.message?.content;
  if (!content) {
    return { ok: false, message: "DeepSeek 未返回内容", status: 502 };
  }

  return { ok: true, content };
}
