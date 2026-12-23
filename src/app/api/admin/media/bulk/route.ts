import { NextRequest, NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { deleteMediaIds, getMedia } from "@/lib/db";
import { removeObjects } from "@/lib/minio";

export async function DELETE(request: NextRequest) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  if (!Array.isArray(body.ids)) {
    return NextResponse.json({ error: "ids must be an array" }, { status: 400 });
  }
  const ids = Array.from(new Set((body.ids as unknown[]).map(String))).filter(Boolean);
  if (ids.length === 0) return NextResponse.json({ ok: true, count: 0 });

  const rows = (await Promise.all(ids.map((id) => getMedia(id)))).filter((m): m is NonNullable<typeof m> => !!m);
  const keys = rows.flatMap((m) => [m.object_key, m.thumb_key].filter((k): k is string => !!k));
  if (keys.length > 0) {
    try { await removeObjects(keys); } catch (e) { console.error("minio bulk delete failed", e); }
  }
  const count = await deleteMediaIds(rows.map((m) => m.id));
  return NextResponse.json({ ok: true, count });
}
