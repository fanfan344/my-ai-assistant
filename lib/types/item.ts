export type ItemType = "note" | "todo" | "expense" | "project";

export type ItemRow = {
  id: string;
  user_id: string;
  content: string;
  type: ItemType;
  created_at: string;
  updated_at: string;
  due_date: string | null;
  is_completed: boolean | null;
  amount: string | number | null;
  category: string | null;
};
