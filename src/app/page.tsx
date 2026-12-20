import { Suspense } from "react";
import { connection } from "next/server";
import SiteHeader from "@/components/SiteHeader";
import Hero from "@/components/Hero";
import GalleryClient from "@/components/GalleryClient";
import DownloadAllSection from "@/components/DownloadAllSection";
import Footer from "@/components/Footer";
import { buildGalleryGroups } from "@/lib/gallery-data";

async function GalleryPage() {
  await connection();
  const data = await buildGalleryGroups();

  const photosCount = data.reduce(
    (n, g) => n + g.media.filter((i) => i.kind === "photo").length,
    0
  );
  const videosCount = data.reduce(
    (n, g) => n + g.media.filter((i) => i.kind === "video").length,
    0
  );
  const heroCover = data.map((g) => g.cover).find((c) => c && c.kind === "photo") ?? null;

  return (
    <main className="min-h-screen bg-[#F6F3EE] text-[#2C2A27]">
      <SiteHeader hasHeroPhoto={!!heroCover} />
      <Hero
        cover={heroCover}
        photosCount={photosCount}
        videosCount={videosCount}
        groupsCount={data.length}
      />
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
