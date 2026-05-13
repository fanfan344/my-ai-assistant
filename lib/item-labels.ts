import type { ItemType } from "@/lib/types/item";

export const TYPE_LABEL: Record<ItemType, string> = {
  note: "笔记",
  todo: "待办",
  expense: "花销",
  project: "项目",
};
