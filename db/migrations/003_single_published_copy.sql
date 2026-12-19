CREATE TABLE published_posts (
  post_id       integer PRIMARY KEY REFERENCES posts(id) ON DELETE CASCADE,
  title         text NOT NULL,
  excerpt       text NOT NULL,
  body_md       text NOT NULL,
  cover_url     text,
  cover_alt     text NOT NULL DEFAULT '',
  cover_caption text NOT NULL DEFAULT ''
);

INSERT INTO published_posts (post_id, title, excerpt, body_md, cover_url, cover_alt, cover_caption)
SELECT r.post_id, r.title, r.excerpt, r.body_md, r.cover_url, r.cover_alt, r.cover_caption
FROM posts p JOIN post_revisions r ON r.post_id = p.id AND r.version = p.live_version;

CREATE OR REPLACE VIEW live_posts AS
SELECT p.id, p.slug, r.title, r.excerpt, r.body_md, r.cover_url, r.cover_alt, r.cover_caption,
       p.type, p.lang, p.visibility, p.meta_public, p.collection_id, p.published_at,
       (p.visibility = 'public' AND NOT coalesce(ca.private, false)) AS listed,
       (p.visibility IN ('public', 'unlisted') AND NOT coalesce(ca.private, false)) AS readable
FROM posts p
JOIN published_posts r ON r.post_id = p.id
LEFT JOIN collection_access ca ON ca.id = p.collection_id
WHERE p.status = 'published';

ALTER TABLE posts DROP COLUMN live_version;
DROP TABLE post_revisions;
