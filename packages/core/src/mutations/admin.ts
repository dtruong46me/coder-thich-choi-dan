// Writes from the admin. Each function returns the cache tags of the public pages it
// affects, so the caller can refresh them (see cache.ts).
import type { PoolClient } from "pg";
import { TAGS } from "../cache";
import { commentPostWhere, postScope, postScopeWhere } from "../auth/posts";
import { hasPermission } from "../auth/roles";
import { isProfileLinkUrl, legacyProfileLinks, PROFILE_LINK_SERVICES, type ProfileLink } from "../profile-links";
import { one, query, transaction, type Queryable } from "../db";
import { slugify } from "../format";
import { getSettings } from "../queries/public";
import {
  COLLECTION_ICONS,
  COMMENT_STATUSES,
  VISIBILITIES,
  type AdminUser,
  type CommentStatus,
  type Settings,
} from "../types";
import { SPACINGS } from "../types";
import {
  badRequest,
  bool,
  conflict,
  email,
  fromDbError,
  int,
  HttpError,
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
  type: ["type", (v) => str(v, "Type", { max: 40 })],
  lang: ["lang", (v) => oneOf(v, ["vi", "en"] as const, "Language")],
  visibility: ["visibility", (v) => oneOf(v, VISIBILITIES, "Visibility")],
  metaPublic: ["meta_public", (v) => bool(v, "Show title and date")],
  collectionId: ["collection_id", (v) => (v === null || v === "" ? null : int(v, "Collection", { min: 1 }))],
};

/** Names from before types were editable, still sent by editors opened back then. */
const OLD_TYPES: Record<string, string> = { article: "Technical article", tutorial: "Tutorial", essay: "Personal essay", note: "Note" };

/** The type as it is stored. Locked, so that a rename cannot leave this post behind. */
async function knownType(value: string, db: Queryable): Promise<string> {
  if (value === "" || value === "diary") return value;
  const row = await one<{ name: string }>("SELECT name FROM post_types WHERE lower(name) = lower($1) FOR SHARE", [OLD_TYPES[value] ?? value], db);
  if (!row) throw badRequest(`The type “${value}” no longer exists. Choose another one.`);
  return row.name;
}

async function checkPostDestination(user: AdminUser, type: unknown, visibility: unknown, collectionId: unknown, ownDraft: boolean, db: Queryable) {
  if (type === "diary") {
    if (!hasPermission(user, "manage_diary")) throw new HttpError(403, "You do not have permission to edit Diary.");
  } else if (!hasPermission(user, "manage_posts") && !(ownDraft && hasPermission(user, "write_posts"))) {
    throw new HttpError(403, "You do not have permission to edit blog posts.");
  }
  if (collectionId != null && !hasPermission(user, "private_posts") &&
      !(await one("SELECT id FROM collections WHERE id = $1 AND (visibility = 'public' OR ($2 AND titles_public)) FOR SHARE", [collectionId, type === "diary"], db))) {
    throw notFound("Collection");
  }
  if (type !== "diary" && visibility === "private" && !ownDraft && !hasPermission(user, "private_posts")) {
    throw new HttpError(403, "You do not have permission to manage private posts.");
  }
}

type LockedPost = {
  slug: string; title: string; updated_at: Date; status: string; collection_id: number | null;
  type: string; visibility: string; meta_public: boolean; creator_email: string | null;
  has_published_copy: boolean;
};

async function lockPost(id: number, user: AdminUser, db: Queryable): Promise<LockedPost> {
  const params = [id, ...postScope(user, "edit")];
  const post = await one<LockedPost>(
    `SELECT p.*, EXISTS (SELECT 1 FROM published_posts WHERE post_id = p.id) AS has_published_copy
     FROM posts p WHERE p.id = $1 AND ${postScopeWhere(2)} FOR UPDATE`,
    params, db,
  );
  if (!post) throw notFound("Post");
  if (post.collection_id !== null) {
    await one("SELECT id FROM collections WHERE id = $1 FOR SHARE", [post.collection_id], db);
    if (!(await one(`SELECT 1 FROM posts p WHERE p.id = $1 AND ${postScopeWhere(2)}`, params, db))) throw notFound("Post");
  }
  return post;
}

async function publishIfRequested(input: Input, id: number, user: AdminUser, db: Queryable) {
  if (input.publish !== true) return [];
  if (!hasPermission(user, "publish_posts")) throw new HttpError(403, "Publishing permission required.");
  return (await publishLockedPost(id, await lockPost(id, user, db), db)).tags;
}

async function defaultTitle(db: Queryable) {
  // Serialize allocation across devices until the surrounding transaction commits.
  await query("SELECT pg_advisory_xact_lock(hashtext('posts.untitled'))", [], db);
  const row = await one<{ n: string }>(
    `SELECT (1 + coalesce(max(greatest(
        substring(title from '^Untitled ([0-9]{1,18})$')::numeric,
        substring(slug from '^untitled-([0-9]{1,18})$')::numeric
      )), 0))::text AS n FROM posts`, [], db);
  return `Untitled ${row!.n}`;
}

export async function createPost(input: Input, creator: AdminUser): Promise<Result<{ id: number; title: string; slug: string; updatedAt: string }>> {
  try {
    return await transaction(async (db) => {
      const title = str(input.title, "Title", { max: 200 }) || await defaultTitle(db);
      const slug = input.slug ? slugField(input.slug) : await uniqueSlug(title, db);
      const collectionId = input.collectionId ? int(input.collectionId, "Collection", { min: 1 }) : null;
      const type = await knownType(str(input.type, "Type", { max: 40 }), db);
      const visibility = input.visibility ? oneOf(input.visibility, VISIBILITIES, "Visibility") : "public";
      if (type !== "diary" && !hasPermission(creator, "write_posts")) throw new HttpError(403, "You do not have permission to create blog drafts.");
      await checkPostDestination(creator, type, visibility, collectionId, true, db);
      const row = await one<{ id: number; updated_at: Date }>(
        `INSERT INTO posts (slug, title, excerpt, body_md, type, lang, visibility, collection_id, creator_email, cover_url, cover_alt, cover_caption, meta_public)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING id, updated_at`,
        [
          slug,
          title,
          str(input.excerpt, "Excerpt", { max: 800 }),
          str(input.bodyMd, "Content", { max: 200_000 }),
          type,
          input.lang ? oneOf(input.lang, ["vi", "en"] as const, "Language") : "vi",
          visibility,
          collectionId,
          creator.email,
          url(input.coverUrl, "Cover image"),
          str(input.coverAlt, "Cover alt text", { max: 300 }),
          str(input.coverCaption, "Cover caption", { max: 300 }),
          input.metaPublic === undefined ? false : bool(input.metaPublic, "Show title and date"),
        ],
        db,
      );
      if (input.tags !== undefined) await setTags(row!.id, parseTags(input.tags), db);
      const tags = await publishIfRequested(input, row!.id, creator, db);
      return { data: { id: row!.id, title, slug, updatedAt: row!.updated_at.toISOString() }, tags };
    });
  } catch (e) {
    fromDbError(e);
  }
}

/**
 * Saves draft fields. Pass `updatedAt` from when the editor loaded the post: if someone
 * saved in between (another tab or device), the save is refused with 409.
 */
export async function updatePost(id: number, input: Input, user: AdminUser): Promise<Result<{ title: string; slug: string; updatedAt: string }>> {
  try {
    return await transaction(async (db) => {
      const current = await lockPost(id, user, db);
      if (typeof input.updatedAt === "string" && new Date(input.updatedAt).getTime() !== current.updated_at.getTime()) {
        throw conflict("This post was changed somewhere else. Reload to get the latest version.");
      }
      if (input.title !== undefined && !str(input.title, "Title", { max: 200 })) {
        const title = /^Untitled [0-9]+$/.test(current.title) ? current.title : await defaultTitle(db);
        input = { ...input, title, slug: input.slug || (current.has_published_copy ? current.slug : slugify(title)) };
      }
      const sets: string[] = [];
      const values: unknown[] = [];
      const parsed = new Map<string, unknown>();
      for (const [key, [column, parse]] of Object.entries(POST_FIELDS)) {
        if (input[key] === undefined) continue;
        let value = parse(input[key]);
        if (column === "type" && value !== current.type) value = await knownType(String(value), db);
        parsed.set(column, value);
        values.push(value);
        sets.push(`${column} = $${values.length}`);
      }
      const next = (column: "type" | "visibility" | "collection_id") => parsed.has(column) ? parsed.get(column) : current[column];
      const privacyChanged = next("type") !== current.type || next("visibility") !== current.visibility || next("collection_id") !== current.collection_id ||
        (parsed.has("meta_public") && parsed.get("meta_public") !== current.meta_public);
      if (current.status === "published" && privacyChanged && !hasPermission(user, "publish_posts")) {
        throw new HttpError(403, "Publishing permission is required to change who can see a published post.");
      }
      if (privacyChanged) {
        await checkPostDestination(user, next("type"), next("visibility"), next("collection_id"),
          current.status === "draft" && current.creator_email === user.email, db);
      }
      let slug = current.slug;
      if (input.slug !== undefined && input.slug !== current.slug) {
        slug = slugField(input.slug);
        values.push(slug);
        sets.push(`slug = $${values.length}`);
      }
      values.push(id);
      const row = await one<{ title: string; updated_at: Date }>(
        `UPDATE posts SET ${[...sets, "updated_at = now()"].join(", ")} WHERE id = $${values.length} RETURNING title, updated_at`,
        values,
        db,
      );
      if (input.tags !== undefined) await setTags(id, parseTags(input.tags), db);
      // Metadata (visibility, collection, tags, slug) applies to the live post right away.
      const tags = current.status === "published" ? [...postTags(slug), TAGS.post(current.slug)] : [];
      tags.push(...await publishIfRequested(input, id, user, db));
      return { data: { title: row!.title, slug, updatedAt: row!.updated_at.toISOString() }, tags: [...new Set(tags)] };
    });
  } catch (e) {
    fromDbError(e);
  }
}

/** Replaces the published copy with the current draft. */
async function publishLockedPost(id: number, p: LockedPost, db: Queryable): Promise<Result> {
    if (!p.title.trim()) {
      await query("UPDATE posts SET title = $1 WHERE id = $2", [await defaultTitle(db), id], db);
    }
    await query(
      `INSERT INTO published_posts (post_id, title, excerpt, body_md, cover_url, cover_alt, cover_caption)
       SELECT id, title, excerpt, body_md, cover_url, cover_alt, cover_caption FROM posts WHERE id = $1
       ON CONFLICT (post_id) DO UPDATE SET
         title = excluded.title, excerpt = excluded.excerpt, body_md = excluded.body_md,
         cover_url = excluded.cover_url, cover_alt = excluded.cover_alt, cover_caption = excluded.cover_caption`,
      [id],
      db,
    );
    await query(
      `UPDATE posts SET status = 'published', published_at = coalesce(published_at, now()) WHERE id = $1`,
      [id],
      db,
    );
    return { data: null, tags: postTags(p.slug) };
}

export async function publishPost(id: number, user: AdminUser): Promise<Result> {
  return transaction(async (db) => publishLockedPost(id, await lockPost(id, user, db), db));
}

/** Draft / published / archived without touching content. */
export async function setPostStatus(id: number, status: unknown, user: AdminUser): Promise<Result> {
  const s = oneOf(status, ["draft", "archived", "published"] as const, "Status");
  return transaction(async (db) => {
    const p = await lockPost(id, user, db);
    if (s === "published" && !p.has_published_copy) return publishLockedPost(id, p, db);
    await query("UPDATE posts SET status = $2 WHERE id = $1", [id, s], db);
    return { data: null, tags: postTags(p.slug) };
  });
}

export async function duplicatePost(id: number, user: AdminUser): Promise<Result<{ id: number; slug: string }>> {
  return transaction(async (db) => {
    const p = await lockPost(id, user, db);
    if (p.type !== "diary" && !hasPermission(user, "write_posts")) throw new HttpError(403, "You do not have permission to create blog drafts.");
    await checkPostDestination(user, p.type, "private", p.collection_id, true, db);
    const slug = await uniqueSlug(`${p.slug}-copy`, db);
    const row = await one<{ id: number }>(
      `INSERT INTO posts (slug, title, excerpt, body_md, cover_url, cover_alt, cover_caption, type, lang, visibility, collection_id, creator_email)
       SELECT $2, title || ' (copy)', excerpt, body_md, cover_url, cover_alt, cover_caption, type, lang, 'private', collection_id, $3
       FROM posts WHERE id = $1 RETURNING id`,
      [id, slug, user.email],
      db,
    );
    await query(`INSERT INTO post_tags (post_id, tag_id) SELECT $2, tag_id FROM post_tags WHERE post_id = $1`, [id, row!.id], db);
    return { data: { id: row!.id, slug }, tags: [] };
  });
}

export async function deletePost(id: number, user: AdminUser): Promise<Result> {
  return transaction(async (db) => {
    const post = await lockPost(id, user, db);
    await query("DELETE FROM posts WHERE id = $1", [id], db);
    return { data: null, tags: postTags(post.slug) };
  });
}

// ================================================================ collections

function collectionInput(input: Input, partial: boolean) {
  const out: Record<string, unknown> = {};
  const has = (k: string) => !partial || input[k] !== undefined;
  if (has("name")) out.name = str(input.name, "Name", { max: 100, required: true });
  if (has("slug")) out.slug = input.slug ? slugField(input.slug) : slugify(String(out.name ?? ""));
  if (has("description")) out.description = str(input.description, "Description", { max: 500 });
  if (input.icon !== undefined) out.icon = oneOf(input.icon, COLLECTION_ICONS, "Icon");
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
  // A trigger makes the posts of a private collection private. Privacy can change which posts are public, so refresh everything post-related
  return { data: null, tags: [TAGS.collections, TAGS.posts] };
}

export async function reorderCollections(input: unknown): Promise<Result> {
  if (!Array.isArray(input)) throw badRequest("Provide an array of collection IDs.");
  const ids = input.map((id) => int(id, "Collection ID", { min: 1, max: 2147483647 }));
  const unique = new Set(ids);
  if (unique.size !== ids.length) throw badRequest("Each collection can appear only once.");
  return transaction(async (db) => {
    const current = await query<{ id: number }>("SELECT id FROM collections ORDER BY id FOR UPDATE", [], db);
    if (current.length !== ids.length || current.some(({ id }) => !unique.has(id))) {
      throw conflict("The collection list changed. Refresh and try again.");
    }
    await query(
      `UPDATE collections c SET position = ordered.position
       FROM unnest($1::integer[]) WITH ORDINALITY AS ordered(id, position)
       WHERE c.id = ordered.id AND c.position <> ordered.position`,
      [ids],
      db,
    );
    return { data: null, tags: [TAGS.collections, TAGS.posts] };
  });
}

export async function deleteCollection(id: number): Promise<Result> {
  return transaction(async (db) => {
    const collection = await one<{ visibility: string; titles_public: boolean }>(
      "SELECT visibility, titles_public FROM collections WHERE id = $1 FOR UPDATE",
      [id],
      db,
    );
    if (!collection) throw notFound("Collection");
    await query(
      `UPDATE posts
       SET collection_id = NULL,
           visibility = CASE WHEN $2 THEN 'private' ELSE visibility END,
           meta_public = meta_public OR ($3 AND type = 'diary'),
           updated_at = now()
       WHERE collection_id = $1`,
      [id, collection.visibility === "private", collection.titles_public],
      db,
    );
    await query("DELETE FROM collections WHERE id = $1", [id], db);
    return { data: null, tags: [TAGS.collections, TAGS.posts] };
  });
}

// ================================================================ post types

const typeName = (input: Input) => {
  const name = str(input.name, "Type", { max: 40, required: true }).replace(/\s+/g, " ");
  if (name.toLowerCase() === "diary") throw badRequest("Diary is built in.");
  return name;
};

/** Unique-name errors in words that fit the form. */
const typeError = (e: unknown): never => {
  if ((e as { code?: string })?.code === "23505") throw conflict("That type already exists.");
  throw e;
};

export async function createType(input: Input): Promise<Result<{ id: number; name: string }>> {
  const name = typeName(input);
  const row = await one<{ id: number }>("INSERT INTO post_types (name) VALUES ($1) RETURNING id", [name]).catch(typeError);
  return { data: { id: row!.id, name }, tags: [] };
}

async function changeType(id: number, name: string | null): Promise<Result> {
  return transaction(async (db) => {
    const old = await one<{ name: string }>("SELECT name FROM post_types WHERE id = $1 FOR UPDATE", [id], db);
    if (!old) throw notFound("Type");
    if (name === null) await query("DELETE FROM post_types WHERE id = $1", [id], db);
    else await query("UPDATE post_types SET name = $2 WHERE id = $1", [id, name], db);
    await query("UPDATE posts SET type = $2 WHERE type = $1", [old.name, name ?? ""], db);
    return { data: null, tags: [TAGS.posts] };
  });
}

export const renameType = async (id: number, input: Input) => changeType(id, typeName(input)).catch(typeError);
/** Its posts stay, without a type. */
export const deleteType = (id: number) => changeType(id, null);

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

export async function setCommentStatus(id: number, status: unknown, allContent: boolean): Promise<Result> {
  const s: CommentStatus = oneOf(status, COMMENT_STATUSES, "Status");
  const row = await one(`UPDATE comments SET status = $2 WHERE id = $1 AND ${commentPostWhere("comments.post_id", 3)} RETURNING id`, [id, s, allContent]);
  if (!row) throw notFound("Comment");
  return { data: null, tags: await commentTags(id) };
}

/** Replies as the author; the reply is approved straight away. */
export async function replyToComment(id: number, input: Input, allContent: boolean): Promise<Result<{ id: number }>> {
  const body = str(input.body, "Reply", { max: 3000, required: true });
  const { profile } = await getSettings();
  const row = await one<{ id: number }>(
    `INSERT INTO comments (post_id, parent_id, author_name, is_author, body, status)
     SELECT post_id, id, $2, true, $3, 'approved' FROM comments
     WHERE id = $1 AND ${commentPostWhere("comments.post_id", 4)} RETURNING id`,
    [id, profile.author || "Author", body, allContent],
  );
  if (!row) throw notFound("Comment");
  // replying to a pending comment approves it too
  await query(`UPDATE comments SET status = 'approved' WHERE id = $1 AND status = 'pending' AND ${commentPostWhere("comments.post_id", 2)}`, [id, allContent]);
  return { data: { id: row.id }, tags: await commentTags(id) };
}

export async function deleteComment(id: number, allContent: boolean): Promise<Result> {
  const tags = await commentTags(id);
  const row = await one(`DELETE FROM comments WHERE id = $1 AND ${commentPostWhere("comments.post_id", 2)} RETURNING id`, [id, allContent]);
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

function profileLinks(profile: Input): ProfileLink[] {
  if (profile.links === undefined) return legacyProfileLinks(profile.github);
  if (!Array.isArray(profile.links) || profile.links.length > 15) throw badRequest("Use up to 15 profile links.");
  const seen = new Set<string>();
  return profile.links.map((value) => {
    const link = object(value);
    const service = oneOf(link.service, [...PROFILE_LINK_SERVICES.map(({ id }) => id), "custom"] as const, "Link service");
    const href = str(link.url, "Profile link", { max: 500 });
    const visible = bool(link.visible, "Show link");
    if (href && !isProfileLinkUrl(href, service)) throw badRequest("Profile links must use a valid HTTPS address.");
    if (service === "custom") return { service, url: href, visible, label: str(link.label, "Link label", { max: 60, required: !!href }) };
    if (seen.has(service)) throw badRequest("Each profile link service can be added only once.");
    seen.add(service);
    return { service, url: href, visible };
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
    // Optional: a Settings page opened before these existed does not send them.
    lineSpacing: oneOf(v.lineSpacing ?? "normal", SPACINGS, "Line spacing"),
    paragraphSpacing: oneOf(v.paragraphSpacing ?? "normal", SPACINGS, "Paragraph spacing"),
    featuredCollection: str(v.featuredCollection, "Featured collection", { max: 100 }),
  }),
  home: (v) => ({
    headline: str(v.headline, "Homepage headline", { max: 200 }),
    intro: str(v.intro, "Homepage introduction", { max: 500 }),
    showHeadline: bool(v.showHeadline, "Show headline"),
    showIntro: bool(v.showIntro, "Show introduction"),
    showLatestPost: bool(v.showLatestPost, "Show latest post link"),
    showCv: bool(v.showCv, "Show CV link"),
    showTerminal: bool(v.showTerminal, "Show terminal"),
  }),
  profile: (v) => ({
    author: str(v.author, "Display name", { max: 80, required: true }),
    fullName: str(v.fullName, "Full name", { max: 120 }),
    handle: str(v.handle, "Handle", { max: 80 }),
    email: email(v.email),
    links: profileLinks(v),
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

/** Saves any of the settings groups sent. */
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
