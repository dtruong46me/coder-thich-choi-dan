"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { fold, formatDateTime, typeLabel, VISIBILITY_LABEL } from "@ctcd/core/format";
import { VISIBILITIES, type AdminPost, type PostStatus } from "@ctcd/core/types";
import { useFeedback } from "@ctcd/ui/feedback";
import { Icon } from "@ctcd/ui/Icon";
import { Menu } from "@ctcd/ui/Menu";
import { api } from "@/admin/lib/client";
import { AdminLink } from "./AdminLink";
import { StatusBadge, StatusIcon, VisibilityLabel } from "./StatusBadge";

type Tab = "all" | PostStatus;
const TABS: [Tab, string][] = [
  ["all", "All"],
  ["published", "Published"],
  ["draft", "Drafts"],
  ["archived", "Archived"],
];

const NO_TYPE = " "; // never a real name: those are trimmed

const SORTS: Record<string, [label: string, compare: (a: AdminPost, b: AdminPost) => number]> = {
  updated: ["Last updated", (a, b) => b.updatedAt.localeCompare(a.updatedAt)],
  oldest: ["Oldest update", (a, b) => a.updatedAt.localeCompare(b.updatedAt)],
  published: ["Last published", (a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? "")],
  title: ["Title A–Z", (a, b) => a.title.localeCompare(b.title, "vi")],
};

export function PostsTable({ posts, collections, webUrl, canPublish, canDelete, canWriteBlog, canEditDiary }: { posts: AdminPost[]; collections: { id: number; name: string }[]; webUrl: string; canPublish: boolean; canDelete: boolean; canWriteBlog: boolean; canEditDiary: boolean }) {
  const router = useRouter();
  const { toast, confirm } = useFeedback();
  const [tab, setTab] = useState<Tab>("all");
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const [coll, setColl] = useState("");
  const [vis, setVis] = useState("");
  const [sort, setSort] = useState("updated");
  const [filtersOpen, setFiltersOpen] = useState(false); // wide screens always show them
  const [busy, setBusy] = useState<number | null>(null);
  const [refreshing, startRefresh] = useTransition();

  const filtered = useMemo(() => {
    const needle = fold(q.trim());
    return posts.toSorted(SORTS[sort][1]).filter(
      (p) =>
        (!needle || fold(`${p.title} ${p.slug}`).includes(needle)) &&
        (!type || p.type === type.trim()) &&
        (!coll || String(p.collectionId ?? "none") === coll) &&
        (!vis || p.visibility === vis),
    );
  }, [posts, q, type, coll, vis, sort]);
  const rows = tab === "all" ? filtered : filtered.filter((p) => p.status === tab);

  const types = useMemo(() => [...new Set(posts.map((p) => p.type))].filter(Boolean).sort(), [posts]);
  const active = [type, coll, vis].filter(Boolean).length;

  const run = async (post: AdminPost, label: string, work: () => Promise<unknown>) => {
    setBusy(post.id);
    try {
      await work();
      toast(label);
      startRefresh(() => router.refresh());
    } catch (e) {
      toast((e as Error).message, "bad");
    } finally {
      setBusy(null);
    }
  };

  const remove = async (post: AdminPost) => {
    const ok = await confirm({
      title: `Delete “${post.title || "Untitled"}”?`,
      body: `This removes the post, its ${post.comments} comments and its likes. It cannot be undone.`,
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

      <div className="toolbar posts-toolbar" data-open={filtersOpen || undefined}>
        <div className="input-icon">
          <Icon name="search" />
          <input type="search" className="input input--pill" placeholder="Search title or slug" aria-label="Search posts" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <button type="button" className="btn filter-toggle" aria-expanded={filtersOpen} aria-label={active ? `Filter and sort, ${active} active` : "Filter and sort"} onClick={() => setFiltersOpen(!filtersOpen)}>
          <Icon name="filter" size={17} />{active > 0 && <span className="tab__n">{active}</span>}
        </button>
        <select className="input" aria-label="Type" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">All types</option>
          {types.map((t) => <option key={t} value={t}>{typeLabel(t)}</option>)}
          <option value={NO_TYPE}>No type</option>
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
          {VISIBILITIES.map((visibility) => (
            <option key={visibility} value={visibility}>{VISIBILITY_LABEL[visibility]}</option>
          ))}
        </select>
        <select className="input" aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value)}>
          {Object.entries(SORTS).map(([key, [label]]) => (
            <option key={key} value={key}>{label}</option>
          ))}
        </select>
        {active > 0 && (
          <button type="button" className="btn btn--ghost posts-clear" aria-label="Clear filters" title="Clear filters" onClick={() => { setType(""); setColl(""); setVis(""); }}><Icon name="x" size={16} /> <span>Clear filters</span></button>
        )}
      </div>

      <div className="card table-wrap">
        <table className="table posts-table">
          <thead>
            <tr>
              <th scope="col">Post</th>
              <th scope="col">Status</th>
              <th scope="col">Visibility</th>
              <th scope="col">Updated</th>
              <th scope="col">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id} style={{ opacity: busy === p.id ? 0.5 : 1 }}>
                <td>
                  <AdminLink href={`/admin/posts/${p.id}`} className="post-title">
                    <b>{p.title || "Untitled"}</b>
                    <small>
                      {/* On phones this line replaces the status and date columns. */}
                      <span className="post-brief"><StatusIcon status={p.status} edited={p.hasUnpublishedChanges} />{formatDateTime(p.updatedAt)}</span>
                      {p.hasUnpublishedChanges && <span className="edited">Edits not published yet</span>}
                      {p.type && <span className={p.collectionName ? "post-type" : undefined}>{typeLabel(p.type)}</span>}
                      {p.collectionName && <span>{p.collectionName}</span>}
                      <span className="post-slug">/{p.slug}</span>
                    </small>
                  </AdminLink>
                </td>
                <td>
                  <StatusBadge status={p.status} />
                </td>
                <td>
                  {p.collectionPrivate ? (
                    <span className="post-visibility-fixed" title="Set by its collection, which is private"><VisibilityLabel visibility="private" /></span>
                  ) : <Menu
                    trigger={(trigger) => (
                      <button
                        type="button"
                        className="btn btn--sm btn--ghost post-visibility-button"
                        aria-label={`Change visibility for ${p.title || "Untitled"} (currently ${VISIBILITY_LABEL[p.visibility]})`}
                        disabled={busy !== null || refreshing || (p.status === "published" && !canPublish)}
                        {...trigger}
                      >
                        <VisibilityLabel visibility={p.visibility} />
                        <Icon name="chevronDown" size={13} />
                      </button>
                    )}
                  >
                    {(close) =>
                      VISIBILITIES.map((visibility) => (
                        <button
                          key={visibility}
                          type="button"
                          role="menuitemradio"
                          aria-checked={p.visibility === visibility}
                          disabled={p.visibility === visibility || busy !== null || refreshing}
                          className="menu-item"
                          onClick={() => {
                            close();
                            void run(p, `Visibility set to ${VISIBILITY_LABEL[visibility]}`, () =>
                              api(`/posts/${p.id}`, "PATCH", { visibility }),
                            );
                          }}
                        >
                          <VisibilityLabel visibility={visibility} />
                          {p.visibility === visibility && <Icon name="check" size={14} />}
                        </button>
                      ))
                    }
                  </Menu>}
                </td>
                <td><time dateTime={p.updatedAt}>{formatDateTime(p.updatedAt)}</time></td>
                <td>
                  <Menu
                    trigger={(t) => (
                      <button type="button" className="icon-btn icon-btn--ghost" aria-label={`Actions for ${p.title}`} disabled={busy !== null || refreshing} {...t}>
                        <Icon name="more" size={18} />
                      </button>
                    )}
                  >
                    {(close) => (
                      <>
                        <AdminLink href={`/admin/posts/${p.id}`} className="menu-item" onClick={close}>
                          <Icon name="pencil" /> Edit
                        </AdminLink>
                        <a href={`${webUrl}/blog/${p.slug}`} target="_blank" rel="noopener" className="menu-item" onClick={close}>
                          <Icon name="eye" /> {p.status === "published" ? "View on site" : "Preview"}
                        </a>
                        {canPublish && (
                          <>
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
                            {p.status !== "archived" ? (
                              <button type="button" className="menu-item" onClick={() => (close(), run(p, "Archived", () => api(`/posts/${p.id}/status`, "POST", { status: "archived" })))}>
                                <Icon name="archive" /> Archive
                              </button>
                            ) : (
                              <button type="button" className="menu-item" onClick={() => (close(), run(p, "Restored to drafts", () => api(`/posts/${p.id}/status`, "POST", { status: "draft" })))}>
                                <Icon name="refresh" /> Restore from archive
                              </button>
                            )}
                          </>
                        )}
                        {(p.type === "diary" ? canEditDiary : canWriteBlog) && (
                          <button type="button" className="menu-item" onClick={() => (close(), run(p, "Duplicated as a private draft", () => api(`/posts/${p.id}/duplicate`, "POST")))}>
                            <Icon name="copy" /> Duplicate
                          </button>
                        )}
                        {canDelete && (
                          <button type="button" className="menu-item menu-item--danger" onClick={() => (close(), remove(p))}>
                            <Icon name="trash" /> Delete
                          </button>
                        )}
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
            {!posts.length && (canWriteBlog || canEditDiary) && (
              <AdminLink href="/admin/posts/new" className="btn btn--primary btn--sm" style={{ marginTop: 8 }}>
                <Icon name="plus" size={14} /> New post
              </AdminLink>
            )}
          </div>
        )}
      </div>
    </>
  );
}
