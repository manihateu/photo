import { NextRequest, NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { createGroup, listGroups, getGroupMediaCounts, reorderGroups, listMediaByGroup } from "@/lib/db";


export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const groups = await listGroups();
  const counts = await getGroupMediaCounts();
  const out = await Promise.all(
    groups.map(async (g) => {
      const media = await listMediaByGroup(g.id);
      return {
        ...g,
        count: counts[g.id] || 0,
        cover: g.cover_media_id ? media.find((m) => m.id === g.cover_media_id) || media[0] || null : media[0] || null,
        media,
      };
    })
  );
  return NextResponse.json({ groups: out });
}

export async function POST(request: NextRequest) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const title = String(body.title || "Новая группа").trim().slice(0, 120) || "Новая группа";
  const group = await createGroup(title);
  return NextResponse.json({ group });
}

export async function PATCH(request: NextRequest) {
  // reorder groups
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const order = Array.isArray(body.order) ? body.order.map(String) : [];
  await reorderGroups(order);
  return NextResponse.json({ ok: true });
}
