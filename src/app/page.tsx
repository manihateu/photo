import { Suspense } from "react";
import { connection } from "next/server";
import SiteHeader from "@/components/SiteHeader";
import Hero from "@/components/Hero";
import GalleryClient from "@/components/GalleryClient";
import DownloadAllSection from "@/components/DownloadAllSection";
import Footer from "@/components/Footer";
import { listGroups, listMediaByGroup } from "@/lib/db";
import type { GalleryGroup } from "@/lib/types";

function getGallery(): GalleryGroup[] {
  const groups = listGroups();
  return groups.map((g) => {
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
}

async function GalleryPage() {
  await connection(); // SQLite reads run at request time
  const groups = getGallery();
  const allMedia = groups.flatMap((g) => g.media);
  const photosCount = allMedia.filter((m) => m.kind === "photo").length;
  const videosCount = allMedia.filter((m) => m.kind === "video").length;
  const heroCover = groups.find((g) => g.cover)?.cover || null;

  return (
    <>
      <SiteHeader hasHeroPhoto={!!heroCover} />
      <main>
        <Hero cover={heroCover} photosCount={photosCount} videosCount={videosCount} groupsCount={groups.length} />
        <GalleryClient groups={groups} />
        <DownloadAllSection photosCount={photosCount} videosCount={videosCount} />
      </main>
      <Footer />
    </>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<div className="min-h-svh bg-[#d9ccb3]" />}>
      <GalleryPage />
    </Suspense>
  );
}
