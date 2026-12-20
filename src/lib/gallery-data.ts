import { INBOX_GROUP_ID } from "@/lib/constants";
import { listGroups, listMediaByGroup } from "@/lib/db";
import type { GalleryGroup, MediaKind, MediaItem } from "@/lib/types";

function titleFromFilename(filename: string, kind: MediaKind): string {
  const name = filename
    .replace(/\.[^.]+$/, "")
    .replace(/[-_]+/g, " ")
    .trim();
  return name.slice(0, 80) || (kind === "video" ? "Видео" : "Фото");
}

function toMediaItem(m: Awaited<ReturnType<typeof listMediaByGroup>>[number]): MediaItem {
  return {
    id: m.id,
    kind: m.kind,
    src: `/api/media/file/${m.id}`,
    filename: m.filename,
    width: m.width ?? null,
    height: m.height ?? null,
    duration: m.duration ?? null,
    size: m.size,
  };
}

function coverFor(
  coverId: string | null,
  media: MediaItem[]
): GalleryGroup["cover"] {
  const found = (coverId && media.find((m) => m.id === coverId)) || media[0];
  if (!found) return null;
  return {
    id: found.id,
    kind: found.kind,
    src: found.src,
    width: found.width,
    height: found.height,
  };
}

/**
 * Albums plus unmerged uploads shown as single-item cards.
 * The reserved inbox group itself is never shown as an album.
 */
export async function buildGalleryGroups(): Promise<GalleryGroup[]> {
  const groups = await listGroups();
  const albums = groups.filter((g) => g.id !== INBOX_GROUP_ID);

  const data: GalleryGroup[] = await Promise.all(
    albums.map(async (g) => {
      const media = (await listMediaByGroup(g.id)).map(toMediaItem);
      return {
        id: g.id,
        title: g.title,
        coverId: g.cover_media_id,
        cover: coverFor(g.cover_media_id, media),
        count: media?.length || 0,
        media,
      };
    })
  );

  const inbox = groups.find((g) => g.id === INBOX_GROUP_ID);
  if (inbox) {
    const singles = (await listMediaByGroup(inbox.id)).map(toMediaItem).reverse();
    for (const item of singles) {
      data.push({
        id: `single_${item.id}`,
        title: titleFromFilename(item.filename, item.kind),
        coverId: item.id,
        cover: coverFor(item.id, [item]),
        count: 1,
        media: [item],
      });
    }
  }

  return data;
}
