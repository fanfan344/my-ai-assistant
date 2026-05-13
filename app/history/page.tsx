"use client";

/* eslint-disable react-hooks/set-state-in-effect -- 列表与语义请求编排 */
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { formatBillPrimary, formatBillSecondary } from "@/lib/history/format-bill-time";
import {
  formatMonthTitle,
  itemMatchesTimeFilter,
  monthKeyFromItem,
  type TimeFilter,
} from "@/lib/history/time-filter";
import { TYPE_LABEL } from "@/lib/item-labels";
import type { ItemRow, ItemType } from "@/lib/types/item";

const TYPE_FILTERS: Array<{ key: "all" | ItemType; label: string }> = [
  { key: "all", label: "全部" },
  { key: "note", label: "笔记" },
  { key: "todo", label: "待办" },
  { key: "expense", label: "花销" },
  { key: "project", label: "项目" },
];

function formatDate(iso: string) {
  try {
    return new Date(iso).toLocaleString("zh-CN", {
      dateStyle: "short",
      timeStyle: "short",
    });
  } catch {
    return iso;
  }
}

function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function keywordFilter(items: ItemRow[], q: string): ItemRow[] {
  const needle = q.trim().toLowerCase();
  if (!needle) return items;

  return items.filter((row) => {
    const hay = [
      row.content,
      row.category ?? "",
      TYPE_LABEL[row.type],
      row.type,
    ]
      .join("\n")
      .toLowerCase();
    return hay.includes(needle);
  });
}

export default function HistoryPage() {
  const [allItems, setAllItems] = useState<ItemRow[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [typeFilter, setTypeFilter] = useState<"all" | ItemType>("all");
  const [search, setSearch] = useState("");
  const [useSmartSemantic, setUseSmartSemantic] = useState(true);

  const [semanticItems, setSemanticItems] = useState<ItemRow[] | null>(null);
  const [semanticNote, setSemanticNote] = useState<string | null>(null);
  const [semanticLoading, setSemanticLoading] = useState(false);

  const [detailId, setDetailId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState("");
  const [editType, setEditType] = useState<ItemType>("note");
  const [editDueLocal, setEditDueLocal] = useState("");
  const [editAmount, setEditAmount] = useState("");
  const [editCategory, setEditCategory] = useState("");
  const [editCompleted, setEditCompleted] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [related, setRelated] = useState<ItemRow[]>([]);
  const [relatedTerms, setRelatedTerms] = useState<string[]>([]);
  const [linked, setLinked] = useState<ItemRow[]>([]);
  const [linkTargetId, setLinkTargetId] = useState("");
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  const [timeFilter, setTimeFilter] = useState<TimeFilter>({ mode: "all" });
  const [timeModalOpen, setTimeModalOpen] = useState(false);
  const [modalYear, setModalYear] = useState(() => new Date().getFullYear());
  const [modalMonth, setModalMonth] = useState(() => new Date().getMonth() + 1);
  const [modalRangeFrom, setModalRangeFrom] = useState("");
  const [modalRangeTo, setModalRangeTo] = useState("");
  const [modalSingleDay, setModalSingleDay] = useState("");

  const linkCandidates = useMemo(() => {
    if (!detailId) return [];
    return [...allItems]
      .filter((i) => i.id !== detailId)
      .sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
      );
  }, [allItems, detailId]);

  const loadItems = useCallback(async () => {
    setLoadingList(true);
    setListError(null);
    try {
      const res = await fetch("/api/items");
      const data = (await res.json()) as {
        ok?: boolean;
        items?: ItemRow[];
        message?: string;
      };
      if (!res.ok || !data.ok || !data.items) {
        setListError(data.message ?? "加载失败");
        setAllItems([]);
        return;
      }
      setAllItems(data.items);
    } catch (e) {
      setListError(e instanceof Error ? e.message : "网络错误");
      setAllItems([]);
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    void loadItems();
  }, [loadItems]);

  const trimmed = search.trim();

  useEffect(() => {
    if (!trimmed) {
      setSemanticItems(null);
      setSemanticNote(null);
      setSemanticLoading(false);
      return;
    }

    if (!useSmartSemantic) {
      setSemanticItems(null);
      setSemanticNote(null);
      setSemanticLoading(false);
      return;
    }

    const body = { query: trimmed, strategy: "auto" as const };

    setSemanticLoading(true);
    setSemanticItems([]);
    setSemanticNote(null);

    const handle = setTimeout(() => {
      fetch("/api/search/semantic", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
        .then(async (res) => {
          const data = (await res.json()) as {
            ok?: boolean;
            items?: ItemRow[];
            message?: string;
          };
          if (!res.ok || !data.ok) {
            setSemanticNote(data.message ?? "语义搜索失败");
            setSemanticItems([]);
            return;
          }
          setSemanticItems(data.items ?? []);
          setSemanticNote(data.message ?? null);
        })
        .catch(() => {
          setSemanticNote("语义搜索网络错误");
          setSemanticItems([]);
        })
        .finally(() => setSemanticLoading(false));
    }, 400);

    return () => clearTimeout(handle);
  }, [trimmed, useSmartSemantic, allItems]);

  const searchFiltered = useMemo(() => {
    const tabbed =
      typeFilter === "all"
        ? allItems
        : allItems.filter((i) => i.type === typeFilter);

    if (!trimmed) return tabbed;

    if (useSmartSemantic) {
      const base = semanticItems ?? [];
      return typeFilter === "all"
        ? base
        : base.filter((i) => i.type === typeFilter);
    }

    return keywordFilter(tabbed, trimmed);
  }, [allItems, typeFilter, trimmed, useSmartSemantic, semanticItems]);

  const displayed = useMemo(
    () =>
      searchFiltered.filter((row) => itemMatchesTimeFilter(row, timeFilter)),
    [searchFiltered, timeFilter],
  );

  const groupedByMonth = useMemo(() => {
    const map = new Map<string, ItemRow[]>();
    for (const row of displayed) {
      const k = monthKeyFromItem(row);
      if (!map.has(k)) map.set(k, []);
      map.get(k)!.push(row);
    }
    const keys = [...map.keys()].sort((a, b) => b.localeCompare(a));
    return keys.map((key) => ({
      key,
      title: formatMonthTitle(key),
      items: map.get(key)!,
    }));
  }, [displayed]);

  const timeFilterLabel = useMemo(() => {
    const f = timeFilter;
    switch (f.mode) {
      case "all":
        return "全部时间";
      case "today":
        return "今日";
      case "week":
        return "本周";
      case "thisMonth":
        return "本月";
      case "month":
        return `${f.year}年${f.month}月`;
      case "range":
        return `${f.from} ～ ${f.to}`;
      case "day":
        return f.date;
      default:
        return "";
    }
  }, [timeFilter]);

  const openTimeModalFromMonthKey = (monthKey: string) => {
    const [ys, ms] = monthKey.split("-");
    const y = Number(ys);
    const m = Number(ms);
    if (y && m) {
      setModalYear(y);
      setModalMonth(m);
      setTimeFilter({ mode: "month", year: y, month: m });
    }
    setTimeModalOpen(true);
  };

  const modeHint = useMemo(() => {
    if (!trimmed) return "显示当前分类下的全部记录";
    if (useSmartSemantic) {
      return semanticLoading
        ? "正在语义搜索（含扩展词 / 花销问句分支）…"
        : "智能语义：已请求 /api/search/semantic";
    }
    return "关键词模糊匹配（正文、品类、类型）";
  }, [trimmed, useSmartSemantic, semanticLoading]);

  const openDetail = async (row: ItemRow) => {
    setDetailId(row.id);
    setSaveMsg(null);
    setEditContent(row.content);
    setEditType(row.type);
    setEditDueLocal(toLocalInput(row.due_date));
    setEditAmount(row.amount != null ? String(row.amount) : "");
    setEditCategory(row.category ?? "");
    setEditCompleted(Boolean(row.is_completed));
    setLinkTargetId("");
    setDetailLoading(true);
    setRelated([]);
    setRelatedTerms([]);
    setLinked([]);

    try {
      const [relRes, linkRes] = await Promise.all([
        fetch(`/api/items/${row.id}/related`),
        fetch(`/api/items/${row.id}/links`),
      ]);
      const relJson = (await relRes.json()) as {
        ok?: boolean;
        items?: ItemRow[];
        termsUsed?: string[];
      };
      const linkJson = (await linkRes.json()) as {
        ok?: boolean;
        items?: ItemRow[];
      };
      if (relRes.ok && relJson.ok && relJson.items) setRelated(relJson.items);
      if (relRes.ok && relJson.ok && relJson.termsUsed)
        setRelatedTerms(relJson.termsUsed);
      if (linkRes.ok && linkJson.ok && linkJson.items) setLinked(linkJson.items);
    } finally {
      setDetailLoading(false);
    }
  };

  const closeDetail = () => {
    setDetailId(null);
  };

  const saveDetail = async () => {
    if (!detailId) return;
    setSaveMsg(null);

    const body: Record<string, unknown> = {
      content: editContent.trim(),
    };

    if (editType === "todo" && editCompleted) {
      body.type = "note";
      body.due_date = null;
    } else {
      body.type = editType;
      if (editType === "todo") {
        if (editDueLocal.trim()) {
          body.due_date = new Date(editDueLocal).toISOString();
        } else {
          body.due_date = null;
        }
        body.is_completed = editCompleted;
      }
      if (editType === "expense") {
        body.amount = editAmount.trim() ? Number(editAmount) : null;
        body.category = editCategory.trim() || null;
      }
    }

    try {
      const res = await fetch(`/api/items/${detailId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string };
      if (!res.ok || !data.ok) {
        setSaveMsg(data.message ?? "保存失败");
        return;
      }
      setSaveMsg("已保存");
      closeDetail();
      void loadItems();
    } catch (e) {
      setSaveMsg(e instanceof Error ? e.message : "错误");
    }
  };

  const deleteDetail = async () => {
    if (!detailId) return;
    if (!window.confirm("确定删除这条记录？")) return;
    try {
      const res = await fetch(`/api/items/${detailId}`, { method: "DELETE" });
      const data = (await res.json()) as { ok?: boolean };
      if (!res.ok || !data.ok) {
        setSaveMsg("删除失败");
        return;
      }
      closeDetail();
      void loadItems();
    } catch {
      setSaveMsg("删除出错");
    }
  };

  const addLink = async () => {
    if (!detailId || !linkTargetId.trim()) return;
    try {
      const res = await fetch(`/api/items/${detailId}/links`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target_item_id: linkTargetId.trim() }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string };
      if (!res.ok || !data.ok) {
        setSaveMsg(data.message ?? "关联失败");
        return;
      }
      setLinkTargetId("");
      const linkRes = await fetch(`/api/items/${detailId}/links`);
      const linkJson = (await linkRes.json()) as { items?: ItemRow[] };
      if (linkJson.items) setLinked(linkJson.items);
    } catch {
      setSaveMsg("关联出错");
    }
  };

  const removeLink = async (targetId: string) => {
    if (!detailId) return;
    try {
      await fetch(
        `/api/items/${detailId}/links?target_item_id=${encodeURIComponent(targetId)}`,
        { method: "DELETE" },
      );
      setLinked((prev) => prev.filter((i) => i.id !== targetId));
    } catch {
      setSaveMsg("解除关联失败");
    }
  };

  return (
    <div className="min-h-screen bg-zinc-50 px-6 py-12">
      <main className="mx-auto w-full max-w-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold text-zinc-900">历史记录</h1>
          <Link
            href="/"
            className="text-sm font-medium text-zinc-700 underline-offset-4 hover:text-zinc-900 hover:underline"
          >
            ← 返回首页输入
          </Link>
        </div>

        <p className="mt-3 text-sm leading-6 text-zinc-600">
          分类标签筛选记录；搜索开启「智能语义」时，短词也会走 DeepSeek
          扩展（如「运动」关联「打球」等），花销问句仍走专门分支。
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          {TYPE_FILTERS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTypeFilter(t.key)}
              className={`rounded-full px-3 py-1 text-xs font-medium ring-1 transition ${
                typeFilter === t.key
                  ? "bg-zinc-900 text-white ring-zinc-900"
                  : "bg-white text-zinc-700 ring-zinc-300 hover:bg-zinc-50"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="mt-4 rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-zinc-600">
              时间 · {timeFilterLabel}
            </span>
            <button
              type="button"
              onClick={() => {
                if (timeFilter.mode === "month") {
                  setModalYear(timeFilter.year);
                  setModalMonth(timeFilter.month);
                } else {
                  const n = new Date();
                  setModalYear(n.getFullYear());
                  setModalMonth(n.getMonth() + 1);
                }
                if (timeFilter.mode === "range") {
                  setModalRangeFrom(timeFilter.from);
                  setModalRangeTo(timeFilter.to);
                }
                if (timeFilter.mode === "day") {
                  setModalSingleDay(timeFilter.date);
                }
                setTimeModalOpen(true);
              }}
              className="text-xs font-medium text-violet-700 underline-offset-2 hover:underline"
            >
              按月份 / 自定义
            </button>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {(
              [
                { mode: "all" as const, label: "全部" },
                { mode: "today" as const, label: "今日" },
                { mode: "week" as const, label: "本周" },
                { mode: "thisMonth" as const, label: "本月" },
              ] as const
            ).map((p) => (
              <button
                key={p.mode}
                type="button"
                onClick={() => setTimeFilter({ mode: p.mode })}
                className={`rounded-full px-3 py-1 text-xs font-medium ring-1 transition ${
                  timeFilter.mode === p.mode
                    ? "bg-violet-600 text-white ring-violet-600"
                    : "bg-zinc-50 text-zinc-700 ring-zinc-200 hover:bg-zinc-100"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-6 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-zinc-200">
          <label className="text-sm font-medium text-zinc-800">搜索</label>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="吃饭 · 运动 · 上个月吃饭花了多少"
            className="mt-2 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none ring-zinc-400 focus:border-zinc-400 focus:ring-2"
            autoComplete="off"
          />
          <label className="mt-3 flex cursor-pointer items-center gap-2 text-sm text-zinc-700">
            <input
              type="checkbox"
              checked={useSmartSemantic}
              onChange={(e) => setUseSmartSemantic(e.target.checked)}
              className="rounded border-zinc-400"
            />
            智能语义搜索（推荐开启：「运动」可匹配「打球」等）
          </label>
          <p className="mt-2 text-xs text-zinc-500">{modeHint}</p>
          {semanticNote && trimmed && useSmartSemantic && (
            <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-200/80">
              {semanticNote}
            </p>
          )}
        </div>

        <section className="mt-8">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-zinc-800">
              记录列表
              {!loadingList && (
                <span className="ml-2 font-normal text-zinc-500">
                  （{displayed.length} 条）
                </span>
              )}
            </h2>
            <button
              type="button"
              onClick={() => void loadItems()}
              className="text-xs font-medium text-zinc-600 underline-offset-2 hover:text-zinc-900 hover:underline"
            >
              刷新
            </button>
          </div>

          {loadingList && (
            <p className="text-sm text-zinc-500">正在加载…</p>
          )}
          {listError && <p className="text-sm text-red-600">{listError}</p>}

          {!loadingList && !listError && displayed.length === 0 && (
            <p className="rounded-xl border border-dashed border-zinc-300 bg-white px-4 py-8 text-center text-sm text-zinc-500">
              没有匹配的记录。
            </p>
          )}

          <div className="space-y-6">
            {groupedByMonth.map((group) => (
              <section key={group.key}>
                <button
                  type="button"
                  onClick={() => openTimeModalFromMonthKey(group.key)}
                  className="sticky top-0 z-10 mb-2 flex w-full items-center justify-between rounded-lg bg-zinc-100/95 px-3 py-2 text-left text-sm font-semibold text-zinc-800 ring-1 ring-zinc-200 backdrop-blur"
                >
                  <span>{group.title}</span>
                  <span className="text-xs font-normal text-zinc-500">
                    点此按该月筛选
                  </span>
                </button>
                <ul className="space-y-2">
                  {group.items.map((row) => (
                    <li key={row.id}>
                      <button
                        type="button"
                        onClick={() => void openDetail(row)}
                        className="flex w-full gap-3 rounded-xl border border-zinc-200 bg-white p-3 text-left shadow-sm transition hover:border-zinc-300 hover:bg-zinc-50/80"
                      >
                        <div className="w-[4.5rem] shrink-0 text-right">
                          <div className="text-sm font-medium tabular-nums text-zinc-900">
                            {formatBillPrimary(row.created_at)}
                          </div>
                          <div className="mt-0.5 text-[10px] leading-tight text-zinc-400">
                            {formatBillSecondary(row.created_at)}
                          </div>
                        </div>
                        <div className="min-w-0 flex-1 border-l border-zinc-100 pl-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-800">
                              {TYPE_LABEL[row.type]}
                            </span>
                          </div>
                          <p className="mt-1 whitespace-pre-wrap text-sm text-zinc-900">
                            {row.content}
                          </p>
                          {row.type === "expense" &&
                            (row.amount != null || row.category) && (
                              <p className="mt-1 text-xs text-zinc-600">
                                {row.amount != null && (
                                  <span>金额：{String(row.amount)}</span>
                                )}
                                {row.amount != null && row.category && " · "}
                                {row.category && (
                                  <span>品类：{row.category}</span>
                                )}
                              </p>
                            )}
                          {row.type === "todo" && row.due_date && (
                            <p className="mt-1 text-xs text-zinc-600">
                              提醒：{formatDate(row.due_date)}
                            </p>
                          )}
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </section>
      </main>

      {timeModalOpen && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 sm:items-center sm:p-4">
          <div
            className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl ring-1 ring-zinc-200 sm:rounded-2xl"
            role="dialog"
            aria-modal="true"
          >
            <h3 className="text-lg font-semibold text-zinc-900">时间筛选</h3>
            <p className="mt-1 text-xs text-zinc-500">
              快捷：今日 / 本周 / 本月；或选择年月、单日与自定义区间（与支付宝账单类似）。
            </p>

            <div className="mt-4 flex flex-wrap gap-2">
              {(
                [
                  { mode: "today" as const, label: "今日" },
                  { mode: "week" as const, label: "本周" },
                  { mode: "thisMonth" as const, label: "本月" },
                  { mode: "all" as const, label: "全部时间" },
                ] as const
              ).map((p) => (
                <button
                  key={p.mode}
                  type="button"
                  onClick={() => {
                    setTimeFilter({ mode: p.mode });
                    setTimeModalOpen(false);
                  }}
                  className="rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-200"
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="mt-6 border-t border-zinc-100 pt-4">
              <p className="text-xs font-medium text-zinc-700">按年 / 月</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <select
                  value={modalYear}
                  onChange={(e) => setModalYear(Number(e.target.value))}
                  className="rounded-lg border border-zinc-300 px-2 py-2 text-sm"
                >
                  {Array.from({ length: 8 }, (_, i) => new Date().getFullYear() - 3 + i).map(
                    (y) => (
                      <option key={y} value={y}>
                        {y}年
                      </option>
                    ),
                  )}
                </select>
                <select
                  value={modalMonth}
                  onChange={(e) => setModalMonth(Number(e.target.value))}
                  className="rounded-lg border border-zinc-300 px-2 py-2 text-sm"
                >
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                    <option key={m} value={m}>
                      {m}月
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    setTimeFilter({
                      mode: "month",
                      year: modalYear,
                      month: modalMonth,
                    });
                    setTimeModalOpen(false);
                  }}
                  className="rounded-lg bg-zinc-900 px-3 py-2 text-xs font-medium text-white"
                >
                  应用该月
                </button>
              </div>
            </div>

            <div className="mt-6 border-t border-zinc-100 pt-4">
              <p className="text-xs font-medium text-zinc-700">具体某一天</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <input
                  type="date"
                  value={modalSingleDay}
                  onChange={(e) => setModalSingleDay(e.target.value)}
                  className="rounded-lg border border-zinc-300 px-2 py-2 text-sm"
                />
                <button
                  type="button"
                  disabled={!modalSingleDay}
                  onClick={() => {
                    setTimeFilter({ mode: "day", date: modalSingleDay });
                    setTimeModalOpen(false);
                  }}
                  className="rounded-lg bg-zinc-900 px-3 py-2 text-xs font-medium text-white disabled:opacity-40"
                >
                  应用
                </button>
              </div>
            </div>

            <div className="mt-6 border-t border-zinc-100 pt-4">
              <p className="text-xs font-medium text-zinc-700">自定义区间</p>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
                <input
                  type="date"
                  value={modalRangeFrom}
                  onChange={(e) => setModalRangeFrom(e.target.value)}
                  className="rounded-lg border border-zinc-300 px-2 py-2 text-sm"
                />
                <span className="text-zinc-400">～</span>
                <input
                  type="date"
                  value={modalRangeTo}
                  onChange={(e) => setModalRangeTo(e.target.value)}
                  className="rounded-lg border border-zinc-300 px-2 py-2 text-sm"
                />
                <button
                  type="button"
                  disabled={!modalRangeFrom || !modalRangeTo}
                  onClick={() => {
                    setTimeFilter({
                      mode: "range",
                      from: modalRangeFrom,
                      to: modalRangeTo,
                    });
                    setTimeModalOpen(false);
                  }}
                  className="rounded-lg bg-zinc-900 px-3 py-2 text-xs font-medium text-white disabled:opacity-40"
                >
                  应用区间
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setTimeModalOpen(false)}
              className="mt-6 w-full rounded-lg border border-zinc-300 py-2 text-sm text-zinc-700 hover:bg-zinc-50"
            >
              关闭
            </button>
          </div>
        </div>
      )}

      {detailId && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-6">
          <div className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-t-2xl bg-white shadow-xl ring-1 ring-zinc-200 sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
              <h3 className="text-lg font-semibold text-zinc-900">查看 / 编辑</h3>
              <button
                type="button"
                onClick={closeDetail}
                className="rounded-lg px-2 py-1 text-sm text-zinc-500 hover:bg-zinc-100"
              >
                关闭
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
              {saveMsg && (
                <p className="mb-3 text-sm text-amber-800">{saveMsg}</p>
              )}

              <label className="text-xs font-medium text-zinc-600">内容</label>
              <textarea
                value={editContent}
                onChange={(e) => setEditContent(e.target.value)}
                rows={4}
                className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
              />

              <label className="mt-3 block text-xs font-medium text-zinc-600">
                类别
              </label>
              <select
                value={editType}
                onChange={(e) => setEditType(e.target.value as ItemType)}
                className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
              >
                {(Object.keys(TYPE_LABEL) as ItemType[]).map((k) => (
                  <option key={k} value={k}>
                    {TYPE_LABEL[k]}
                  </option>
                ))}
              </select>

              {editType === "todo" && (
                <>
                  <label className="mt-3 block text-xs font-medium text-zinc-600">
                    提醒时间（可选；可清空原有提醒）
                  </label>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <input
                      type="datetime-local"
                      value={editDueLocal}
                      onChange={(e) => setEditDueLocal(e.target.value)}
                      className="min-w-0 flex-1 rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setEditDueLocal("")}
                      className="shrink-0 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                    >
                      清除提醒时间
                    </button>
                  </div>
                  <label className="mt-3 flex items-center gap-2 text-sm text-zinc-700">
                    <input
                      type="checkbox"
                      checked={editCompleted}
                      onChange={(e) => setEditCompleted(e.target.checked)}
                    />
                    标记为已完成（保存后转为「笔记」，可在「全部 / 笔记」中查看）
                  </label>
                </>
              )}

              {editType === "expense" && (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs text-zinc-600">金额</label>
                    <input
                      type="number"
                      value={editAmount}
                      onChange={(e) => setEditAmount(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-zinc-600">品类</label>
                    <input
                      value={editCategory}
                      onChange={(e) => setEditCategory(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              )}

              <div className="mt-6 flex flex-wrap gap-2 border-t border-zinc-100 pt-4">
                <button
                  type="button"
                  onClick={() => void saveDetail()}
                  className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white"
                >
                  保存修改
                </button>
                <button
                  type="button"
                  onClick={() => void deleteDetail()}
                  className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm font-medium text-red-800"
                >
                  删除
                </button>
              </div>

              <section className="mt-6 border-t border-zinc-100 pt-4">
                <h4 className="text-sm font-semibold text-zinc-900">
                  相关内容（自动）
                </h4>
                <p className="mt-1 text-xs text-zinc-500">
                  与搜索「智能语义」相同思路：DeepSeek
                  扩展词 + 正文匹配，不按创建时间加权。
                </p>
                {relatedTerms.length > 0 && (
                  <p className="mt-2 text-xs text-violet-800">
                    扩展词：{relatedTerms.join("、")}
                  </p>
                )}
                {detailLoading ? (
                  <p className="mt-2 text-xs text-zinc-500">计算中…</p>
                ) : related.length === 0 ? (
                  <p className="mt-2 text-xs text-zinc-500">暂无推荐</p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {related.map((r) => (
                      <li
                        key={r.id}
                        className="rounded-lg bg-zinc-50 px-3 py-2 text-xs text-zinc-800"
                      >
                        <span className="font-medium">
                          {TYPE_LABEL[r.type]}
                        </span>
                        ：{r.content}
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="mt-6 border-t border-zinc-100 pt-4">
                <h4 className="text-sm font-semibold text-zinc-900">
                  手动关联
                </h4>
                <p className="mt-1 text-xs text-zinc-500">
                  从全部记录中选择一条关联到当前笔记（单向）。
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <select
                    value={linkTargetId}
                    onChange={(e) => setLinkTargetId(e.target.value)}
                    className="min-w-0 flex-1 rounded-lg border border-zinc-300 bg-white px-2 py-2 text-xs text-zinc-900"
                  >
                    <option value="">选择一条记录…</option>
                    {linkCandidates.map((i) => (
                      <option key={i.id} value={i.id}>
                        [{TYPE_LABEL[i.type]}]{" "}
                        {i.content.length > 48
                          ? `${i.content.slice(0, 48)}…`
                          : i.content}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => void addLink()}
                    className="shrink-0 rounded-lg bg-zinc-200 px-3 py-2 text-xs font-medium"
                  >
                    关联
                  </button>
                </div>
                <ul className="mt-3 space-y-2">
                  {linked.map((r) => (
                    <li
                      key={r.id}
                      className="flex items-start justify-between gap-2 rounded-lg border border-zinc-200 px-3 py-2 text-xs"
                    >
                      <span className="text-zinc-800">
                        {TYPE_LABEL[r.type]}：{r.content}
                      </span>
                      <button
                        type="button"
                        onClick={() => void removeLink(r.id)}
                        className="shrink-0 text-red-600 hover:underline"
                      >
                        解除
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
