-- Post types become a list the admin can edit. posts.type holds the type's name,
-- '' for none, or the built-in 'diary' (which has its own page and permissions).
CREATE TABLE post_types (
  id    serial PRIMARY KEY,
  name  text NOT NULL CHECK (name <> '' AND lower(name) <> 'diary')
);
CREATE UNIQUE INDEX post_types_name ON post_types (lower(name));
INSERT INTO post_types (name) VALUES ('Technical article'), ('Tutorial'), ('Personal essay'), ('Note');

ALTER TABLE posts DROP CONSTRAINT posts_type_check;
ALTER TABLE posts ALTER COLUMN type SET DEFAULT '';
UPDATE posts SET type = CASE type
  WHEN 'article' THEN 'Technical article' WHEN 'tutorial' THEN 'Tutorial'
  WHEN 'essay' THEN 'Personal essay' WHEN 'note' THEN 'Note' ELSE type END
WHERE type <> 'diary';
