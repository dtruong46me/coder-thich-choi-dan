import type { ReactNode } from "react";
import { formatDate, readingMinutes } from "@ctcd/core/format";
import { parseMarkdown } from "@ctcd/core/markdown";
import { Prose } from "./Prose";

export function ArticleContent({ title, subtitle, date, author, markdown, parsed, cover, collection, actions, toc, assetOrigin = "" }: {
  title: string; subtitle: string; date: string; author: string; markdown: string; parsed?: ReturnType<typeof parseMarkdown>;
  cover?: { url: string; alt: string; caption?: string } | null; collection?: ReactNode; actions?: ReactNode; toc?: ReactNode; assetOrigin?: string;
}) {
  const blocks = (parsed ?? parseMarkdown(markdown)).map((block) => block.kind === "image" && block.src.startsWith("/")
    ? { ...block, src: assetOrigin + block.src } : block);
  return <>
    <div className="entry-head">
      <h1 className="entry-title">{title}</h1>
      {actions && <div className="entry-actions">{actions}</div>}
    </div>
    {subtitle && <p className="entry-subtitle">{subtitle}</p>}
    <div className="meta entry-meta">
      {date && <time dateTime={date}>{formatDate(date)}</time>}
      {author && <span>{author}</span>}
      <span>{readingMinutes(markdown)} min read</span>
      {collection}
    </div>
    {toc}
    {cover && <figure className="entry-cover"><img src={cover.url} alt={cover.alt} />
      {cover.caption && <figcaption>{cover.caption}</figcaption>}</figure>}
    <Prose blocks={blocks} />
  </>;
}
