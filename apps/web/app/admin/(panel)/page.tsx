import type { Metadata } from "next";
import { env } from "@ctcd/core/env";
import { timeAgo } from "@ctcd/core/format";
import { commentCounts, getStats, listAdminComments, listAdminPosts } from "@ctcd/core/queries/admin";
import { Icon, type IconName } from "@ctcd/ui/Icon";
import { AdminLink } from "@/admin/components/AdminLink";
import { PageHeader } from "@/admin/components/PageHeader";
import { StatusBadge } from "@/admin/components/StatusBadge";
import { requireAdmin } from "@/admin/lib/session";

export const metadata: Metadata = { title: "Dashboard" };

export default async function Dashboard() {
  const admin = await requireAdmin("dashboard");
  const [stats, counts, posts, pending] = await Promise.all([getStats(), commentCounts(), listAdminPosts(admin), listAdminComments("pending")]);
  const edited = posts.filter((p) => p.hasUnpublishedChanges);
  const cards: { label: string; value: number; note: string; icon: IconName; href: string }[] = [
    { label: "Published", value: stats.published, note: `${stats.drafts} drafts · ${stats.archived} archived`, icon: "file", href: "/admin/posts" },
    { label: "Waiting comments", value: counts.pending, note: `${stats.comments_week} new this week`, icon: "comment", href: "/admin/comments" },
    { label: "Likes", value: stats.likes, note: `${stats.likes_week} this week`, icon: "heart", href: "/admin/posts" },
    { label: "Collections & tags", value: stats.collections, note: `${stats.tags} tags`, icon: "folder", href: "/admin/collections" },
  ];
  const hour = Number(new Intl.DateTimeFormat("en", { hour: "numeric", hour12: false, timeZone: "Asia/Ho_Chi_Minh" }).format(new Date()));
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  return (
    <>
      <PageHeader
        title={`${greeting}${admin.name && admin.name !== "Developer" ? `, ${admin.name.split(" ").at(-1)}` : ""}.`}
        description="What's happening on the blog."
        actions={
          <>
            <a href={env.webUrl} className="btn btn--sm" target="_blank" rel="noopener">
              <Icon name="external" size={14} /> View site
            </a>
            <AdminLink href="/admin/posts/new" className="btn btn--sm btn--primary">
              <Icon name="plus" size={14} /> New post
            </AdminLink>
          </>
        }
      />

      {(counts.pending > 0 || edited.length > 0) && (
        <div className="alerts">
          {counts.pending > 0 && (
            <AdminLink href="/admin/comments" className="alert">
              <Icon name="comment" size={18} />
              <span className="grow">
                {counts.pending} {counts.pending === 1 ? "comment is" : "comments are"} waiting for review
              </span>
              <span className="accent" style={{ fontWeight: 600 }}>
                Review
              </span>
            </AdminLink>
          )}
          {edited.length > 0 && (
            <AdminLink href={`/admin/posts/${edited[0].id}`} className="alert">
              <Icon name="history" size={18} />
              <span className="grow">
                {edited.length} published {edited.length === 1 ? "post has" : "posts have"} edits that are not live yet
              </span>
              <span className="accent" style={{ fontWeight: 600 }}>
                Open
              </span>
            </AdminLink>
          )}
        </div>
      )}

      <div className="stats">
        {cards.map((c) => (
          <AdminLink key={c.label} href={c.href} className="card lift stat">
            <span className="stat__label">
              <span className="stat__icon">
                <Icon name={c.icon} size={15} />
              </span>
              {c.label}
            </span>
            <span className="stat__value">{c.value}</span>
            <span className="stat__note">{c.note}</span>
          </AdminLink>
        ))}
      </div>

      <div className="dash-grid">
        <section className="card panel">
          <div className="panel__head">
            <h2>Recently edited</h2>
            <AdminLink href="/admin/posts" className="link small">
              All posts <Icon name="arrowRight" size={14} />
            </AdminLink>
          </div>
          <ul className="list">
            {posts.slice(0, 6).map((p) => (
              <li key={p.id}>
                <AdminLink href={`/admin/posts/${p.id}`} className="post-title grow">
                  <b>{p.title || "Untitled"}</b>
                  <small>
                    /{p.slug} · edited {timeAgo(p.updatedAt)}
                  </small>
                </AdminLink>
                {p.hasUnpublishedChanges && (
                  <span className="badge badge--warn badge--plain" title="Edits not published yet">
                    <Icon name="history" size={12} />
                  </span>
                )}
                <StatusBadge status={p.status} />
              </li>
            ))}
            {posts.length === 0 && <li className="muted">No posts yet.</li>}
          </ul>
        </section>

        <section className="card panel">
          <div className="panel__head">
            <h2>Waiting for review</h2>
            <AdminLink href="/admin/comments" className="link small">
              Moderate <Icon name="arrowRight" size={14} />
            </AdminLink>
          </div>
          <ul className="list">
            {pending.slice(0, 4).map((c) => (
              <li key={c.id} style={{ alignItems: "flex-start" }}>
                <span className="avatar" aria-hidden="true">
                  {c.authorName ? c.authorName[0].toUpperCase() : "?"}
                </span>
                <div className="grow">
                  <div className="small">
                    <b>{c.authorName ?? "Anonymous"}</b> <span className="muted">on {c.postTitle}</span>
                  </div>
                  <p className="small muted" style={{ marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}>
                    {c.body}
                  </p>
                </div>
              </li>
            ))}
            {pending.length === 0 && (
              <li className="muted small">
                <Icon name="check" size={15} /> All caught up.
              </li>
            )}
          </ul>
        </section>
      </div>
    </>
  );
}
