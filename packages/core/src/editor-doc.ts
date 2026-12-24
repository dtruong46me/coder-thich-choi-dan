// Post blocks ⇄ the visual editor's document (ProseMirror JSON), and back to Markdown.
// Markdown stays the only stored format. parseMarkdown(toMarkdown(toDoc(blocks))) must
// give the same blocks back: `npm test` checks it.
import { imageMarkdown, type ImageAlign, type ImageWidth } from "./image-markdown";
import { writeInline, type Run } from "./inline";
import type { Align, Block, ListStyle } from "./markdown";
import { writePanel, type Panel } from "./panels";

export type DocNode = {
  type: string;
  attrs?: Record<string, unknown>;
  content?: DocNode[];
  marks?: { type: string; attrs?: Record<string, unknown> }[];
  text?: string;
};

// ---------------------------------------------------------------- blocks → document

const MARKS = ["bold", "italic", "strike", "underline", "code"] as const;

function inlineNodes(runs: Run[]): DocNode[] {
  return runs.flatMap((run) => {
    const marks: NonNullable<DocNode["marks"]> = [];
    if (run.href) marks.push({ type: "link", attrs: { href: run.href } });
    if (run.color) marks.push({ type: "textColor", attrs: { color: run.color } });
    if (run.highlight) marks.push({ type: "highlight", attrs: { color: run.highlight } });
    for (const mark of MARKS) if (run[mark]) marks.push({ type: mark });
    if (run.ruby) return [{ type: "ruby", attrs: { base: run.text, reading: run.ruby }, ...(marks.length ? { marks } : {}) }];
    return run.text.split("\n").flatMap((text, i): DocNode[] => [
      ...(i ? [{ type: "hardBreak" }] : []),
      ...(text ? [{ type: "text", text, ...(marks.length ? { marks } : {}) }] : []),
    ]);
  });
}

const paragraph = (runs: Run[] = []): DocNode => ({ type: "paragraph", content: inlineNodes(runs) });
const paragraphsOf = (list: Run[][]) => (list.length ? list.map(paragraph) : [paragraph()]);
const LIST_NODE: Record<ListStyle, [list: string, item: string]> = {
  bullet: ["bulletList", "listItem"],
  ordered: ["orderedList", "listItem"],
  task: ["taskList", "taskItem"],
};

const ranges = (lines: number[]) => {
  const out: [number, number][] = [];
  for (const n of lines) {
    const last = out.at(-1);
    if (last && n === last[1] + 1) last[1] = n;
    else out.push([n, n]);
  }
  return out.map(([a, b]) => (a === b ? `${a}` : `${a}-${b}`)).join(",");
};

function toNode(block: Block): DocNode {
  switch (block.kind) {
    case "p":
      return paragraph(block.text);
    case "h2":
    case "h3":
    case "h4":
      return { type: "heading", attrs: { level: Number(block.kind[1]) }, content: inlineNodes(block.text) };
    case "code": {
      const text = block.lines.join("\n");
      return {
        type: "codeBlock",
        attrs: { language: block.lang, file: block.file, highlight: ranges(block.highlight) },
        content: text ? [{ type: "text", text }] : [],
      };
    }
    case "mermaid":
    case "math":
      return { type: "diagram", attrs: { format: block.kind, source: block.source } };
    case "panel":
      return { type: "panel", attrs: { variant: block.variant, caption: block.caption, groups: block.groups } };
    case "callout":
      return { type: "callout", attrs: { tone: block.tone, title: block.title }, content: paragraphsOf(block.paragraphs) };
    case "quote":
      return { type: "blockquote", content: paragraphsOf(block.paragraphs) };
    case "list": {
      const [list, item] = LIST_NODE[block.style];
      return {
        type: list,
        ...(block.style === "ordered" ? { attrs: { start: block.start } } : {}),
        content: block.items.map((it) => ({
          type: item,
          ...(block.style === "task" ? { attrs: { checked: it.checked } } : {}),
          content: [paragraph(it.text), ...it.children.map(toNode)],
        })),
      };
    }
    case "table": {
      const row = (cells: Run[][], type: string): DocNode => ({
        type: "tableRow",
        content: cells.map((cell, i) => ({ type, attrs: { align: block.align[i] }, content: [paragraph(cell)] })),
      });
      return { type: "table", content: [row(block.head, "tableHeader"), ...block.rows.map((r) => row(r, "tableCell"))] };
    }
    case "image":
      return { type: "figure", attrs: { src: block.src, alt: block.alt, caption: block.caption, width: block.width ?? null, align: block.align ?? null } };
    case "embed":
      return { type: "embed", attrs: { url: block.url, title: block.title } };
    case "details":
      return { type: "details", attrs: { title: block.title }, content: nodes(block.blocks) };
    case "tabs": {
      const tabs = block.tabs.length ? block.tabs : [{ title: "", blocks: [] }];
      return { type: "tabs", content: tabs.map((t) => ({ type: "tab", attrs: { title: t.title }, content: nodes(t.blocks) })) };
    }
    case "columns": {
      const columns = [...block.columns, [], []].slice(0, Math.max(2, block.columns.length));
      return { type: "columns", content: columns.map((c) => ({ type: "column", content: nodes(c) })) };
    }
    case "hr":
      return { type: "horizontalRule" };
  }
}

const nodes = (blocks: Block[]): DocNode[] => (blocks.length ? blocks.map(toNode) : [paragraph()]);

export const toDoc = (blocks: Block[]): DocNode => ({ type: "doc", content: nodes(blocks) });

// ---------------------------------------------------------------- document → Markdown

function runsOf(node: DocNode | undefined): Run[] {
  return (node?.content ?? []).map((child) => {
    const run: Run = child.type === "ruby"
      ? { text: String(child.attrs?.base ?? ""), ruby: String(child.attrs?.reading ?? "") }
      : { text: child.type === "hardBreak" ? "\n" : child.text ?? "" };
    for (const mark of child.marks ?? []) {
      if (mark.type === "link") run.href = String(mark.attrs?.href ?? "");
      else if (mark.type === "textColor") run.color = mark.attrs?.color as Run["color"];
      else if (mark.type === "highlight") run.highlight = mark.attrs?.color as Run["highlight"];
      else {
        const known = MARKS.find((m) => m === mark.type);
        if (known) run[known] = true;
      }
    }
    return run;
  });
}

const oneLine = (value: unknown) => String(value ?? "").replace(/\s+/g, " ").trim();

/** Text lines that would start another kind of block get a backslash. */
const escapeStart = (line: string) =>
  line.replace(/^(\d+)(?=\.(\s|$))/, "$1\\").replace(/^(?=#{2,4}\s|>|-|::|!\[|@\[|\$\$|\|)/, "\\");

const textLines = (runs: Run[]) =>
  writeInline(runs)
    .split("\n")
    .map((line) => escapeStart(line.trim()));

/** Trailing breaks are dropped: they show nothing and would swallow the next line. */
const paragraphMd = (runs: Run[]) => textLines(runs).join("\n").replace(/^\n+|\n+$/g, "").replace(/\n/g, "\\\n");

function listMd(node: DocNode, indent: string): string {
  const start = Number(node.attrs?.start ?? 1);
  return (node.content ?? [])
    .map((item, i) => {
      const [first, ...rest] = item.content ?? [];
      const task = node.type === "taskList";
      const marker = node.type === "orderedList" ? `${start + i}.` : "-";
      const inner = indent + " ".repeat(marker.length + 1);
      let text = writeInline(runsOf(first)).replace(/^\s+|\s+$/g, "");
      if (!task) text = text.replace(/^\[(?=[ xX]\])/, "\\[");
      text = text.split("\n").map((l) => l.trim()).join("\\\n" + inner);
      const line = `${indent}${marker} ${task ? `[${item.attrs?.checked ? "x" : " "}] ` : ""}${text}`.trimEnd();
      return [line, ...rest.map((child) => listMd(child, inner))].join("\n");
    })
    .join("\n");
}

function tableMd(node: DocNode): string {
  const cell = (c: DocNode) =>
    writeInline(runsOf(c.content?.[0])).trim().replace(/<(?=br\s*\/?>)/gi, "\\<").replace(/\n/g, "<br>").replace(/\|/g, "\\|");
  const line = (cells: string[]) => `| ${cells.join(" | ")} |`;
  const [head, ...rows] = node.content ?? [];
  const rule = (head?.content ?? []).map((c) => {
    const align = c.attrs?.align as Align | undefined;
    return align === "center" ? ":---:" : align === "right" ? "---:" : align === "left" ? ":---" : "---";
  });
  return [line((head?.content ?? []).map(cell)), line(rule), ...rows.map((r) => line((r.content ?? []).map(cell)))].join("\n");
}

const quoteMd = (content: DocNode[] = []) =>
  content
    .map((p) => paragraphMd(runsOf(p)))
    .filter(Boolean)
    .join("\n\n")
    .split("\n")
    .map((l) => (l ? `> ${l}` : ">"))
    .join("\n");

function fenced(info: string, text: string) {
  const longest = Math.max(2, ...(text.match(/^`{3,}/gm) ?? []).map((f) => f.length));
  const fence = "`".repeat(longest + 1);
  return `${fence}${info}\n${text ? text + "\n" : ""}${fence}`;
}

function blockMd(node: DocNode): string {
  const attrs = node.attrs ?? {};
  switch (node.type) {
    case "paragraph":
      return paragraphMd(runsOf(node));
    case "heading": {
      const text = writeInline(runsOf(node)).replace(/\s+/g, " ").trim();
      return text ? `${"#".repeat(Number(attrs.level))} ${text}` : "";
    }
    case "codeBlock": {
      const text = (node.content ?? []).map((c) => c.text ?? "").join("");
      const info = [oneLine(attrs.language).replace(/[\s`]/g, "") || "text", oneLine(attrs.file).replace(/`/g, ""), attrs.highlight ? `{${attrs.highlight}}` : ""];
      return fenced(info.filter(Boolean).join(" "), text);
    }
    case "diagram": {
      const source = String(attrs.source ?? "").replace(/\s+$/, "");
      return attrs.format === "math" ? `$$\n${source}\n$$` : fenced("mermaid", source);
    }
    case "panel":
      return writePanel(attrs as Panel);
    case "callout": {
      const tone = String(attrs.tone ?? "note").toUpperCase();
      const body = quoteMd(node.content);
      return `> [!${tone}] ${oneLine(attrs.title)}`.trimEnd() + (body !== ">" ? "\n" + body : "");
    }
    case "blockquote": {
      const md = quoteMd(node.content);
      return md === ">" ? "" : md.replace(/^> \[!/, "> \\[!");
    }
    case "bulletList":
    case "orderedList":
    case "taskList":
      return listMd(node, "");
    case "table":
      return tableMd(node);
    case "figure":
      return attrs.src ? imageMarkdown({ url: String(attrs.src), alt: oneLine(attrs.alt), caption: oneLine(attrs.caption),
        width: (attrs.width ?? undefined) as ImageWidth | undefined, align: (attrs.align ?? undefined) as ImageAlign | undefined }) : "";
    case "embed":
      return attrs.url
        ? `@[${oneLine(attrs.title).replace(/[\\\]]/g, "\\$&")}](${String(attrs.url).replace(/\(/g, "%28").replace(/\)/g, "%29").replace(/\s/g, "%20")})`
        : "";
    case "details":
      return `:::details ${oneLine(attrs.title)}`.trimEnd() + `\n${blocksMd(node.content)}\n:::`;
    case "tabs":
      return `:::tabs\n${(node.content ?? []).map((t) => `::tab ${oneLine(t.attrs?.title)}`.trimEnd() + "\n" + blocksMd(t.content)).join("\n\n")}\n:::`;
    case "columns":
      return `:::columns\n${(node.content ?? []).map((c) => "::column\n" + blocksMd(c.content)).join("\n\n")}\n:::`;
    case "horizontalRule":
      return "---";
    default:
      return "";
  }
}

const blocksMd = (content: DocNode[] = []): string => content.map(blockMd).filter(Boolean).join("\n\n");

export const toMarkdown = (doc: DocNode): string => blocksMd(doc.content);

