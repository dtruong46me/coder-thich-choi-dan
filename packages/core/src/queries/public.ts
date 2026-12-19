// Read queries for the public site. They only touch the `live_posts` view (published
// content) plus approved comments and settings, so nothing private can leak.
import { one, query } from "../db";
import { postScope, postScopeWhere } from "../auth/posts";
import { legacyProfileLinks } from "../profile-links";
import { DEFAULT_HOME_SETTINGS, withHomeSettings } from "../home-settings";
import type {
  AdminUser,
  CommentSettings,
  CurrentlySettings,
  DiaryEntry,
  ProfileSettings,
  PublicCollection,
  PublicComment,
  PublicPost,
  PublicPostFull,
  Settings,
  SiteSettings,
} from "../types";

const POST_COLUMNS = `
  lp.id, lp.slug, lp.title, lp.excerpt, lp.type, lp.lang, lp.published_at,
  lp.cover_url, lp.cover_alt, lp.cover_caption,
  greatest(1, round(array_length(regexp_split_to_array(trim(lp.body_md), '\\s+'), 1) / 220.0))::int AS minutes,
  c.slug AS collection_slug, c.name AS collection_name,
  coalesce((SELECT array_agg(t.slug ORDER BY t.slug) FROM post_tags pt JOIN tags t ON t.id = pt.tag_id
            WHERE pt.post_id = lp.id), '{}') AS tags`;

type PostRow = {
  id: number;
  slug: string;
  title: string;
  excerpt: string;
  type: PublicPost["type"];
  lang: PublicPost["lang"];
  published_at: Date;
  cover_url: string | null;
  cover_alt: string;
  cover_caption: string;
  minutes: number;
  collection_slug: string | null;
  collection_name: string | null;
  tags: string[];
};

const toPost = (r: PostRow): PublicPost => ({
  id: r.id,
  slug: r.slug,
  title: r.title,
  excerpt: r.excerpt,
  type: r.type,
  lang: r.lang,
  publishedAt: r.published_at.toISOString(),
  minutes: r.minutes,
  tags: r.tags,
  collection: r.collection_slug ? { slug: r.collection_slug, name: r.collection_name! } : null,
  cover: r.cover_url ? { url: r.cover_url, alt: r.cover_alt, caption: r.cover_caption } : null,
});

/** Every listed post, newest first. Filtering happens in the page (the list is small). */
export async function listPosts(): Promise<PublicPost[]> {
  const rows = await query<PostRow>(
    `SELECT ${POST_COLUMNS}
     FROM live_posts lp LEFT JOIN collections c ON c.id = lp.collection_id
     WHERE lp.listed
     ORDER BY lp.published_at DESC`,
  );
  return rows.map(toPost);
}

/** A post that can be opened by URL (listed or unlisted). */
export async function getPost(slug: string): Promise<PublicPostFull | null> {
  const r = await one<PostRow & { body_md: string; likes: number }>(
    `SELECT ${POST_COLUMNS}, lp.body_md,
            (SELECT count(*) FROM likes l WHERE l.post_id = lp.id) AS likes
     FROM live_posts lp LEFT JOIN collections c ON c.id = lp.collection_id
     WHERE lp.slug = $1 AND lp.readable`,
    [slug],
  );
  return r ? { ...toPost(r), bodyMd: r.body_md, likes: r.likes } : null;
}

/** The working draft of any post, for the owner's preview. Call only for admins. */
export async function getPostPreview(slug: string, user: AdminUser): Promise<PublicPostFull | null> {
  const r = await one<PostRow & { body_md: string; status: string; visibility: string; draft: boolean }>(
    `SELECT p.id, p.slug, p.title, p.excerpt, p.type, p.lang, coalesce(p.published_at, p.updated_at) AS published_at,
            p.cover_url, p.cover_alt, p.cover_caption, p.body_md, p.status, p.visibility,
            greatest(1, round(array_length(regexp_split_to_array(trim(p.body_md), '\\s+'), 1) / 220.0))::int AS minutes,
            c.slug AS collection_slug, c.name AS collection_name,
            coalesce((SELECT array_agg(t.slug ORDER BY t.slug) FROM post_tags pt JOIN tags t ON t.id = pt.tag_id
                      WHERE pt.post_id = p.id), '{}') AS tags,
            NOT EXISTS (SELECT 1 FROM live_posts lp WHERE lp.id = p.id AND lp.readable
                        AND lp.title = p.title AND lp.body_md = p.body_md AND lp.excerpt = p.excerpt) AS draft
     FROM posts p LEFT JOIN collections c ON c.id = p.collection_id
     WHERE p.slug = $1 AND ${postScopeWhere(2)}`,
    [slug, ...postScope(user, "edit")],
  );
  if (!r) return null;
  return {
    ...toPost(r),
    bodyMd: r.body_md,
    likes: 0,
    preview: { status: r.status as never, visibility: r.visibility as never, draft: r.draft },
  };
}

/** Published content only, with the signed-in member's read scope. */
export async function getMemberPost(slug: string, user: AdminUser): Promise<PublicPostFull | null> {
  const row = await one<PostRow & { body_md: string }>(
    `SELECT ${POST_COLUMNS}, lp.body_md
     FROM live_posts lp JOIN posts p ON p.id = lp.id LEFT JOIN collections c ON c.id = lp.collection_id
     WHERE lp.slug = $1 AND ${postScopeWhere(2)}`,
    [slug, ...postScope(user, "read")],
  );
  return row ? { ...toPost(row), bodyMd: row.body_md, likes: 0 } : null;
}

/** Private, published blog posts for members explicitly granted access. Never cached publicly. */
export async function listPrivateBlogPosts(user: AdminUser): Promise<PublicPost[]> {
  const rows = await query<PostRow>(
    `SELECT ${POST_COLUMNS}
     FROM live_posts lp JOIN posts p ON p.id = lp.id LEFT JOIN collections c ON c.id = lp.collection_id
     WHERE lp.type <> 'diary' AND NOT lp.readable AND ${postScopeWhere(1)}
     ORDER BY lp.published_at DESC, lp.id DESC`,
    [...postScope(user, "read")],
  );
  return rows.map(toPost);
}

/** The next older listed post, for the link under an article. */
export async function getOlderPost(publishedAt: string): Promise<{ slug: string; title: string } | null> {
  return (
    (await one<{ slug: string; title: string }>(
      `SELECT slug, title FROM live_posts WHERE listed AND published_at < $1 ORDER BY published_at DESC LIMIT 1`,
      [publishedAt],
    )) ?? null
  );
}

/** Diary entries whose title and date are public. */
export async function listDiary(includePrivate = false): Promise<DiaryEntry[]> {
  const rows = await query<{ slug: string; title: string; published_at: Date; collection_slug: string | null; listed: boolean; locked: boolean }>(
    `SELECT lp.slug, lp.title, lp.published_at, (lp.listed OR $1::boolean) AS listed,
            NOT (lp.readable OR $1::boolean) AS locked,
            CASE WHEN c.visibility = 'public' OR c.titles_public THEN c.slug END AS collection_slug
     FROM live_posts lp LEFT JOIN collection_access ca ON ca.id = lp.collection_id
     LEFT JOIN collections c ON c.id = lp.collection_id
     WHERE lp.type = 'diary' AND ($1 OR lp.listed OR lp.meta_public OR coalesce(ca.titles_public, false))
     ORDER BY lp.published_at DESC, lp.id DESC`,
    [includePrivate],
  );
  return rows.map((r) => ({
    slug: r.slug,
    title: r.title,
    publishedAt: r.published_at.toISOString(),
    collectionSlug: r.collection_slug,
    listed: r.listed,
    locked: r.locked,
  }));
}

/** A locked post can show a sign-in screen only if its Diary title was made public. */
export async function getLockedDiaryEntry(slug: string) {
  const entry = await one<{ title: string; published_at: Date }>(
    `SELECT lp.title, lp.published_at
     FROM live_posts lp LEFT JOIN collection_access ca ON ca.id = lp.collection_id
     WHERE lp.slug = $1 AND lp.type = 'diary' AND NOT lp.readable
       AND (lp.meta_public OR coalesce(ca.titles_public, false))`,
    [slug],
  );
  return entry ? { title: entry.title, publishedAt: entry.published_at.toISOString() } : null;
}

/** Collections that may appear publicly, with their post counts. */
export async function listCollections(): Promise<PublicCollection[]> {
  const rows = await query<{
    slug: string;
    name: string;
    description: string;
    icon: PublicCollection["icon"];
    visibility: "public" | "private";
    titles_public: boolean;
    count: number;
    updated_at: Date;
  }>(
    `SELECT c.slug, c.name, c.description, c.icon, c.visibility, c.titles_public, c.updated_at,
            (SELECT count(*)::int FROM live_posts lp
             LEFT JOIN collection_access ca ON ca.id = lp.collection_id
             WHERE (lp.collection_id = c.id OR c.slug = 'diary')
               AND ((c.slug <> 'diary' AND lp.listed)
                 OR (lp.type = 'diary' AND (lp.listed OR lp.meta_public OR coalesce(ca.titles_public, false))))) AS count
     FROM collections c
     WHERE c.visibility = 'public' OR c.titles_public
     ORDER BY c.position, c.name, c.id`,
  );
  return rows.map((r) => ({
    slug: r.slug,
    name: r.name,
    description: r.description,
    icon: r.icon,
    visibility: r.visibility,
    titlesPublic: r.titles_public,
    count: r.count,
    updatedAt: r.updated_at.toISOString(),
  }));
}

export async function listTags(): Promise<{ tag: string; count: number }[]> {
  return query<{ tag: string; count: number }>(
    `SELECT t.slug AS tag, count(*) AS count
     FROM tags t JOIN post_tags pt ON pt.tag_id = t.id JOIN live_posts lp ON lp.id = pt.post_id AND lp.listed
     GROUP BY t.slug ORDER BY count DESC, t.slug`,
  );
}

export async function listApprovedComments(postId: number): Promise<PublicComment[]> {
  const rows = await query<{
    id: number;
    parent_id: number | null;
    author_name: string | null;
    is_author: boolean;
    body: string;
    created_at: Date;
  }>(
    `SELECT id, parent_id, author_name, is_author, body, created_at
     FROM comments WHERE post_id = $1 AND status = 'approved' ORDER BY created_at`,
    [postId],
  );
  return rows.map((r) => ({
    id: r.id,
    parentId: r.parent_id,
    authorName: r.author_name,
    isAuthor: r.is_author,
    body: r.body,
    createdAt: r.created_at.toISOString(),
  }));
}

// ---------------------------------------------------------------- settings

export const DEFAULT_SETTINGS: Settings = {
  site: {
    name: "Coder thích chơi đàn",
    tagline: "",
    description: "",
    domain: "",
    defaultLang: "en",
    defaultTheme: "dark",
    postsPerPage: 10,
    featuredCollection: "",
  } satisfies SiteSettings,
  home: DEFAULT_HOME_SETTINGS,
  profile: {
    author: "",
    fullName: "",
    handle: "",
    email: "",
    links: legacyProfileLinks(null),
    intro: "",
    bio: "",
    facts: [],
    topics: [],
  } satisfies ProfileSettings,
  currently: { show: false, items: [] } satisfies CurrentlySettings,
  comments: { allow: true, anonymous: true, review: true, likes: true } satisfies CommentSettings,
};

/** All settings, with defaults filled in for anything missing. */
export async function getSettings(): Promise<Settings> {
  const rows = await query<{ key: keyof Settings; value: object }>("SELECT key, value FROM settings");
  const out = structuredClone(DEFAULT_SETTINGS) as Record<keyof Settings, object>;
  for (const r of rows) {
    if (r.key === "profile") {
      const { github, links, ...profile } = r.value as Partial<ProfileSettings> & { github?: unknown };
      out.profile = { ...out.profile, ...profile, links: Array.isArray(links) ? links : legacyProfileLinks(github) };
    } else if (r.key in out) {
      out[r.key] = { ...out[r.key], ...r.value };
    }
  }
  const home = rows.find(({ key }) => key === "home")?.value;
  return withHomeSettings({ ...(out as Settings), home });
}
