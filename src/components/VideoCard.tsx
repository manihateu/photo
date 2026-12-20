"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Check, Download, Play } from "lucide-react";
import type { MediaItem } from "@/lib/types";
import { prettyFileName, triggerDownload } from "@/lib/download";

function formatDuration(seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  const s = Math.round(seconds);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}

export default function VideoCard({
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
  const videoRef = useRef<HTMLVideoElement>(null);
  const [duration, setDuration] = useState<number | null>(item.duration);
  const [ratio, setRatio] = useState<number>(16 / 10);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const capture = () => {
      try {
        if (video.readyState >= 2 && video.currentTime < 0.05) video.currentTime = 0.1;
      } catch {}
    };
    const onMeta = () => {
      if (video.videoWidth && video.videoHeight) setRatio(video.videoWidth / video.videoHeight);
      if (Number.isFinite(video.duration)) setDuration(video.duration);
      capture();
    };
    const onSeeked = () => setReady(true);
    video.addEventListener("loadedmetadata", onMeta);
    video.addEventListener("seeked", onSeeked);
    if (video.readyState >= 1) onMeta();
    return () => {
      video.removeEventListener("loadedmetadata", onMeta);
      video.removeEventListener("seeked", onSeeked);
    };
  }, []);

  const label = formatDuration(duration ?? 0);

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
        className="relative block w-full overflow-hidden bg-[#1f1b18] text-left"
        style={{ aspectRatio: String(ratio) }}
        aria-label={`Открыть видео ${prettyFileName(item.filename)}`}
      >
        <video
          ref={videoRef}
          src={`${item.src}#t=0.1`}
          preload="metadata"
          muted
          playsInline
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-[900ms] ease-out group-hover:scale-[1.02]"
          style={{ opacity: ready ? 1 : 0.6, transition: "opacity 500ms ease, transform 900ms ease" }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-black/10" />
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full border border-white/55 bg-black/20 text-white backdrop-blur-[2px] transition-transform duration-500 group-hover:scale-110">
            <Play className="ml-0.5 h-5 w-5 fill-current" strokeWidth={1} />
          </span>
        </div>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 p-4">
          <span className="truncate font-sans text-[11px] tracking-[0.04em] text-white/90">{prettyFileName(item.filename)}</span>
          {label && <span className="shrink-0 font-sans text-[11px] tracking-[0.12em] text-white/85 tabular-nums">{label}</span>}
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
