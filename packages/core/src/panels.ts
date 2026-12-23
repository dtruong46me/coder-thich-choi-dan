// Panels: visual blocks made of short rows (tree, steps, stats, donut…). In Markdown each
// one is a fenced block that stays readable as text:
//
//   ```block:donut per week
//   # Before N2
//   Japanese | 9h
//   Flagship project | 7h
//   ```
//
// One row per line, cells split by " | ", indentation for tree levels, "# Name" starts a tab.

export type PanelField = { key: string; label: string; kind?: "image" | "color" | "url"; optional?: true };
export type PanelRow = { depth: number; cells: string[] };
export type PanelGroup = { label: string; rows: PanelRow[] };
export type Panel = { variant: PanelVariant; caption: string; groups: PanelGroup[] };

const title: PanelField = { key: "title", label: "Title" };
const note: PanelField = { key: "note", label: "Description", optional: true };
const image: PanelField = { key: "image", label: "Image URL", kind: "image", optional: true };
const link: PanelField = { key: "link", label: "Link", kind: "url", optional: true };
const label: PanelField = { key: "label", label: "Label" };
const value: PanelField = { key: "value", label: "Value" };

export const PANELS = {
  tree: { label: "Tree diagram", fields: [title, note] },
  steps: { label: "Steps", fields: [title, note, { key: "color", label: "Colour", kind: "color", optional: true }] },
  levels: { label: "Levels", fields: [{ key: "badge", label: "Badge" }, title, note] },
  numbers: { label: "Numbered highlights", fields: [title, note] },
  stats: { label: "Stat cards", fields: [label, value, note] },
  cards: { label: "Cards", fields: [title, note, link, image] },
  media: { label: "Image list", fields: [title, note, link, image] },
  donut: { label: "Donut chart", fields: [label, value], tabs: true, caption: "Text in the centre, e.g. per week" },
  bars: { label: "Bar chart", fields: [label, value], tabs: true, caption: "Caption" },
} as const satisfies Record<string, { label: string; fields: PanelField[]; tabs?: true; caption?: string }>;

export type PanelVariant = keyof typeof PANELS;
export const isPanel = (name: string): name is PanelVariant => Object.hasOwn(PANELS, name);

export const PANEL_COLORS = ["accent", "gold", "blue", "green", "red", "gray"] as const;

function splitCells(line: string): string[] {
  const cells = [""];
  for (let i = 0; i < line.length; i++) {
    if (line[i] === "\\" && /[\\|#]/.test(line[i + 1] ?? "")) cells[cells.length - 1] += line[++i];
    else if (line[i] === "|") cells.push("");
    else cells[cells.length - 1] += line[i];
  }
  return cells.map((c) => c.trim());
}

export function parsePanel(variant: PanelVariant, caption: string, lines: string[]): Panel {
  const width = PANELS[variant].fields.length;
  const groups: PanelGroup[] = [];
  for (const line of lines) {
    if (!line.trim()) continue;
    const tab = /^#\s*(.*)$/.exec(line);
    if (tab) {
      groups.push({ label: tab[1].trim(), rows: [] });
      continue;
    }
    if (!groups.length) groups.push({ label: "", rows: [] });
    const cells = splitCells(line);
    const depth = Math.floor(/^\s*/.exec(line)![0].replace(/\t/g, "  ").length / 2);
    groups.at(-1)!.rows.push({ depth, cells: Array.from({ length: width }, (_, i) => cells[i] ?? "") });
  }
  return { variant, caption, groups: groups.length ? groups : [{ label: "", rows: [] }] };
}

export function writePanel({ variant, caption, groups }: Panel): string {
  const clean = (s: string) => s.replace(/\s+/g, " ").trim();
  const lines = groups.flatMap((group, i) => [
    ...(group.label || i > 0 ? [`# ${clean(group.label)}`] : []),
    ...group.rows.map(({ depth, cells }) => {
      const used = cells.map((c) => clean(c).replace(/[\\|]/g, "\\$&").replace(/^#/, "\\#"));
      while (used.length > 1 && !used.at(-1)) used.pop();
      return "  ".repeat(depth) + (used.length === 1 && !used[0] ? "|" : used.join(" | "));
    }),
  ]);
  return ["```block:" + variant + (clean(caption) ? " " + clean(caption) : ""), ...lines, "```"].join("\n");
}

/** "9h" → 9 and "h"; "1.288 giờ" keeps its text for display and reads as a number for the chart. */
export function amount(text: string): { value: number; unit: string } {
  const m = /^\s*([\d.,]*\d)\s*(.*)$/.exec(text);
  if (!m) return { value: 0, unit: "" };
  const digits = /^\d{1,3}([.,]\d{3})+$/.test(m[1]) ? m[1].replace(/[.,]/g, "") : m[1].replace(",", ".");
  return { value: Number(digits) || 0, unit: m[2].trim() };
}
