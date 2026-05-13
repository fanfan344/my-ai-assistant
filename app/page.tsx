"use client";

/* eslint-disable react-hooks/set-state-in-effect -- 首页挂载时拉取概览列表 */
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { ClassifyPayload } from "@/lib/ai/parse-classify-json";
import { TYPE_LABEL } from "@/lib/item-labels";
import {
  segmentsFromTypedInput,
  segmentsFromVoiceTranscript,
} from "@/lib/text/segments-for-save";
import type { ItemRow } from "@/lib/types/item";

function toDatetimeLocalValue(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function endOfToday(): Date {
  const d = new Date();
  d.setHours(23, 59, 59, 999);
  return d;
}

/** 浏览器语音识别（Chrome / Edge） */
type SpeechRecInstance = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: {
    results: ArrayLike<{ 0: { transcript: string } }>;
  }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
};
type SpeechRecCtor = new () => SpeechRecInstance;

function isDueToday(iso: string | null): boolean {
  if (!iso) return false;
  const t = new Date(iso).getTime();
  return t >= startOfToday().getTime() && t <= endOfToday().getTime();
}

export default function Home() {
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [classifyResult, setClassifyResult] = useState<ClassifyPayload | null>(
    null,
  );
  const [savedId, setSavedId] = useState<string | null>(null);
  const [rawOutput, setRawOutput] = useState<string | null>(null);
  const [status, setStatus] = useState<string>("");
  const [listening, setListening] = useState(false);

  const [overview, setOverview] = useState<ItemRow[]>([]);

  const [todoModal, setTodoModal] = useState<{
    content: string;
    classification: ClassifyPayload;
    dueLocal: string;
    resolve: (iso: string | null) => void;
  } | null>(null);

  const loadOverview = useCallback(async () => {
    try {
      const res = await fetch("/api/items");
      const data = (await res.json()) as { ok?: boolean; items?: ItemRow[] };
      if (res.ok && data.ok && data.items) setOverview(data.items);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const todayTodos = overview.filter(
    (i) =>
      i.type === "todo" &&
      !i.is_completed &&
      (isDueToday(i.due_date) || !i.due_date),
  );
  const recentNotes = overview
    .filter((i) => i.type === "note")
    .slice(0, 5);
  const activeProjects = overview
    .filter((i) => i.type === "project")
    .slice(0, 5);

  const classifyText = async (segment: string) => {
    const clsRes = await fetch("/api/ai/classify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: segment }),
    });
    const clsData = (await clsRes.json()) as {
      ok?: boolean;
      message?: string;
      classification?: ClassifyPayload;
      rawModelOutput?: string;
    };
    if (!clsRes.ok || !clsData.ok || !clsData.classification) {
      throw new Error(clsData.message ?? "分类失败");
    }
    return clsData as typeof clsData & { classification: ClassifyPayload };
  };

  const saveItem = async (
    content: string,
    classification: ClassifyPayload,
    dueIso: string | null,
  ) => {
    const body: Record<string, unknown> = {
      content,
      classification,
    };
    if (classification.type === "todo" && dueIso) {
      body.due_date = dueIso;
    }
    const itemRes = await fetch("/api/items", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const itemData = (await itemRes.json()) as {
      ok?: boolean;
      message?: string;
      item?: { id: string };
    };
    if (!itemRes.ok || !itemData.ok) {
      throw new Error(itemData.message ?? "保存失败");
    }
    return itemData.item?.id ?? null;
  };

  const promptTodoDue = (content: string, classification: ClassifyPayload) => {
    const defaultDue = toDatetimeLocalValue(new Date(Date.now() + 3600_000));
    return new Promise<string | null>((resolve) => {
      setTodoModal({
        content,
        classification,
        dueLocal: defaultDue,
        resolve,
      });
    });
  };

  const processOneSegment = async (
    segment: string,
    opts: { showResultUi: boolean },
  ): Promise<{ id: string | null; classification: ClassifyPayload }> => {
    const clsData = await classifyText(segment);
    const c = clsData.classification;

    if (opts.showResultUi) {
      setClassifyResult(c);
      if (clsData.rawModelOutput) setRawOutput(clsData.rawModelOutput);
    }

    let dueIso: string | null = null;
    if (c.type === "todo") {
      dueIso = await promptTodoDue(segment, c);
    }

    const id = await saveItem(segment, c, dueIso);
    return { id, classification: c };
  };

  const runSmartSave = async (raw: string, source: "text" | "voice") => {
    const list =
      source === "text"
        ? segmentsFromTypedInput(raw)
        : segmentsFromVoiceTranscript(raw);
    if (list.length === 0) {
      setStatus("请先输入内容。");
      return;
    }

    setLoading(true);
    setClassifyResult(null);
    setSavedId(null);
    setRawOutput(null);
    setStatus(
      list.length > 1
        ? source === "voice"
          ? `语音拆成 ${list.length} 条，依次处理…`
          : `共 ${list.length} 行，依次处理…`
        : "正在处理…",
    );

    try {
      const ids: string[] = [];
      for (let i = 0; i < list.length; i++) {
        const seg = list[i];
        if (list.length > 1) {
          setStatus(`第 ${i + 1}/${list.length} 条…`);
        }
        const { id } = await processOneSegment(seg, {
          showResultUi: i === list.length - 1,
        });
        if (id) ids.push(id);
      }
      setSavedId(ids[ids.length - 1] ?? null);
      setStatus(
        list.length > 1
          ? `已保存 ${ids.length} 条记录。`
          : "已保存到 items 表。",
      );
      void loadOverview();
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "出错");
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    await runSmartSave(text, "text");
  };

  const startVoice = () => {
    const W = window as Window &
      typeof globalThis & {
        SpeechRecognition?: SpeechRecCtor;
        webkitSpeechRecognition?: SpeechRecCtor;
      };
    const SR = W.SpeechRecognition || W.webkitSpeechRecognition;

    if (!SR) {
      setStatus("当前浏览器不支持语音识别（可换 Chrome / Edge 桌面版试）。");
      return;
    }

    const rec = new SR();
    rec.lang = "zh-CN";
    rec.continuous = false;
    rec.interimResults = false;
    setListening(true);
    setStatus("请开始说话…");

    rec.onresult = (ev) => {
      const transcript = ev.results[0]?.[0]?.transcript?.trim() ?? "";
      if (!transcript) {
        setStatus("未识别到有效语音。");
        return;
      }
      setText(transcript);
      setStatus("识别完成，正在自动判断单条/多条并保存…");
      queueMicrotask(() => {
        void runSmartSave(transcript, "voice");
      });
    };

    rec.onerror = () => {
      setStatus("语音识别出错或被取消。");
      setListening(false);
    };

    rec.onend = () => {
      setListening(false);
    };

    try {
      rec.start();
    } catch {
      setListening(false);
      setStatus("无法启动语音识别。");
    }
  };

  return (
    <div className="min-h-screen bg-zinc-50 px-6 py-12">
      <main className="mx-auto w-full max-w-xl rounded-2xl bg-white p-8 shadow-sm ring-1 ring-zinc-200">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold text-zinc-900">
            AI 个人事务助理
          </h1>
          <Link
            href="/history"
            className="shrink-0 text-sm font-medium text-zinc-700 underline-offset-4 hover:text-zinc-900 hover:underline"
          >
            历史记录 →
          </Link>
        </div>
        <p className="mt-3 text-sm leading-6 text-zinc-600">
          打字时<strong className="font-semibold text-zinc-800">一段话算一条</strong>
          （句内逗号不会拆条）；若要一次发多条，请
          <strong className="font-semibold text-zinc-800">每行写一条</strong>
          再保存。语音会按停顿/逗号拆成多条（如「买牛奶，明天开会」）。DeepSeek
          分类；待办可设提醒或跳过仍保存。
        </p>

        <section className="mt-6 grid gap-4 rounded-xl border border-zinc-200 bg-zinc-50/80 p-4 sm:grid-cols-3">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              今日待办
            </h2>
            <ul className="mt-2 max-h-28 space-y-1 overflow-y-auto text-xs text-zinc-800">
              {todayTodos.length === 0 ? (
                <li className="text-zinc-500">暂无</li>
              ) : (
                todayTodos.slice(0, 8).map((i) => (
                  <li key={i.id} className="truncate">
                    · {i.content}
                  </li>
                ))
              )}
            </ul>
          </div>
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              最近笔记
            </h2>
            <ul className="mt-2 max-h-28 space-y-1 overflow-y-auto text-xs text-zinc-800">
              {recentNotes.length === 0 ? (
                <li className="text-zinc-500">暂无</li>
              ) : (
                recentNotes.map((i) => (
                  <li key={i.id} className="truncate">
                    · {i.content}
                  </li>
                ))
              )}
            </ul>
          </div>
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              进行中项目
            </h2>
            <ul className="mt-2 max-h-28 space-y-1 overflow-y-auto text-xs text-zinc-800">
              {activeProjects.length === 0 ? (
                <li className="text-zinc-500">暂无</li>
              ) : (
                activeProjects.map((i) => (
                  <li key={i.id} className="truncate">
                    · {i.content}
                  </li>
                ))
              )}
            </ul>
          </div>
        </section>

        <label className="mt-6 block text-sm font-medium text-zinc-800">
          记录内容
        </label>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={10}
          placeholder={
            "一整段话会保存为一条（例：我今天吃了头孢，今晚不能喝酒——算一条）。\n" +
            "多条请换行：第一行一条，第二行一条。\n" +
            "语音可连续说多条，用逗号或停顿分开。"
          }
          className="mt-2 w-full resize-y rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 shadow-inner outline-none ring-zinc-400 focus:border-zinc-400 focus:ring-2"
          disabled={loading}
        />

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => startVoice()}
            disabled={loading || listening}
            className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-50"
          >
            {listening ? "聆听中…" : "语音输入"}
          </button>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={loading}
            className="inline-flex items-center rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-zinc-700 disabled:cursor-not-allowed disabled:bg-zinc-400"
          >
            保存并分类
          </button>
        </div>

        <p className="mt-4 min-h-6 text-sm text-zinc-700">{status}</p>

        {classifyResult && (
          <section className="mt-6 rounded-xl border border-zinc-200 bg-zinc-50/80 p-4">
            <h2 className="text-sm font-semibold text-zinc-900">最近一条分类</h2>
            <dl className="mt-3 space-y-2 text-sm text-zinc-700">
              <div className="flex gap-2">
                <dt className="w-24 shrink-0 text-zinc-500">类型</dt>
                <dd>
                  <span className="rounded-md bg-white px-2 py-0.5 ring-1 ring-zinc-200">
                    {TYPE_LABEL[classifyResult.type]} ({classifyResult.type})
                  </span>
                </dd>
              </div>
              {classifyResult.type === "todo" && (
                <>
                  <div className="flex gap-2">
                    <dt className="w-24 shrink-0 text-zinc-500">任务</dt>
                    <dd>{classifyResult.task_title ?? "—"}</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="w-24 shrink-0 text-zinc-500">时间原文</dt>
                    <dd>{classifyResult.due_hint ?? "—"}</dd>
                  </div>
                </>
              )}
              {classifyResult.type === "expense" && (
                <>
                  <div className="flex gap-2">
                    <dt className="w-24 shrink-0 text-zinc-500">金额</dt>
                    <dd>
                      {classifyResult.amount != null
                        ? classifyResult.amount
                        : "—"}
                    </dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="w-24 shrink-0 text-zinc-500">品类</dt>
                    <dd>{classifyResult.category ?? "—"}</dd>
                  </div>
                </>
              )}
              {(classifyResult.type === "note" ||
                classifyResult.type === "project") && (
                <div className="flex gap-2">
                  <dt className="w-24 shrink-0 text-zinc-500">标题</dt>
                  <dd>{classifyResult.title ?? "—"}</dd>
                </div>
              )}
            </dl>
            {savedId && (
              <p className="mt-3 text-xs text-zinc-500">
                末条 id：<code className="text-zinc-700">{savedId}</code>
              </p>
            )}
          </section>
        )}

        {rawOutput && (
          <details className="mt-4 text-xs text-zinc-500">
            <summary className="cursor-pointer select-none text-zinc-600">
              模型原始 JSON 输出
            </summary>
            <pre className="mt-2 max-h-40 overflow-auto rounded-lg bg-zinc-900 p-3 text-zinc-100">
              {rawOutput}
            </pre>
          </details>
        )}
      </main>

      {todoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl ring-1 ring-zinc-200">
            <h3 className="text-lg font-semibold text-zinc-900">待办提醒时间（可选）</h3>
            <p className="mt-2 text-sm text-zinc-600">{todoModal.content}</p>
            <label className="mt-4 block text-sm font-medium text-zinc-800">
              选择日期与时间
            </label>
            <input
              type="datetime-local"
              value={todoModal.dueLocal}
              onChange={(e) =>
                setTodoModal((m) =>
                  m ? { ...m, dueLocal: e.target.value } : m,
                )
              }
              className="mt-2 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
            />
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                className="rounded-lg px-3 py-2 text-sm text-zinc-600 hover:bg-zinc-100"
                onClick={() => {
                  todoModal.resolve(null);
                  setTodoModal(null);
                }}
              >
                暂不设置提醒，仍保存
              </button>
              <button
                type="button"
                className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800"
                onClick={() => {
                  const d = new Date(todoModal.dueLocal);
                  if (Number.isNaN(d.getTime())) {
                    return;
                  }
                  todoModal.resolve(d.toISOString());
                  setTodoModal(null);
                }}
              >
                确认保存
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
