import { NextResponse, connection } from "next/server";
import { listGroups, listMediaByGroup } from "@/lib/db";
import type { GalleryGroup } from "@/lib/types";

export async function GET() {
  await connection();
  const groups = await listGroups();
  const data: GalleryGroup[] = await Promise.all(
    groups.map(async (g) => {
      const media = await listMediaByGroup(g.id);
      return {
        id: g.id,
        title: g.title,
        coverMediaId: g.cover_media_id,
        items: media.map((m) => ({
          id: m.id,
          kind: m.kind,
          filename: m.filename,
          mime: m.mime,
          size: m.size,
          width: m.width ?? undefined,
          height: m.height ?? undefined,
          duration: m.duration ?? undefined,
          createdAt: m.created_at,
          url: `/api/media/file/${m.id}`,
        })),
      };
    })
  );
  return NextResponse.json({ groups: data });
}
