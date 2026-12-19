CREATE TABLE team_owner (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  email text CHECK (email <> '' AND email = lower(btrim(email)))
);

INSERT INTO team_owner (email)
VALUES (NULLIF(current_setting('ctcd.bootstrap_owner_email', true), ''));
