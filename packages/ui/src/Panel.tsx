import { parseInline, safeUrl } from "@ctcd/core/inline";
import { amount, PANEL_COLORS, PANEL_ICONS, type Panel, type PanelGroup, type PanelRow } from "@ctcd/core/panels";
import { Icon, type IconName } from "./Icon";
import { Inline } from "./Inline";
import { TabView } from "./TabView";

const Text = ({ md }: { md: string }) => <Inline runs={parseInline(md)} />;
const plain = (md: string) => parseInline(md).map((r) => r.text).join("");
const colorOf = (name: string, fallback: string) => ((PANEL_COLORS as readonly string[]).includes(name) ? name : fallback);

const iconOf = (name: string): IconName => (PANEL_ICONS as readonly string[]).includes(name) ? (name as (typeof PANEL_ICONS)[number]) : "star";

type TreeNode = { row: PanelRow; children: TreeNode[] };
function toTree(rows: PanelRow[]): TreeNode[] {
  const roots: TreeNode[] = [];
  const path: { depth: number; node: TreeNode }[] = [];
  for (const row of rows) {
    const node = { row, children: [] };
    while (path.length && path.at(-1)!.depth >= row.depth) path.pop();
    (path.at(-1)?.node.children ?? roots).push(node);
    path.push({ depth: row.depth, node });
  }
  return roots;
}

const Branch = ({ nodes }: { nodes: TreeNode[] }) => (
  <ul>
    {nodes.map(({ row, children }, i) => (
      <li key={i}>
        <div className="pn-tree__node"><b><Text md={row.cells[0]} /></b>{row.cells[1] && <small><Text md={row.cells[1]} /></small>}</div>
        {children.length > 0 && <Branch nodes={children} />}
      </li>
    ))}
  </ul>
);

/** A link around the title only, so inline links in the description keep working. */
const Title = ({ md, href }: { md: string; href?: string }) => {
  const url = href ? safeUrl(href) : "";
  return <b>{url && url !== "#" ? <a href={url} {...(/^https?:/i.test(url) ? { target: "_blank", rel: "noopener noreferrer" } : {})}><Text md={md} /></a> : <Text md={md} />}</b>;
};

function Donut({ rows, caption }: { rows: PanelRow[]; caption: string }) {
  const slices = rows.map((r) => ({ label: r.cells[0], text: r.cells[1], ...amount(r.cells[1]) }));
  const total = slices.reduce((sum, s) => sum + s.value, 0);
  const unit = slices.find((s) => s.unit)?.unit ?? "";
  const R = 42;
  const length = 2 * Math.PI * R;
  let start = 0;
  return (
    <div className="pn-donut">
      <div className="pn-donut__ring">
        <svg viewBox="0 0 100 100" role="img" aria-label={slices.map((s) => `${plain(s.label)}: ${s.text}`).join(", ")}>
          {total === 0 && <circle cx="50" cy="50" r={R} fill="none" stroke="var(--ln)" strokeWidth="13" />}
          {slices.map((s, i) => {
            const share = total ? (s.value / total) * length : 0;
            const offset = start;
            start += share;
            return share > 0 && (
              <circle key={i} cx="50" cy="50" r={R} fill="none" stroke={`var(--ch${(i % 8) + 1})`} strokeWidth="13"
                strokeDasharray={`${Math.max(0.6, share - (share < length ? 1.2 : 0))} ${length}`} strokeDashoffset={-offset} transform="rotate(-90 50 50)">
                <title>{`${plain(s.label)}: ${s.text} (${Math.round((s.value / total) * 100)}%)`}</title>
              </circle>
            );
          })}
        </svg>
        <div className="pn-donut__mid"><b>{Number(total.toFixed(2)).toLocaleString("en")}{unit}</b>{caption && <small><Text md={caption} /></small>}</div>
      </div>
      <ul className="pn-legend">
        {slices.map((s, i) => (
          <li key={i}><i style={{ background: `var(--ch${(i % 8) + 1})` }} /><span><Text md={s.label} /></span><b>{s.text}</b></li>
        ))}
      </ul>
    </div>
  );
}

function Bars({ rows, caption }: { rows: PanelRow[]; caption: string }) {
  const max = Math.max(...rows.map((r) => amount(r.cells[1]).value), 0) || 1;
  return (
    <figure className="pn-bars">
      <ul>
        {rows.map((r, i) => (
          <li key={i} title={`${plain(r.cells[0])}: ${r.cells[1]}`}>
            <span><Text md={r.cells[0]} /></span><b>{r.cells[1]}</b>
            <i><i style={{ width: `${(amount(r.cells[1]).value / max) * 100}%` }} /></i>
          </li>
        ))}
      </ul>
      {caption && <figcaption><Text md={caption} /></figcaption>}
    </figure>
  );
}

function Group({ variant, caption, rows }: { variant: Panel["variant"]; caption: string; rows: PanelRow[] }) {
  switch (variant) {
    case "tree":
      return <div className="pn-box pn-tree">{toTree(rows).map((root, i) => <Branch key={i} nodes={[root]} />)}</div>;
    case "steps":
      return (
        <ol className="pn-steps">
          {rows.map(({ cells: [title, note, color] }, i) => (
            <li key={i}><span className={`pn-badge pn-badge--${colorOf(color, "accent")}`}>{i + 1}</span>
              <div><b><Text md={title} /></b>{note && <small><Text md={note} /></small>}</div></li>
          ))}
        </ol>
      );
    case "roadmap":
      return (
        <ol className="pn-roadmap">
          {rows.map(({ cells: [title, note] }, i) => (
            <li key={i}><span>{i + 1}</span><div><b><Text md={title} /></b>{note && <p><Text md={note} /></p>}</div></li>
          ))}
        </ol>
      );
    case "icons":
    case "tiles":
      return (
        <ul className="pn-icons">
          {rows.map(({ cells: [icon, title, note, details, color] }, i) => (
            <li key={i}>
              <span className={`${variant === "tiles" ? "pn-badge pn-tile" : "pn-icon"} pn-badge--${colorOf(color, "blue")}`}><Icon name={iconOf(icon)} size={variant === "tiles" ? 21 : 24} /></span>
              <div><b><Text md={title} /></b>{note && <p><Text md={note} /></p>}{details && <small><Text md={details} /></small>}</div>
            </li>
          ))}
        </ul>
      );
    case "rows": {
      const [left, right = ""] = caption.split("|");
      return (
        <table className="pn-table">
          {caption && <thead><tr><th scope="col"><Text md={left.trim()} /></th><th scope="col"><Text md={right.trim()} /></th></tr></thead>}
          <tbody>{rows.map(({ cells }, i) => <tr key={i}><td><Text md={cells[0]} /></td><td><Text md={cells[1]} /></td></tr>)}</tbody>
        </table>
      );
    }
    case "levels":
      return (
        <ul className="pn-box pn-levels">
          {rows.map(({ cells: [badge, title, note] }, i) => (
            <li key={i}><span className="pn-badge pn-badge--blue">{badge}</span>
              <div><b><Text md={title} /></b>{note && <small><Text md={note} /></small>}</div></li>
          ))}
        </ul>
      );
    case "numbers":
      return (
        <ol className="pn-numbers">
          {rows.map(({ cells: [title, note] }, i) => (
            <li key={i}><span aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
              <div><b><Text md={title} /></b>{note && <small><Text md={note} /></small>}</div></li>
          ))}
        </ol>
      );
    case "stats":
      return (
        <ul className="pn-stats">
          {rows.map(({ cells: [label, value, note] }, i) => (
            <li key={i}><small><Text md={label} /></small><b><Text md={value} /></b>{note && <small><Text md={note} /></small>}</li>
          ))}
        </ul>
      );
    case "cards":
    case "media":
      return (
        <ul className={variant === "cards" ? "pn-cards" : "pn-media"}>
          {rows.map(({ cells: [title, note, link, image] }, i) => (
            <li key={i}>
              {image && <img src={safeUrl(image)} alt="" loading="lazy" />}
              <div><Title md={title} href={link} />{note && <small><Text md={note} /></small>}</div>
            </li>
          ))}
        </ul>
      );
    case "donut":
      return <Donut rows={rows} caption={caption} />;
    case "bars":
      return <Bars rows={rows} caption={caption} />;
  }
}

export function PanelView({ variant, caption, groups }: Panel) {
  const chart = variant === "donut" || variant === "bars";
  const view = (g: PanelGroup) => <Group variant={variant} caption={caption} rows={g.rows} />;
  const body = groups.length > 1
    ? <TabView className="tabview--pills" tabs={groups.map((g) => ({ title: g.label, content: view(g) }))} />
    : groups.map((g, i) => <div key={i}>{g.label && chart && <p className="pn-heading">{g.label}</p>}{view(g)}</div>);
  return <div className={chart ? "pn pn-box pn-box--chart" : "pn"}>{body}</div>;
}
