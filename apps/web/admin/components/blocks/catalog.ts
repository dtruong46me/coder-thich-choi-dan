import type { ChainedCommands } from "@tiptap/react";
import type { DocNode } from "@ctcd/core/editor-doc";
import { fold } from "@ctcd/core/format";
import { PANELS, type PanelVariant } from "@ctcd/core/panels";
import type { IconName } from "@ctcd/ui/Icon";

export type BlockItem = {
  id: string;
  label: string;
  icon: IconName | `H${number}`;
  section: "Basic blocks" | "Diagrams & charts" | "Advanced blocks";
  /** Extra search words, in English and Vietnamese. */
  words?: string;
  node?: DocNode;
  /** Changes the current text block instead of adding a new one. */
  turn?: (chain: ChainedCommands) => ChainedCommands;
};

const text = (value: string): DocNode => ({ type: "paragraph", content: value ? [{ type: "text", text: value }] : [] });
const empty = text("");
const item = (type: string): DocNode => ({ type, content: [empty] });
const row = (type: string): DocNode => ({ type: "tableRow", content: [item(type), item(type), item(type)] });

const SAMPLE: Record<PanelVariant, string[][]> = {
  tree: [["Topic", ""], ["First idea", ""], ["Second idea", ""], ["Third idea", ""]],
  steps: [["First step", "What to do", "accent"], ["Second step", "", "gold"], ["Third step", "", "blue"]],
  levels: [["L0", "Concept", "Understand the problem"], ["L1", "Prototype", "Runs locally"]],
  numbers: [["First point", "Why it matters"], ["Second point", ""]],
  stats: [["Sleep", "7–8h", "Every night"], ["Practice", "2", "Sessions a week"]],
  cards: [["First card", "Short description", "", ""], ["Second card", "", "", ""]],
  media: [["Piano", "Friday evenings", "", ""], ["Guitar", "", "", ""]],
  donut: [["Japanese", "9h"], ["Project", "7h"], ["Music", "2h"]],
  bars: [["Rust", "12"], ["Python", "8"], ["TypeScript", "5"]],
};

const panel = (variant: PanelVariant, icon: IconName, section: BlockItem["section"], words: string): BlockItem => ({
  id: variant,
  label: PANELS[variant].label,
  icon,
  section,
  words,
  node: {
    type: "panel",
    attrs: { variant, caption: "", groups: [{ label: "", rows: SAMPLE[variant].map((cells, i) => ({ depth: variant === "tree" && i > 0 ? 1 : 0, cells })) }] },
  },
});

export const MERMAID_SAMPLES: Record<string, string> = {
  Flowchart: "flowchart LR\n  A[Start] --> B{Ready?}\n  B -- Yes --> C[Publish]\n  B -- No --> A",
  Sequence: "sequenceDiagram\n  Reader->>Site: Open post\n  Site-->>Reader: Article",
  "Mind map": "mindmap\n  root((Topic))\n    Idea one\n      Detail\n    Idea two",
  Timeline: "timeline\n  title My year\n  Spring : Learn Rust\n  Summer : Ship project",
  Gantt: "gantt\n  dateFormat YYYY-MM-DD\n  section Plan\n  Research :a, 2027-01-01, 14d\n  Build :after a, 30d",
  "Database (ER)": "erDiagram\n  POST ||--o{ COMMENT : has\n  POST }o--|| COLLECTION : in",
  "State machine": "stateDiagram-v2\n  [*] --> Draft\n  Draft --> Published\n  Published --> [*]",
};

const heading = (n: number, level: 2 | 3 | 4): BlockItem => ({
  id: `h${n}`, label: `Heading ${n}`, icon: `H${n}`, section: "Basic blocks", words: "title tiêu đề",
  node: { type: "heading", attrs: { level } }, turn: (c) => c.setNode("heading", { level }),
});

export const BLOCKS: BlockItem[] = [
  { id: "paragraph", label: "Paragraph", icon: "paragraph", section: "Basic blocks", words: "text đoạn văn", node: empty, turn: (c) => c.setNode("paragraph") },
  heading(1, 2),
  heading(2, 3),
  heading(3, 4),
  { id: "bullet", label: "Unordered list", icon: "list", section: "Basic blocks", words: "bullet danh sách", node: { type: "bulletList", content: [item("listItem")] }, turn: (c) => c.toggleBulletList() },
  { id: "ordered", label: "Ordered list", icon: "ordered", section: "Basic blocks", words: "number danh sách số", node: { type: "orderedList", content: [item("listItem")] }, turn: (c) => c.toggleOrderedList() },
  { id: "task", label: "Task list", icon: "tasks", section: "Basic blocks", words: "todo checkbox việc cần làm", node: { type: "taskList", content: [item("taskItem")] }, turn: (c) => c.toggleTaskList() },
  { id: "divider", label: "Divider", icon: "divider", section: "Basic blocks", words: "line hr đường kẻ", node: { type: "horizontalRule" } },
  { id: "hint", label: "Hint", icon: "info", section: "Basic blocks", words: "callout note tip important warning caution alert ghi chú lưu ý", node: { type: "callout", attrs: { tone: "note", title: "Note" }, content: [empty] }, turn: (c) => c.wrapIn("callout") },
  { id: "quote", label: "Quote", icon: "quote", section: "Basic blocks", words: "trích dẫn", node: { type: "blockquote", content: [empty] }, turn: (c) => c.toggleBlockquote() },
  { id: "code", label: "Code block", icon: "code", section: "Basic blocks", words: "mã", node: { type: "codeBlock", attrs: { language: "text" } } },
  { id: "table", label: "Table", icon: "table", section: "Basic blocks", words: "bảng", node: { type: "table", content: [row("tableHeader"), row("tableCell"), row("tableCell")] } },

  { id: "mermaid", label: "Mermaid diagram", icon: "graph", section: "Diagrams & charts", words: "flowchart sequence mindmap gantt timeline sơ đồ luồng tư duy", node: { type: "diagram", attrs: { format: "mermaid", source: MERMAID_SAMPLES.Flowchart } } },
  panel("tree", "tree", "Diagrams & charts", "org hierarchy sơ đồ cây từ vựng"),
  panel("steps", "steps", "Diagrams & charts", "stepper process quy trình các bước"),
  panel("levels", "dashboard", "Diagrams & charts", "roadmap cấp độ mức"),
  panel("numbers", "ordered", "Diagrams & charts", "highlight 01 02 danh sách nổi bật"),
  panel("stats", "chart", "Diagrams & charts", "metric number chỉ số thống kê"),
  panel("donut", "pie", "Diagrams & charts", "pie biểu đồ tròn"),
  panel("bars", "bars", "Diagrams & charts", "biểu đồ cột thanh"),

  { id: "image", label: "Insert image…", icon: "image", section: "Advanced blocks", words: "photo upload ảnh hình" },
  { id: "embed", label: "Embed a URL…", icon: "external", section: "Advanced blocks", words: "youtube spotify soundcloud video link nhúng", node: { type: "embed", attrs: { url: "", title: "" } } },
  panel("cards", "cards", "Advanced blocks", "grid thẻ"),
  panel("media", "image", "Advanced blocks", "ảnh kèm chữ"),
  { id: "tabs", label: "Tabs", icon: "tabs", section: "Advanced blocks", words: "thẻ chuyển", node: { type: "tabs", content: ["First tab", "Second tab"].map((title) => ({ type: "tab", attrs: { title }, content: [empty] })) } },
  { id: "details", label: "Expandable", icon: "expand", section: "Advanced blocks", words: "details toggle collapse mở rộng thu gọn", node: { type: "details", attrs: { title: "" }, content: [empty] } },
  { id: "columns", label: "Columns", icon: "columns", section: "Advanced blocks", words: "cột", node: { type: "columns", content: [{ type: "column", content: [empty] }, { type: "column", content: [empty] }] } },
  { id: "math", label: "Math & TeX", icon: "sigma", section: "Advanced blocks", words: "formula latex katex công thức toán", node: { type: "diagram", attrs: { format: "math", source: "e^{i\\pi} + 1 = 0" } } },
];

export const findBlocks = (query: string) => {
  const needle = fold(query.trim());
  if (!needle) return BLOCKS;
  const has = (text: string) => ` ${fold(text)}`.includes(` ${needle}`); // from the start of a word
  const byLabel = BLOCKS.filter((b) => has(b.label) || b.id.startsWith(needle));
  return [...byLabel, ...BLOCKS.filter((b) => !byLabel.includes(b) && has(b.words ?? ""))];
};
