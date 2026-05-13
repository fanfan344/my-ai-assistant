import { splitIntoSegments } from "@/lib/text/split-sentences";

/**
 * 文字输入：整段（含中文逗号「，」）视为一条；仅当用户用**换行**分隔多行时，才拆成多条。
 */
export function segmentsFromTypedInput(raw: string): string[] {
  const t = raw.trim();
  if (!t) return [];
  const lines = t.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  if (lines.length > 1) return lines;
  return [t];
}

/** 语音：仍按标点/逗号拆成多条短句（如「买牛奶，明天开会」）。 */
export function segmentsFromVoiceTranscript(raw: string): string[] {
  const t = raw.trim();
  if (!t) return [];
  const parts = splitIntoSegments(t);
  return parts.length > 0 ? parts : [t];
}
