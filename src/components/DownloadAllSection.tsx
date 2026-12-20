"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Download, ImageDown, Film, LoaderCircle } from "lucide-react";
import { downloadAll } from "@/lib/download";

export default function DownloadAllSection({
  photosCount,
  videosCount,
}: {
  photosCount: number;
  videosCount: number;
}) {
  const [loading, setLoading] = useState<"photos" | "videos" | null>(null);

  if (photosCount === 0 && videosCount === 0) return null;

  const handle = (kind: "photos" | "videos") => {
    setLoading(kind);
    downloadAll(kind);
    window.setTimeout(() => setLoading(null), 1500);
  };

  return (
    <section id="download" className="border-t border-sand/70 bg-linen/70 px-6 py-20 sm:py-24">
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-80px" }}
        transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
        className="mx-auto max-w-3xl text-center"
      >
        <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.32em] text-stone">
          На память
        </p>
        <h2 className="mt-5 font-serif text-4xl font-medium tracking-tight text-ink sm:text-5xl">
          Заберите всё с собой
        </h2>
        <p className="mx-auto mt-5 max-w-xl font-sans text-[15px] leading-7 text-stone">
          Можно скачать все фотографии и видео целиком — они соберутся в аккуратный zip-архив
          и скачаются обычной загрузкой браузера.
        </p>

        <div className="mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row">
          {photosCount > 0 && (
            <button
              type="button"
              onClick={() => handle("photos")}
              disabled={loading !== null}
              className="inline-flex min-w-[240px] items-center justify-center gap-3 bg-ink px-8 py-4 font-sans text-[11px] font-semibold uppercase tracking-[0.22em] text-ivory transition-colors hover:bg-bark disabled:cursor-wait disabled:opacity-70"
            >
              {loading === "photos" ? (
                <LoaderCircle className="h-4 w-4 animate-spin" strokeWidth={1.5} />
              ) : (
                <ImageDown className="h-4 w-4" strokeWidth={1.5} />
              )}
              <span>Все фото · {photosCount}</span>
            </button>
          )}
          {videosCount > 0 && (
            <button
              type="button"
              onClick={() => handle("videos")}
              disabled={loading !== null}
              className="inline-flex min-w-[240px] items-center justify-center gap-3 border border-ink/25 bg-transparent px-8 py-4 font-sans text-[11px] font-semibold uppercase tracking-[0.22em] text-ink transition-colors hover:border-ink hover:bg-ink/[0.03] disabled:cursor-wait disabled:opacity-70"
            >
              {loading === "videos" ? (
                <LoaderCircle className="h-4 w-4 animate-spin" strokeWidth={1.5} />
              ) : (
                <Film className="h-4 w-4" strokeWidth={1.5} />
              )}
              <span>Все видео · {videosCount}</span>
            </button>
          )}
        </div>

        <p className="mt-8 flex items-center justify-center gap-2 font-sans text-[12px] tracking-[0.04em] text-stone/80">
          <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
          <span>Скачивание начнётся в браузере — ничего устанавливать не нужно</span>
        </p>
      </motion.div>
    </section>
  );
}
