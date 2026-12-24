// Read queries for the admin. These see everything (drafts, private posts), so call
// them only after requireAdmin().
import { one, query } from "../db";
import { commentPostWhere, postScope, postScopeWhere } from "../auth/posts";
import type { AdminCollection, AdminComment, AdminPost, AdminPostType, AdminTag, AdminUser, CommentStatus } from "../types";

const adminPostSelect = (body: string) => `
  SELECT p.id, p.slug, p.title, p.excerpt, ${body} AS body_md, p.cover_url, p.cover_alt, p.cover_caption,
    p.type, p.lang, p.status, p.visibility, p.meta_public, p.collection_id,
    p.published_at, p.created_at, p.updated_at, c.name AS collection_name,
    coalesce((SELECT array_agg(t.slug ORDER BY t.slug) FROM post_tags pt JOIN tags t ON t.id = pt.tag_id
              WHERE pt.post_id = p.id), '{}') AS tags,
    (SELECT count(*) FROM comments cm WHERE cm.post_id = p.id) AS comment_count,
    (SELECT count(*) FROM likes l WHERE l.post_id = p.id) AS like_count,
    EXISTS (
       SELECT 1 FROM published_posts r WHERE r.post_id = p.id
       AND (r.title, r.excerpt, r.body_md, coalesce(r.cover_url, ''), r.cover_alt, r.cover_caption)
           IS DISTINCT FROM (p.title, p.excerpt, p.body_md, coalesce(p.cover_url, ''), p.cover_alt, p.cover_caption)
    ) AS unpublished,
    coalesce(c.visibility = 'private', false) AS collection_private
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
  collection_private: boolean;
  tags: string[];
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
  collectionPrivate: r.collection_private,
  tags: r.tags,
  publishedAt: r.published_at?.toISOString() ?? null,
  createdAt: r.created_at.toISOString(),
  updatedAt: r.updated_at.toISOString(),
  hasUnpublishedChanges: r.unpublished,
  comments: r.comment_count,
  likes: r.like_count,
});

/** All posts, most recently edited first. Bodies stay in the database to keep the list light. */
export async function listAdminPosts(user: AdminUser): Promise<AdminPost[]> {
  const rows = await query<Row>(
    `${adminPostSelect("''")} WHERE ${postScopeWhere(1)} ORDER BY p.updated_at DESC`,
    [...postScope(user, "edit")],
  );
  return rows.map(toAdminPost);
}

export async function getAdminPost(id: number, user: AdminUser): Promise<AdminPost | null> {
  const r = await one<Row>(
    `${adminPostSelect("p.body_md")} WHERE p.id = $1 AND ${postScopeWhere(2)}`,
    [id, ...postScope(user, "edit")],
  );
  return r ? toAdminPost(r) : null;
}

export async function listAdminCollections(): Promise<AdminCollection[]> {
  const rows = await query<{
    id: number;
    slug: string;
    name: string;
    description: string;
    icon: AdminCollection["icon"];
    visibility: "public" | "private";
    titles_public: boolean;
    position: number;
    posts: number;
    updated_at: Date;
  }>(
    `SELECT c.*, (SELECT count(*)::int FROM posts p WHERE p.collection_id = c.id) AS posts
     FROM collections c ORDER BY c.position, c.name, c.id`,
  );
  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    name: r.name,
    description: r.description,
    icon: r.icon,
    visibility: r.visibility,
    titlesPublic: r.titles_public,
    position: r.position,
    posts: r.posts,
    updatedAt: r.updated_at.toISOString(),
  }));
}

export async function listAdminTags(): Promise<AdminTag[]> {
  return query<AdminTag>(
    `SELECT t.id, t.slug, count(pt.post_id) AS posts
     FROM tags t LEFT JOIN post_tags pt ON pt.tag_id = t.id
     GROUP BY t.id ORDER BY posts DESC, t.slug`,
  );
}

export async function listAdminTypes(): Promise<AdminPostType[]> {
  return query<AdminPostType>(
    `SELECT t.id, t.name, (SELECT count(*) FROM posts p WHERE p.type = t.name) AS posts
     FROM post_types t ORDER BY lower(t.name)`,
  );
}

export async function listAdminComments(status?: CommentStatus, allContent = true): Promise<AdminComment[]> {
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
    `SELECT cm.*, p.slug AS post_slug, CASE WHEN $2::boolean THEN p.title ELSE lp.title END AS post_title
     FROM comments cm JOIN posts p ON p.id = cm.post_id
     LEFT JOIN live_posts lp ON lp.id = p.id
     WHERE ($1::text IS NULL OR cm.status = $1) AND ${commentPostWhere("cm.post_id", 2)}
     ORDER BY cm.created_at DESC`,
    [status ?? null, allContent],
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

export async function commentCounts(allContent = true): Promise<Record<CommentStatus, number>> {
  const rows = await query<{ status: CommentStatus; n: number }>(
    `SELECT status, count(*) AS n FROM comments cm WHERE ${commentPostWhere("cm.post_id", 1)} GROUP BY status`, [allContent],
  );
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
       (SELECT count(*) FROM posts p JOIN published_posts r ON r.post_id = p.id
          WHERE p.status = 'published' AND (r.title, r.excerpt, r.body_md) IS DISTINCT FROM (p.title, p.excerpt, p.body_md)) AS unpublished_edits,
       (SELECT count(*) FROM likes) AS likes,
       (SELECT count(*) FROM likes WHERE created_at > now() - interval '7 days') AS likes_week,
       (SELECT count(*) FROM comments WHERE created_at > now() - interval '7 days') AS comments_week,
       (SELECT count(*) FROM collections) AS collections,
       (SELECT count(*) FROM tags) AS tags`,
  ))!;
  return s;
}
