-- 阶段2：在 Supabase 网页 → SQL Editor → New query → 粘贴本文件 → Run
-- 若某条报错「already exists」，可跳过对应段落或改用 IF NOT EXISTS 分支。

-- pgvector（语义搜索 / 向量列需要）
CREATE EXTENSION IF NOT EXISTS vector;

-- 核心表 items（与产品文档 T2 一致）
CREATE TABLE IF NOT EXISTS items (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  type VARCHAR(20) NOT NULL CHECK (type IN ('note', 'todo', 'expense', 'project')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc'::text, NOW()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc'::text, NOW()),
  due_date TIMESTAMPTZ,
  is_completed BOOLEAN DEFAULT FALSE,
  amount DECIMAL(10, 2),
  category VARCHAR(50),
  embedding vector(1536)
);

-- 双链表（预留）
CREATE TABLE IF NOT EXISTS item_links (
  source_item_id UUID NOT NULL REFERENCES items (id) ON DELETE CASCADE,
  target_item_id UUID NOT NULL REFERENCES items (id) ON DELETE CASCADE,
  PRIMARY KEY (source_item_id, target_item_id)
);

-- 索引（若已存在会报错，可注释掉对应行再执行）
CREATE INDEX IF NOT EXISTS idx_items_content ON items USING gin (to_tsvector('english', content));

-- ivfflat 需要 lists；数据量增大后可重建索引并调大 lists
CREATE INDEX IF NOT EXISTS idx_items_embedding ON items USING ivfflat (embedding vector_cosine_ops)
WITH (lists = 100);
