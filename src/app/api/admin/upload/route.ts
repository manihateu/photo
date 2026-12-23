import { NextRequest, NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { getGroup, createMedia } from "@/lib/db";
import { INBOX_GROUP_ID } from "@/lib/constants";
import { uploadObject, objectKeyFor } from "@/lib/minio";


function detectKind(mime: string, name: string): "photo" | "video" | null {
  const m = (mime || "").toLowerCase();
  const n = name.toLowerCase();
  if (m.startsWith("image/")) return "photo";
  if (m.startsWith("video/")) return "video";
  if (/\.(jpe?g|png|webp|gif|avif|heic|heif)$/i.test(n)) return "photo";
  if (/\.(mp4|webm|mov|m4v|ogg)$/i.test(n)) return "video";
  return null;
}

export async function POST(request: NextRequest) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const form = await request.formData();
  const requestedGroupId = String(form.get("groupId") || "");
  const groupId = requestedGroupId || INBOX_GROUP_ID;
  const group = await getGroup(groupId);
  if (!group) return NextResponse.json({ error: "Group not found" }, { status: 404 });

  const files = form.getAll("files").filter((v): v is File => v instanceof File);
  if (files.length === 0) return NextResponse.json({ error: "No files" }, { status: 400 });

  const created: unknown[] = [];
  const errors: { name: string; error: string }[] = [];

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const kind = detectKind(file.type, file.name);
    if (!kind) {
      errors.push({ name: file.name, error: "Unsupported type" });
      continue;
    }
    try {
      const bytes = Buffer.from(await file.arrayBuffer());
      const objectKey = objectKeyFor(groupId, file.name);
      await uploadObject(objectKey, bytes, file.type || (kind === "photo" ? "image/jpeg" : "video/mp4"));

      let thumbKey: string | null = null;
      const thumb = form.get(`thumb_${i}`);
      if (thumb instanceof File && thumb.size > 0) {
        thumbKey = objectKeyFor(groupId, `thumb-${file.name}.jpg`);
        const thumbBytes = Buffer.from(await thumb.arrayBuffer());
        await uploadObject(thumbKey, thumbBytes, "image/jpeg");
      }

      const rawMeta = form.get(`meta_${i}`);
      let width: number | null = null;
      let height: number | null = null;
      let duration: number | null = null;
      if (typeof rawMeta === "string") {
        try {
          const parsed = JSON.parse(rawMeta);
          if (Number.isFinite(parsed?.width) && parsed.width > 0) width = Math.round(parsed.width);
          if (Number.isFinite(parsed?.height) && parsed.height > 0) height = Math.round(parsed.height);
          if (Number.isFinite(parsed?.duration) && parsed.duration > 0) duration = Number(parsed.duration);
        } catch { /* метаданные необязательны */ }
      }
      const row = await createMedia({
        group_id: groupId,
        kind,
        object_key: objectKey,
        thumb_key: thumbKey,
        filename: file.name,
        mime: file.type || "",
        size: bytes.length,
        width,
        height,
        duration,
      });
      created.push(row);
    } catch (e: any) {
      console.error("upload failed", e);
      errors.push({ name: file.name, error: e?.message || "Upload failed" });
    }
  }

  return NextResponse.json({ created, errors });
}
