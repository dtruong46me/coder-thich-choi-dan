"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { fold, TYPE_LABEL } from "@ctcd/core/format";
import type { PostType, PublicPost } from "@ctcd/core/types";
import { Icon } from "@ctcd/ui/Icon";
import { PostRow } from "./PostList";

type Sort = "newest" | "oldest" | "longest";
const TYPES: PostType[] = ["article", "tutorial", "essay", "note"];

/** Search, tag chips, type/language filters and sorting for the Blog page. */
export function BlogExplorer({
  posts,
  tags,
  collections,
  initial,
  aside,
  pageSize,
}: {
  posts: PublicPost[];
  tags: { tag: string; count: number }[];
  collections: { slug: string; name: string }[];
  initial: { tag?: string; collection?: string; q?: string };
  aside?: ReactNode;
  pageSize: number;
}) {
  const [q, setQ] = useState(initial.q ?? "");
  const [tag, setTag] = useState(initial.tag ?? "");
  const [collection, setCollection] = useState(initial.collection ?? "");
  const [type, setType] = useState("");
  const [lang, setLang] = useState("");
  const [sort, setSort] = useState<Sort>("newest");
  const [shown, setShown] = useState(pageSize);

  // keep shareable filters in the URL without navigating
  useEffect(() => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (tag) p.set("tag", tag);
    if (collection) p.set("collection", collection);
    window.history.replaceState(null, "", p.size ? `/blog?${p}` : "/blog");
    setShown(pageSize);
  }, [q, tag, collection, type, lang, sort, pageSize]);

  const visible = useMemo(() => {
    const needle = fold(q.trim());
    return posts
      .filter(
        (p) =>
          (!tag || p.tags.includes(tag)) &&
          (!collection || p.collection?.slug === collection) &&
          (!type || p.type === type) &&
          (!lang || p.lang === lang) &&
          (!needle || fold([p.title, p.excerpt, ...p.tags, p.collection?.name ?? ""].join(" ")).includes(needle)),
      )
      .sort((a, b) =>
        sort === "oldest" ? a.publishedAt.localeCompare(b.publishedAt) : sort === "longest" ? b.minutes - a.minutes : b.publishedAt.localeCompare(a.publishedAt),
      );
  }, [posts, q, tag, collection, type, lang, sort]);

  const activeCollection = collections.find((c) => c.slug === collection);
  const filtered = !!(q || tag || collection || type || lang);

  return (
    <>
      <div className="search-big">
        <Icon name="search" size={18} />
        <label htmlFor="q" className="sr-only">
          Search posts
        </label>
        <input id="q" type="search" placeholder="Search posts, tags or collections…" value={q} onChange={(e) => setQ(e.target.value)} />
        <kbd className="kbd">/</kbd>
      </div>

      <div role="group" aria-label="Filter by tag" className="chips">
        <button type="button" className="chip" aria-pressed={!tag} onClick={() => setTag("")}>
          All <span className="chip__n">{posts.length}</span>
        </button>
        {tags.map((t) => (
          <button key={t.tag} type="button" className="chip" aria-pressed={tag === t.tag} onClick={() => setTag(tag === t.tag ? "" : t.tag)}>
            #{t.tag} <span className="chip__n">{t.count}</span>
          </button>
        ))}
      </div>

      <div className="filters">
        <div className="row-wrap">
          <label>
            <span className="sr-only">Type</span>
            <select className="input" value={type} onChange={(e) => setType(e.target.value)}>
              <option value="">All types</option>
              {TYPES.map((t) => (
                <option key={t} value={t}>
                  {TYPE_LABEL[t]}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="sr-only">Language</span>
            <select className="input" value={lang} onChange={(e) => setLang(e.target.value)}>
              <option value="">All languages</option>
              <option value="en">English</option>
              <option value="vi">Tiếng Việt</option>
            </select>
          </label>
          <label>
            <span className="sr-only">Sort</span>
            <select className="input" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
              <option value="newest">Newest</option>
              <option value="oldest">Oldest</option>
              <option value="longest">Longest read</option>
            </select>
          </label>
          {activeCollection && (
            <button type="button" className="chip" aria-pressed="true" onClick={() => setCollection("")} aria-label={`Clear collection filter ${activeCollection.name}`}>
              {activeCollection.name}
              <Icon name="x" size={12} stroke={3} />
            </button>
          )}
          {filtered && (
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => {
                setQ("");
                setTag("");
                setCollection("");
                setType("");
                setLang("");
              }}
            >
              Clear filters
            </button>
          )}
        </div>
        <span className="mono muted" style={{ fontSize: 12.5 }} aria-live="polite">
          {visible.length} {visible.length === 1 ? "post" : "posts"}
        </span>
      </div>

      <div className="split" style={{ paddingBottom: 24 }}>
        <div className="split__main">
          {visible.slice(0, shown).map((p) => (
            <PostRow key={p.slug} post={p} />
          ))}
          {visible.length === 0 && (
            <div className="empty">
              <div className="empty__icon">
                <Icon name="search" size={22} />
              </div>
              <b>No posts match these filters</b>
              <span>Try another word or clear the filters.</span>
            </div>
          )}
          {visible.length > shown && (
            <div style={{ textAlign: "center", marginTop: 24 }}>
              <button type="button" className="btn" onClick={() => setShown(shown + pageSize)}>
                Show more ({visible.length - shown} left)
              </button>
            </div>
          )}
        </div>
        <div className="split__side split__side--sticky">{aside}</div>
      </div>
    </>
  );
}
