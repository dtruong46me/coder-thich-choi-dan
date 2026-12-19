import { readImage } from "./image-markdown";

// A small Markdown dialect for posts, rendered to typed blocks. Runs on the server
// (public site) and in the browser (admin preview). All text is HTML-escaped; only the
// inline marks below produce tags, so post bodies can never inject markup.
//
//   ## Heading / ### Subheading
//   paragraph text with `code`, **bold**, *italic*, [link](https://…)
//   ```rust chord.rs {6,8-9}      fenced code: language, optional file name, highlighted lines
//   > quote
//   > [!TIP] Title                callout (TIP, NOTE or WARNING), following "> " lines are its text
//   - item / 1. item              lists
//   ![alt](url "caption")         image
//   ---                           divider

export type Block =
  | { kind: "p"; html: string }
  | { kind: "h2" | "h3"; id: string; text: string }
  | { kind: "code"; lang: string; file: string; lines: string[]; highlight: number[] }
  | { kind: "callout"; tone: "tip" | "note" | "warning"; title: string; html: string }
  | { kind: "quote"; html: string }
  | { kind: "list"; ordered: boolean; items: string[] }
  | { kind: "image"; src: string; alt: string; caption: string }
  | { kind: "hr" };

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const safeUrl = (url: string) => (/^(https?:\/\/|\/(?!\/)|#|mailto:)/i.test(url) ? url : "#");

/** Inline marks → HTML (input is raw Markdown, output is escaped HTML). */
export function inline(md: string): string {
  const codes: string[] = [];
  let s = md.replace(/`([^`]+)`/g, (_, c: string) => `\u0000${codes.push(c) - 1}\u0000`);
  s = esc(s)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*(?!\s)(.+?)\*/g, "$1<em>$2</em>")
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, text: string, url: string) => {
      const href = safeUrl(url.replace(/&amp;/g, "&"));
      const external = /^https?:/i.test(href) ? ' target="_blank" rel="noopener noreferrer"' : "";
      return `<a href="${esc(href)}"${external}>${text}</a>`;
    });
  return s.replace(/\u0000(\d+)\u0000/g, (_, i: string) => `<code>${esc(codes[Number(i)])}</code>`);
}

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

export function parseMarkdown(md: string): Block[] {
  const lines = md.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  const used = new Set<string>();
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) {
      i++;
      continue;
    }

    // fenced code
    const fence = line.match(/^```\s*([\w+-]*)\s*([^\s{]*)?\s*(?:\{([\d,\s-]+)\})?\s*$/);
    if (fence) {
      const body: string[] = [];
      i++;
      while (i < lines.length && !/^```\s*$/.test(lines[i])) body.push(lines[i++]);
      i++; // closing fence
      blocks.push({ kind: "code", lang: fence[1] || "text", file: fence[2] || "", lines: body, highlight: parseRanges(fence[3] ?? "") });
      continue;
    }

    const h = line.match(/^(#{2,3})\s+(.+)$/);
    if (h) {
      const text = h[2].trim();
      blocks.push({ kind: h[1].length === 2 ? "h2" : "h3", id: headingId(text, used), text });
      i++;
      continue;
    }

    if (/^(-{3,}|\*{3,})\s*$/.test(line)) {
      blocks.push({ kind: "hr" });
      i++;
      continue;
    }

    const img = readImage(line);
    if (img) {
      blocks.push({ kind: "image", alt: img.alt, src: safeUrl(img.url), caption: img.caption });
      i++;
      continue;
    }

    if (line.startsWith(">")) {
      const quoted: string[] = [];
      while (i < lines.length && lines[i].startsWith(">")) quoted.push(lines[i++].replace(/^>\s?/, ""));
      const callout = quoted[0].match(/^\[!(TIP|NOTE|WARNING)\]\s*(.*)$/i);
      if (callout) {
        blocks.push({
          kind: "callout",
          tone: callout[1].toLowerCase() as "tip" | "note" | "warning",
          title: callout[2] || callout[1][0] + callout[1].slice(1).toLowerCase(),
          html: inline(quoted.slice(1).join(" ")),
        });
      } else {
        blocks.push({ kind: "quote", html: inline(quoted.join(" ")) });
      }
      continue;
    }

    const listMatch = line.match(/^(\s*)([-*]|\d+\.)\s+/);
    if (listMatch) {
      const ordered = /\d/.test(listMatch[2]);
      const items: string[] = [];
      while (i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i])) {
        items.push(inline(lines[i].replace(/^\s*([-*]|\d+\.)\s+/, "")));
        i++;
      }
      blocks.push({ kind: "list", ordered, items });
      continue;
    }

    // paragraph: consecutive plain lines
    const para: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(```|#{2,3}\s|>|\s*([-*]|\d+\.)\s|!\[|-{3,}\s*$)/.test(lines[i])
    ) {
      para.push(lines[i++].trim());
    }
    if (para.length) blocks.push({ kind: "p", html: inline(para.join(" ")) });
    else i++; // unknown construct: skip the line rather than loop forever
  }
  return blocks;
}

/** Headings for the "In this post" list. */
export const headings = (blocks: Block[]) =>
  blocks.flatMap((b) => (b.kind === "h2" ? [{ id: b.id, text: b.text }] : []));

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
