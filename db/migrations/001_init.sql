-- 001_init: tables for the blog.
-- Applied by `npm run db:migrate`. Never edit a migration that already ran on a
-- server; add 002_….sql instead.

-- Collections form a tree (Diary › 2026 › November).
CREATE TABLE collections (
  id            serial PRIMARY KEY,
  slug          text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name          text NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
  description   text NOT NULL DEFAULT '',
  icon          text NOT NULL DEFAULT 'folder' CHECK (icon IN ('code', 'graph', 'music', 'book', 'folder')),
  parent_id     integer REFERENCES collections(id) ON DELETE RESTRICT,
  visibility    text NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'private')),
  -- private collection whose post titles and dates are still listed publicly (the diary)
  titles_public boolean NOT NULL DEFAULT false,
  position      integer NOT NULL DEFAULT 0,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CHECK (parent_id IS NULL OR parent_id <> id)
);

-- A post holds its working draft. Each publish copies the draft into post_revisions;
-- the public site reads the revision named by live_version.
CREATE TABLE posts (
  id            serial PRIMARY KEY,
  slug          text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title         text NOT NULL DEFAULT '',
  excerpt       text NOT NULL DEFAULT '',
  body_md       text NOT NULL DEFAULT '',
  cover_url     text,
  cover_alt     text NOT NULL DEFAULT '',
  cover_caption text NOT NULL DEFAULT '',
  type          text NOT NULL DEFAULT 'article'
                CHECK (type IN ('article', 'tutorial', 'essay', 'note', 'diary')),
  lang          text NOT NULL DEFAULT 'vi' CHECK (lang IN ('vi', 'en')),
  status        text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  visibility    text NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'unlisted', 'private')),
  -- private posts: still show title + date in public lists
  meta_public   boolean NOT NULL DEFAULT false,
  collection_id integer REFERENCES collections(id) ON DELETE SET NULL,
  live_version  integer,
  published_at  timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX posts_public_idx ON posts (status, visibility, published_at DESC);
CREATE INDEX posts_collection_idx ON posts (collection_id);

CREATE TABLE post_revisions (
  post_id       integer NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  version       integer NOT NULL,
  title         text NOT NULL,
  excerpt       text NOT NULL,
  body_md       text NOT NULL,
  cover_url     text,
  cover_alt     text NOT NULL DEFAULT '',
  cover_caption text NOT NULL DEFAULT '',
  published_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, version)
);

CREATE TABLE tags (
  id   serial PRIMARY KEY,
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);

CREATE TABLE post_tags (
  post_id integer NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  tag_id  integer NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (post_id, tag_id)
);
CREATE INDEX post_tags_tag_idx ON post_tags (tag_id);

CREATE TABLE comments (
  id          serial PRIMARY KEY,
  post_id     integer NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  parent_id   integer REFERENCES comments(id) ON DELETE CASCADE,
  author_name text,                 -- NULL = anonymous
  is_author   boolean NOT NULL DEFAULT false,
  body        text NOT NULL CHECK (length(body) BETWEEN 1 AND 3000),
  status      text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'hidden', 'spam')),
  visitor_id  text NOT NULL DEFAULT '',
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX comments_post_idx ON comments (post_id, status, created_at);
CREATE INDEX comments_status_idx ON comments (status, created_at DESC);

CREATE TABLE likes (
  post_id    integer NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  visitor_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, visitor_id)
);

-- Site-wide settings, one JSON value per key (site, currently, comments, profile).
CREATE TABLE settings (
  key        text PRIMARY KEY,
  value      jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Effective privacy of each collection: private if it or any parent is private.
CREATE VIEW collection_access AS
WITH RECURSIVE tree AS (
  SELECT id, visibility = 'private' AS private, titles_public FROM collections WHERE parent_id IS NULL
  UNION ALL
  SELECT c.id, tree.private OR c.visibility = 'private', c.titles_public
  FROM collections c JOIN tree ON c.parent_id = tree.id
)
SELECT id, private, titles_public FROM tree;

-- Published posts with the content of their live revision. The public site reads
-- only this view.
--   listed:   shown in lists and search (public, not inside a private collection)
--   readable: page can be opened by URL (public or unlisted, not in a private collection)
CREATE VIEW live_posts AS
SELECT p.id, p.slug, r.title, r.excerpt, r.body_md, r.cover_url, r.cover_alt, r.cover_caption,
       p.type, p.lang, p.visibility, p.meta_public, p.collection_id, p.published_at,
       (p.visibility = 'public' AND NOT coalesce(ca.private, false)) AS listed,
       (p.visibility IN ('public', 'unlisted') AND NOT coalesce(ca.private, false)) AS readable
FROM posts p
JOIN post_revisions r ON r.post_id = p.id AND r.version = p.live_version
LEFT JOIN collection_access ca ON ca.id = p.collection_id
WHERE p.status = 'published';

-- Admin sessions. `id` is the SHA-256 of the cookie token, never the token itself.
CREATE TABLE sessions (
  id         text PRIMARY KEY,
  email      text NOT NULL,
  name       text NOT NULL DEFAULT '',
  picture    text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_expires_idx ON sessions (expires_at);
