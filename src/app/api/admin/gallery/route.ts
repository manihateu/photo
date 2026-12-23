import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { buildGalleryGroups } from "@/lib/gallery-data";

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const groups = await buildGalleryGroups();
  const cards = groups.map((g) => ({
    key: g.isSingle ? `single:${g.cover?.id ?? g.id.replace(/^single_/, "")}` : `group:${g.id}`,
    id: g.isSingle ? null : g.id,
    isSingle: g.isSingle,
    count: g.count,
    cover: g.cover,
    mediaIds: g.media.map((m) => m.id),
    photos: g.media.filter((m) => m.kind === "photo").length,
    videos: g.media.filter((m) => m.kind === "video").length,
  })).filter((c) => c.cover);
  return NextResponse.json({ cards });
}
