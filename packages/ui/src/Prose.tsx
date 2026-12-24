import type { CSSProperties } from "react";
import type { Run } from "@ctcd/core/inline";
import { highlight, parseMarkdown, type Block, type Tone } from "@ctcd/core/markdown";
import { CopyCode } from "./CopyCode";
import { Embed } from "./Embed";
import { Icon, type IconName } from "./Icon";
import { Inline } from "./Inline";
import { MathBlock } from "./MathBlock";
import { Mermaid } from "./Mermaid";
import { PanelView } from "./Panel";
import { TabView } from "./TabView";

export const CALLOUT_ICON: Record<Tone, IconName> = { note: "info", tip: "bulb", important: "comment", warning: "alert", caution: "alert" };

export const pictureWidth = (width?: number | null) => (width ? ({ "--w": `${width}%` } as CSSProperties) : undefined);

/** Renders a post body written in Markdown (see packages/core/src/markdown.ts). */
export function Prose({ markdown, blocks, compact = false }: { markdown?: string; blocks?: Block[]; compact?: boolean }) {
  return (
    <div className={compact ? "prose prose--compact" : "prose"}>
      <Blocks list={blocks ?? parseMarkdown(markdown ?? "")} />
    </div>
  );
}

const Paragraphs = ({ list }: { list: Run[][] }) => list.map((runs, i) => <p key={i}><Inline runs={runs} /></p>);

const Blocks = ({ list }: { list: Block[] }) => list.map((block, i) => <BlockView key={i} block={block} />);

export function BlockView({ block: b }: { block: Block }) {
  switch (b.kind) {
    case "p":
      return <p><Inline runs={b.text} /></p>;
    case "h2":
    case "h3":
    case "h4": {
      const Tag = b.kind;
      return <Tag id={b.id}><Inline runs={b.text} /></Tag>;
    }
    case "quote":
      return <blockquote><Paragraphs list={b.paragraphs} /></blockquote>;
    case "hr":
      return <hr />;
    case "list": {
      const Tag = b.style === "ordered" ? "ol" : "ul";
      return (
        <Tag className={b.style === "task" ? "tasks" : undefined} start={b.style === "ordered" && b.start !== 1 ? b.start : undefined}>
          {b.items.map((item, i) => (
            <li key={i}>
              {b.style === "task" && <input type="checkbox" checked={item.checked} disabled readOnly aria-label={item.checked ? "Done" : "To do"} />}
              {b.style === "task" ? <span><Inline runs={item.text} /></span> : <Inline runs={item.text} />}
              <Blocks list={item.children} />
            </li>
          ))}
        </Tag>
      );
    }
    case "table":
      return (
        <div className="table-scroll">
          <table>
            <thead><tr>{b.head.map((cell, i) => <th key={i} style={{ textAlign: b.align[i] ?? undefined }}><Inline runs={cell} /></th>)}</tr></thead>
            <tbody>
              {b.rows.map((row, i) => (
                <tr key={i}>{row.map((cell, j) => <td key={j} style={{ textAlign: b.align[j] ?? undefined }}><Inline runs={cell} /></td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "image":
      return (
        <figure className="pic" data-align={b.align} style={pictureWidth(b.width)}>
          <img src={b.src} alt={b.alt} loading="lazy" />
          {b.caption && <figcaption>{b.caption}</figcaption>}
        </figure>
      );
    case "embed":
      return <Embed url={b.url} title={b.title} />;
    case "panel":
      return <PanelView variant={b.variant} caption={b.caption} groups={b.groups} />;
    case "mermaid":
      return <Mermaid source={b.source} />;
    case "math":
      return <MathBlock source={b.source} />;
    case "callout":
      return (
        <div className={`callout callout--${b.tone}`}>
          <Icon name={CALLOUT_ICON[b.tone]} size={18} />
          <div>
            <b className="callout__title">{b.title}</b>
            <Paragraphs list={b.paragraphs} />
          </div>
        </div>
      );
    case "details":
      return (
        <details className="expand">
          <summary><Icon name="chevronRight" size={16} />{b.title || "Details"}</summary>
          <div className="nested"><Blocks list={b.blocks} /></div>
        </details>
      );
    case "tabs":
      return <TabView tabs={b.tabs.map((t) => ({ title: t.title, content: <div className="nested"><Blocks list={t.blocks} /></div> }))} />;
    case "columns":
      return <div className="columns">{b.columns.map((c, i) => <div key={i} className="nested"><Blocks list={c} /></div>)}</div>;
    case "code":
      return (
        <div className="codeblock">
          <div className="codeblock__bar">
            {b.file && <span>{b.file}</span>}
            <span className="codeblock__lang">{b.lang}</span>
            <CopyCode text={b.lines.join("\n")} />
          </div>
          <pre>
            {b.lines.map((line, n) => (
              <span key={n} className={b.highlight.includes(n + 1) ? "codeblock__line codeblock__line--hl" : "codeblock__line"}>
                <span className="codeblock__ln">{n + 1}</span>
                <span dangerouslySetInnerHTML={{ __html: highlight(line) }} />
              </span>
            ))}
          </pre>
        </div>
      );
  }
}
