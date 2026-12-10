-- Optional passkey accounts (games bead lab-72tc). An account is an id and the passkeys that open it; no email, no
-- name, no password. Its saves are one row per game ("group"), each a compressed copy of that game's browser storage.
CREATE TABLE accounts (
  id TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL
);
-- The site-wide cap on new accounts per hour counts by created_at.
CREATE INDEX accounts_created ON accounts (created_at);

-- One row per passkey. public_key is the COSE public key, base64url; counter is the authenticator's signature counter
-- (many passkeys always send 0); transports is a JSON array or NULL.
CREATE TABLE credentials (
  credential_id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  public_key TEXT NOT NULL,
  counter INTEGER NOT NULL,
  transports TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX credentials_account ON credentials (account_id);

-- The cookie holds a random token; only its SHA-256 (hex) is stored. confirmed_at: when this session last used one of
-- the account's passkeys (sign-in, creation or a confirm ceremony); adding or removing a passkey and deleting the
-- account need it within five minutes. credential_id: the passkey that opened the session, so removing that passkey
-- ends the sessions it opened.
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  confirmed_at INTEGER NOT NULL DEFAULT 0,
  credential_id TEXT
);
CREATE INDEX sessions_account ON sessions (account_id);
CREATE INDEX sessions_credential ON sessions (credential_id);
CREATE INDEX sessions_expiry ON sessions (expires_at);

-- One row per WebAuthn ceremony: single use, five minutes, bound to its kind (register, signin, passkey, confirm).
-- account_id is the account a register ceremony will create, or the signed-in account adding a passkey or confirming;
-- NULL for sign-in. session_hash: for adding a passkey and confirming, the session that started the ceremony (only that
-- session can finish it).
CREATE TABLE challenges (
  id TEXT PRIMARY KEY,
  challenge TEXT NOT NULL,
  kind TEXT NOT NULL,
  account_id TEXT,
  expires_at INTEGER NOT NULL,
  used INTEGER NOT NULL DEFAULT 0,
  session_hash TEXT
);
CREATE INDEX challenges_expiry ON challenges (expires_at);

-- One game's (or the site's) saved storage. version goes up by one on every write; prev_body keeps the body it
-- replaced, so one bad overwrite can be undone by hand.
CREATE TABLE "groups" (
  account_id TEXT NOT NULL,
  slug TEXT NOT NULL,
  version INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  body TEXT NOT NULL,
  prev_body TEXT,
  PRIMARY KEY (account_id, slug)
);

-- New accounts per address and UTC day, as workers/lab-ai counts clubs (core.mjs addressTag and keyedTag): who is an
-- HMAC-SHA-256 of SHA-256(scope, day, address) under a random key made on the day's first use and kept in day_keys.
-- The ceremonies' tidy step deletes a past day's keys and counts, so a stored value cannot be turned back into an
-- address by trying addresses once its day is over.
CREATE TABLE day_keys (
  day TEXT PRIMARY KEY,
  k TEXT NOT NULL
);
CREATE TABLE made_by (
  day TEXT NOT NULL,
  who TEXT NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (day, who)
);

-- Every body and previous body on the site, in one row, kept by the triggers below in the same transaction as the
-- change, so the site-wide ceiling (core.mjs SITE_MAX) is checked without summing every row.
CREATE TABLE stored (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  bytes INTEGER NOT NULL
);
INSERT INTO stored (id, bytes) VALUES (1, 0);
CREATE TRIGGER groups_added AFTER INSERT ON "groups" BEGIN
  UPDATE stored SET bytes = bytes + length(NEW.body) + COALESCE(length(NEW.prev_body), 0) WHERE id = 1;
END;
CREATE TRIGGER groups_changed AFTER UPDATE ON "groups" BEGIN
  UPDATE stored SET bytes = bytes + length(NEW.body) + COALESCE(length(NEW.prev_body), 0) - length(OLD.body) - COALESCE(length(OLD.prev_body), 0) WHERE id = 1;
END;
CREATE TRIGGER groups_removed AFTER DELETE ON "groups" BEGIN
  UPDATE stored SET bytes = bytes - length(OLD.body) - COALESCE(length(OLD.prev_body), 0) WHERE id = 1;
END;
