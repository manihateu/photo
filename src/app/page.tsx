import { Suspense } from "react";
import { connection } from "next/server";
import SiteHeader from "@/components/SiteHeader";
import Hero from "@/components/Hero";
import GalleryClient from "@/components/GalleryClient";
import DownloadAllSection from "@/components/DownloadAllSection";
import Footer from "@/components/Footer";
import { listGroups, listMediaByGroup } from "@/lib/db";
import type { GalleryGroup } from "@/lib/types";

async function GalleryPage() {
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

  const photosCount = data.reduce((n, g) => n + g.media.filter((i) => i.kind === "photo").length, 0);
  const videosCount = data.reduce((n, g) => n + g.media.filter((i) => i.kind === "video").length, 0);
  const heroCover = data.map((g) => g.cover).find((c) => c && c.kind === "photo") ?? null;

  return (
    <main className="min-h-screen bg-[#F6F3EE] text-[#2C2A27]">
      <SiteHeader hasHeroPhoto={!!heroCover} />
      <Hero cover={heroCover} photosCount={photosCount} videosCount={videosCount} groupsCount={data.length} />
      <GalleryClient groups={data} />
      <DownloadAllSection photosCount={photosCount} videosCount={videosCount} />
      <Footer />
    </main>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<div className="min-h-svh bg-[#d9ccb3]" />}>
      <GalleryPage />
    </Suspense>
  );
}
