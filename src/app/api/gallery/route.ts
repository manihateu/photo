import { NextResponse, connection } from "next/server";
import { listGroups, listMediaByGroup } from "@/lib/db";
import type { GalleryGroup } from "@/lib/types";

export async function GET() {
  await connection();
  const groups = await listGroups();
  const data: GalleryGroup[] = await Promise.all(
    groups.map(async (g) => {
      const media = await listMediaByGroup(g.id);
      const mapped = media.map((m) => ({
        id: m.id,
        kind: m.kind,
        src: `/api/media/file/${m.id}`,
        filename: m.filename,
        width: m.width ?? null,
        height: m.height ?? null,
        duration: m.duration ?? null,
        size: m.size,
      }));
      const cover = g.cover_media_id
        ? mapped.find((m) => m.id === g.cover_media_id) ?? mapped[0] ?? null
        : mapped[0] ?? null;
      return {
        id: g.id,
        title: g.title,
        coverId: g.cover_media_id,
        cover: cover
          ? { id: cover.id, kind: cover.kind, src: cover.src, width: cover.width, height: cover.height }
          : null,
        count: mapped.length,
        media: mapped,
      };
    })
  );
  return NextResponse.json({ groups: data });
}
