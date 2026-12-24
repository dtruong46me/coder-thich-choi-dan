// `npm test`: the visual editor must never change a post by opening and saving it.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";

registerHooks({
  resolve: (id, context, next) => next(/^\.\.?\/[\w/-]+$/.test(id) ? id + ".ts" : id, context), // app code omits ".ts"
});
const { headings, parseMarkdown } = await import("../packages/core/src/markdown.ts");
const { toDoc, toMarkdown } = await import("../packages/core/src/editor-doc.ts");
const { mergeRuns, parseInline, writeInline } = await import("../packages/core/src/inline.ts");

const save = (md) => toMarkdown(toDoc(parseMarkdown(md)));
const roundTrip = (md) => {
  const once = save(md);
  assert.deepEqual(parseMarkdown(once), parseMarkdown(md), once);
  assert.equal(save(once), once);
};

test("sample posts survive", () => {
  const seed = readFileSync(new URL("../db/seed/001_sample_content.sql", import.meta.url), "utf8");
  const posts = [...seed.matchAll(/\$md\$([\s\S]*?)\$md\$/g)].map((m) => m[1]);
  assert(posts.length > 0);
  posts.forEach(roundTrip);
});

const FULL = String.raw`Intro with **bold**, *italic*, ~~old~~, \`code\` and [a **strong** link](https://x.test/a%28b%29).\
Second line, 2 \* 3, C:\dir, a == b, {start|stop}

==Nền vàng **đậm**== [đỏ [link](https://x.test)]{red} [xanh]{bg-blue u} {漢字|かんじ} **{実行|じっ|こう}**

## Heading with \`code\`
### Three
#### Four

- one
  - nested **b**
    1. deep
    2. deeper
- two
  - [ ] todo
  - [x] done

3. three
4. four\
   more

> quote one
>
> quote two

> [!WARNING] Careful
> First.
>
> Second.

| Name | Score |
| :--- | ---: |
| a \| b | \`x\` |
| two<br>lines |  |

\`\`\`ts src/my file.ts {1,3-5}
const a = 1;

:::
\`\`\`

\`\`\`\`text
\`\`\`
\`\`\`\`

\`\`\`mermaid
flowchart LR
  A --> B
\`\`\`

$$
\frac{a}{b}
$$

\`\`\`block:donut per week
# Before \# N2
Japanese | 9h
A \| B | 7h
# After
Japanese | 2h
\`\`\`

\`\`\`block:icons
book | Lorem | Ipsum | A · B | green
music | Lorem
\`\`\`

\`\`\`block:rows Lorem | Ipsum
A | B
\`\`\`

\`\`\`block:roadmap
Lorem | Ipsum
\`\`\`

\`\`\`block:tree
Root | note
  Child
  Child 2 | x
\`\`\`

![alt](/images/a.svg "cap \"q\"")

![small](/images/b.svg){width=50% align=left}

@[Video](https://youtu.be/abcdefgh)

:::details More
Hidden

:::tabs
::tab One
\`\`\`text
::tab not a tab
:::
\`\`\`
::tab Two
- x
:::
:::

:::columns
::column
Left
::column
Right
:::

---

End`.replaceAll("\\`", "`");

test("every block survives", () => {
  roundTrip(FULL);
  const all = (blocks) => blocks.flatMap((b) => [b, ...all([b.blocks, ...(b.tabs ?? []).map((t) => t.blocks), ...(b.columns ?? [])].flat().filter(Boolean))]);
  const kinds = new Set(all(parseMarkdown(FULL)).map((b) => b.kind));
  for (const kind of ["p", "h2", "h3", "h4", "code", "mermaid", "math", "panel", "callout", "quote", "list", "table", "image", "embed", "details", "tabs", "columns", "hr"]) assert(kinds.has(kind), kind);
});

test("typed text is never read as syntax", () => {
  for (const text of ["# x", "## x", "> x", "- x", "-", "---", "1. x", "* x", "```js", ":::tabs", "::tab", ":::", "![a](b)", "@[a](https://b.c)",
    "$$", "$$x$$", "| a | b |", "[ ] x", "**x**", "*x*", "~~x~~", "`x`", "[a](https://b.c)", "\\", "a\\", "\\*", "C:\\dir", "~", "a | b", "<br>", "[!TIP] x", "==x==", "[x]{red}", "{漢字|かんじ}", "a=="]) {
    const doc = (content) => ({ type: "doc", content });
    const p = { type: "paragraph", content: [{ type: "text", text }] };
    const runs = [{ text }];
    const read = (node) => parseMarkdown(toMarkdown(doc([node])));
    assert.deepEqual(read(p), [{ kind: "p", text: runs }], text);
    assert.deepEqual(read({ type: "blockquote", content: [p] }), [{ kind: "quote", paragraphs: [runs] }], text);
    assert.deepEqual(read({ type: "bulletList", content: [{ type: "listItem", content: [p] }] })[0].items[0].text, runs, text);
    assert.deepEqual(read({ type: "heading", attrs: { level: 2 }, content: p.content })[0].text, runs, text);
    const row = (type) => ({ type: "tableRow", content: [{ type, content: [p] }, { type, content: [p] }] });
    assert.deepEqual(read({ type: "table", content: [row("tableHeader"), row("tableCell")] })[0].rows, [[runs, runs]], text);
    const lines = { type: "paragraph", content: [{ type: "text", text: "a|b" }, { type: "hardBreak" }, { type: "text", text }] };
    assert.deepEqual(read(lines), [{ kind: "p", text: [{ text: "a|b\n" + text }] }], text);
  }
});

test("any mix of inline styles survives", () => {
  let seed = 7;
  const random = (n) => (seed = (seed * 16807) % 2147483647) % n;
  const words = ["a", "đàn", "x y", "*", "~", "`", "[", "](", "\\", "2*3", "!", "_", "=", "==", "{", "|", "}", "{red}"];
  for (let i = 0; i < 20000; i++) {
    const runs = Array.from({ length: 1 + random(5) }, () => {
      const run = { text: words[random(words.length)] };
      for (const mark of ["bold", "italic", "strike"]) if (random(3) === 0) run[mark] = true;
      if (random(4) === 0) run.highlight = ["yellow", "blue"][random(2)];
      if (random(6) === 0) run.color = "red";
      if (random(6) === 0) run.underline = true;
      if (random(9) === 0) Object.assign(run, { text: "漢字", ruby: "かん|じ" });
      else if (random(5) === 0) run.code = true;
      if (random(6) === 0) run.href = "https://x.test/";
      return run;
    });
    assert.deepEqual(parseInline(writeInline(runs)), mergeRuns(runs), JSON.stringify(runs) + writeInline(runs));
  }
});

test("the table of contents lists the largest headings used", () => {
  const list = (md) => headings(parseMarkdown(md)).map((h) => h.text);
  assert.deepEqual(list("## A\n\n### B\n\n## C"), ["A", "C"]);
  assert.deepEqual(list("### 問題1\n\n#### 1番\n\n### 問題2"), ["問題1", "問題2"]);
  assert.deepEqual(list("Only text"), []);
});
