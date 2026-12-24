import { readImage, type ImageLayout } from "./image-markdown";
import { parseInline, plainText, safeUrl, type Run } from "./inline";
import { isPanel, parsePanel, type Panel } from "./panels";

// A small Markdown dialect for posts, parsed to typed blocks. Runs on the server (public
// site) and in the browser (admin). Text becomes styled runs (see inline.ts), never HTML.
// editor-doc.ts writes the same dialect back, so keep the two files in step.
//
//   ## Heading / ### Subheading / #### Small heading
//   paragraph text (inline marks: see parseInline); a line ending in "\\" breaks without starting a new paragraph
//   ```rust chord.rs {6,8-9}      fenced code: language, optional file name, highlighted lines
//   ```mermaid                    diagram          $$ … $$   formula (TeX)
//   ```block:steps                panel, see panels.ts
//   > quote
//   > [!TIP] Title                GitHub alert (NOTE, TIP, IMPORTANT, WARNING, CAUTION)
//   - item / 1. item / - [x] task lists, nested by indentation
//   | a | b |                     table, second line | --- | --- |
//   ![alt](url "caption"){width=50% align=left}   image; the braces are optional
//   @[title](url)                 embedded page or link card
//   :::details Title … :::        expandable section
//   :::tabs, ::tab Title … :::    tabs             :::columns, ::column … :::   columns
//   ---                           divider

export type ListStyle = "bullet" | "ordered" | "task";
export type ListItem = { text: Run[]; checked: boolean; children: Block[] };
/** GitHub's five alerts. */
export const TONES = ["note", "tip", "important", "warning", "caution"] as const;
export type Tone = (typeof TONES)[number];
export type Align = "left" | "center" | "right" | null;

export type Block =
  | { kind: "p"; text: Run[] }
  | { kind: "h2" | "h3" | "h4"; id: string; text: Run[] }
  | { kind: "code"; lang: string; file: string; lines: string[]; highlight: number[] }
  | { kind: "mermaid" | "math"; source: string }
  | ({ kind: "panel" } & Panel)
  | { kind: "callout"; tone: Tone; title: string; paragraphs: Run[][] }
  | { kind: "quote"; paragraphs: Run[][] }
  | { kind: "list"; style: ListStyle; start: number; items: ListItem[] }
  | { kind: "table"; align: Align[]; head: Run[][]; rows: Run[][][] }
  | { kind: "image"; src: string; alt: string; caption: string } & ImageLayout
  | { kind: "embed"; url: string; title: string }
  | { kind: "details"; title: string; blocks: Block[] }
  | { kind: "tabs"; tabs: { title: string; blocks: Block[] }[] }
  | { kind: "columns"; columns: Block[][] }
  | { kind: "hr" };

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const headingId = (text: string, used: Set<string>) => {
  const base =
    text
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/đ/g, "d")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "section";
  let id = base;
  for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
  used.add(id);
  return id;
};

const parseRanges = (spec: string) =>
  spec
    .split(",")
    .flatMap((part) => {
      const [a, b] = part.split("-").map(Number);
      return Number.isFinite(a) ? Array.from({ length: (Number.isFinite(b) ? b : a) - a + 1 }, (_, i) => a + i) : [];
    })
    .filter((n) => n > 0);

const FENCE = /^(`{3,})\s*([^`]*)$/;
const LIST = /^(\s*)([-*]|\d{1,9}\.)(?:\s+(.*))?$/;
const HEADING = /^(#{2,4})\s+(.+)$/;
const RULE = /^(-{3,}|\*{3,})\s*$/;
const CONTAINER = /^:::(details|tabs|columns)(?:\s+(.*))?$/;
const EMBED = /^@\[((?:\\.|[^\]\\])*)\]\((https?:\/\/[^)\s]+)\)\s*$/i;
const TABLE_RULE = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;

const isTable = (lines: string[], i: number) =>
  lines[i].includes("|") && !!lines[i + 1]?.includes("|") && TABLE_RULE.test(lines[i + 1]);

const startsBlock = (lines: string[], i: number) => {
  const line = lines[i];
  return FENCE.test(line) || HEADING.test(line) || RULE.test(line) || line.startsWith(">") || LIST.test(line) ||
    line.startsWith("![") || line.trim() === "$$" || CONTAINER.test(line) || EMBED.test(line) || isTable(lines, i);
};

/** A trailing backslash (not an escaped one) is a line break; other line ends are spaces. */
const breaksLine = (line: string) => /(^|[^\\])(\\\\)*\\$/.test(line);
const joinLines = (lines: string[]) =>
  lines.map((line, i) => (i === lines.length - 1 ? line : breaksLine(line) ? line.slice(0, -1) + "\n" : line + " ")).join("");

const paragraphs = (lines: string[]): Run[][] => {
  const out: string[][] = [[]];
  for (const line of lines) {
    if (line.trim()) out.at(-1)!.push(line.trim());
    else if (out.at(-1)!.length) out.push([]);
  }
  return out.filter((p) => p.length).map((p) => parseInline(joinLines(p)));
};

function tableCells(line: string): Run[][] {
  const inner = line.trim().replace(/^\|/, "").replace(/(^|[^\\])\|$/, "$1");
  return inner.split(/(?<!\\)\|/).map((cell) => parseInline(cell.trim().replace(/\\\|/g, "|").replace(/(?<!\\)<br\s*\/?>/gi, "\n")));
}

function parseList(lines: string[], start: number): { block: Extract<Block, { kind: "list" }>; next: number } {
  const read = (line: string | undefined) => {
    const m = line === undefined ? null : LIST.exec(line);
    if (!m) return null;
    const task = /^\[([ xX])\](?:\s+(.*))?$/.exec(m[3] ?? "");
    const ordered = /\d/.test(m[2]);
    return {
      indent: m[1].replace(/\t/g, "    ").length,
      style: (ordered ? "ordered" : task ? "task" : "bullet") as ListStyle,
      number: ordered ? Number.parseInt(m[2], 10) : 1,
      checked: !ordered && !!task && task[1] !== " ",
      text: !ordered && task ? task[2] ?? "" : m[3] ?? "",
    };
  };
  const first = read(lines[start])!;
  const items: ListItem[] = [];
  let i = start;
  for (let item = read(lines[i]); item && item.indent >= first.indent; item = read(lines[i])) {
    if (items.length && item.indent >= first.indent + 2) {
      const child = parseList(lines, i);
      items.at(-1)!.children.push(child.block);
      i = child.next;
      continue;
    }
    if (item.style !== first.style) break;
    const text = [item.text];
    i++;
    while (breaksLine(text.at(-1)!) && lines[i]?.trim()) text.push(lines[i++].trim());
    items.push({ text: parseInline(joinLines(text)), checked: item.checked, children: [] });
  }
  return { block: { kind: "list", style: first.style, start: first.number, items }, next: i };
}

/** Lines up to the ":::" that closes the container opened before `start`. */
function containerBody(lines: string[], start: number) {
  let depth = 1;
  let fence = "";
  let i = start;
  for (; i < lines.length; i++) {
    const mark = FENCE.exec(lines[i])?.[1];
    if (fence) {
      if (mark && mark.length >= fence.length && lines[i].trim() === mark) fence = "";
    } else if (mark) fence = mark;
    else if (CONTAINER.test(lines[i])) depth++;
    else if (/^:::\s*$/.test(lines[i]) && --depth === 0) break;
  }
  return { body: lines.slice(start, i), next: i + 1 };
}

/** Splits a tabs or columns body at its own "::tab" / "::column" lines, not at nested ones. */
function containerParts(body: string[], name: "tab" | "column") {
  const marker = new RegExp(`^::${name}(?:\\s+(.*))?$`);
  const parts: { title: string; lines: string[] }[] = [];
  for (let i = 0; i < body.length; ) {
    const m = marker.exec(body[i]);
    if (m) {
      parts.push({ title: m[1]?.trim() ?? "", lines: [] });
      i++;
      continue;
    }
    if (!parts.length) {
      if (!body[i].trim()) {
        i++;
        continue;
      }
      parts.push({ title: "", lines: [] });
    }
    const fence = FENCE.exec(body[i])?.[1];
    let next = i + 1;
    if (fence) {
      while (next < body.length && !(body[next].trim().startsWith(fence) && /^`+$/.test(body[next].trim()))) next++;
      next++;
    } else if (CONTAINER.test(body[i])) next = containerBody(body, i + 1).next;
    parts.at(-1)!.lines.push(...body.slice(i, next));
    i = next;
  }
  return parts;
}

export function parseMarkdown(md: string): Block[] {
  return parseBlocks(md.replace(/\r\n?/g, "\n").split("\n"), new Set());
}

function parseBlocks(lines: string[], used: Set<string>): Block[] {
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) {
      i++;
      continue;
    }

    const fence = FENCE.exec(line);
    if (fence) {
      const body: string[] = [];
      i++;
      while (i < lines.length && !(/^`+\s*$/.test(lines[i]) && lines[i].trim().length >= fence[1].length)) body.push(lines[i++]);
      i++; // closing fence
      const [, lang, info] = /^(\S*)\s*(.*)$/.exec(fence[2].trim())!;
      const panel = lang.startsWith("block:") ? lang.slice(6) : "";
      if (lang === "mermaid") blocks.push({ kind: "mermaid", source: body.join("\n") });
      else if (isPanel(panel)) blocks.push({ kind: "panel", ...parsePanel(panel, info, body) });
      else {
        const spec = /^(.*?)\s*(?:\{([\d,\s-]+)\})?$/.exec(fence[2].trim())!;
        const [, name, file] = /^(\S*)\s*(.*)$/.exec(spec[1])!;
        blocks.push({ kind: "code", lang: name || "text", file, lines: body, highlight: parseRanges(spec[2] ?? "") });
      }
      continue;
    }

    const formula = /^\$\$(.+)\$\$\s*$/.exec(line);
    if (formula || line.trim() === "$$") {
      const body: string[] = formula ? [formula[1].trim()] : [];
      i++;
      if (!formula) {
        while (i < lines.length && lines[i].trim() !== "$$") body.push(lines[i++]);
        i++;
      }
      blocks.push({ kind: "math", source: body.join("\n") });
      continue;
    }

    const container = CONTAINER.exec(line);
    if (container) {
      const { body, next } = containerBody(lines, i + 1);
      i = next;
      const title = container[2]?.trim() ?? "";
      if (container[1] === "details") blocks.push({ kind: "details", title, blocks: parseBlocks(body, used) });
      else if (container[1] === "tabs") {
        blocks.push({ kind: "tabs", tabs: containerParts(body, "tab").map((t) => ({ title: t.title, blocks: parseBlocks(t.lines, used) })) });
      } else blocks.push({ kind: "columns", columns: containerParts(body, "column").map((c) => parseBlocks(c.lines, used)) });
      continue;
    }

    const h = HEADING.exec(line);
    if (h) {
      const text = parseInline(h[2].trim());
      blocks.push({ kind: `h${h[1].length}` as "h2" | "h3" | "h4", id: headingId(plainText(text), used), text });
      i++;
      continue;
    }

    if (RULE.test(line)) {
      blocks.push({ kind: "hr" });
      i++;
      continue;
    }

    const img = readImage(line);
    if (img) {
      blocks.push({ kind: "image", alt: img.alt, src: safeUrl(img.url), caption: img.caption, ...(img.width && { width: img.width }), ...(img.align && { align: img.align }) });
      i++;
      continue;
    }

    const embed = EMBED.exec(line);
    if (embed) {
      blocks.push({ kind: "embed", title: embed[1].replace(/\\([\\\]])/g, "$1"), url: embed[2] });
      i++;
      continue;
    }

    if (line.startsWith(">")) {
      const quoted: string[] = [];
      while (i < lines.length && lines[i].startsWith(">")) quoted.push(lines[i++].replace(/^>\s?/, ""));
      const callout = quoted[0].match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*(.*)$/i);
      if (callout) {
        blocks.push({
          kind: "callout",
          tone: callout[1].toLowerCase() as Tone,
          title: callout[2].trim() || callout[1][0].toUpperCase() + callout[1].slice(1).toLowerCase(),
          paragraphs: paragraphs(quoted.slice(1)),
        });
      } else {
        blocks.push({ kind: "quote", paragraphs: paragraphs(quoted) });
      }
      continue;
    }

    if (LIST.test(line)) {
      const { block, next } = parseList(lines, i);
      blocks.push(block);
      i = next;
      continue;
    }

    if (isTable(lines, i)) {
      const head = tableCells(line);
      const align = lines[i + 1].trim().replace(/^\||\|$/g, "").split("|").map((c): Align => {
        const [left, right] = [c.trim().startsWith(":"), c.trim().endsWith(":")];
        return left && right ? "center" : right ? "right" : left ? "left" : null;
      });
      const width = head.length;
      const fit = <T,>(row: T[], empty: T) => Array.from({ length: width }, (_, n) => row[n] ?? empty);
      const rows: Run[][][] = [];
      i += 2;
      while (i < lines.length && lines[i].trim() && lines[i].includes("|")) rows.push(fit(tableCells(lines[i++]), []));
      blocks.push({ kind: "table", align: fit<Align>(align, null), head, rows });
      continue;
    }

    // paragraph: this line, then every plain line after it
    const para = [line.trim()];
    i++;
    while (i < lines.length && lines[i].trim() && !startsBlock(lines, i)) para.push(lines[i++].trim());
    blocks.push({ kind: "p", text: parseInline(joinLines(para)) });
  }
  return blocks;
}

/** Headings for the "In this post" list: those of the largest size the post uses. */
export function headings(blocks: Block[]) {
  const level = (["h2", "h3", "h4"] as const).find((kind) => blocks.some((b) => b.kind === kind));
  return blocks.flatMap((b) => ((b.kind === "h2" || b.kind === "h3" || b.kind === "h4") && b.kind === level ? [{ id: b.id, text: plainText(b.text) }] : []));
}

// ---------------------------------------------------------------- code highlighting

const KEYWORDS = new Set(
  (
    "fn let mut const pub struct enum impl trait use mod match if else for while loop return in as where self Self " +
    "def class import from return lambda async await yield with try except finally raise None True False and or not is " +
    "function var new this typeof interface type export default extends implements static void null undefined true false"
  ).split(" "),
);

/**
 * Very small highlighter: keywords, Capitalised names, strings, numbers and line
 * comments. Returns escaped HTML with tk-* classes.
 */
export function highlight(line: string): string {
  const re = /(\/\/.*$|#(?!\[).*$)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|\b(\d+(?:\.\d+)?)\b|\b([A-Za-z_]\w*)\b/g;
  let out = "";
  let last = 0;
  for (const m of line.matchAll(re)) {
    out += esc(line.slice(last, m.index));
    const [tok, comment, str, num, word] = m;
    if (comment) out += `<span class="tk-cm">${esc(tok)}</span>`;
    else if (str) out += `<span class="tk-str">${esc(tok)}</span>`;
    else if (num) out += `<span class="tk-num">${tok}</span>`;
    else if (word && KEYWORDS.has(word)) out += `<span class="tk-kw">${tok}</span>`;
    else if (word && /^[A-Z]/.test(word)) out += `<span class="tk-ty">${tok}</span>`;
    else if (word && line[(m.index ?? 0) + tok.length] === "(") out += `<span class="tk-fn">${tok}</span>`;
    else out += esc(tok);
    last = (m.index ?? 0) + tok.length;
  }
  return out + esc(line.slice(last));
}
