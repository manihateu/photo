import { Suspense } from "react";
import { connection } from "next/server";
import { SiteHeader } from "@/components/SiteHeader";
import { Hero } from "@/components/Hero";
import { GalleryClient } from "@/components/GalleryClient";
import { DownloadAllSection } from "@/components/DownloadAllSection";
import { Footer } from "@/components/Footer";
import { listGroups, listMediaByGroup } from "@/lib/db";
import type { GalleryGroup } from "@/lib/types";

async function GalleryPage() {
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

  return (
    <main className="min-h-screen bg-[#F6F3EE] text-[#2C2A27]">
      <SiteHeader />
      <Hero />
      <div className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
        <GalleryClient groups={data} />
        <DownloadAllSection photoCount={data.reduce((n, g) => n + g.items.filter(i => i.kind === "photo").length, 0)} videoCount={data.reduce((n, g) => n + g.items.filter(i => i.kind === "video").length, 0)} />
      </div>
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
