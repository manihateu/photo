import { NextRequest, NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { deleteGroup, getGroup, listMediaByGroup, updateGroup } from "@/lib/db";
import { removeObjects } from "@/lib/minio";


export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  const group = getGroup(id);
  if (!group) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const media = listMediaByGroup(id);
  return NextResponse.json({ group, media });
}

export async function PATCH(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  const body = await request.json().catch(() => ({}));
  const group = updateGroup(id, {
    title: typeof body?.title === "string" ? body.title : undefined,
    cover_media_id: body?.cover_media_id === null ? null : (typeof body?.cover_media_id === "string" ? body.cover_media_id : undefined),
    sort_order: typeof body?.sort_order === "number" ? body.sort_order : undefined,
  });
  if (!group) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ group });
}

export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  const group = getGroup(id);
  if (!group) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const media = listMediaByGroup(id);
  const keys = media.map((m) => m.object_key);
  deleteGroup(id);
  // best-effort remove objects
  try { await removeObjects(keys); } catch (e) { console.error("minio cleanup failed", e); }
  return NextResponse.json({ ok: true });
}
