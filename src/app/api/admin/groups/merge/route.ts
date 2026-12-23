import { NextRequest, NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { INBOX_GROUP_ID } from "@/lib/constants";
import { getGroupMediaCounts, mergeMediaIntoAlbum } from "@/lib/db";

export async function POST(request: NextRequest) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const ids = Array.isArray(body?.ids)
    ? body.ids.map((x: unknown) => String(x)).filter(Boolean)
    : [];
  if (ids.length === 0) {
    return NextResponse.json({ error: "Выберите хотя бы один файл" }, { status: 400 });
  }

  const requestedTarget =
    typeof body?.targetGroupId === "string" ? body.targetGroupId : "";
  const targetGroupId = requestedTarget && requestedTarget !== INBOX_GROUP_ID
    ? requestedTarget
    : null;
  const title = typeof body?.title === "string" ? body.title.trim().slice(0, 120) : "";

  const before = await getGroupMediaCounts();
  const group = await mergeMediaIntoAlbum(ids, targetGroupId, title);
  if (!group) {
    return NextResponse.json({ error: "Альбом не найден" }, { status: 404 });
  }

  const after = await getGroupMediaCounts();
  return NextResponse.json({
    group,
    count: after[group.id] ?? 0,
    added: Math.max(0, (after[group.id] ?? 0) - (before[group.id] ?? 0)),
  });
}
