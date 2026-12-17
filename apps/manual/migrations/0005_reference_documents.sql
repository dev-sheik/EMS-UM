-- Documents tab: each printout EMS makes, shown beside the client's original. Rows are filled by `npm run documents:sync`.
CREATE TABLE reference_documents (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  slug          TEXT NOT NULL UNIQUE,
  title         TEXT NOT NULL,
  module        TEXT NOT NULL DEFAULT '',
  description   TEXT NOT NULL DEFAULT '',
  generated_url TEXT,
  client_url    TEXT,
  sort_order    INTEGER NOT NULL DEFAULT 0,
  updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
