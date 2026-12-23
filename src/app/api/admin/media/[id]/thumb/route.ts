import { NextRequest, NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { getMedia, updateMedia } from "@/lib/db";
import { objectKeyFor, removeObject, uploadObject } from "@/lib/minio";


export async function PATCH(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  const item = await getMedia(id);
  if (!item) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const form = await request.formData();
  const thumb = form.get("thumb");
  if (!(thumb instanceof File) || thumb.size === 0) {
    return NextResponse.json({ error: "No thumbnail" }, { status: 400 });
  }

  const bytes = Buffer.from(await thumb.arrayBuffer());
  const thumbKey = objectKeyFor(item.group_id, `thumb-${item.filename}.jpg`);
  await uploadObject(thumbKey, bytes, "image/jpeg");
  await updateMedia(id, { thumb_key: thumbKey });
  if (item.thumb_key && item.thumb_key !== thumbKey) {
    try { await removeObject(item.thumb_key); } catch { /* ignore */ }
  }
  return NextResponse.json({ ok: true });
}
