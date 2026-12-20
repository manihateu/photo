import { wedding } from "@/lib/config";

export default function Footer() {
  return (
    <footer className="relative overflow-hidden bg-ivory pb-12 pt-20">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-40"
        style={{
          background:
            "radial-gradient(50% 100% at 50% 0%, rgba(217, 191, 174, 0.25) 0%, transparent 70%)",
        }}
      />
      <div className="relative mx-auto max-w-3xl px-6 text-center">
        <div className="flex items-center justify-center gap-3 text-gold">
          <span className="h-px w-12 bg-current opacity-50" />
          <span className="text-xs">✦</span>
          <span className="h-px w-12 bg-current opacity-50" />
        </div>
        <p className="mt-6 font-serif text-3xl text-ink">
          С любовью, {wedding.name1} <span className="italic text-gold">и</span>{" "}
          {wedding.name2}
        </p>
        <p className="mt-4 text-sm text-cocoa">
          Делитесь этими кадрами с близкими — они здесь для вас ❤
        </p>
        <p className="mt-10 text-[11px] uppercase tracking-[0.3em] text-cocoa/60">
          {wedding.dateLine} · {wedding.location}
        </p>
      </div>
    </footer>
  );
}
