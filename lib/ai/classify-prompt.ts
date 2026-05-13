/**
 * 产品文档 F1 / 阶段2：分类 Prompt（需求提取.txt）
 */
export const CLASSIFY_USER_INSTRUCTION = `请将用户输入分类为：「笔记」、「待办」、「花销」、「项目」四类之一。若为「待办」，请从中提取任务名和可能的时间点（如有）；若为「花销」，请提取金额和品类；并都以 JSON 格式返回。`;

export const CLASSIFY_JSON_SYSTEM = `你是个人事务助理的分类模块。你必须只输出一个 JSON 对象，不要 markdown 代码块，不要其它说明文字。

${CLASSIFY_USER_INSTRUCTION}

输出 JSON 的字段约定（所有键必须存在）：
- type: 字符串，只能是 "note" | "todo" | "expense" | "project"（对应 笔记/待办/花销/项目）
- task_title: 待办任务名；非待办时为 null
- due_hint: 用户提到的与时间相关的原文片段；没有则为 null
- due_iso: 若能从输入解析出明确日期时间，用 ISO 8601 字符串；否则 null
- amount: 花销金额（数字）；非花销或未提及时为 null
- category: 花销品类字符串；非花销或未提及时为 null
- title: 笔记或项目的简短标题；不需要时可 null

原始用户输入会在下一条 user 消息中给出。`;
