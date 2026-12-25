import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import fsp from "node:fs/promises";
import path from "node:path";
import { isAdmin, signUploadToken, verifyUploadToken } from "@/lib/auth";
import { getGroup, createMedia } from "@/lib/db";
import { INBOX_GROUP_ID } from "@/lib/constants";
import {
  uploadObject,
  uploadObjectStream,
  objectKeyFor,
  getUploadTempDir,
  getChunkTempPath,
} from "@/lib/minio";

export const CHUNK_SIZE = 4 * 1024 * 1024;
const MAX_UPLOAD_SIZE = 20 * 1024 * 1024 * 1024;

function detectKind(mime: string, name: string): "photo" | "video" | null {
  const m = (mime || "").toLowerCase();
  const n = name.toLowerCase();
  if (m.startsWith("image/")) return "photo";
  if (m.startsWith("video/")) return "video";
  if (/\.(jpe?g|png|webp|gif|avif|heic|heif)$/i.test(n)) return "photo";
  if (/\.(mp4|webm|mov|m4v|ogg)$/i.test(n)) return "video";
  return null;
}

function parseMeta(raw: unknown): { width: number | null; height: number | null; duration: number | null } {
  const parsed = typeof raw === "string" ? (() => { try { return JSON.parse(raw); } catch { return null; } })() : raw;
  if (!parsed || typeof parsed !== "object") return { width: null, height: null, duration: null };
  const p = parsed as Record<string, unknown>;
  const width = Number.isFinite(p.width) && Number(p.width) > 0 ? Math.round(Number(p.width)) : null;
  const height = Number.isFinite(p.height) && Number(p.height) > 0 ? Math.round(Number(p.height)) : null;
  const duration = Number.isFinite(p.duration) && Number(p.duration) > 0 ? Number(p.duration) : null;
  return { width, height, duration };
}

async function cleanupStaleParts() {
  try {
    const dir = getUploadTempDir();
    const entries = await fsp.readdir(dir);
    const cutoff = Date.now() - 2 * 60 * 60 * 1000;
    await Promise.all(entries.map(async (name) => {
      if (!/^upload-[a-f0-9-]{36}\.part$/i.test(name)) return;
      const full = path.join(dir, name);
      try {
        const st = await fsp.stat(full);
        if (st.mtimeMs < cutoff) await removeTemp(full);
      } catch { /* ignore */ }
    }));
  } catch { /* ignore */ }
}

async function removeTemp(path: string) {
  try { await fsp.unlink(path); } catch { /* уже удалён */ }
}

export async function POST(request: NextRequest) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const step = request.nextUrl.searchParams.get("step") || "start";

  if (step === "start") {
    let body: Record<string, unknown>;
    try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }
    const filename = String(body.filename || "").slice(0, 255);
    const mime = String(body.mime || "").slice(0, 120);
    const size = Number(body.size);
    const requestedGroupId = String(body.groupId || "");
    const groupId = requestedGroupId || INBOX_GROUP_ID;
    const kind = detectKind(mime, filename);
    if (!filename || !kind) return NextResponse.json({ error: "Unsupported type" }, { status: 400 });
    if (!Number.isFinite(size) || size <= 0 || size > MAX_UPLOAD_SIZE) {
      return NextResponse.json({ error: "Invalid size" }, { status: 400 });
    }
    const group = await getGroup(groupId);
    if (!group) return NextResponse.json({ error: "Group not found" }, { status: 404 });

    const sid = crypto.randomUUID();
    const objectKey = `${objectKeyFor(groupId, filename)}-${sid.slice(0, 8)}`;
    await fsp.mkdir(getUploadTempDir(), { recursive: true });
    await cleanupStaleParts();
    await fsp.writeFile(getChunkTempPath(sid), "");
    const token = await signUploadToken({ sid, groupId, filename, mime, kind, size, objectKey });
    return NextResponse.json({ token, chunkSize: CHUNK_SIZE });
  }

  const token = request.headers.get("x-upload-token") || undefined;
  const claims = await verifyUploadToken(token);
  if (!claims) return NextResponse.json({ error: "Invalid upload session" }, { status: 401 });
  const tempPath = getChunkTempPath(claims.sid);

  if (step === "part") {
    const offset = Number(request.nextUrl.searchParams.get("offset"));
    if (!Number.isInteger(offset) || offset < 0 || offset >= claims.size || offset % CHUNK_SIZE !== 0) {
      return NextResponse.json({ error: "Invalid offset" }, { status: 400 });
    }
    const bytes = Buffer.from(await request.arrayBuffer());
    if (bytes.length === 0 || bytes.length > CHUNK_SIZE || offset + bytes.length > claims.size) {
      return NextResponse.json({ error: "Invalid chunk" }, { status: 400 });
    }
    let current: number;
    try { current = (await fsp.stat(tempPath)).size; } catch { return NextResponse.json({ error: "Upload session expired" }, { status: 410 }); }
    if (current !== offset) return NextResponse.json({ error: "Unexpected chunk order" }, { status: 409 });
    await fsp.appendFile(tempPath, bytes);
    return NextResponse.json({ received: offset + bytes.length, total: claims.size });
  }

  if (step === "finish") {
    let body: Record<string, unknown>;
    try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }
    let stat: Awaited<ReturnType<typeof fsp.stat>>;
    try { stat = await fsp.stat(tempPath); } catch { return NextResponse.json({ error: "Upload session expired" }, { status: 410 }); }
    if (stat.size !== claims.size) {
      await removeTemp(tempPath);
      return NextResponse.json({ error: "Загрузка не завершена: размер файла не совпадает" }, { status: 400 });
    }
    try {
      const mime = claims.mime || (claims.kind === "photo" ? "image/jpeg" : "video/mp4");
      const stream = (await import("node:fs")).createReadStream(tempPath);
      await uploadObjectStream(claims.objectKey, stream, claims.size, mime);

      let thumbKey: string | null = null;
      const thumbRaw = typeof body.thumb === "string" ? body.thumb : "";
      const base64 = thumbRaw.includes(",") ? thumbRaw.slice(thumbRaw.indexOf(",") + 1) : thumbRaw;
      if (base64.length > 0) {
        const thumbBytes = Buffer.from(base64, "base64");
        if (thumbBytes.length > 0) {
          thumbKey = objectKeyFor(claims.groupId, `thumb-${claims.filename}.jpg`);
          await uploadObject(thumbKey, thumbBytes, "image/jpeg");
        }
      }

      const meta = parseMeta(body.meta);
      const row = await createMedia({
        group_id: claims.groupId,
        kind: claims.kind,
        object_key: claims.objectKey,
        thumb_key: thumbKey,
        filename: claims.filename,
        mime: claims.mime,
        size: claims.size,
        width: meta.width,
        height: meta.height,
        duration: meta.duration,
      });
      return NextResponse.json({ created: [row], errors: [] });
    } catch (e: any) {
      console.error("chunk upload finish failed", e);
      return NextResponse.json({ error: e?.message || "Upload failed" }, { status: 500 });
    } finally {
      await removeTemp(tempPath);
    }
  }

  if (step === "abort") {
    await removeTemp(tempPath);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unknown step" }, { status: 400 });
}

export { POST as PUT };
