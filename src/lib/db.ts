import Database from "better-sqlite3";
import path from "path";

export interface Video {
  id: string;
  title: string | null;
  description: string | null;
  filename: string;
  mime_type: string;
  size: number;
  duration: number | null;
  has_thumbnail: number;
  view_count: number;
  created_at: string;
  updated_at: string;
}

export interface Reaction {
  id: number;
  video_id: string;
  emoji: string;
  timestamp: number | null;
  created_at: string;
}

export interface Comment {
  id: number;
  video_id: string;
  author: string;
  body: string;
  timestamp: number | null;
  created_at: string;
}

const DB_PATH = path.join(process.cwd(), "golge.db");

let db: Database.Database | null = null;

function getDb(): Database.Database {
  if (db) return db;

  db = new Database(DB_PATH);
  db.pragma("journal_mode = WAL");

  db.exec(`
    CREATE TABLE IF NOT EXISTS videos (
      id TEXT PRIMARY KEY,
      title TEXT,
      filename TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size INTEGER NOT NULL,
      duration REAL,
      has_thumbnail INTEGER DEFAULT 0,
      view_count INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    )
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS reactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      video_id TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
      emoji TEXT NOT NULL,
      timestamp REAL,
      created_at TEXT DEFAULT (datetime('now'))
    )
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      video_id TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
      author TEXT NOT NULL DEFAULT 'Anonymous',
      body TEXT NOT NULL,
      timestamp REAL,
      created_at TEXT DEFAULT (datetime('now'))
    )
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS stars (
      video_id TEXT PRIMARY KEY REFERENCES videos(id) ON DELETE CASCADE,
      created_at TEXT DEFAULT (datetime('now'))
    )
  `);

  // Migrations
  const cols = db.prepare("PRAGMA table_info(videos)").all() as { name: string }[];
  if (!cols.some((c) => c.name === "has_thumbnail")) {
    db.exec("ALTER TABLE videos ADD COLUMN has_thumbnail INTEGER DEFAULT 0");
  }
  if (!cols.some((c) => c.name === "view_count")) {
    db.exec("ALTER TABLE videos ADD COLUMN view_count INTEGER DEFAULT 0");
  }
  if (!cols.some((c) => c.name === "description")) {
    db.exec("ALTER TABLE videos ADD COLUMN description TEXT");
  }

  return db;
}

// --- Videos ---
export function createVideo(video: Omit<Video, "created_at" | "updated_at" | "has_thumbnail" | "view_count"> & { has_thumbnail?: number }): Video {
  const db = getDb();
  db.prepare(
    `INSERT INTO videos (id, title, description, filename, mime_type, size, duration, has_thumbnail)
     VALUES (@id, @title, @description, @filename, @mime_type, @size, @duration, @has_thumbnail)`
  ).run({ ...video, has_thumbnail: video.has_thumbnail ?? 0 });
  return getVideo(video.id)!;
}

export function getVideo(id: string): Video | undefined {
  const db = getDb();
  return db.prepare("SELECT * FROM videos WHERE id = ?").get(id) as Video | undefined;
}

export function listVideos(): Video[] {
  const db = getDb();
  return db.prepare("SELECT * FROM videos ORDER BY created_at DESC").all() as Video[];
}

export function deleteVideo(id: string): boolean {
  const db = getDb();
  db.prepare("DELETE FROM reactions WHERE video_id = ?").run(id);
  db.prepare("DELETE FROM comments WHERE video_id = ?").run(id);
  const result = db.prepare("DELETE FROM videos WHERE id = ?").run(id);
  return result.changes > 0;
}

export function updateVideo(id: string, updates: Partial<Pick<Video, "title" | "duration" | "description">>): Video | undefined {
  const db = getDb();
  const fields: string[] = [];
  const values: Record<string, unknown> = { id };

  if (updates.title !== undefined) {
    fields.push("title = @title");
    values.title = updates.title;
  }
  if (updates.duration !== undefined) {
    fields.push("duration = @duration");
    values.duration = updates.duration;
  }
  if (updates.description !== undefined) {
    fields.push("description = @description");
    values.description = updates.description;
  }

  if (fields.length === 0) return getVideo(id);

  fields.push("updated_at = datetime('now')");
  db.prepare(`UPDATE videos SET ${fields.join(", ")} WHERE id = @id`).run(values);
  return getVideo(id);
}

export function incrementViewCount(id: string): void {
  const db = getDb();
  db.prepare("UPDATE videos SET view_count = view_count + 1 WHERE id = ?").run(id);
}

// --- Reactions ---
export function addReaction(videoId: string, emoji: string, timestamp: number | null): Reaction {
  const db = getDb();
  const result = db.prepare(
    "INSERT INTO reactions (video_id, emoji, timestamp) VALUES (?, ?, ?)"
  ).run(videoId, emoji, timestamp);
  return db.prepare("SELECT * FROM reactions WHERE id = ?").get(result.lastInsertRowid) as Reaction;
}

export function getReactions(videoId: string): Reaction[] {
  const db = getDb();
  return db.prepare("SELECT * FROM reactions WHERE video_id = ? ORDER BY created_at DESC").all(videoId) as Reaction[];
}

export function getReactionCounts(videoId: string): Record<string, number> {
  const db = getDb();
  const rows = db.prepare(
    "SELECT emoji, COUNT(*) as count FROM reactions WHERE video_id = ? GROUP BY emoji"
  ).all(videoId) as { emoji: string; count: number }[];
  return Object.fromEntries(rows.map((r) => [r.emoji, r.count]));
}

// --- Comments ---
export function addComment(videoId: string, author: string, body: string, timestamp: number | null): Comment {
  const db = getDb();
  const result = db.prepare(
    "INSERT INTO comments (video_id, author, body, timestamp) VALUES (?, ?, ?, ?)"
  ).run(videoId, author, body, timestamp);
  return db.prepare("SELECT * FROM comments WHERE id = ?").get(result.lastInsertRowid) as Comment;
}

export function getComments(videoId: string): Comment[] {
  const db = getDb();
  return db.prepare("SELECT * FROM comments WHERE video_id = ? ORDER BY created_at ASC").all(videoId) as Comment[];
}

export function deleteComment(id: number): boolean {
  const db = getDb();
  return db.prepare("DELETE FROM comments WHERE id = ?").run(id).changes > 0;
}

// --- Stars ---
export function toggleStar(videoId: string): boolean {
  const db = getDb();
  const existing = db.prepare("SELECT 1 FROM stars WHERE video_id = ?").get(videoId);
  if (existing) {
    db.prepare("DELETE FROM stars WHERE video_id = ?").run(videoId);
    return false;
  }
  db.prepare("INSERT INTO stars (video_id) VALUES (?)").run(videoId);
  return true;
}

export function isStarred(videoId: string): boolean {
  const db = getDb();
  return !!db.prepare("SELECT 1 FROM stars WHERE video_id = ?").get(videoId);
}

export function getStarredVideoIds(): string[] {
  const db = getDb();
  return (db.prepare("SELECT video_id FROM stars ORDER BY created_at DESC").all() as { video_id: string }[])
    .map((r) => r.video_id);
}

export function listStarredVideos(): Video[] {
  const db = getDb();
  return db.prepare(
    `SELECT v.* FROM videos v INNER JOIN stars s ON v.id = s.video_id ORDER BY s.created_at DESC`
  ).all() as Video[];
}
