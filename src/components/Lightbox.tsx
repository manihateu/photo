"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, type PanInfo } from "framer-motion";
import { Check, ChevronLeft, ChevronRight, Download, X } from "lucide-react";
import type { MediaItem } from "@/lib/types";
import { prettyFileName, triggerDownload } from "@/lib/download";

export default function Lightbox({
  items,
  index,
  onClose,
  onIndexChange,
}: {
  items: MediaItem[];
  index: number | null;
  onClose: () => void;
  onIndexChange: (i: number) => void;
}) {
  const open = index !== null && items.length > 0;
  const item = open && index !== null ? items[index] : null;
  const [dir, setDir] = useState(1);
  const [saved, setSaved] = useState(false);
  const savedTimer = useRef<number>(0);

  const navigate = useCallback(
    (dirValue: number) => {
      if (index === null || items.length === 0) return;
      setDir(dirValue);
      onIndexChange((index + dirValue + items.length) % items.length);
    },
    [index, items.length, onIndexChange],
  );

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") navigate(1);
      else if (e.key === "ArrowLeft") navigate(-1);
    };
    window.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, navigate, onClose]);

  useEffect(() => {
    if (!open || index === null) return;
    const n = items.length;
    const neighbors = [(index + 1) % n, (index - 1 + n) % n];
    for (const i of neighbors) {
      const it = items[i];
      if (it && it.kind === "photo") {
        const img = new window.Image();
        img.src = it.src;
      }
    }
  }, [open, index, items]);

  useEffect(() => () => window.clearTimeout(savedTimer.current), []);

  const handleDownload = () => {
    if (!item) return;
    triggerDownload(item.src);
    setSaved(true);
    window.clearTimeout(savedTimer.current);
    savedTimer.current = window.setTimeout(() => setSaved(false), 1800);
  };

  const onDragEnd = (_: unknown, info: PanInfo) => {
    const swipe = info.offset.x + info.velocity.x * 0.2;
    if (swipe < -80) navigate(1);
    else if (swipe > 80) navigate(-1);
  };

  return (
    <AnimatePresence>
      {open && item && index !== null && (
        <motion.div
          className="fixed inset-0 z-[70] flex flex-col bg-[#141210]/[0.97]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          role="dialog"
          aria-modal="true"
          aria-label="Просмотр медиа"
        >
          <div className="relative z-20 flex items-center justify-between gap-4 px-4 py-4 text-white/90 sm:px-6">
            <div className="min-w-0">
              <p className="truncate font-sans text-[13px] tracking-[0.04em] text-white/85">
                {prettyFileName(item.filename)}
              </p>
              <p className="mt-1 font-sans text-[11px] tracking-[0.2em] text-white/45 tabular-nums">
                {index + 1} / {items.length}
              </p>
            </div>
            <div className="flex items-center gap-1 sm:gap-2">
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex h-11 items-center gap-2 px-3 font-sans text-[11px] font-semibold uppercase tracking-[0.18em] text-white/80 transition-colors hover:text-white"
                aria-label="Скачать"
                title="Скачать"
              >
                {saved ? <Check className="h-4 w-4" strokeWidth={1.5} /> : <Download className="h-4 w-4" strokeWidth={1.5} />}
                <span className="hidden sm:inline">{saved ? "Скачивается" : "Скачать"}</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-11 w-11 items-center justify-center text-white/80 transition-colors hover:text-white"
                aria-label="Закрыть"
                title="Закрыть (Esc)"
              >
                <X className="h-5 w-5" strokeWidth={1.3} />
              </button>
            </div>
          </div>

          <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden px-3 pb-5 sm:px-16 sm:pb-8">
            {items.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => navigate(-1)}
                  className="absolute left-2 top-1/2 z-20 hidden h-12 w-12 -translate-y-1/2 items-center justify-center text-white/70 transition-colors hover:text-white sm:inline-flex md:left-4"
                  aria-label="Предыдущее"
                >
                  <ChevronLeft className="h-8 w-8" strokeWidth={1} />
                </button>
                <button
                  type="button"
                  onClick={() => navigate(1)}
                  className="absolute right-2 top-1/2 z-20 hidden h-12 w-12 -translate-y-1/2 items-center justify-center text-white/70 transition-colors hover:text-white sm:inline-flex md:right-4"
                  aria-label="Следующее"
                >
                  <ChevronRight className="h-8 w-8" strokeWidth={1} />
                </button>
              </>
            )}

            <AnimatePresence initial={false} custom={dir} mode="popLayout">
              <motion.div
                key={item.id}
                custom={dir}
                drag={items.length > 1 ? "x" : false}
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.18}
                onDragEnd={onDragEnd}
                initial={{ opacity: 0, x: dir > 0 ? 70 : -70 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: dir > 0 ? -70 : 70 }}
                transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                className="flex h-full w-full items-center justify-center"
              >
                {item.kind === "photo" ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={item.src}
                    alt={prettyFileName(item.filename)}
                    className="max-h-full max-w-full select-none object-contain"
                    draggable={false}
                    decoding="async"
                  />
                ) : (
                  <video
                    src={item.src}
                    className="max-h-full max-w-full outline-none"
                    controls
                    playsInline
                    autoPlay
                    preload="metadata"
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </div>

          {items.length > 1 && (
            <div className="flex items-center justify-center gap-6 pb-5 sm:hidden">
              <button type="button" onClick={() => navigate(-1)} className="inline-flex h-10 w-10 items-center justify-center text-white/75" aria-label="Предыдущее">
                <ChevronLeft className="h-6 w-6" strokeWidth={1.2} />
              </button>
              <span className="font-sans text-[11px] tracking-[0.2em] text-white/45 tabular-nums">{index + 1} / {items.length}</span>
              <button type="button" onClick={() => navigate(1)} className="inline-flex h-10 w-10 items-center justify-center text-white/75" aria-label="Следующее">
                <ChevronRight className="h-6 w-6" strokeWidth={1.2} />
              </button>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
