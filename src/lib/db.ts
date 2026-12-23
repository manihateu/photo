import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { INBOX_GROUP_ID } from "./constants";

export type GroupRow = {
  id: string;
  title: string;
  cover_media_id: string | null;
  sort_order: number;
  gallery_order: number;
  created_at: string;
};

export type MediaRow = {
  id: string;
  group_id: string;
  kind: "photo" | "video";
  object_key: string;
  thumb_key: string | null;
  filename: string;
  mime: string;
  size: number;
  width: number | null;
  height: number | null;
  duration: number | null;
  sort_order: number;
  gallery_order: number;
  created_at: string;
};

declare global {
  // eslint-disable-next-line no-var
  var __weddingDb: Database.Database | undefined;
}

function getDb(): Database.Database {
  if (!globalThis.__weddingDb) {
    const dbPath = process.env.DATABASE_PATH || path.join(process.cwd(), "data", "app.db");
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    const db = new Database(dbPath);
    db.pragma("journal_mode = MEMORY");
    db.pragma("synchronous = OFF");
    db.pragma("foreign_keys = ON");
    db.pragma("busy_timeout = 5000");
    db.exec(`
      CREATE TABLE IF NOT EXISTS groups (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        cover_media_id TEXT,
        sort_order INTEGER NOT NULL DEFAULT 0,
        gallery_order INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
      );
    `);
    db.exec(`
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
        gallery_order INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
      );
    `);
    const groupColumns = db.prepare("PRAGMA table_info(groups)").all() as { name: string }[];
    if (!groupColumns.some((c) => c.name === "gallery_order")) {
      db.exec("ALTER TABLE groups ADD COLUMN gallery_order INTEGER NOT NULL DEFAULT 0");
      db.exec("UPDATE groups SET gallery_order = sort_order");
    }
    const mediaColumns = db.prepare("PRAGMA table_info(media)").all() as { name: string }[];
    if (!mediaColumns.some((c) => c.name === "thumb_key")) {
      db.exec("ALTER TABLE media ADD COLUMN thumb_key TEXT");
    }
    if (!mediaColumns.some((c) => c.name === "gallery_order")) {
      db.exec("ALTER TABLE media ADD COLUMN gallery_order INTEGER NOT NULL DEFAULT 0");
      db.exec(`UPDATE media SET gallery_order = -sort_order WHERE group_id = '${INBOX_GROUP_ID}'`);
    }
    db.exec(`CREATE INDEX IF NOT EXISTS idx_media_group ON media(group_id, sort_order, created_at);`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_groups_sort ON groups(sort_order, created_at);`);
    db.prepare(
      `INSERT INTO groups (id, title, sort_order) VALUES (?, ?, -1)
       ON CONFLICT(id) DO NOTHING`
    ).run(INBOX_GROUP_ID, "Новые загрузки");
    globalThis.__weddingDb = db;
  }
  return globalThis.__weddingDb;
}

function normalizeMediaRow(row: any): MediaRow {
  return {
    ...row,
    size: typeof row.size === "string" ? Number(row.size) : Number(row.size),
    width: row.width == null ? null : Number(row.width),
    height: row.height == null ? null : Number(row.height),
    duration: row.duration == null ? null : Number(row.duration),
    sort_order: Number(row.sort_order),
    gallery_order: Number(row.gallery_order ?? row.sort_order),
    created_at: String(row.created_at),
  };
}

function normalizeGroupRow(row: any): GroupRow {
  return {
    ...row,
    sort_order: Number(row.sort_order),
    gallery_order: Number(row.gallery_order ?? row.sort_order),
    created_at: String(row.created_at),
  };
}

export function uid(prefix = ""): string {
  return prefix + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-6);
}

export async function listGroups(): Promise<GroupRow[]> {
  const db = getDb();
  const rows = db.prepare("SELECT * FROM groups ORDER BY sort_order ASC, created_at ASC").all() as any[];
  return rows.map(normalizeGroupRow);
}

export async function listMediaOrder(groupId: string): Promise<MediaRow[]> {
  const db = getDb();
  const rows = db.prepare("SELECT * FROM media WHERE group_id = ?").all(groupId) as any[];
  return rows.map(normalizeMediaRow);
}

export async function getGroup(id: string): Promise<GroupRow | undefined> {
  const db = getDb();
  const row = db.prepare("SELECT * FROM groups WHERE id = ?").get(id) as any;
  return row ? normalizeGroupRow(row) : undefined;
}

function nextGalleryOrder(db: Database.Database): number {
  const g = db.prepare("SELECT COALESCE(MAX(gallery_order), -1) as m FROM groups").get() as any;
  const m = db.prepare("SELECT COALESCE(MAX(gallery_order), -1) as m FROM media WHERE group_id = ?").get(INBOX_GROUP_ID) as any;
  return Math.max(Number(g?.m ?? -1), Number(m?.m ?? -1)) + 1;
}

export async function createGroup(title: string): Promise<GroupRow> {
  const db = getDb();
  const id = uid("g_");
  const maxRow = db.prepare("SELECT COALESCE(MAX(sort_order), -1) as max FROM groups").get() as any;
  const sort = Number(maxRow?.max ?? -1) + 1;
  const galleryOrder = nextGalleryOrder(db);
  const row = db.prepare(
    "INSERT INTO groups (id, title, sort_order, gallery_order) VALUES (?, ?, ?, ?) RETURNING *"
  ).get(id, title, sort, galleryOrder) as any;
  return normalizeGroupRow(row);
}

export async function updateGroup(
  id: string,
  fields: { title?: string; cover_media_id?: string | null; sort_order?: number }
): Promise<GroupRow | undefined> {
  const current = await getGroup(id);
  if (!current) return undefined;
  const next = {
    title: fields.title ?? current.title,
    cover_media_id: fields.cover_media_id === undefined ? current.cover_media_id : fields.cover_media_id,
    sort_order: fields.sort_order ?? current.sort_order,
  };
  const db = getDb();
  const row = db.prepare(
    "UPDATE groups SET title=?, cover_media_id=?, sort_order=? WHERE id=? RETURNING *"
  ).get(next.title, next.cover_media_id, next.sort_order, id) as any;
  return row ? normalizeGroupRow(row) : undefined;
}

export async function deleteGroup(id: string): Promise<void> {
  const db = getDb();
  db.prepare("DELETE FROM groups WHERE id = ?").run(id);
}

export async function listMediaByGroup(groupId: string): Promise<MediaRow[]> {
  const db = getDb();
  const rows = db.prepare(
    "SELECT * FROM media WHERE group_id = ? ORDER BY sort_order ASC, created_at ASC"
  ).all(groupId) as any[];
  return rows.map(normalizeMediaRow);
}

export async function listAllMedia(): Promise<MediaRow[]> {
  const db = getDb();
  const rows = db.prepare("SELECT * FROM media ORDER BY created_at ASC").all() as any[];
  return rows.map(normalizeMediaRow);
}

export async function getMedia(id: string): Promise<MediaRow | undefined> {
  const db = getDb();
  const row = db.prepare("SELECT * FROM media WHERE id = ?").get(id) as any;
  return row ? normalizeMediaRow(row) : undefined;
}

export async function createMedia(
  row: Omit<MediaRow, "id" | "created_at" | "sort_order" | "gallery_order" | "thumb_key"> & {
    thumb_key?: string | null;
    sort_order?: number;
    gallery_order?: number;
  }
): Promise<MediaRow> {
  const db = getDb();
  const id = uid("m_");
  let sort = row.sort_order;
  if (sort == null) {
    const maxRow = db.prepare(
      "SELECT COALESCE(MAX(sort_order), -1) as max FROM media WHERE group_id = ?"
    ).get(row.group_id) as any;
    sort = Number(maxRow?.max ?? -1) + 1;
  }
  let galleryOrder = row.gallery_order;
  if (galleryOrder == null) {
    const minInbox = db.prepare(
      "SELECT MIN(gallery_order) as m FROM media WHERE group_id = ?"
    ).get(INBOX_GROUP_ID) as any;
    if (minInbox?.m != null) {
      galleryOrder = Number(minInbox.m) - 1;
    } else {
      const maxGroup = db.prepare("SELECT COALESCE(MAX(gallery_order), -1) as m FROM groups").get() as any;
      galleryOrder = Number(maxGroup?.m ?? -1) + 1;
    }
  }
  const created = db.prepare(
    `INSERT INTO media (id, group_id, kind, object_key, thumb_key, filename, mime, size, width, height, duration, sort_order, gallery_order)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`
  ).get(
    id,
    row.group_id,
    row.kind,
    row.object_key,
    row.thumb_key ?? null,
    row.filename,
    row.mime,
    row.size,
    row.width ?? null,
    row.height ?? null,
    row.duration ?? null,
    sort,
    galleryOrder
  ) as any;
  return normalizeMediaRow(created);
}

export async function updateMedia(
  id: string,
  fields: Partial<Pick<MediaRow, "group_id" | "sort_order" | "width" | "height" | "duration" | "filename" | "thumb_key">>
): Promise<MediaRow | undefined> {
  const current = await getMedia(id);
  if (!current) return undefined;
  const next = { ...current, ...fields };
  const db = getDb();
  const row = db.prepare(
    `UPDATE media
     SET group_id=?, sort_order=?, width=?, height=?, duration=?, filename=?, thumb_key=?
     WHERE id=? RETURNING *`
  ).get(next.group_id, next.sort_order, next.width, next.height, next.duration, next.filename, next.thumb_key, id) as any;
  return row ? normalizeMediaRow(row) : undefined;
}

export async function deleteMedia(id: string): Promise<void> {
  const db = getDb();
  db.prepare("DELETE FROM media WHERE id = ?").run(id);
}

export async function deleteMediaIds(ids: string[]): Promise<number> {
  const db = getDb();
  if (ids.length === 0) return 0;
  db.exec("BEGIN");
  try {
    const placeholders = ids.map(() => "?").join(",");
    db.prepare(`UPDATE groups SET cover_media_id = NULL WHERE cover_media_id IN (${placeholders})`).run(...ids);
    const res = db.prepare(`DELETE FROM media WHERE id IN (${placeholders})`).run(...ids);
    db.exec("COMMIT");
    return res.changes;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

export async function reorderGroups(orderedIds: string[]): Promise<void> {
  const db = getDb();
  db.exec("BEGIN");
  try {
    const stmt = db.prepare("UPDATE groups SET sort_order=? WHERE id=? AND id<>?");
    let albumIdx = 0;
    for (const id of orderedIds) {
      if (id === INBOX_GROUP_ID) {
        stmt.run(-1, id, INBOX_GROUP_ID);
      } else {
        stmt.run(albumIdx, id, INBOX_GROUP_ID);
        albumIdx++;
      }
    }
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

/** Unified gallery order across album cards (group:<id>) and loose singles (single:<id>). */
export async function setGalleryOrder(orderedKeys: string[]): Promise<void> {
  const db = getDb();
  db.exec("BEGIN");
  try {
    const groupStmt = db.prepare("UPDATE groups SET gallery_order=?, sort_order=? WHERE id=? AND id<>?");
    const mediaStmt = db.prepare("UPDATE media SET gallery_order=?, sort_order=? WHERE id=? AND group_id=?");
    let albumIdx = 0;
    for (let i = 0; i < orderedKeys.length; i++) {
      const key = orderedKeys[i];
      if (key.startsWith("group:")) {
        groupStmt.run(i, albumIdx, key.slice(6), INBOX_GROUP_ID);
        albumIdx++;
      } else if (key.startsWith("single:")) {
        mediaStmt.run(i, -i, key.slice(7), INBOX_GROUP_ID);
      }
    }
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

export async function reorderMedia(groupId: string, orderedIds: string[]): Promise<void> {
  const db = getDb();
  db.exec("BEGIN");
  try {
    const stmt = db.prepare("UPDATE media SET sort_order=? WHERE id=? AND group_id=?");
    for (let i = 0; i < orderedIds.length; i++) {
      stmt.run(i, orderedIds[i], groupId);
    }
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

export async function getGroupMediaCounts(): Promise<Record<string, number>> {
  const db = getDb();
  const rows = db.prepare(
    "SELECT group_id, COUNT(*) as count FROM media GROUP BY group_id"
  ).all() as any[];
  const out: Record<string, number> = {};
  for (const r of rows) out[r.group_id] = Number(r.count);
  return out;
}

export async function mergeMediaIntoAlbum(
  ids: string[],
  targetGroupId: string | null,
  newTitle?: string
): Promise<GroupRow | undefined> {
  const db = getDb();
  db.exec("BEGIN");
  try {
    let groupId = targetGroupId;

    if (!groupId) {
      const maxRow = db.prepare("SELECT COALESCE(MAX(sort_order), -1) as max FROM groups").get() as any;
      const sort = Number(maxRow?.max ?? -1) + 1;
      const id = uid("g_");
      const title = (newTitle || "").trim().slice(0, 120) || "Новый альбом";
      const galleryOrder = nextGalleryOrder(db);
      db.prepare("INSERT INTO groups (id, title, sort_order, gallery_order) VALUES (?, ?, ?, ?)").run(id, title, sort, galleryOrder);
      groupId = id;
    }

    if (!groupId || groupId === INBOX_GROUP_ID) {
      db.exec("ROLLBACK");
      return undefined;
    }

    const exists = db.prepare("SELECT id FROM groups WHERE id = ?").get(groupId) as any;
    if (!exists) {
      db.exec("ROLLBACK");
      return undefined;
    }

    if (ids.length > 0) {
      const maxRow = db.prepare(
        "SELECT COALESCE(MAX(sort_order), -1) as max FROM media WHERE group_id = ?"
      ).get(groupId) as any;
      let sort = Number(maxRow?.max ?? -1) + 1;
      const moveStmt = db.prepare("UPDATE media SET group_id=?, sort_order=?, gallery_order=-1 WHERE id=? AND group_id<>?");
      const uniqIds = Array.from(new Set(ids)).filter(Boolean);
      for (const mediaId of uniqIds) {
        const info = moveStmt.run(groupId, sort, mediaId, groupId) as any;
        // Only advance sort when a row was actually moved.
        if (info && Number(info.changes) > 0) sort++;
      }

      // Clear inbox cover if it pointed to one of the moved items.
      const placeholders = uniqIds.map(() => "?").join(", ");
      if (placeholders) {
        db.prepare(
          `UPDATE groups SET cover_media_id=NULL WHERE id=? AND cover_media_id IN (${placeholders})`
        ).run(INBOX_GROUP_ID, ...uniqIds);
      }

      const groupRow = db.prepare("SELECT cover_media_id FROM groups WHERE id=?").get(groupId) as any;
      if (!groupRow?.cover_media_id) {
        const first = db.prepare(
          "SELECT id FROM media WHERE group_id=? ORDER BY sort_order ASC, created_at ASC LIMIT 1"
        ).get(groupId) as any;
        if (first?.id) {
          db.prepare("UPDATE groups SET cover_media_id=? WHERE id=?").run(first.id, groupId);
        }
      }
    }

    db.exec("COMMIT");
    const row = db.prepare("SELECT * FROM groups WHERE id = ?").get(groupId) as any;
    return row ? normalizeGroupRow(row) : undefined;
  } catch (e) {
    try { db.exec("ROLLBACK"); } catch { /* ignore */ }
    throw e;
  }
}
