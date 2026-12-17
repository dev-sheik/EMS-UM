-- Walk-through videos shown on an article. url is a path under /videos/ (a file served with the app) or any https link.
CREATE TABLE article_videos (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  article_id  INTEGER NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  url         TEXT NOT NULL,
  sort_order  INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX article_videos_article ON article_videos(article_id, sort_order);

INSERT INTO article_videos (article_id, title, description, url, sort_order) VALUES
 ((SELECT id FROM articles WHERE slug='programmes-branches'), 'How to add a batch, level, category and branch', 'Screen recording of the real EMS screen: New Batch, New level, + category and + branch.', '/videos/programmes-branches.webm', 0),
 ((SELECT id FROM articles WHERE slug='subjects'), 'How to add a subject', 'Screen recording: choose the academic year and branch, click New subject, fill the form and Save.', '/videos/subjects.webm', 0),
 ((SELECT id FROM articles WHERE slug='students'), 'How to add a student', 'Screen recording: choose the academic year and branch, click New student, fill the form and Save.', '/videos/students.webm', 0);
