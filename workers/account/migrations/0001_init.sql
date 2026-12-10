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
-- account need it within five minutes.
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  confirmed_at INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX sessions_account ON sessions (account_id);
CREATE INDEX sessions_expiry ON sessions (expires_at);

-- One row per WebAuthn ceremony: single use, five minutes, bound to its kind (register, signin, passkey, confirm).
-- account_id is the account a register ceremony will create, or the signed-in account adding a passkey or confirming;
-- NULL for sign-in.
CREATE TABLE challenges (
  id TEXT PRIMARY KEY,
  challenge TEXT NOT NULL,
  kind TEXT NOT NULL,
  account_id TEXT,
  expires_at INTEGER NOT NULL,
  used INTEGER NOT NULL DEFAULT 0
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
