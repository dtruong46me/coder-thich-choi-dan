import { highlight, parseMarkdown, type Block } from "@ctcd/core/markdown";
import { CopyCode } from "./CopyCode";
import { Icon, type IconName } from "./Icon";

const CALLOUT_ICON: Record<"tip" | "note" | "warning", IconName> = { tip: "bulb", note: "info", warning: "alert" };

/**
 * Renders a post body written in Markdown (see packages/core/src/markdown.ts).
 * Every `html` field comes out of the parser already escaped.
 */
export function Prose({ markdown, blocks, compact = false }: { markdown?: string; blocks?: Block[]; compact?: boolean }) {
  const list = blocks ?? parseMarkdown(markdown ?? "");
  return (
    <div className={compact ? "prose prose--compact" : "prose"}>
      {list.map((b, i) => {
        switch (b.kind) {
          case "p":
            return <p key={i} dangerouslySetInnerHTML={{ __html: b.html }} />;
          case "h2":
            return <h2 key={i} id={b.id}>{b.text}</h2>;
          case "h3":
            return <h3 key={i} id={b.id}>{b.text}</h3>;
          case "quote":
            return <blockquote key={i} dangerouslySetInnerHTML={{ __html: b.html }} />;
          case "hr":
            return <hr key={i} />;
          case "list": {
            const Tag = b.ordered ? "ol" : "ul";
            return (
              <Tag key={i}>
                {b.items.map((item, j) => (
                  <li key={j} dangerouslySetInnerHTML={{ __html: item }} />
                ))}
              </Tag>
            );
          }
          case "image":
            return (
              <figure key={i}>
                <img src={b.src} alt={b.alt} loading="lazy" />
                {b.caption && <figcaption>{b.caption}</figcaption>}
              </figure>
            );
          case "callout":
            return (
              <div key={i} className={`callout callout--${b.tone}`}>
                <Icon name={CALLOUT_ICON[b.tone]} size={18} />
                <div>
                  <b>{b.title}</b>
                  <span dangerouslySetInnerHTML={{ __html: b.html }} />
                </div>
              </div>
            );
          case "code":
            return (
              <div key={i} className="codeblock">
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
      })}
    </div>
  );
}
