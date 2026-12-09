// Read queries for the admin. These see everything (drafts, private posts), so call
// them only after requireAdmin().
import { one, query } from "../db";
import type { AdminCollection, AdminComment, AdminPost, AdminTag, CommentStatus, Revision } from "../types";

const ADMIN_POST_SELECT = `
  SELECT p.*, c.name AS collection_name,
    coalesce((SELECT array_agg(t.slug ORDER BY t.slug) FROM post_tags pt JOIN tags t ON t.id = pt.tag_id
              WHERE pt.post_id = p.id), '{}') AS tags,
    (SELECT count(*) FROM comments cm WHERE cm.post_id = p.id) AS comment_count,
    (SELECT count(*) FROM likes l WHERE l.post_id = p.id) AS like_count,
    (p.live_version IS NOT NULL AND EXISTS (
       SELECT 1 FROM post_revisions r WHERE r.post_id = p.id AND r.version = p.live_version
       AND (r.title, r.excerpt, r.body_md, coalesce(r.cover_url, ''), r.cover_alt, r.cover_caption)
           IS DISTINCT FROM (p.title, p.excerpt, p.body_md, coalesce(p.cover_url, ''), p.cover_alt, p.cover_caption)
    )) AS unpublished
  FROM posts p LEFT JOIN collections c ON c.id = p.collection_id`;

type Row = {
  id: number;
  slug: string;
  title: string;
  excerpt: string;
  body_md: string;
  cover_url: string | null;
  cover_alt: string;
  cover_caption: string;
  type: AdminPost["type"];
  lang: AdminPost["lang"];
  status: AdminPost["status"];
  visibility: AdminPost["visibility"];
  meta_public: boolean;
  collection_id: number | null;
  collection_name: string | null;
  tags: string[];
  live_version: number | null;
  published_at: Date | null;
  created_at: Date;
  updated_at: Date;
  unpublished: boolean;
  comment_count: number;
  like_count: number;
};

const toAdminPost = (r: Row): AdminPost => ({
  id: r.id,
  slug: r.slug,
  title: r.title,
  excerpt: r.excerpt,
  bodyMd: r.body_md,
  coverUrl: r.cover_url,
  coverAlt: r.cover_alt,
  coverCaption: r.cover_caption,
  type: r.type,
  lang: r.lang,
  status: r.status,
  visibility: r.visibility,
  metaPublic: r.meta_public,
  collectionId: r.collection_id,
  collectionName: r.collection_name,
  tags: r.tags,
  liveVersion: r.live_version,
  publishedAt: r.published_at?.toISOString() ?? null,
  createdAt: r.created_at.toISOString(),
  updatedAt: r.updated_at.toISOString(),
  hasUnpublishedChanges: r.unpublished,
  comments: r.comment_count,
  likes: r.like_count,
});

/** All posts, most recently edited first. Bodies are left out to keep the list light. */
export async function listAdminPosts(): Promise<AdminPost[]> {
  const rows = await query<Row>(`${ADMIN_POST_SELECT} ORDER BY p.updated_at DESC`);
  return rows.map((r) => ({ ...toAdminPost(r), bodyMd: "" }));
}

export async function getAdminPost(id: number): Promise<AdminPost | null> {
  const r = await one<Row>(`${ADMIN_POST_SELECT} WHERE p.id = $1`, [id]);
  return r ? toAdminPost(r) : null;
}

export async function getAdminPostBySlug(slug: string): Promise<AdminPost | null> {
  const r = await one<Row>(`${ADMIN_POST_SELECT} WHERE p.slug = $1`, [slug]);
  return r ? toAdminPost(r) : null;
}

export async function listRevisions(postId: number): Promise<Revision[]> {
  const rows = await query<{ version: number; title: string; published_at: Date; live: boolean }>(
    `SELECT r.version, r.title, r.published_at, (r.version = p.live_version) AS live
     FROM post_revisions r JOIN posts p ON p.id = r.post_id
     WHERE r.post_id = $1 ORDER BY r.version DESC`,
    [postId],
  );
  return rows.map((r) => ({ version: r.version, title: r.title, publishedAt: r.published_at.toISOString(), live: r.live }));
}

/** Collections in tree order (parents before children), with depth and post counts. */
export async function listCollectionTree(): Promise<AdminCollection[]> {
  const rows = await query<{
    id: number;
    slug: string;
    name: string;
    description: string;
    icon: AdminCollection["icon"];
    parent_id: number | null;
    visibility: "public" | "private";
    titles_public: boolean;
    position: number;
    posts: number;
    updated_at: Date;
  }>(
    `SELECT c.*, (SELECT count(*) FROM posts p WHERE p.collection_id = c.id) AS posts
     FROM collections c ORDER BY c.position, c.name`,
  );
  const out: AdminCollection[] = [];
  const walk = (parent: number | null, depth: number) => {
    for (const r of rows.filter((x) => x.parent_id === parent)) {
      out.push({
        id: r.id,
        slug: r.slug,
        name: r.name,
        description: r.description,
        icon: r.icon,
        parentId: r.parent_id,
        visibility: r.visibility,
        titlesPublic: r.titles_public,
        position: r.position,
        posts: r.posts,
        depth,
        updatedAt: r.updated_at.toISOString(),
      });
      walk(r.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}

export async function listAdminTags(): Promise<AdminTag[]> {
  return query<AdminTag>(
    `SELECT t.id, t.slug, count(pt.post_id) AS posts
     FROM tags t LEFT JOIN post_tags pt ON pt.tag_id = t.id
     GROUP BY t.id ORDER BY posts DESC, t.slug`,
  );
}

export async function listAdminComments(status?: CommentStatus): Promise<AdminComment[]> {
  const rows = await query<{
    id: number;
    post_id: number;
    post_slug: string;
    post_title: string;
    parent_id: number | null;
    author_name: string | null;
    is_author: boolean;
    body: string;
    status: CommentStatus;
    visitor_id: string;
    created_at: Date;
  }>(
    `SELECT cm.*, p.slug AS post_slug, p.title AS post_title
     FROM comments cm JOIN posts p ON p.id = cm.post_id
     ${status ? "WHERE cm.status = $1" : ""}
     ORDER BY cm.created_at DESC`,
    status ? [status] : [],
  );
  return rows.map((r) => ({
    id: r.id,
    postId: r.post_id,
    postSlug: r.post_slug,
    postTitle: r.post_title,
    parentId: r.parent_id,
    authorName: r.author_name,
    isAuthor: r.is_author,
    body: r.body,
    status: r.status,
    visitorId: r.visitor_id,
    createdAt: r.created_at.toISOString(),
  }));
}

export async function commentCounts(): Promise<Record<CommentStatus, number>> {
  const rows = await query<{ status: CommentStatus; n: number }>(`SELECT status, count(*) AS n FROM comments GROUP BY status`);
  const out = { pending: 0, approved: 0, hidden: 0, spam: 0 };
  for (const r of rows) out[r.status] = r.n;
  return out;
}

/** Numbers for the dashboard. */
export async function getStats() {
  const s = (await one<{
    published: number;
    drafts: number;
    archived: number;
    unpublished_edits: number;
    likes: number;
    likes_week: number;
    comments_week: number;
    collections: number;
    tags: number;
  }>(
    `SELECT
       (SELECT count(*) FROM posts WHERE status = 'published') AS published,
       (SELECT count(*) FROM posts WHERE status = 'draft') AS drafts,
       (SELECT count(*) FROM posts WHERE status = 'archived') AS archived,
       (SELECT count(*) FROM posts p JOIN post_revisions r ON r.post_id = p.id AND r.version = p.live_version
          WHERE p.status = 'published' AND (r.title, r.excerpt, r.body_md) IS DISTINCT FROM (p.title, p.excerpt, p.body_md)) AS unpublished_edits,
       (SELECT count(*) FROM likes) AS likes,
       (SELECT count(*) FROM likes WHERE created_at > now() - interval '7 days') AS likes_week,
       (SELECT count(*) FROM comments WHERE created_at > now() - interval '7 days') AS comments_week,
       (SELECT count(*) FROM collections) AS collections,
       (SELECT count(*) FROM tags) AS tags`,
  ))!;
  return s;
}
