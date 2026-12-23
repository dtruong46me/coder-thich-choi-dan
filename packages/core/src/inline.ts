// Inline Markdown ⇄ styled runs. Runs are plain data: the site renders them as React
// elements and the editor as rich text, so post bodies can never inject markup.

export const TEXT_COLORS = ["red", "orange", "gold", "green", "blue", "purple", "gray"] as const;
export const HIGHLIGHTS = ["yellow", "blue", "green", "pink", "purple"] as const;
export type TextColor = (typeof TEXT_COLORS)[number];
export type Highlight = (typeof HIGHLIGHTS)[number];

export type Run = {
  text: string;
  bold?: true;
  italic?: true;
  strike?: true;
  underline?: true;
  code?: true;
  href?: string;
  color?: TextColor;
  highlight?: Highlight;
  /** Furigana over `text`: "かんじ" for the whole word, or "かん|じ" for one reading per character. */
  ruby?: string;
};
type Mark = "bold" | "italic" | "strike" | "yellow";

export const safeUrl = (url: string) => (/^(https?:\/\/|\/(?!\/)|#|mailto:)/i.test(url) ? url : "#");

const ESCAPABLE = /[\\*`~=[\]{#>\-.)|:$!@<]/;
const DELIMITER: Record<Mark, string> = { bold: "**", italic: "*", strike: "~~", yellow: "==" };

const CODE = /^(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/;
const RUBY = /^\{([^{}|\n]+)\|([^{}\n]+)\}/;
const JAPANESE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

/** Furigana needs a Japanese word under it, so text like {start|stop} stays text. */
export const canHaveRuby = (base: string) => JAPANESE.test(base) && !/[{}|\n]/.test(base);

/** The text inside the bracket that opens at the start of `s`, or null if it never closes. */
function bracketed(s: string): string | null {
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "\\") i++;
    else if (s[i] === "`") i += (CODE.exec(s.slice(i))?.[0].length ?? 1) - 1;
    else if (s[i] === "[") depth++;
    else if (s[i] === "]" && --depth === 0) return s.slice(1, i);
  }
  return null;
}

/** "red bg-blue u" → style, or null when a word is not one of ours. */
function spanStyle(spec: string): Partial<Run> | null {
  const style: Partial<Run> = {};
  for (const word of spec.trim().split(/\s+/)) {
    const bg = word.startsWith("bg-") ? HIGHLIGHTS.find((h) => h === word.slice(3)) : undefined;
    const color = TEXT_COLORS.find((c) => c === word);
    if (word === "u") style.underline = true;
    else if (bg) style.highlight = bg;
    else if (color) style.color = color;
    else return null;
  }
  return style;
}

const spanSpec = (run: Run) =>
  [run.color, run.highlight && run.highlight !== "yellow" ? `bg-${run.highlight}` : "", run.underline ? "u" : ""].filter(Boolean).join(" ");

/**
 * `**bold**`, `*italic*`, `~~strike~~`, `==highlight==`, `code`, `[text](url)`, `{漢字|かんじ}`,
 * `[text]{red bg-blue u}` for colours and underline, and `\*` escapes. A newline is a line break.
 */
export function parseInline(md: string): Run[] {
  const runs: Run[] = [];
  const open: { mark: Mark; at: number }[] = [];
  const text = (s: string) => runs.push({ text: s });

  const begin = (mark: Mark) => {
    open.push({ mark, at: runs.length });
    text(DELIMITER[mark]); // stays as typed unless it is closed
  };
  /** Closes the nearest open `mark`; anything opened after it was never closed and stays literal. */
  const end = (mark: Mark) => {
    const i = open.findLastIndex((o) => o.mark === mark);
    if (i < 0 || open[i].at === runs.length - 1) return false;
    for (const run of runs.slice(open[i].at + 1)) {
      if (mark === "yellow") run.highlight ??= "yellow";
      else run[mark] = true;
    }
    runs[open[i].at].text = "";
    open.length = i;
    return true;
  };
  const isOpen = (mark: Mark) => open.some((o) => o.mark === mark);

  for (let i = 0; i < md.length; ) {
    const rest = md.slice(i);
    if (rest[0] === "\\" && rest[1] && ESCAPABLE.test(rest[1])) {
      text(rest[1]);
      i += 2;
      continue;
    }
    const code = CODE.exec(rest);
    if (code) {
      const inner = /^ [\s\S]*[^ ][\s\S]* $/.test(code[2]) ? code[2].slice(1, -1) : code[2];
      runs.push({ text: inner, code: true });
      i += code[0].length;
      continue;
    }
    const ruby = RUBY.exec(rest);
    if (ruby && canHaveRuby(ruby[1])) {
      runs.push({ text: ruby[1], ruby: ruby[2] });
      i += ruby[0].length;
      continue;
    }
    const inside = rest[0] === "[" ? bracketed(rest) : null;
    if (inside) {
      const after = rest.slice(inside.length + 2);
      const link = /^\(([^)\s]+)\)/.exec(after);
      const span = /^\{([a-z -]+)\}/.exec(after);
      const style: Partial<Run> | null = link ? { href: safeUrl(link[1]) } : span ? spanStyle(span[1]) : null;
      if (style) {
        for (const run of parseInline(inside)) runs.push({ ...run, ...style });
        i += inside.length + 2 + (link ?? span)![0].length;
        continue;
      }
    }
    if (rest.startsWith("==")) {
      const closes = !/\s/.test(md[i - 1] ?? " ") && end("yellow");
      if (!closes) {
        if (rest[2] && !/[\s=]/.test(rest[2])) begin("yellow");
        else text("==");
      }
      i += 2;
      continue;
    }
    if (rest.startsWith("~~")) {
      if (!end("strike")) begin("strike");
      i += 2;
      continue;
    }
    const stars = /^\*+/.exec(rest)?.[0].length ?? 0;
    if (stars) {
      const followed = !!md[i + stars] && !/\s/.test(md[i + stars]);
      for (let n = stars; n > 0; ) {
        const top = open.findLast((o) => o.mark === "bold" || o.mark === "italic")?.mark;
        if (n === 2 && isOpen("bold") && end("bold")) n = 0;
        else if (top === "bold" && n >= 2 && end("bold")) n -= 2;
        else if (top === "italic" && n !== 2 && end("italic")) n -= 1;
        else if (n >= 2) {
          begin("bold");
          n -= 2;
        } else {
          if (followed) begin("italic");
          else text("*");
          n -= 1;
        }
      }
      i += stars;
      continue;
    }
    const plain = /^[^\\`[~*={]+/.exec(rest)?.[0] ?? rest[0];
    text(plain);
    i += plain.length;
  }
  return mergeRuns(runs);
}

const sameStyle = (a: Run, b: Run) =>
  a.bold === b.bold && a.italic === b.italic && a.strike === b.strike && a.code === b.code && a.href === b.href &&
  a.underline === b.underline && a.color === b.color && a.highlight === b.highlight && !a.ruby && !b.ruby;

export function mergeRuns(runs: Run[]): Run[] {
  const out: Run[] = [];
  for (const run of runs) {
    const last = out.at(-1);
    if (!run.text) continue;
    if (last && sameStyle(last, run)) last.text += run.text;
    else out.push({ ...run });
  }
  return out;
}

export const plainText = (runs: Run[]) => runs.map((r) => r.text).join("").replace(/\n/g, " ");

/** Splits runs into neighbours that share a value, e.g. one link with several styles inside. */
export function groupRuns<T>(runs: Run[], value: (run: Run) => T): { value: T; runs: Run[] }[] {
  const groups: { value: T; runs: Run[] }[] = [];
  for (const run of runs) {
    const v = value(run);
    const last = groups.at(-1);
    if (last && last.value === v) last.runs.push(run);
    else groups.push({ value: v, runs: [run] });
  }
  return groups;
}

type Escapes = { brackets: boolean; braces: boolean };

function escapeText(text: string, { brackets, braces }: Escapes) {
  return text
    .replace(/\\(?=[\\*`~=[\]{#>\-.)|:$!@<\n]|$)/g, "\\\\")
    .replace(/[*`]/g, "\\$&")
    .replace(/~(?=~|$)|=(?==|$)|^=/g, "\\$&")
    .replace(brackets ? /[[\]]/g : /(?!)/g, "\\$&")
    .replace(braces ? /\{/g : /(?!)/g, "\\{");
}

function codeSpan(text: string) {
  const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((s) => s.length));
  const fence = "`".repeat(longest + 1);
  const body = text.replace(/\n/g, " ");
  const pad = /^`|`$|^ .*[^ ].* $/.test(body) ? " " : "";
  return fence + pad + body + pad + fence;
}

/** Runs → Markdown. Line breaks come out as "\n"; the caller decides how to write them. */
export function writeInline(input: Run[]): string {
  const all = mergeRuns(input);
  const plain = plainText(all);
  const escapes = { brackets: /\][({]/.test(plain), braces: /\{[^{}]*\|/.test(plain) };

  const leaf = (r: Run, inBrackets: boolean) =>
    r.code ? codeSpan(r.text)
      : r.ruby && canHaveRuby(r.text) ? `{${r.text}|${r.ruby.replace(/[{}\n]/g, "")}}`
        : escapeText(r.text, { ...escapes, brackets: escapes.brackets || inBrackets });

  const write = (runs: Run[], marks: Mark[], inBrackets: boolean): string => {
    const [mark, ...rest] = marks;
    if (!mark) return runs.map((r) => leaf(r, inBrackets)).join("");
    return groupRuns(runs, (r) => (mark === "yellow" ? r.highlight === "yellow" : !!r[mark]))
      .map((group) => {
        const md = write(group.runs, rest, inBrackets);
        if (!group.value) return md;
        // Delimiters must touch the text: move outer spaces out of the mark.
        const [, before, body, after] = /^(\s*)([\s\S]*?)(\s*)$/.exec(md)!;
        return body ? before + DELIMITER[mark] + body + DELIMITER[mark] + after : md;
      })
      .join("");
  };
  const links = (runs: Run[], inSpan: boolean) =>
    groupRuns(runs, (r) => r.href)
      .map((group) => {
        const md = write(group.runs, ["yellow", "bold", "italic", "strike"], inSpan || !!group.value);
        if (!group.value || !md.trim()) return md;
        const url = group.value.replace(/[()\s]/g, (c) => (c === "(" ? "%28" : c === ")" ? "%29" : "%20"));
        return `[${md.replace(/\n/g, " ")}](${url})`;
      })
      .join("");
  return groupRuns(all, spanSpec)
    .map((group) => {
      const md = links(group.runs, !!group.value);
      return group.value && md.trim() ? `[${md}]{${group.value}}` : md;
    })
    .join("");
}
