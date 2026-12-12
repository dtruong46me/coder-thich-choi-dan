CREATE TABLE team_roles (
  id          text PRIMARY KEY CHECK (id <> 'owner'),
  name        text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 60 AND lower(btrim(name)) <> 'owner'),
  permissions text[] NOT NULL DEFAULT '{}',
  CHECK (permissions <@ ARRAY['write_posts', 'manage_posts', 'publish_posts', 'delete_posts',
    'private_posts', 'read_diary', 'manage_diary', 'manage_collections', 'moderate_comments', 'manage_settings']::text[])
);
CREATE UNIQUE INDEX team_roles_name_idx ON team_roles (lower(name));

INSERT INTO team_roles (id, name, permissions) VALUES
  ('admin', 'Admin', ARRAY['write_posts', 'manage_posts', 'publish_posts', 'delete_posts',
    'private_posts', 'read_diary', 'manage_diary', 'manage_collections', 'moderate_comments', 'manage_settings']),
  ('member', 'Member', '{}');

INSERT INTO team_roles (id, name, permissions)
SELECT roles.id, roles.name, roles.permissions
FROM (VALUES
  ('editor', 'Editor', ARRAY['write_posts', 'manage_posts', 'publish_posts', 'delete_posts', 'private_posts', 'read_diary', 'manage_diary']),
  ('writer', 'Writer', ARRAY['write_posts'])
) AS roles(id, name, permissions)
WHERE EXISTS (SELECT 1 FROM team_members WHERE role = roles.id);

ALTER TABLE team_members DROP CONSTRAINT team_members_role_check;
ALTER TABLE team_members ADD FOREIGN KEY (role) REFERENCES team_roles(id) ON DELETE RESTRICT;
