import { NextResponse, connection } from "next/server";
import { listGroups, listMediaByGroup } from "@/lib/db";


export async function GET() {
  await connection(); // DB reads must happen per request, not at build time
  const groups = listGroups();
  const result = groups.map((g) => {
    const media = listMediaByGroup(g.id);
    const cover = (g.cover_media_id ? media.find((m) => m.id === g.cover_media_id) : null) || media[0] || null;
    return {
      id: g.id,
      title: g.title,
      coverId: cover?.id || null,
      cover: cover
        ? { id: cover.id, kind: cover.kind, src: `/api/media/file/${cover.id}`, width: cover.width, height: cover.height }
        : null,
      count: media.length,
      media: media.map((m) => ({
        id: m.id,
        kind: m.kind,
        src: `/api/media/file/${m.id}`,
        filename: m.filename,
        width: m.width,
        height: m.height,
        duration: m.duration,
        size: m.size,
      })),
    };
  });
  return NextResponse.json({ groups: result });
}
