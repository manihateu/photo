import { NextRequest, NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { deleteMedia, getMedia, updateMedia, reorderMedia } from "@/lib/db";
import { removeObject } from "@/lib/minio";


export async function PATCH(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  const body = await request.json().catch(() => ({}));

  // batch reorder: { groupId, order: [] }
  if (Array.isArray(body?.order) && typeof body?.groupId === "string") {
    reorderMedia(body.groupId, body.order.map(String));
    return NextResponse.json({ ok: true });
  }

  const media = updateMedia(id, {
    group_id: typeof body?.group_id === "string" ? body.group_id : undefined,
    sort_order: typeof body?.sort_order === "number" ? body.sort_order : undefined,
    width: typeof body?.width === "number" ? body.width : undefined,
    height: typeof body?.height === "number" ? body.height : undefined,
    duration: typeof body?.duration === "number" ? body.duration : undefined,
    filename: typeof body?.filename === "string" ? body.filename : undefined,
  });
  if (!media) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ media });
}

export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  const media = getMedia(id);
  if (!media) return NextResponse.json({ error: "Not found" }, { status: 404 });
  deleteMedia(id);
  try { await removeObject(media.object_key); } catch (e) { console.error("minio delete failed", e); }
  return NextResponse.json({ ok: true });
}
