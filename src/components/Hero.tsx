"use client";

import { useRef } from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import { ArrowDown } from "lucide-react";
import { wedding } from "@/lib/config";

type Cover = { id: string; kind: "photo" | "video"; src: string; width: number | null; height: number | null } | null;

export default function Hero({
  cover,
  photosCount,
  videosCount,
  groupsCount,
}: {
  cover: Cover;
  photosCount: number;
  videosCount: number;
  groupsCount: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], ["0%", "22%"]);
  const opacity = useTransform(scrollYProgress, [0, 0.85], [1, 0.15]);
  const imageScale = useTransform(scrollYProgress, [0, 1], [1, 1.08]);

  const hasPhoto = cover?.kind === "photo";

  const scrollToGallery = () => {
    document.getElementById("gallery")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <section id="top" ref={ref} className="relative min-h-svh overflow-hidden">
      {hasPhoto ? (
        <motion.div style={{ y, scale: imageScale }} className="absolute inset-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={cover!.src}
            alt=""
            className="h-full w-full object-cover"
            style={{ objectPosition: "center 38%" }}
            fetchPriority="high"
            decoding="async"
          />
        </motion.div>
      ) : (
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_30%_20%,#e8dcc5_0%,#d9ccb3_35%,#cfc0a3_100%)]" />
      )}

      <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-black/20 to-black/60" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_30%,rgba(0,0,0,0.28))]" />

      <motion.div
        style={{ opacity }}
        className="relative z-10 mx-auto flex min-h-svh max-w-6xl flex-col items-center justify-end px-6 pb-16 pt-32 text-center text-white sm:pb-20"
      >
        <motion.p
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
          className="mb-6 font-sans text-[11px] font-semibold uppercase tracking-[0.35em] text-white/85"
        >
          {wedding.tagline}
        </motion.p>

        <motion.h1
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1.1, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
          className="font-serif text-[clamp(3.2rem,10vw,8.5rem)] font-medium leading-[0.9] tracking-[-0.02em]"
        >
          <span className="block">{wedding.name1}</span>
          <span className="my-3 block font-serif text-[0.38em] font-normal italic tracking-[0.08em] text-white/85 sm:my-4">
            и
          </span>
          <span className="block">{wedding.name2}</span>
        </motion.h1>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 1, delay: 0.55 }}
          className="mt-10 flex items-center gap-4 font-sans text-[11px] font-semibold uppercase tracking-[0.28em] text-white/80"
        >
          <span className="h-px w-10 bg-white/50 sm:w-16" />
          <span>{wedding.dateLine}</span>
          <span className="h-px w-10 bg-white/50 sm:w-16" />
        </motion.div>

        {(photosCount > 0 || videosCount > 0) && (
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 1, delay: 0.8 }}
            className="mt-8 font-sans text-[12px] tracking-[0.16em] text-white/75"
          >
            {[
              groupsCount > 0 ? `${groupsCount} ${plural(groupsCount, "момент", "момента", "моментов")}` : null,
              photosCount > 0 ? `${photosCount} ${plural(photosCount, "фото", "фото", "фото")}` : null,
              videosCount > 0 ? `${videosCount} ${plural(videosCount, "видео", "видео", "видео")}` : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </motion.p>
        )}

        <motion.button
          type="button"
          onClick={scrollToGallery}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 1, delay: 1 }}
          className="mt-14 inline-flex flex-col items-center gap-3 font-sans text-[10px] font-semibold uppercase tracking-[0.28em] text-white/75 transition-colors hover:text-white"
          aria-label="Перейти к галерее"
        >
          <span>Смотреть</span>
          <motion.span
            animate={{ y: [0, 7, 0] }}
            transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
          >
            <ArrowDown className="h-4 w-4" strokeWidth={1.2} />
          </motion.span>
        </motion.button>
      </motion.div>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[var(--color-ivory)] to-transparent" />
    </section>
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
