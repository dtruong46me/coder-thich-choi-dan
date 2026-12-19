CREATE TABLE team_members (
  email text PRIMARY KEY CHECK (email <> '' AND email = lower(btrim(email))),
  role text NOT NULL CHECK (role IN ('admin', 'editor', 'writer'))
);

INSERT INTO team_members (email, role)
SELECT email, 'admin'
FROM unnest(string_to_array(current_setting('ctcd.legacy_admin_emails', true), ',')) AS legacy(email)
WHERE email <> ''
ON CONFLICT (email) DO NOTHING;

ALTER TABLE posts ADD COLUMN creator_email text;
CREATE INDEX posts_creator_email_idx ON posts (creator_email) WHERE status = 'draft';
