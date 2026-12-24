-- One-time codes for signing in by email. Rows are kept for a day to limit how many are sent.
CREATE TABLE login_codes (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email        text NOT NULL,
  browser_hash text NOT NULL, -- SHA-256 of the cookie in the browser that asked
  code_hash    text NOT NULL, -- HMAC of the code, keyed with that cookie, which is not stored
  attempts     smallint NOT NULL DEFAULT 0,
  created_at   timestamptz NOT NULL DEFAULT now(),
  expires_at   timestamptz NOT NULL,
  used_at      timestamptz
);
CREATE INDEX login_codes_email_idx ON login_codes (email, created_at DESC);
