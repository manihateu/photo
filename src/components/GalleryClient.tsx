"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Images, X, Download, CheckSquare, Square, ChevronLeft } from "lucide-react";
import PhotoCard from "@/components/PhotoCard";
import VideoCard from "@/components/VideoCard";
import Lightbox from "@/components/Lightbox";
import { submitArchiveByIds, triggerDownload } from "@/lib/download";
import type { GalleryGroup, MediaItem } from "@/lib/types";

type LightboxState = { items: MediaItem[]; index: number };

export default function GalleryClient({ groups }: { groups: GalleryGroup[] }) {
  const [openGroupId, setOpenGroupId] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<LightboxState | null>(null);
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const openGroup = useMemo(
    () => groups.find((g) => g.id === openGroupId && !g.isSingle) ?? null,
    [groups, openGroupId]
  );
  const items = openGroup?.media ?? [];
  const allMedia = useMemo(() => groups.flatMap((g) => g.media), [groups]);

  const selectedInGroup = useMemo(() => items.filter((m) => selected.has(m.id)), [items, selected]);

  const toggleSelect = useCallback((id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const clearSelection = () => setSelected(new Set());
  const selectAllInGroup = () => setSelected(new Set(items.map((m) => m.id)));

  const handleDownloadSelected = () => {
    const chosen = selectedInGroup.length > 0 ? selectedInGroup : items;
    if (chosen.length === 0) return;
    if (chosen.length === 1) {
      triggerDownload(chosen[0].src);
      return;
    }
    submitArchiveByIds(chosen.map((m) => m.id));
  };

  const closeGroup = () => {
    setOpenGroupId(null);
    setSelectMode(false);
    setSelected(new Set());
  };

  // A loose (unmerged) photo is not an album: open it fullscreen right away,
  // with arrow keys to browse through all photos and videos.
  const openCard = (group: GalleryGroup) => {
    if (group.isSingle) {
      const index = allMedia.findIndex((m) => m.id === group.media[0]?.id);
      if (index >= 0) setLightbox({ items: allMedia, index });
      return;
    }
    setOpenGroupId(group.id);
  };

  // lock scroll while any overlay is open
  useEffect(() => {
    if (!openGroup && !lightbox) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [openGroup, lightbox]);

  // escape closes group modal (lightbox handles its own escape)
  useEffect(() => {
    if (!openGroup || lightbox !== null) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeGroup(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openGroup, lightbox]);

  return (
    <section id="gallery" className="px-4 py-20 sm:px-6 sm:py-28">
      <div className="mx-auto max-w-7xl">
        <div className="mb-14 flex flex-col gap-6 sm:mb-16 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.32em] text-stone">
              Галерея
            </p>
            <h2 className="mt-4 font-serif text-4xl font-medium tracking-tight text-ink sm:text-5xl">
              Моменты этого дня
            </h2>
            <p className="mt-4 max-w-xl font-sans text-[15px] leading-7 text-stone">
              Нажмите на фото, чтобы открыть его на весь экран — стрелки ← → листают файлы. Альбомы открываются отдельно: внутри можно отметить нужные галочками и скачать выбранные.
            </p>
          </div>
        </div>

        {groups.length === 0 ? (
          <div className="border border-sand/80 bg-linen/60 px-6 py-16 text-center">
            <p className="font-serif text-3xl text-ink/80">Скоро здесь появятся фото</p>
            <p className="mx-auto mt-4 max-w-md font-sans text-[14px] leading-7 text-stone">
              Фото пока не добавлены — скоро здесь появятся первые моменты.
            </p>
          </div>
        ) : (
          <div className="columns-2 gap-3 sm:columns-3 sm:gap-4 lg:columns-4">
            {groups.map((group, i) => (
              <div key={group.id} className="mb-3 break-inside-avoid sm:mb-4">
                <GroupCard group={group} index={i} onOpen={() => openCard(group)} />
              </div>
            ))}
          </div>
        )}
      </div>

      <AnimatePresence>
        {openGroup && (
          <motion.div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <button
              type="button"
              aria-label="Закрыть"
              className="absolute inset-0 bg-ink/55 backdrop-blur-[2px]"
              onClick={closeGroup}
            />
            <motion.div
              initial={{ opacity: 0, y: 40 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 30 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 flex max-h-[92vh] w-full max-w-7xl flex-col overflow-hidden bg-ivory shadow-2xl sm:mx-4 sm:max-h-[90vh]"
            >
              <div className="flex items-start justify-between gap-4 border-b border-sand/70 px-5 py-5 sm:px-8">
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={closeGroup}
                    className="mb-3 inline-flex items-center gap-2 font-sans text-[11px] font-semibold uppercase tracking-[0.2em] text-stone hover:text-ink"
                  >
                    <ChevronLeft className="h-4 w-4" /> Все альбомы
                  </button>
                  <h3 className="font-serif text-3xl font-medium tracking-tight text-ink sm:text-4xl">
                    {openGroup.title || "Альбом"}
                  </h3>
                  <p className="mt-2 font-sans text-[13px] tracking-[0.04em] text-stone">
                    {openGroup.count} {plural(openGroup.count, "файл", "файла", "файлов")}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => { setSelectMode((v) => !v); if (selectMode) clearSelection(); }}
                    className={`inline-flex items-center gap-2 border px-4 py-2.5 font-sans text-[11px] font-semibold uppercase tracking-[0.18em] transition-colors ${
                      selectMode ? "border-ink bg-ink text-ivory" : "border-sand bg-transparent text-ink hover:border-stone"
                    }`}
                  >
                    {selectMode ? <CheckSquare className="h-4 w-4" /> : <Square className="h-4 w-4" />}
                    {selectMode ? "Готово" : "Выбрать"}
                  </button>
                  <button
                    type="button"
                    onClick={closeGroup}
                    className="inline-flex h-10 w-10 items-center justify-center border border-sand text-stone hover:border-stone hover:text-ink"
                    aria-label="Закрыть"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              <div className="overflow-y-auto px-4 py-5 sm:px-8 sm:py-6">
                {items.length === 0 ? (
                  <p className="py-16 text-center font-sans text-[14px] text-stone">В этом альбоме пока нет файлов.</p>
                ) : (
                  <div className="columns-1 gap-4 sm:columns-2 lg:columns-3 xl:columns-4">
                    {items.map((item, index) => (
                      <div key={item.id} className="mb-4 break-inside-avoid">
                        {item.kind === "photo" ? (
                          <PhotoCard
                            item={item}
                            onOpen={() => {
                              if (!selectMode) setLightbox({ items, index });
                              else toggleSelect(item.id);
                            }}
                            selectMode={selectMode}
                            selected={selected.has(item.id)}
                            onToggleSelect={() => toggleSelect(item.id)}
                          />
                        ) : (
                          <VideoCard
                            item={item}
                            index={index}
                            onOpen={() => {
                              if (!selectMode) setLightbox({ items, index });
                              else toggleSelect(item.id);
                            }}
                            selectMode={selectMode}
                            selected={selected.has(item.id)}
                            onToggleSelect={() => toggleSelect(item.id)}
                          />
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-sand/70 px-5 py-4 sm:px-8">
                <div className="font-sans text-[12px] text-stone">
                  {selectMode && selectedInGroup.length > 0 ? `Выбрано: ${selectedInGroup.length}` : "Нажмите на фото для просмотра на весь экран"}
                </div>
                <div className="flex items-center gap-3">
                  {selectMode && (
                    <button type="button" onClick={selectAllInGroup} className="font-sans text-[12px] text-stone underline decoration-sand underline-offset-4 hover:text-ink">
                      Выбрать всё
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleDownloadSelected}
                    className="inline-flex items-center gap-2 bg-ink px-5 py-3 font-sans text-[11px] font-semibold uppercase tracking-[0.18em] text-ivory hover:bg-bark"
                  >
                    <Download className="h-4 w-4" />
                    {selectMode && selectedInGroup.length > 0 ? `Скачать выбранные (${selectedInGroup.length})` : "Скачать альбом"}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <Lightbox
        items={lightbox?.items ?? []}
        index={lightbox?.index ?? null}
        onClose={() => setLightbox(null)}
        onIndexChange={(i) => setLightbox((prev) => (prev ? { ...prev, index: i } : null))}
      />
    </section>
  );
}

function GroupCard({ group, index, onOpen }: { group: GalleryGroup; index: number; onOpen: () => void }) {
  const cover = group.cover;
  const photos = group.media.filter((m) => m.kind === "photo").length;
  const videos = group.media.filter((m) => m.kind === "video").length;
  const badge = photos && videos
    ? `${photos} фото · ${videos} видео`
    : videos
      ? `${videos} видео`
      : `${photos} фото`;
  const ratio = cover?.width && cover?.height ? `${cover.width} / ${cover.height}` : null;
  const sizeStyle = ratio ? { aspectRatio: ratio } : undefined;

  return (
    <button
      type="button"
      onClick={onOpen}
      className="group block w-full overflow-hidden border border-sand/70 bg-white text-left transition-shadow duration-300 hover:shadow-[0_12px_32px_rgba(40,34,28,0.12)]"
    >
      <div
        className={`relative w-full overflow-hidden bg-[#EAE3D7] ${!ratio && cover?.kind === "video" ? "aspect-video" : ""}`}
        style={sizeStyle}
      >
        {cover ? (
          cover.kind === "photo" ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={cover.thumbSrc || cover.src}
              alt={group.isSingle ? "" : group.title || "Альбом"}
              loading="eager"
              decoding={index < 6 ? "sync" : "async"}
              fetchPriority={index < 6 ? "high" : "auto"}
              className={
                ratio
                  ? "block h-full w-full object-contain transition-transform duration-700 ease-out group-hover:scale-[1.02]"
                  : "block h-auto w-full transition-transform duration-700 ease-out group-hover:scale-[1.02]"
              }
            />
          ) : cover.thumbSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={cover.thumbSrc}
              alt={group.isSingle ? "" : group.title || "Альбом"}
              loading="eager"
              className={
                ratio
                  ? "block h-full w-full object-contain transition-transform duration-700 ease-out group-hover:scale-[1.02]"
                  : "block h-auto w-full transition-transform duration-700 ease-out group-hover:scale-[1.02]"
              }
            />
          ) : (
            <video
              src={`${cover.src}#t=0.1`}
              className="block h-full w-full object-contain"
              muted
              playsInline
              preload="metadata"
            />
          )
        ) : (
          <div className="flex aspect-[4/3] w-full items-center justify-center text-stone">
            <Images className="h-10 w-10" strokeWidth={1} />
          </div>
        )}

        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 bg-gradient-to-t from-black/45 to-transparent px-3 py-3 opacity-0 transition-opacity duration-300 group-hover:opacity-100">
          <span className="inline-flex items-center gap-1.5 bg-black/45 px-2.5 py-1.5 font-sans text-[10px] font-semibold uppercase tracking-[0.14em] text-white backdrop-blur-sm">
            <Images className="h-3 w-3" />
            {badge}
          </span>
          <span className="font-sans text-[10px] font-semibold uppercase tracking-[0.16em] text-white/90">
            Открыть →
          </span>
        </div>
      </div>

      {!group.isSingle && (
        <div className="flex items-baseline justify-between gap-3 px-3.5 py-3">
          <h3 className="truncate font-serif text-lg font-medium leading-tight tracking-tight text-ink">
            {group.title || "Без названия"}
          </h3>
          <span className="shrink-0 font-sans text-[10px] font-semibold uppercase tracking-[0.14em] text-stone">
            {badge}
          </span>
        </div>
      )}
    </button>
  );
}

function plural(n: number, one: string, few: string, many: string) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 19) return many;
  if (mod10 === 1) return one;
  if (mod10 >= 2 && mod10 <= 4) return few;
  return many;
}
