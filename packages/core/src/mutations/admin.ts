// Writes from the admin. Each function returns the cache tags of the public pages it
// affects, so the caller can refresh them (see cache.ts).
import type { PoolClient } from "pg";
import { TAGS } from "../cache";
import { one, query, transaction, type Queryable } from "../db";
import { slugify } from "../format";
import { getSettings } from "../queries/public";
import {
  COLLECTION_ICONS,
  COMMENT_STATUSES,
  POST_TYPES,
  VISIBILITIES,
  type CommentStatus,
  type Settings,
} from "../types";
import {
  badRequest,
  bool,
  conflict,
  email,
  fromDbError,
  int,
  notFound,
  object,
  oneOf,
  slug as slugField,
  str,
  url,
  type Input,
} from "../validate";

type Result<T = unknown> = { data: T; tags: string[] };

const postTags = (slug: string) => [TAGS.posts, TAGS.post(slug), TAGS.collections];

// ================================================================ posts

async function uniqueSlug(base: string, db: Queryable, exceptId?: number) {
  const root = slugify(base) || "untitled";
  for (let n = 1; ; n++) {
    const candidate = n === 1 ? root : `${root}-${n}`;
    const taken = await one("SELECT 1 FROM posts WHERE slug = $1 AND id IS DISTINCT FROM $2", [candidate, exceptId ?? null], db);
    if (!taken) return candidate;
  }
}

async function setTags(postId: number, tags: string[], db: PoolClient) {
  await query("DELETE FROM post_tags WHERE post_id = $1", [postId], db);
  for (const t of tags) {
    const tag = await one<{ id: number }>(
      "INSERT INTO tags (slug) VALUES ($1) ON CONFLICT (slug) DO UPDATE SET slug = EXCLUDED.slug RETURNING id",
      [t],
      db,
    );
    await query("INSERT INTO post_tags (post_id, tag_id) VALUES ($1, $2) ON CONFLICT DO NOTHING", [postId, tag!.id], db);
  }
}

function parseTags(v: unknown): string[] {
  if (!Array.isArray(v)) throw badRequest("Tags must be a list.");
  if (v.length > 20) throw badRequest("Use at most 20 tags.");
  return [...new Set(v.map((t) => slugify(str(t, "Tag", { max: 40, required: true }))).filter(Boolean))];
}

/** Columns a post update may set, with their validators. */
const POST_FIELDS: Record<string, [column: string, parse: (v: unknown) => unknown]> = {
  title: ["title", (v) => str(v, "Title", { max: 200 })],
  excerpt: ["excerpt", (v) => str(v, "Excerpt", { max: 800 })],
  bodyMd: ["body_md", (v) => str(v, "Content", { max: 200_000 })],
  coverUrl: ["cover_url", (v) => url(v, "Cover image")],
  coverAlt: ["cover_alt", (v) => str(v, "Cover alt text", { max: 300 })],
  coverCaption: ["cover_caption", (v) => str(v, "Cover caption", { max: 300 })],
  type: ["type", (v) => oneOf(v, POST_TYPES, "Type")],
  lang: ["lang", (v) => oneOf(v, ["vi", "en"] as const, "Language")],
  visibility: ["visibility", (v) => oneOf(v, VISIBILITIES, "Visibility")],
  metaPublic: ["meta_public", (v) => bool(v, "Show title and date")],
  collectionId: ["collection_id", (v) => (v === null || v === "" ? null : int(v, "Collection", { min: 1 }))],
};

export async function createPost(input: Input): Promise<Result<{ id: number; slug: string }>> {
  const title = str(input.title, "Title", { max: 200 }) || "Untitled";
  try {
    return await transaction(async (db) => {
      const slug = input.slug ? slugField(input.slug) : await uniqueSlug(title, db);
      const row = await one<{ id: number }>(
        `INSERT INTO posts (slug, title, excerpt, body_md, type, lang, visibility, collection_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
        [
          slug,
          title,
          str(input.excerpt, "Excerpt", { max: 800 }),
          str(input.bodyMd, "Content", { max: 200_000 }),
          input.type ? oneOf(input.type, POST_TYPES, "Type") : "article",
          input.lang ? oneOf(input.lang, ["vi", "en"] as const, "Language") : "vi",
          input.visibility ? oneOf(input.visibility, VISIBILITIES, "Visibility") : "public",
          input.collectionId ? int(input.collectionId, "Collection", { min: 1 }) : null,
        ],
        db,
      );
      if (input.tags !== undefined) await setTags(row!.id, parseTags(input.tags), db);
      return { data: { id: row!.id, slug }, tags: [] }; // drafts are not public
    });
  } catch (e) {
    fromDbError(e);
  }
}

/**
 * Saves draft fields. Pass `updatedAt` from when the editor loaded the post: if someone
 * saved in between (another tab or device), the save is refused with 409.
 */
export async function updatePost(id: number, input: Input): Promise<Result<{ slug: string; updatedAt: string }>> {
  try {
    return await transaction(async (db) => {
      const current = await one<{ slug: string; updated_at: Date; status: string }>(
        "SELECT slug, updated_at, status FROM posts WHERE id = $1 FOR UPDATE",
        [id],
        db,
      );
      if (!current) throw notFound("Post");
      if (typeof input.updatedAt === "string" && new Date(input.updatedAt).getTime() !== current.updated_at.getTime()) {
        throw conflict("This post was changed somewhere else. Reload to get the latest version.");
      }
      const sets: string[] = [];
      const values: unknown[] = [];
      for (const [key, [column, parse]] of Object.entries(POST_FIELDS)) {
        if (input[key] === undefined) continue;
        values.push(parse(input[key]));
        sets.push(`${column} = $${values.length}`);
      }
      let slug = current.slug;
      if (input.slug !== undefined && input.slug !== current.slug) {
        slug = slugField(input.slug);
        values.push(slug);
        sets.push(`slug = $${values.length}`);
      }
      values.push(id);
      const row = await one<{ updated_at: Date }>(
        `UPDATE posts SET ${[...sets, "updated_at = now()"].join(", ")} WHERE id = $${values.length} RETURNING updated_at`,
        values,
        db,
      );
      if (input.tags !== undefined) await setTags(id, parseTags(input.tags), db);
      // Metadata (visibility, collection, tags, slug) applies to the live post right away.
      const tags = current.status === "published" ? [...postTags(slug), TAGS.post(current.slug)] : [];
      return { data: { slug, updatedAt: row!.updated_at.toISOString() }, tags };
    });
  } catch (e) {
    fromDbError(e);
  }
}

/** Copies the draft into a new revision and makes it live. */
export async function publishPost(id: number): Promise<Result<{ version: number }>> {
  return transaction(async (db) => {
    const p = await one<{ slug: string; title: string }>("SELECT slug, title FROM posts WHERE id = $1 FOR UPDATE", [id], db);
    if (!p) throw notFound("Post");
    if (!p.title.trim()) throw badRequest("Add a title before publishing.");
    const { version } = (await one<{ version: number }>(
      "SELECT coalesce(max(version), 0) + 1 AS version FROM post_revisions WHERE post_id = $1",
      [id],
      db,
    ))!;
    await query(
      `INSERT INTO post_revisions (post_id, version, title, excerpt, body_md, cover_url, cover_alt, cover_caption)
       SELECT id, $2, title, excerpt, body_md, cover_url, cover_alt, cover_caption FROM posts WHERE id = $1`,
      [id, version],
      db,
    );
    await query(
      `UPDATE posts SET live_version = $2, status = 'published', published_at = coalesce(published_at, now()) WHERE id = $1`,
      [id, version],
      db,
    );
    return { data: { version }, tags: postTags(p.slug) };
  });
}

/** Draft / published / archived without touching content. */
export async function setPostStatus(id: number, status: unknown): Promise<Result> {
  const s = oneOf(status, ["draft", "archived", "published"] as const, "Status");
  const p = await one<{ slug: string; live_version: number | null }>("SELECT slug, live_version FROM posts WHERE id = $1", [id]);
  if (!p) throw notFound("Post");
  if (s === "published") {
    if (!p.live_version) return publishPost(id);
  }
  await query("UPDATE posts SET status = $2 WHERE id = $1", [id, s]);
  return { data: null, tags: postTags(p.slug) };
}

/** Copies an old revision back into the draft. Nothing changes publicly until publish. */
export async function restoreRevision(id: number, version: number): Promise<Result> {
  const updated = await query(
    `UPDATE posts p SET title = r.title, excerpt = r.excerpt, body_md = r.body_md, cover_url = r.cover_url,
            cover_alt = r.cover_alt, cover_caption = r.cover_caption, updated_at = now()
     FROM post_revisions r WHERE r.post_id = p.id AND p.id = $1 AND r.version = $2 RETURNING p.id`,
    [id, version],
  );
  if (!updated.length) throw notFound("Version");
  return { data: null, tags: [] };
}

export async function duplicatePost(id: number): Promise<Result<{ id: number; slug: string }>> {
  return transaction(async (db) => {
    const p = await one<{ slug: string; title: string }>("SELECT slug, title FROM posts WHERE id = $1", [id], db);
    if (!p) throw notFound("Post");
    const slug = await uniqueSlug(`${p.slug}-copy`, db);
    const row = await one<{ id: number }>(
      `INSERT INTO posts (slug, title, excerpt, body_md, cover_url, cover_alt, cover_caption, type, lang, visibility, collection_id)
       SELECT $2, title || ' (copy)', excerpt, body_md, cover_url, cover_alt, cover_caption, type, lang, 'private', collection_id
       FROM posts WHERE id = $1 RETURNING id`,
      [id, slug],
      db,
    );
    await query(`INSERT INTO post_tags (post_id, tag_id) SELECT $2, tag_id FROM post_tags WHERE post_id = $1`, [id, row!.id], db);
    return { data: { id: row!.id, slug }, tags: [] };
  });
}

export async function deletePost(id: number): Promise<Result> {
  const row = await one<{ slug: string }>("DELETE FROM posts WHERE id = $1 RETURNING slug", [id]);
  if (!row) throw notFound("Post");
  return { data: null, tags: postTags(row.slug) };
}

// ================================================================ collections

async function assertNoCycle(id: number, parentId: number | null) {
  if (parentId === null) return;
  if (parentId === id) throw badRequest("A collection cannot be its own parent.");
  const loop = await one(
    `WITH RECURSIVE up AS (SELECT id, parent_id FROM collections WHERE id = $1
       UNION ALL SELECT c.id, c.parent_id FROM collections c JOIN up ON c.id = up.parent_id)
     SELECT 1 FROM up WHERE id = $2`,
    [parentId, id],
  );
  if (loop) throw badRequest("A collection cannot be moved inside one of its own subcollections.");
}

function collectionInput(input: Input, partial: boolean) {
  const out: Record<string, unknown> = {};
  const has = (k: string) => !partial || input[k] !== undefined;
  if (has("name")) out.name = str(input.name, "Name", { max: 100, required: true });
  if (has("slug")) out.slug = input.slug ? slugField(input.slug) : slugify(String(out.name ?? ""));
  if (has("description")) out.description = str(input.description, "Description", { max: 500 });
  if (input.icon !== undefined) out.icon = oneOf(input.icon, COLLECTION_ICONS, "Icon");
  if (input.parentId !== undefined) out.parent_id = input.parentId === null || input.parentId === "" ? null : int(input.parentId, "Parent", { min: 1 });
  if (input.visibility !== undefined) out.visibility = oneOf(input.visibility, ["public", "private"] as const, "Visibility");
  if (input.titlesPublic !== undefined) out.titles_public = bool(input.titlesPublic, "Titles public");
  if (input.position !== undefined) out.position = int(input.position, "Position", { min: 0, max: 10_000 });
  return out;
}

export async function createCollection(input: Input): Promise<Result<{ id: number }>> {
  const data = collectionInput(input, false);
  if (!data.slug) throw badRequest("Slug is required.");
  const cols = Object.keys(data);
  try {
    const row = await one<{ id: number }>(
      `INSERT INTO collections (${cols.join(", ")}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(", ")}) RETURNING id`,
      Object.values(data),
    );
    return { data: { id: row!.id }, tags: [TAGS.collections, TAGS.posts] };
  } catch (e) {
    fromDbError(e);
  }
}

export async function updateCollection(id: number, input: Input): Promise<Result> {
  const data = collectionInput(input, true);
  if ("parent_id" in data) await assertNoCycle(id, data.parent_id as number | null);
  const cols = Object.keys(data);
  if (!cols.length) throw badRequest("Nothing to update.");
  try {
    const row = await one(
      `UPDATE collections SET ${cols.map((c, i) => `${c} = $${i + 1}`).join(", ")}, updated_at = now()
       WHERE id = $${cols.length + 1} RETURNING id`,
      [...Object.values(data), id],
    );
    if (!row) throw notFound("Collection");
  } catch (e) {
    fromDbError(e);
  }
  // privacy can change which posts are public, so refresh everything post-related
  return { data: null, tags: [TAGS.collections, TAGS.posts] };
}

export async function deleteCollection(id: number): Promise<Result> {
  const c = await one<{ posts: number; children: number }>(
    `SELECT (SELECT count(*) FROM posts WHERE collection_id = $1) AS posts,
            (SELECT count(*) FROM collections WHERE parent_id = $1) AS children
     FROM collections WHERE id = $1`,
    [id],
  );
  if (!c) throw notFound("Collection");
  if (c.children) throw conflict("Move or delete its subcollections first.");
  if (c.posts) throw conflict(`Move its ${c.posts} posts to another collection first.`);
  await query("DELETE FROM collections WHERE id = $1", [id]);
  return { data: null, tags: [TAGS.collections, TAGS.posts] };
}

// ================================================================ tags

export async function createTag(input: Input): Promise<Result<{ id: number; slug: string }>> {
  const slug = slugify(str(input.slug, "Tag", { max: 40, required: true }));
  if (!slug) throw badRequest("Use letters or digits in the tag.");
  try {
    const row = await one<{ id: number }>("INSERT INTO tags (slug) VALUES ($1) RETURNING id", [slug]);
    return { data: { id: row!.id, slug }, tags: [] };
  } catch (e) {
    fromDbError(e);
  }
}

export async function renameTag(id: number, input: Input): Promise<Result> {
  const slug = slugify(str(input.slug, "Tag", { max: 40, required: true }));
  try {
    const row = await one("UPDATE tags SET slug = $1 WHERE id = $2 RETURNING id", [slug, id]);
    if (!row) throw notFound("Tag");
  } catch (e) {
    fromDbError(e);
  }
  return { data: null, tags: [TAGS.posts] };
}

export async function deleteTag(id: number): Promise<Result> {
  const row = await one("DELETE FROM tags WHERE id = $1 RETURNING id", [id]);
  if (!row) throw notFound("Tag");
  return { data: null, tags: [TAGS.posts] };
}

// ================================================================ comments

const commentTags = async (commentId: number) => {
  const r = await one<{ slug: string }>("SELECT p.slug FROM comments c JOIN posts p ON p.id = c.post_id WHERE c.id = $1", [commentId]);
  return r ? [TAGS.comments(r.slug)] : [];
};

export async function setCommentStatus(id: number, status: unknown): Promise<Result> {
  const s: CommentStatus = oneOf(status, COMMENT_STATUSES, "Status");
  const row = await one("UPDATE comments SET status = $2 WHERE id = $1 RETURNING id", [id, s]);
  if (!row) throw notFound("Comment");
  return { data: null, tags: await commentTags(id) };
}

/** Replies as the author; the reply is approved straight away. */
export async function replyToComment(id: number, input: Input): Promise<Result<{ id: number }>> {
  const body = str(input.body, "Reply", { max: 3000, required: true });
  const { profile } = await getSettings();
  const row = await one<{ id: number }>(
    `INSERT INTO comments (post_id, parent_id, author_name, is_author, body, status)
     SELECT post_id, id, $2, true, $3, 'approved' FROM comments WHERE id = $1 RETURNING id`,
    [id, profile.author || "Author", body],
  );
  if (!row) throw notFound("Comment");
  // replying to a pending comment approves it too
  await query("UPDATE comments SET status = 'approved' WHERE id = $1 AND status = 'pending'", [id]);
  return { data: { id: row.id }, tags: await commentTags(id) };
}

export async function deleteComment(id: number): Promise<Result> {
  const tags = await commentTags(id);
  const row = await one("DELETE FROM comments WHERE id = $1 RETURNING id", [id]);
  if (!row) throw notFound("Comment");
  return { data: null, tags };
}

// ================================================================ settings

function pairs(v: unknown, field: string, max: number) {
  if (!Array.isArray(v) || v.length > max) throw badRequest(`${field}: up to ${max} rows.`);
  return v.map((item) => {
    const o = object(item);
    return { label: str(o.label, `${field} label`, { max: 60, required: true }), value: str(o.value, `${field} value`, { max: 200, required: true }) };
  });
}

const SETTINGS_PARSERS: { [K in keyof Settings]: (v: Input) => Settings[K] } = {
  site: (v) => ({
    name: str(v.name, "Site name", { max: 100, required: true }),
    tagline: str(v.tagline, "Tagline", { max: 200 }),
    description: str(v.description, "Description", { max: 500 }),
    domain: str(v.domain, "Domain", { max: 200 }),
    defaultLang: oneOf(v.defaultLang, ["vi", "en"] as const, "Default language"),
    defaultTheme: oneOf(v.defaultTheme, ["dark", "light"] as const, "Default theme"),
    postsPerPage: int(v.postsPerPage, "Posts per page", { min: 1, max: 100 }),
    featuredCollection: str(v.featuredCollection, "Featured collection", { max: 100 }),
  }),
  profile: (v) => ({
    author: str(v.author, "Display name", { max: 80, required: true }),
    fullName: str(v.fullName, "Full name", { max: 120 }),
    handle: str(v.handle, "Handle", { max: 80 }),
    email: email(v.email),
    github: str(v.github, "GitHub", { max: 200 }),
    intro: str(v.intro, "Intro", { max: 1000 }),
    bio: str(v.bio, "Bio", { max: 4000 }),
    facts: pairs(v.facts ?? [], "Facts", 12).map((fact, i) => {
      const raw = (v.facts as Input[])[i];
      const kind = oneOf(raw.kind ?? "text", ["text", "link", "badge"] as const, "Display type");
      if (kind === "link" && !/^https:\/\/[^\s]+$/i.test(fact.value)) throw badRequest("Profile links must use HTTPS.");
      return { ...fact, kind, visible: bool(raw.visible ?? true, "Show on About") };
    }),
    topics: (Array.isArray(v.topics) ? v.topics : []).slice(0, 30).map((t) => str(t, "Topic", { max: 60, required: true })),
  }),
  currently: (v) => ({ show: bool(v.show, "Show on homepage"), items: pairs(v.items ?? [], "Currently", 12) }),
  comments: (v) => ({
    allow: bool(v.allow, "Allow comments"),
    anonymous: bool(v.anonymous, "Anonymous comments"),
    review: bool(v.review, "Hold for review"),
    likes: bool(v.likes, "Allow likes"),
  }),
};

/** Saves any of the settings groups sent ({ site, profile, currently, comments }). */
export async function updateSettings(input: Input): Promise<Result<Settings>> {
  const keys = (Object.keys(SETTINGS_PARSERS) as (keyof Settings)[]).filter((k) => input[k] !== undefined);
  if (!keys.length) throw badRequest("Nothing to update.");
  const parsed = keys.map((k) => [k, SETTINGS_PARSERS[k](object(input[k]))] as const);
  await transaction(async (db) => {
    for (const [k, value] of parsed) {
      await query(
        `INSERT INTO settings (key, value, updated_at) VALUES ($1, $2, now())
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
        [k, JSON.stringify(value)],
        db,
      );
    }
  });
  return { data: await getSettings(), tags: [TAGS.settings, TAGS.posts] };
}
