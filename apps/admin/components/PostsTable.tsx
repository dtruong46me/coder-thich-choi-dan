"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { fold, formatDateTime, TYPE_LABEL } from "@ctcd/core/format";
import { POST_TYPES, type AdminPost, type PostStatus } from "@ctcd/core/types";
import { useFeedback } from "@ctcd/ui/feedback";
import { Icon } from "@ctcd/ui/Icon";
import { Menu } from "@ctcd/ui/Menu";
import { api } from "@/lib/client";
import { StatusBadge, VisibilityLabel } from "./StatusBadge";

type Tab = "all" | PostStatus;
const TABS: [Tab, string][] = [
  ["all", "All"],
  ["published", "Published"],
  ["draft", "Drafts"],
  ["archived", "Archived"],
];

export function PostsTable({ posts, collections, webUrl }: { posts: AdminPost[]; collections: { id: number; name: string }[]; webUrl: string }) {
  const router = useRouter();
  const { toast, confirm } = useFeedback();
  const [tab, setTab] = useState<Tab>("all");
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const [coll, setColl] = useState("");
  const [vis, setVis] = useState("");
  const [busy, setBusy] = useState<number | null>(null);

  const filtered = useMemo(() => {
    const needle = fold(q.trim());
    return posts.filter(
      (p) =>
        (!needle || fold(`${p.title} ${p.slug}`).includes(needle)) &&
        (!type || p.type === type) &&
        (!coll || String(p.collectionId ?? "none") === coll) &&
        (!vis || p.visibility === vis),
    );
  }, [posts, q, type, coll, vis]);
  const rows = tab === "all" ? filtered : filtered.filter((p) => p.status === tab);

  const run = async (post: AdminPost, label: string, work: () => Promise<unknown>) => {
    setBusy(post.id);
    try {
      await work();
      toast(label);
      router.refresh();
    } catch (e) {
      toast((e as Error).message, "bad");
    } finally {
      setBusy(null);
    }
  };

  const remove = async (post: AdminPost) => {
    const ok = await confirm({
      title: `Delete “${post.title || "Untitled"}”?`,
      body: `This removes the post, its ${post.comments} comments and every published version. It cannot be undone.`,
      confirmLabel: "Delete post",
      danger: true,
    });
    if (ok) await run(post, "Post deleted", () => api(`/posts/${post.id}`, "DELETE"));
  };

  return (
    <>
      <div role="tablist" aria-label="Status" className="tabs">
        {TABS.map(([k, label]) => (
          <button key={k} type="button" role="tab" className="tab" aria-selected={tab === k} onClick={() => setTab(k)}>
            {label}
            <span className="tab__n">{k === "all" ? filtered.length : filtered.filter((p) => p.status === k).length}</span>
          </button>
        ))}
      </div>

      <div className="toolbar">
        <div className="input-icon">
          <Icon name="search" />
          <input type="search" className="input input--pill" placeholder="Search title or slug" aria-label="Search posts" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className="input" aria-label="Type" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">All types</option>
          {POST_TYPES.map((t) => (
            <option key={t} value={t}>
              {TYPE_LABEL[t]}
            </option>
          ))}
        </select>
        <select className="input" aria-label="Collection" value={coll} onChange={(e) => setColl(e.target.value)}>
          <option value="">All collections</option>
          {collections.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
          <option value="none">No collection</option>
        </select>
        <select className="input" aria-label="Visibility" value={vis} onChange={(e) => setVis(e.target.value)}>
          <option value="">Any visibility</option>
          <option value="public">Public</option>
          <option value="unlisted">Unlisted</option>
          <option value="private">Private</option>
        </select>
      </div>

      <div className="card table-wrap">
        <table className="table" style={{ minWidth: 880 }}>
          <thead>
            <tr>
              <th scope="col">Title</th>
              <th scope="col">Collection</th>
              <th scope="col">Status</th>
              <th scope="col">Visibility</th>
              <th scope="col">Updated</th>
              <th scope="col" style={{ width: 48 }}>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id} style={{ opacity: busy === p.id ? 0.5 : 1 }}>
                <td>
                  <Link href={`/posts/${p.id}`} className="post-title">
                    <b>{p.title || "Untitled"}</b>
                    <small>/{p.slug}</small>
                    {p.hasUnpublishedChanges && (
                      <span className="edited">
                        <Icon name="history" size={13} /> Edits not published yet
                      </span>
                    )}
                  </Link>
                </td>
                <td>
                  {p.collectionName ?? <span className="muted">—</span>}
                  <div className="cell-note">{TYPE_LABEL[p.type]}</div>
                </td>
                <td>
                  <StatusBadge status={p.status} />
                  <div className="cell-mono" style={{ marginTop: 4 }}>
                    {p.liveVersion ? `v${p.liveVersion}` : "never published"}
                  </div>
                </td>
                <td>
                  <VisibilityLabel visibility={p.visibility} />
                  {p.visibility === "private" && p.metaPublic && <div className="cell-note">Title and date public</div>}
                </td>
                <td className="cell-mono">{formatDateTime(p.updatedAt)}</td>
                <td>
                  <Menu
                    trigger={(t) => (
                      <button type="button" className="icon-btn icon-btn--ghost" aria-label={`Actions for ${p.title}`} {...t}>
                        <Icon name="more" size={18} />
                      </button>
                    )}
                  >
                    {(close) => (
                      <>
                        <Link href={`/posts/${p.id}`} className="menu-item" onClick={close}>
                          <Icon name="pencil" /> Edit
                        </Link>
                        <a href={`${webUrl}/blog/${p.slug}`} target="_blank" rel="noopener" className="menu-item" onClick={close}>
                          <Icon name="eye" /> {p.status === "published" ? "View on site" : "Preview"}
                        </a>
                        <div className="menu-sep" />
                        {(p.status !== "published" || p.hasUnpublishedChanges) && (
                          <button type="button" className="menu-item" onClick={() => (close(), run(p, "Published", () => api(`/posts/${p.id}/publish`, "POST")))}>
                            <Icon name="send" /> {p.status === "published" ? "Publish changes" : "Publish"}
                          </button>
                        )}
                        {p.status === "published" && (
                          <button type="button" className="menu-item" onClick={() => (close(), run(p, "Moved to drafts", () => api(`/posts/${p.id}/status`, "POST", { status: "draft" })))}>
                            <Icon name="eye" /> Unpublish
                          </button>
                        )}
                        <button type="button" className="menu-item" onClick={() => (close(), run(p, "Duplicated as a private draft", () => api(`/posts/${p.id}/duplicate`, "POST")))}>
                          <Icon name="copy" /> Duplicate
                        </button>
                        {p.status !== "archived" ? (
                          <button type="button" className="menu-item" onClick={() => (close(), run(p, "Archived", () => api(`/posts/${p.id}/status`, "POST", { status: "archived" })))}>
                            <Icon name="archive" /> Archive
                          </button>
                        ) : (
                          <button type="button" className="menu-item" onClick={() => (close(), run(p, "Restored to drafts", () => api(`/posts/${p.id}/status`, "POST", { status: "draft" })))}>
                            <Icon name="refresh" /> Restore from archive
                          </button>
                        )}
                        <div className="menu-sep" />
                        <button type="button" className="menu-item menu-item--danger" onClick={() => (close(), remove(p))}>
                          <Icon name="trash" /> Delete
                        </button>
                      </>
                    )}
                  </Menu>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && (
          <div className="empty">
            <div className="empty__icon">
              <Icon name="file" size={22} />
            </div>
            <b>No posts here</b>
            <span>{posts.length ? "Try another tab or filter." : "Write your first post."}</span>
            {!posts.length && (
              <Link href="/posts/new" className="btn btn--primary btn--sm" style={{ marginTop: 8 }}>
                <Icon name="plus" size={14} /> New post
              </Link>
            )}
          </div>
        )}
      </div>
    </>
  );
}
