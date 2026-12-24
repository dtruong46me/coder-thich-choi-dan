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

const LONG = "Lorem ipsum dolor sit amet, consectetur adipiscing elit.";
const SAMPLE: Record<PanelVariant, string[][]> = {
  tree: [["Lorem", ""], ["Ipsum", ""], ["Dolor", ""], ["Sit amet", ""]],
  steps: [["Lorem ipsum", LONG, "accent"], ["Dolor sit", "", "gold"], ["Amet elit", "", "blue"]],
  roadmap: [["Lorem ipsum", LONG], ["Dolor sit amet", "Sed do eiusmod tempor incididunt ut labore."], ["Consectetur", "Ut enim ad minim veniam."]],
  icons: [["book", "Lorem ipsum", LONG, "Dolor · Sit amet", "green"], ["health", "Dolor sit amet", "Sed do eiusmod tempor incididunt ut labore.", "Elit · Sed do", "green"], ["music", "Consectetur", "Ut enim ad minim veniam.", "", "purple"]],
  tiles: [["database", "Lorem ipsum", LONG, "Dolor · Sit amet", "blue"], ["mic", "Dolor sit amet", "Sed do eiusmod tempor incididunt ut labore.", "Elit · Sed do", "blue"], ["brain", "Consectetur", "Ut enim ad minim veniam.", "", "blue"]],
  rows: [["Lorem", "Dolor sit amet"], ["Ipsum", "Consectetur adipiscing elit"], ["Dolor", "Sed do eiusmod tempor"]],
  levels: [["L0", "Lorem ipsum", "Dolor sit amet"], ["L1", "Consectetur", "Adipiscing elit"]],
  numbers: [["Lorem ipsum", "Dolor sit amet"], ["Consectetur", "Adipiscing elit"]],
  stats: [["Lorem ipsum", "150–200", ""], ["Dolor sit", "100+", ""], ["Consectetur", "25", ""], ["Adipiscing", "12+", ""]],
  cards: [["Lorem ipsum", "Dolor sit amet", "", ""], ["Consectetur", "Adipiscing elit", "", ""]],
  media: [["Lorem ipsum", "Dolor sit amet", "", ""], ["Consectetur", "Adipiscing elit", "", ""]],
  donut: [["Lorem", "9"], ["Ipsum", "7"], ["Dolor", "2"]],
  bars: [["Lorem", "12"], ["Ipsum", "8"], ["Dolor", "5"]],
};

const panel = (variant: PanelVariant, icon: IconName, section: BlockItem["section"], words: string): BlockItem => ({
  id: variant,
  label: PANELS[variant].label,
  icon,
  section,
  words,
  node: {
    type: "panel",
    attrs: { variant, caption: variant === "rows" ? "Lorem | Ipsum" : "", groups: [{ label: "", rows: SAMPLE[variant].map((cells, i) => ({ depth: variant === "tree" && i > 0 ? 1 : 0, cells })) }] },
  },
});

export const MERMAID_SAMPLES: Record<string, string> = {
  Flowchart: "flowchart LR\n  A[Lorem] --> B{Ipsum?}\n  B -- Dolor --> C[Sit amet]\n  B -- Elit --> A",
  Sequence: "sequenceDiagram\n  Lorem->>Ipsum: Dolor sit\n  Ipsum-->>Lorem: Amet",
  "Mind map": "mindmap\n  root((Lorem))\n    Ipsum\n      Dolor\n    Sit amet",
  Timeline: "timeline\n  title Lorem ipsum\n  Dolor : Sit amet\n  Elit : Consectetur",
  Gantt: "gantt\n  dateFormat YYYY-MM-DD\n  section Lorem\n  Ipsum :a, 2027-01-01, 14d\n  Dolor :after a, 30d",
  "Database (ER)": "erDiagram\n  LOREM ||--o{ IPSUM : dolor\n  LOREM }o--|| AMET : sit",
  "State machine": "stateDiagram-v2\n  [*] --> Lorem\n  Lorem --> Ipsum\n  Ipsum --> [*]",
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
  panel("roadmap", "steps", "Diagrams & charts", "timeline plan lộ trình kế hoạch tháng"),
  panel("icons", "health", "Diagrams & charts", "list biểu tượng danh sách mục tiêu"),
  panel("tiles", "database", "Diagrams & charts", "project list biểu tượng dự án danh sách"),
  panel("rows", "table", "Diagrams & charts", "bảng hai cột kỹ năng"),
  panel("levels", "dashboard", "Diagrams & charts", "roadmap cấp độ mức"),
  panel("numbers", "ordered", "Diagrams & charts", "highlight 01 02 danh sách nổi bật"),
  panel("stats", "chart", "Diagrams & charts", "metric number chỉ số thống kê"),
  panel("donut", "pie", "Diagrams & charts", "pie biểu đồ tròn"),
  panel("bars", "bars", "Diagrams & charts", "biểu đồ cột thanh"),

  { id: "image", label: "Insert image…", icon: "image", section: "Advanced blocks", words: "photo upload ảnh hình" },
  { id: "embed", label: "Embed a URL…", icon: "external", section: "Advanced blocks", words: "youtube spotify soundcloud video link nhúng", node: { type: "embed", attrs: { url: "", title: "" } } },
  panel("cards", "cards", "Advanced blocks", "grid thẻ"),
  panel("media", "image", "Advanced blocks", "ảnh kèm chữ"),
  { id: "tabs", label: "Tabs", icon: "tabs", section: "Advanced blocks", words: "thẻ chuyển", node: { type: "tabs", content: ["Lorem", "Ipsum"].map((title) => ({ type: "tab", attrs: { title }, content: [empty] })) } },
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
