import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

export type GroupRow = {
  id: string;
  title: string;
  cover_media_id: string | null;
  sort_order: number;
  created_at: string;
};

export type MediaRow = {
  id: string;
  group_id: string;
  kind: "photo" | "video";
  object_key: string;
  filename: string;
  mime: string;
  size: number;
  width: number | null;
  height: number | null;
  duration: number | null;
  sort_order: number;
  created_at: string;
};

const DB_PATH = process.env.DATABASE_PATH
  ? path.resolve(process.env.DATABASE_PATH)
  : path.join(process.cwd(), "data", "app.db");

let _db: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (_db) return _db;
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec(`
    CREATE TABLE IF NOT EXISTS groups (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL DEFAULT '',
      cover_media_id TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS media (
      id TEXT PRIMARY KEY,
      group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
      kind TEXT NOT NULL CHECK(kind IN ('photo','video')),
      object_key TEXT NOT NULL,
      filename TEXT NOT NULL,
      mime TEXT NOT NULL DEFAULT '',
      size INTEGER NOT NULL DEFAULT 0,
      width INTEGER,
      height INTEGER,
      duration REAL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_media_group ON media(group_id, sort_order);
    CREATE INDEX IF NOT EXISTS idx_groups_sort ON groups(sort_order);
  `);
  _db = db;
  return db;
}

export function uid(): string {
  return crypto.randomUUID();
}

export function listGroups(): GroupRow[] {
  return getDb()
    .prepare("SELECT * FROM groups ORDER BY sort_order ASC, created_at ASC")
    .all() as unknown as GroupRow[];
}

export function getGroup(id: string): GroupRow | undefined {
  return getDb().prepare("SELECT * FROM groups WHERE id = ?").get(id) as unknown as GroupRow | undefined;
}

export function createGroup(title: string): GroupRow {
  const db = getDb();
  const id = uid();
  const max = db.prepare("SELECT COALESCE(MAX(sort_order), -1) as m FROM groups").get() as unknown as { m: number };
  db.prepare("INSERT INTO groups (id, title, sort_order) VALUES (?, ?, ?)").run(id, title, Number(max.m) + 1);
  return getGroup(id)!;
}

export function updateGroup(id: string, fields: { title?: string; cover_media_id?: string | null; sort_order?: number }) {
  const current = getGroup(id);
  if (!current) return undefined;
  const next = {
    title: fields.title ?? current.title,
    cover_media_id: fields.cover_media_id === undefined ? current.cover_media_id : fields.cover_media_id,
    sort_order: fields.sort_order ?? current.sort_order,
  };
  getDb().prepare("UPDATE groups SET title=?, cover_media_id=?, sort_order=? WHERE id=?").run(
    next.title,
    next.cover_media_id,
    next.sort_order,
    id,
  );
  return getGroup(id);
}

export function deleteGroup(id: string) {
  getDb().prepare("DELETE FROM groups WHERE id = ?").run(id);
}

export function listMediaByGroup(groupId: string): MediaRow[] {
  return getDb()
    .prepare("SELECT * FROM media WHERE group_id = ? ORDER BY sort_order ASC, created_at ASC")
    .all(groupId) as unknown as MediaRow[];
}

export function listAllMedia(): MediaRow[] {
  return getDb()
    .prepare("SELECT * FROM media ORDER BY group_id ASC, sort_order ASC, created_at ASC")
    .all() as unknown as MediaRow[];
}

export function getMedia(id: string): MediaRow | undefined {
  return getDb().prepare("SELECT * FROM media WHERE id = ?").get(id) as unknown as MediaRow | undefined;
}

export function createMedia(row: Omit<MediaRow, "id" | "created_at" | "sort_order"> & { sort_order?: number }): MediaRow {
  const db = getDb();
  const id = uid();
  const max = db
    .prepare("SELECT COALESCE(MAX(sort_order), -1) as m FROM media WHERE group_id = ?")
    .get(row.group_id) as unknown as { m: number };
  const sort = row.sort_order ?? (Number(max.m) + 1);
  db.prepare(
    `INSERT INTO media (id, group_id, kind, object_key, filename, mime, size, width, height, duration, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    row.group_id,
    row.kind,
    row.object_key,
    row.filename,
    row.mime,
    row.size,
    row.width ?? null,
    row.height ?? null,
    row.duration ?? null,
    sort,
  );
  return getMedia(id)!;
}

export function updateMedia(id: string, fields: Partial<Pick<MediaRow, "group_id" | "sort_order" | "width" | "height" | "duration" | "filename">>) {
  const current = getMedia(id);
  if (!current) return undefined;
  const next = { ...current, ...fields };
  getDb().prepare(
    "UPDATE media SET group_id=?, sort_order=?, width=?, height=?, duration=?, filename=? WHERE id=?",
  ).run(next.group_id, next.sort_order, next.width ?? null, next.height ?? null, next.duration ?? null, next.filename, id);
  return getMedia(id);
}

export function deleteMedia(id: string) {
  getDb().prepare("DELETE FROM media WHERE id = ?").run(id);
}

export function reorderGroups(orderedIds: string[]) {
  const db = getDb();
  const stmt = db.prepare("UPDATE groups SET sort_order = ? WHERE id = ?");
  db.exec("BEGIN");
  try {
    orderedIds.forEach((id, i) => stmt.run(i, id));
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

export function reorderMedia(groupId: string, orderedIds: string[]) {
  const db = getDb();
  const stmt = db.prepare("UPDATE media SET sort_order = ?, group_id = ? WHERE id = ?");
  db.exec("BEGIN");
  try {
    orderedIds.forEach((id, i) => stmt.run(i, groupId, id));
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

export function getGroupMediaCounts(): Record<string, number> {
  const rows = getDb()
    .prepare("SELECT group_id, COUNT(*) as c FROM media GROUP BY group_id")
    .all() as unknown as { group_id: string; c: number }[];
  const out: Record<string, number> = {};
  for (const r of rows) out[r.group_id] = Number(r.c);
  return out;
}
