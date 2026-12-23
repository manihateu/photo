import { NextRequest, NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { deleteMedia, getMedia, updateMedia, reorderMedia } from "@/lib/db";
import { removeObject } from "@/lib/minio";


export async function PATCH(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  const body = await request.json().catch(() => ({}));

  // bulk reorder within group
  if (Array.isArray(body.order) && typeof body.groupId === "string") {
    await reorderMedia(body.groupId, body.order.map(String));
    return NextResponse.json({ ok: true });
  }

  const media = await updateMedia(id, {
    group_id: typeof body.groupId === "string" ? body.groupId : undefined,
    sort_order: typeof body.sortOrder === "number" ? body.sortOrder : undefined,
    filename: typeof body.filename === "string" ? body.filename : undefined,
  });
  if (!media) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ media });
}

export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  const media = await getMedia(id);
  if (!media) return NextResponse.json({ error: "Not found" }, { status: 404 });
  await deleteMedia(id);
  const keys = [media.object_key, media.thumb_key].filter((k): k is string => !!k);
  for (const key of keys) {
    try { await removeObject(key); } catch (e) { console.error("minio delete failed", e); }
  }
  return NextResponse.json({ ok: true });
}
