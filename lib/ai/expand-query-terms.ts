import { callDeepseekChat } from "@/lib/ai/deepseek-chat";

const SYSTEM = `你是搜索扩展助手。用户输入一个中文词或短语，请给出与之语义相关的同义、上下位或常见搭配词，用于在本地笔记正文中匹配。
只输出一个 JSON 对象，格式为 {"terms":["词1","词2",...]}，最多 12 个词，不要重复用户原词的无意义变体，不要英文，不要解释。`;

export async function expandQueryTerms(query: string): Promise<string[]> {
  const q = query.trim();
  if (!q) return [];

  const res = await callDeepseekChat({
    messages: [
      { role: "system", content: SYSTEM },
      { role: "user", content: q },
    ],
    temperature: 0.3,
    responseFormatJson: true,
  });

  if (!res.ok) {
    return [q];
  }

  try {
    const data = JSON.parse(res.content) as { terms?: unknown };
    const terms = data.terms;
    if (!Array.isArray(terms)) return [q];
    const out = new Set<string>([q]);
    for (const t of terms) {
      if (typeof t === "string" && t.trim()) out.add(t.trim());
    }
    return [...out];
  } catch {
    return [q];
  }
}
