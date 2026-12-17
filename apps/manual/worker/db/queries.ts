import type { ReferenceDocument, Article, ArticleLink, ArticleVideo, AdminArticle, AdminArticleRow, Section } from '@shared/types';
import type { ArticleInput, SectionInput, VideoInput } from '@shared/schemas';

/** Every SQL statement of the app lives here, so the route files stay free of SQL. */
export const queries = {
  async referenceDocuments(db: D1Database): Promise<ReferenceDocument[]> {
    const { results } = await db
      .prepare('SELECT id, slug, title, module, description, generated_url, client_url, sort_order FROM reference_documents ORDER BY sort_order, title')
      .all<ReferenceDocument>();
    return results;
  },

  async sectionsWithArticles(db: D1Database): Promise<Section[]> {
    const [secs, arts] = await Promise.all([
      db.prepare('SELECT id, slug, title, summary, sort_order FROM sections ORDER BY sort_order, title').all<Omit<Section, 'articles'>>(),
      db.prepare("SELECT id, section_id, slug, code, title, summary FROM articles WHERE status='published' ORDER BY sort_order, title").all<ArticleLink>(),
    ]);
    return secs.results.map((s) => ({ ...s, articles: arts.results.filter((a) => a.section_id === s.id) }));
  },

  async publishedArticle(db: D1Database, slug: string): Promise<Article | null> {
    const row = await db
      .prepare(
        `SELECT a.id, a.slug, a.code, a.title, a.summary, a.body, a.updated_at, s.slug AS section_slug, s.title AS section_title
         FROM articles a JOIN sections s ON s.id = a.section_id WHERE a.slug = ? AND a.status = 'published'`,
      )
      .bind(slug)
      .first<Omit<Article, 'videos'> & { id: number }>();
    if (!row) return null;
    const { id, ...rest } = row;
    return { ...rest, videos: await queries.videos(db, id) };
  },

  async videos(db: D1Database, articleId: number): Promise<ArticleVideo[]> {
    const { results } = await db
      .prepare('SELECT id, title, description, url, sort_order FROM article_videos WHERE article_id = ? ORDER BY sort_order, id')
      .bind(articleId)
      .all<ArticleVideo>();
    return results;
  },

  insertVideo: async (db: D1Database, v: VideoInput): Promise<number> =>
    (await db.prepare('INSERT INTO article_videos (article_id, title, description, url, sort_order) VALUES (?,?,?,?,?)').bind(v.article_id, v.title, v.description, v.url, v.sort_order).run()).meta.last_row_id,

  deleteVideo: (db: D1Database, id: number) => db.prepare('DELETE FROM article_videos WHERE id = ?').bind(id).run(),

  async search(db: D1Database, term: string): Promise<ArticleLink[]> {
    const like = `%${term.replace(/[\\%_]/g, '\\$&')}%`;
    const { results } = await db
      .prepare(
        `SELECT id, section_id, slug, code, title, summary FROM articles
         WHERE status='published' AND (title LIKE ? ESCAPE '\\' OR code LIKE ? ESCAPE '\\' OR summary LIKE ? ESCAPE '\\' OR body LIKE ? ESCAPE '\\')
         ORDER BY (title LIKE ? ESCAPE '\\') DESC, title LIMIT 30`,
      )
      .bind(like, like, like, like, like)
      .all<ArticleLink>();
    return results;
  },

  async adminArticles(db: D1Database): Promise<AdminArticleRow[]> {
    const { results } = await db
      .prepare('SELECT id, section_id, slug, code, title, status, sort_order, updated_at FROM articles ORDER BY section_id, sort_order, title')
      .all<AdminArticleRow>();
    return results;
  },

  async adminArticle(db: D1Database, id: number): Promise<AdminArticle | null> {
    const row = await db.prepare('SELECT * FROM articles WHERE id = ?').bind(id).first<Omit<AdminArticle, 'videos'>>();
    return row ? { ...row, videos: await queries.videos(db, id) } : null;
  },

  async insertArticle(db: D1Database, a: ArticleInput): Promise<number> {
    const r = await db
      .prepare('INSERT INTO articles (section_id, slug, code, title, summary, body, status, sort_order) VALUES (?,?,?,?,?,?,?,?)')
      .bind(a.section_id, a.slug, a.code, a.title, a.summary, a.body, a.status, a.sort_order)
      .run();
    return r.meta.last_row_id;
  },

  async updateArticle(db: D1Database, id: number, a: ArticleInput): Promise<boolean> {
    const r = await db
      .prepare("UPDATE articles SET section_id=?, slug=?, code=?, title=?, summary=?, body=?, status=?, sort_order=?, updated_at=datetime('now') WHERE id=?")
      .bind(a.section_id, a.slug, a.code, a.title, a.summary, a.body, a.status, a.sort_order, id)
      .run();
    return r.meta.changes > 0;
  },

  deleteArticle: (db: D1Database, id: number) => db.prepare('DELETE FROM articles WHERE id = ?').bind(id).run(),

  async insertSection(db: D1Database, s: SectionInput): Promise<number> {
    const r = await db.prepare('INSERT INTO sections (slug, title, summary, sort_order) VALUES (?,?,?,?)').bind(s.slug, s.title, s.summary, s.sort_order).run();
    return r.meta.last_row_id;
  },

  async updateSection(db: D1Database, id: number, s: SectionInput): Promise<boolean> {
    const r = await db.prepare('UPDATE sections SET slug=?, title=?, summary=?, sort_order=? WHERE id=?').bind(s.slug, s.title, s.summary, s.sort_order, id).run();
    return r.meta.changes > 0;
  },

  deleteSection: (db: D1Database, id: number) => db.prepare('DELETE FROM sections WHERE id = ?').bind(id).run(),
};
