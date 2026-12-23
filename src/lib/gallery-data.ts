import { INBOX_GROUP_ID } from "@/lib/constants";
import { listGroups, listMediaByGroup } from "@/lib/db";
import type { GalleryGroup, MediaItem } from "@/lib/types";

function toMediaItem(m: Awaited<ReturnType<typeof listMediaByGroup>>[number]): MediaItem {
  return {
    id: m.id,
    kind: m.kind,
    src: `/api/media/file/${m.id}`,
    thumbSrc: `/api/media/file/${m.id}?thumb=1`,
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
    thumbSrc: found.thumbSrc,
    width: found.width,
    height: found.height,
  };
}

/**
 * Albums plus loose (unmerged) uploads shown as plain single-photo cards.
 * A single upload is NOT an album: it has no album title and opens fullscreen directly.
 * The reserved inbox group itself is never shown as an album.
 */
export async function buildGalleryGroups(): Promise<GalleryGroup[]> {
  const groups = await listGroups();
  const albums = groups.filter((g) => g.id !== INBOX_GROUP_ID);

  const data: GalleryGroup[] = [];
  for (const g of albums) {
    const media = (await listMediaByGroup(g.id)).map(toMediaItem);
    if (media.length === 0) continue;
    data.push({
      id: g.id,
      title: g.title,
      isSingle: false,
      coverId: g.cover_media_id,
      cover: coverFor(g.cover_media_id, media),
      count: media.length,
      media,
    });
  }

  const inbox = groups.find((g) => g.id === INBOX_GROUP_ID);
  if (inbox) {
    const singles = (await listMediaByGroup(inbox.id)).map(toMediaItem).reverse();
    for (const item of singles) {
      data.push({
        id: `single_${item.id}`,
        title: "",
        isSingle: true,
        coverId: item.id,
        cover: coverFor(item.id, [item]),
        count: 1,
        media: [item],
      });
    }
  }

  return data;
}
