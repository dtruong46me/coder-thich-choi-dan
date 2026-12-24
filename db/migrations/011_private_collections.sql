-- Every post in a private collection is private itself. Visitors could never read these
-- posts, but each one kept its own label, which said "Public" and came back into effect
-- as soon as the post left the collection.
CREATE FUNCTION keep_collection_posts_private() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM collections WHERE id = NEW.collection_id AND visibility = 'private') THEN
    NEW.visibility := 'private';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER posts_private_collection BEFORE INSERT OR UPDATE OF visibility, collection_id ON posts
  FOR EACH ROW EXECUTE FUNCTION keep_collection_posts_private();

CREATE FUNCTION make_collection_posts_private() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE posts SET visibility = 'private' WHERE collection_id = NEW.id AND visibility <> 'private';
  RETURN NULL;
END $$;
CREATE TRIGGER collections_made_private AFTER UPDATE OF visibility ON collections
  FOR EACH ROW WHEN (NEW.visibility = 'private') EXECUTE FUNCTION make_collection_posts_private();

UPDATE posts SET visibility = 'private'
WHERE visibility <> 'private' AND collection_id IN (SELECT id FROM collections WHERE visibility = 'private');
