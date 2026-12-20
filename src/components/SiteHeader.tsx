"use client";

import { useEffect, useState } from "react";
import { wedding } from "@/lib/config";

export default function SiteHeader({ hasHeroPhoto }: { hasHeroPhoto: boolean }) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 48);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const overHero = hasHeroPhoto && !scrolled;

  return (
    <header
      className={`fixed inset-x-0 top-0 z-40 transition-all duration-500 ${
        scrolled
          ? "border-b border-ink/5 bg-ivory/80 backdrop-blur-md"
          : "border-b border-transparent bg-transparent"
      }`}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 sm:px-8">
        <a
          href="#top"
          className={`font-serif text-lg tracking-wide transition-colors ${
            overHero ? "text-ivory" : "text-ink"
          }`}
        >
          {wedding.name1[0]} <span className="text-gold">&amp;</span> {wedding.name2[0]}
        </a>

        <nav
          className={`flex items-center gap-6 text-[11px] font-semibold uppercase tracking-[0.22em] transition-colors sm:gap-8 ${
            overHero ? "text-ivory/80" : "text-cocoa"
          }`}
        >
          <a href="#gallery" className="transition-opacity hover:opacity-60">
            Галерея
          </a>
          <a href="#download" className="transition-opacity hover:opacity-60">
            Скачать
          </a>
          <a href="/admin" className="transition-opacity hover:opacity-60">
            Админка
          </a>
        </nav>
      </div>
    </header>
  );
}
