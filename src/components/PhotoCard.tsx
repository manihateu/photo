"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Check, Download } from "lucide-react";
import type { MediaItem } from "@/lib/types";
import { prettyFileName, triggerDownload } from "@/lib/download";

export default function PhotoCard({
  item,
  index,
  onOpen,
  selectMode,
  selected,
  onToggleSelect,
}: {
  item: MediaItem;
  index: number;
  onOpen: () => void;
  selectMode: boolean;
  selected: boolean;
  onToggleSelect: () => void;
}) {
  const [loaded, setLoaded] = useState(false);

  return (
    <motion.figure
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.7, delay: Math.min(index * 0.04, 0.5), ease: [0.22, 1, 0.36, 1] }}
      className="group relative"
    >
      <button
        type="button"
        onClick={() => (selectMode ? onToggleSelect() : onOpen())}
        className="relative block w-full overflow-hidden bg-[#ddd5c8] text-left"
        style={{ aspectRatio: `${item.width || 4} / ${item.height || 5}` }}
        aria-label={`Открыть фото ${prettyFileName(item.filename)}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={item.src}
          alt={prettyFileName(item.filename)}
          loading="lazy"
          decoding="async"
          onLoad={() => setLoaded(true)}
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-[900ms] ease-out group-hover:scale-[1.025]"
          style={{ opacity: loaded ? 1 : 0, transitionProperty: "transform, opacity", transitionDuration: "900ms, 500ms" }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 p-4 opacity-0 transition-opacity duration-500 group-hover:opacity-100">
          <span className="truncate font-sans text-[11px] tracking-[0.04em] text-white/90">
            {prettyFileName(item.filename)}
          </span>
        </div>
        <span
          className={`absolute left-3 top-3 flex h-7 w-7 items-center justify-center border transition-all duration-300 ${
            selected ? "border-white bg-white text-ink" : selectMode ? "border-white/80 bg-black/10 text-transparent backdrop-blur-[2px]" : "border-white/0 bg-transparent text-transparent group-hover:border-white/70 group-hover:bg-black/10"
          }`}
          aria-hidden="true"
        >
          <Check className="h-4 w-4" strokeWidth={1.8} />
        </span>
      </button>

      {!selectMode && (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); triggerDownload(item.src); }}
          className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center bg-black/25 text-white opacity-100 backdrop-blur-sm transition-all duration-300 hover:bg-black/45 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100"
          aria-label={`Скачать ${item.filename}`}
          title="Скачать"
        >
          <Download className="h-4 w-4" strokeWidth={1.5} />
        </button>
      )}
    </motion.figure>
  );
}
