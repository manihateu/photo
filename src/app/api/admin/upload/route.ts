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

  for (const file of files) {
    const kind = detectKind(file.type, file.name);
    if (!kind) {
      errors.push({ name: file.name, error: "Unsupported type" });
      continue;
    }
    try {
      const bytes = Buffer.from(await file.arrayBuffer());
      const objectKey = objectKeyFor(groupId, file.name);
      await uploadObject(objectKey, bytes, file.type || (kind === "photo" ? "image/jpeg" : "video/mp4"));
      const row = await createMedia({
        group_id: groupId,
        kind,
        object_key: objectKey,
        filename: file.name,
        mime: file.type || "",
        size: bytes.length,
        width: null,
        height: null,
        duration: null,
      });
      created.push(row);
    } catch (e: any) {
      console.error("upload failed", e);
      errors.push({ name: file.name, error: e?.message || "Upload failed" });
    }
  }

  return NextResponse.json({ created, errors });
}
