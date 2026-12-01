-- Testers are known by the email Cloudflare Access verified. A person's first visit adds a row with a random id;
-- staff can tie an email to an existing id (such as t1) so the earlier thread stays with that person.
-- Emails live only here and in the Access policy, never in the repository.
CREATE TABLE testers (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  lang TEXT NOT NULL DEFAULT 'en',
  created_at INTEGER NOT NULL,
  last_seen INTEGER
);
