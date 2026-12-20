import { Pool } from "pg";
import { INBOX_GROUP_ID } from "./constants";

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

declare global {
  // eslint-disable-next-line no-var
  var __weddingPool: Pool | undefined;
  // eslint-disable-next-line no-var
  var __weddingSchemaReady: Promise<void> | undefined;
}

function getPool(): Pool {
  if (!globalThis.__weddingPool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL is not set");
    }
    globalThis.__weddingPool = new Pool({
      connectionString,
      max: 10,
    });
  }
  return globalThis.__weddingPool;
}

async function ensureSchema(): Promise<void> {
  if (!globalThis.__weddingSchemaReady) {
    globalThis.__weddingSchemaReady = (async () => {
      const pool = getPool();
      await pool.query(`
        CREATE TABLE IF NOT EXISTS groups (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          cover_media_id TEXT,
          sort_order INTEGER NOT NULL DEFAULT 0,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS media (
          id TEXT PRIMARY KEY,
          group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
          kind TEXT NOT NULL CHECK(kind IN ('photo','video')),
          object_key TEXT NOT NULL,
          filename TEXT NOT NULL,
          mime TEXT NOT NULL DEFAULT '',
          size BIGINT NOT NULL DEFAULT 0,
          width INTEGER,
          height INTEGER,
          duration DOUBLE PRECISION,
          sort_order INTEGER NOT NULL DEFAULT 0,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      await pool.query(`CREATE INDEX IF NOT EXISTS idx_media_group ON media(group_id, sort_order, created_at);`);
      await pool.query(`CREATE INDEX IF NOT EXISTS idx_groups_sort ON groups(sort_order, created_at);`);
      await pool.query(
        `INSERT INTO groups (id, title, sort_order) VALUES ($1, $2, -1)
         ON CONFLICT (id) DO NOTHING`,
        [INBOX_GROUP_ID, "Новые загрузки"]
      );
    })().catch((err) => {
      // Allow retry on next call if init failed (e.g. DB not ready yet).
      globalThis.__weddingSchemaReady = undefined;
      throw err;
    });
  }
  return globalThis.__weddingSchemaReady;
}

function normalizeMediaRow(row: any): MediaRow {
  return {
    ...row,
    size: typeof row.size === "string" ? Number(row.size) : row.size,
    width: row.width == null ? null : Number(row.width),
    height: row.height == null ? null : Number(row.height),
    duration: row.duration == null ? null : Number(row.duration),
    sort_order: Number(row.sort_order),
    created_at: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
  };
}

function normalizeGroupRow(row: any): GroupRow {
  return {
    ...row,
    sort_order: Number(row.sort_order),
    created_at: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
  };
}

async function db() {
  await ensureSchema();
  return getPool();
}

export function uid(prefix = ""): string {
  return prefix + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-6);
}

export async function listGroups(): Promise<GroupRow[]> {
  const pool = await db();
  const { rows } = await pool.query(
    "SELECT * FROM groups ORDER BY sort_order ASC, created_at ASC"
  );
  return rows.map(normalizeGroupRow);
}

export async function getGroup(id: string): Promise<GroupRow | undefined> {
  const pool = await db();
  const { rows } = await pool.query("SELECT * FROM groups WHERE id = $1", [id]);
  return rows[0] ? normalizeGroupRow(rows[0]) : undefined;
}

export async function createGroup(title: string): Promise<GroupRow> {
  const pool = await db();
  const id = uid("g_");
  const { rows } = await pool.query<{ max: number | null }>(
    "SELECT COALESCE(MAX(sort_order), -1) as max FROM groups"
  );
  const sort = Number(rows[0]?.max ?? -1) + 1;
  const { rows: created } = await pool.query(
    "INSERT INTO groups (id, title, sort_order) VALUES ($1, $2, $3) RETURNING *",
    [id, title, sort]
  );
  return normalizeGroupRow(created[0]);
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
  const pool = await db();
  const { rows } = await pool.query(
    "UPDATE groups SET title=$1, cover_media_id=$2, sort_order=$3 WHERE id=$4 RETURNING *",
    [next.title, next.cover_media_id, next.sort_order, id]
  );
  return rows[0] ? normalizeGroupRow(rows[0]) : undefined;
}

export async function deleteGroup(id: string): Promise<void> {
  const pool = await db();
  await pool.query("DELETE FROM groups WHERE id = $1", [id]);
}

export async function listMediaByGroup(groupId: string): Promise<MediaRow[]> {
  const pool = await db();
  const { rows } = await pool.query(
    "SELECT * FROM media WHERE group_id = $1 ORDER BY sort_order ASC, created_at ASC",
    [groupId]
  );
  return rows.map(normalizeMediaRow);
}

export async function listAllMedia(): Promise<MediaRow[]> {
  const pool = await db();
  const { rows } = await pool.query(
    "SELECT * FROM media ORDER BY created_at ASC"
  );
  return rows.map(normalizeMediaRow);
}

export async function getMedia(id: string): Promise<MediaRow | undefined> {
  const pool = await db();
  const { rows } = await pool.query("SELECT * FROM media WHERE id = $1", [id]);
  return rows[0] ? normalizeMediaRow(rows[0]) : undefined;
}

export async function createMedia(
  row: Omit<MediaRow, "id" | "created_at" | "sort_order"> & { sort_order?: number }
): Promise<MediaRow> {
  const pool = await db();
  const id = uid("m_");
  let sort = row.sort_order;
  if (sort == null) {
    const { rows } = await pool.query<{ max: number | null }>(
      "SELECT COALESCE(MAX(sort_order), -1) as max FROM media WHERE group_id = $1",
      [row.group_id]
    );
    sort = Number(rows[0]?.max ?? -1) + 1;
  }
  const { rows } = await pool.query(
    `INSERT INTO media (id, group_id, kind, object_key, filename, mime, size, width, height, duration, sort_order)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
    [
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
    ]
  );
  return normalizeMediaRow(rows[0]);
}

export async function updateMedia(
  id: string,
  fields: Partial<Pick<MediaRow, "group_id" | "sort_order" | "width" | "height" | "duration" | "filename">>
): Promise<MediaRow | undefined> {
  const current = await getMedia(id);
  if (!current) return undefined;
  const next = { ...current, ...fields };
  const pool = await db();
  const { rows } = await pool.query(
    `UPDATE media
     SET group_id=$1, sort_order=$2, width=$3, height=$4, duration=$5, filename=$6
     WHERE id=$7 RETURNING *`,
    [next.group_id, next.sort_order, next.width, next.height, next.duration, next.filename, id]
  );
  return rows[0] ? normalizeMediaRow(rows[0]) : undefined;
}

export async function deleteMedia(id: string): Promise<void> {
  const pool = await db();
  await pool.query("DELETE FROM media WHERE id = $1", [id]);
}

export async function reorderGroups(orderedIds: string[]): Promise<void> {
  const pool = await db();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (let i = 0; i < orderedIds.length; i++) {
      await client.query("UPDATE groups SET sort_order=$1 WHERE id=$2", [i, orderedIds[i]]);
    }
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
}

export async function reorderMedia(groupId: string, orderedIds: string[]): Promise<void> {
  const pool = await db();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (let i = 0; i < orderedIds.length; i++) {
      await client.query("UPDATE media SET sort_order=$1 WHERE id=$2 AND group_id=$3", [i, orderedIds[i], groupId]);
    }
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
}

export async function getGroupMediaCounts(): Promise<Record<string, number>> {
  const pool = await db();
  const { rows } = await pool.query<{ group_id: string; count: string }>(
    "SELECT group_id, COUNT(*)::text as count FROM media GROUP BY group_id"
  );
  const out: Record<string, number> = {};
  for (const r of rows) out[r.group_id] = Number(r.count);
  return out;
}


export async function mergeMediaIntoAlbum(
  ids: string[],
  targetGroupId: string | null,
  newTitle?: string
): Promise<GroupRow | undefined> {
  const pool = await db();
  const client = await pool.connect();
  let groupId = targetGroupId;
  try {
    await client.query("BEGIN");

    if (!groupId) {
      const { rows: maxRows } = await client.query<{ max: number | null }>(
        "SELECT COALESCE(MAX(sort_order), -1) as max FROM groups"
      );
      const sort = Number(maxRows[0]?.max ?? -1) + 1;
      const id = uid("g_");
      const title = (newTitle || "").trim().slice(0, 120) || "Новый альбом";
      await client.query(
        "INSERT INTO groups (id, title, sort_order) VALUES ($1, $2, $3)",
        [id, title, sort]
      );
      groupId = id;
    }

    if (!groupId || groupId === INBOX_GROUP_ID) {
      await client.query("ROLLBACK");
      return undefined;
    }

    const { rows: exists } = await client.query("SELECT id FROM groups WHERE id = $1", [groupId]);
    if (!exists[0]) {
      await client.query("ROLLBACK");
      return undefined;
    }

    if (ids.length > 0) {
      const { rows: maxRows } = await client.query<{ max: number | null }>(
        "SELECT COALESCE(MAX(sort_order), -1) as max FROM media WHERE group_id = $1",
        [groupId]
      );
      let sort = Number(maxRows[0]?.max ?? -1) + 1;
      for (const mediaId of Array.from(new Set(ids)).filter(Boolean)) {
        await client.query(
          "UPDATE media SET group_id=$1, sort_order=$2 WHERE id=$3 AND group_id<>$1",
          [groupId, sort++, mediaId]
        );
      }
      await client.query(
        "UPDATE groups SET cover_media_id=NULL WHERE id=$1 AND cover_media_id = ANY($2::text[])",
        [INBOX_GROUP_ID, ids]
      );
      const { rows: groupRows } = await client.query<{ cover_media_id: string | null }>(
        "SELECT cover_media_id FROM groups WHERE id=$1",
        [groupId]
      );
      if (!groupRows[0]?.cover_media_id) {
        const { rows: first } = await client.query<{ id: string }>(
          "SELECT id FROM media WHERE group_id=$1 ORDER BY sort_order ASC LIMIT 1",
          [groupId]
        );
        if (first[0]) {
          await client.query("UPDATE groups SET cover_media_id=$1 WHERE id=$2", [first[0].id, groupId]);
        }
      }
    }

    await client.query("COMMIT");
    const { rows } = await client.query("SELECT * FROM groups WHERE id = $1", [groupId]);
    return rows[0] ? normalizeGroupRow(rows[0]) : undefined;
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
}
