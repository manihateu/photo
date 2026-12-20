import { NextRequest, NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { createGroup, listGroups, getGroupMediaCounts, reorderGroups, listMediaByGroup } from "@/lib/db";


export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const groups = listGroups();
  const counts = getGroupMediaCounts();
  const items = groups.map((g) => {
    const media = listMediaByGroup(g.id);
    const cover = g.cover_media_id ? media.find((m) => m.id === g.cover_media_id) : media[0];
    return { ...g, count: counts[g.id] || 0, cover: cover ? { id: cover.id, kind: cover.kind, filename: cover.filename } : null };
  });
  return NextResponse.json({ groups: items });
}

export async function POST(request: NextRequest) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const title = String(body?.title || "").trim() || "Новая группа";
  const group = createGroup(title);
  return NextResponse.json({ group });
}

export async function PATCH(request: NextRequest) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const order = Array.isArray(body?.order) ? body.order.map(String) : null;
  if (!order) return NextResponse.json({ error: "order required" }, { status: 400 });
  reorderGroups(order);
  return NextResponse.json({ ok: true });
}
