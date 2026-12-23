"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

type ColumnRule = { minWidth: number; count: number };

const DEFAULT_RULES: ColumnRule[] = [
  { minWidth: 0, count: 2 },
  { minWidth: 640, count: 3 },
  { minWidth: 1024, count: 4 },
];

const clampRatio = (r: number) => Math.max(0.25, Math.min(4, Number.isFinite(r) && r > 0 ? r : 4 / 3));

export default function JustifiedRows<T>({
  items,
  getRatio,
  renderItem,
  keyOf,
  rules = DEFAULT_RULES,
  gap = 0,
  className = "",
}: {
  items: T[];
  getRatio: (item: T) => number;
  renderItem: (item: T, index: number, style: CSSProperties) => ReactNode;
  keyOf: (item: T, index: number) => string;
  rules?: ColumnRule[];
  gap?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setWidth(el.getBoundingClientRect().width);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const measured = width > 0;
  const cols = measured
    ? [...rules].reverse().find((r) => width >= r.minWidth)?.count ?? rules[0].count
    : rules[rules.length - 1].count;
  const effWidth = Math.max(1, width - gap * (cols - 1));

  const rows: { start: number; indices: number[]; height: number }[] = [];
  for (let start = 0; start < items.length; start += cols) {
    const indices: number[] = [];
    let sum = 0;
    for (let i = start; i < Math.min(start + cols, items.length); i++) {
      indices.push(i);
      sum += clampRatio(getRatio(items[i]));
    }
    const full = effWidth / sum;
    const partial = indices.length < cols;
    const height = partial ? Math.min(full, effWidth / cols / 1.25) : full;
    rows.push({ start, indices, height });
  }

  return (
    <div ref={ref} className={className}>
      {rows.map((row) => (
        <div key={row.start} className="flex w-full" style={{ gap }}>
          {row.indices.map((index) => {
            const item = items[index];
            const ratio = clampRatio(getRatio(item));
            const style: CSSProperties = measured
              ? { width: String(row.height * ratio) + "px", flexShrink: 0 }
              : { flex: String(ratio) + " 1 0%", minWidth: 0 };
            return renderItem(item, index, style);
          })}
        </div>
      ))}
    </div>
  );
}
