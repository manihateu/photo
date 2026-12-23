import { NextRequest, NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { deleteGroup, getGroup, listMediaByGroup, updateGroup } from "@/lib/db";
import { INBOX_GROUP_ID } from "@/lib/constants";
import { removeObjects } from "@/lib/minio";


export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  const group = await getGroup(id);
  if (!group) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const media = await listMediaByGroup(id);
  return NextResponse.json({ group, media });
}

export async function PATCH(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  const body = await request.json().catch(() => ({}));
  const group = await updateGroup(id, {
    title: typeof body.title === "string" ? body.title.trim().slice(0, 120) : undefined,
    cover_media_id: body.coverMediaId === null ? null : (typeof body.coverMediaId === "string" ? body.coverMediaId : undefined),
    sort_order: typeof body.sortOrder === "number" ? body.sortOrder : undefined,
  });
  if (!group) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ group });
}

export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  if (id === INBOX_GROUP_ID) {
    return NextResponse.json({ error: "Служебную папку удалять нельзя" }, { status: 400 });
  }
  const group = await getGroup(id);
  if (!group) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const media = await listMediaByGroup(id);
  await removeObjects(media.flatMap((m) => [m.object_key, m.thumb_key].filter((k): k is string => !!k)));
  await deleteGroup(id);
  return NextResponse.json({ ok: true });
}
