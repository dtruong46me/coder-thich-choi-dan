"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { fold, formatDate } from "@ctcd/core/format";
import type { PublicPost } from "@ctcd/core/types";
import { Icon } from "@ctcd/ui/Icon";

/** Accent-insensitive search over listed blog posts. */
export function SearchDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [posts, setPosts] = useState<PublicPost[] | null>(null);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      setQ("");
      setActive(0);
      if (!posts) {
        fetch("/api/posts")
          .then((r) => r.json())
          .then((data: { posts: PublicPost[] }) => setPosts(data.posts.filter((post) => post.type !== "diary")))
          .catch(() => setPosts([]));
      }
    } else if (!open && d.open) d.close();
  }, [open, posts]);

  const results = useMemo(() => {
    const needle = fold(q.trim());
    const list = posts ?? [];
    if (!needle) return list.slice(0, 6);
    return list.filter((p) => fold([p.title, p.excerpt, ...p.tags, p.collection?.name ?? ""].join(" ")).includes(needle)).slice(0, 10);
  }, [posts, q]);

  const go = (slug: string) => {
    onClose();
    router.push(`/blog/${slug}`);
  };

  return (
    <dialog ref={ref} className="search-dialog" onClose={onClose} onClick={(e) => e.target === ref.current && onClose()} aria-label="Search blog posts">
      <div className="search-dialog__input">
        <Icon name="search" size={18} />
        <input
          autoFocus
          value={q}
          placeholder="Search blog posts…"
          aria-label="Search blog posts by title, topic or tag"
          aria-controls="search-results"
          onChange={(e) => {
            setQ(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((a) => Math.max(0, Math.min(a + 1, results.length - 1)));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(a - 1, 0));
            } else if (e.key === "Enter" && results[active]) {
              go(results[active].slug);
            }
          }}
        />
        <kbd className="kbd">Esc</kbd>
      </div>
      <ul id="search-results" className="search-results" role="listbox">
        {posts === null && <li className="empty">Loading…</li>}
        {posts !== null && results.length === 0 && <li className="empty">No posts match “{q}”.</li>}
        {results.map((p, i) => (
          <li key={p.slug}>
            <a
              href={`/blog/${p.slug}`}
              role="option"
              aria-selected={i === active}
              onMouseEnter={() => setActive(i)}
              onClick={(e) => {
                e.preventDefault();
                go(p.slug);
              }}
            >
              <b>{p.title}</b>
              <small>
                {formatDate(p.publishedAt)} · {p.lang.toUpperCase()} {p.tags.length > 0 && "· #" + p.tags.join(" #")}
              </small>
            </a>
          </li>
        ))}
      </ul>
      <div className="search-dialog__foot">
        <span>
          <kbd className="kbd">↑</kbd> <kbd className="kbd">↓</kbd> move
        </span>
        <span>
          <kbd className="kbd">Enter</kbd> open
        </span>
      </div>
    </dialog>
  );
}
