"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

type ColumnRule = { minWidth: number; count: number; padding: number };

const DEFAULT_RULES: ColumnRule[] = [
  { minWidth: 0, count: 2, padding: 12 },
  { minWidth: 640, count: 3, padding: 20 },
  { minWidth: 1024, count: 4, padding: 32 },
];

const clampRatio = (r: number) => Math.max(0.25, Math.min(4, Number.isFinite(r) && r > 0 ? r : 4 / 3));

export default function MasonryGrid<T>({
  items,
  getRatio,
  renderItem,
  keyOf,
  gap = 4,
  rules = DEFAULT_RULES,
  className = "",
}: {
  items: T[];
  getRatio: (item: T) => number;
  renderItem: (item: T, index: number) => ReactNode;
  keyOf: (item: T, index: number) => string;
  gap?: number;
  rules?: ColumnRule[];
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
  const rule = measured
    ? [...rules].reverse().find((r) => width >= r.minWidth) ?? rules[0]
    : rules[rules.length - 1];
  const cols = rule.count;
  const colWidth = Math.max(1, (width - rule.padding * 2 - gap * (cols - 1)) / cols);
  const heights = new Array<number>(cols).fill(0);
  const placed = items.map((item, index) => {
    let col = 0;
    for (let c = 1; c < cols; c++) if (heights[c] < heights[col]) col = c;
    const ratio = clampRatio(getRatio(item));
    const left = rule.padding + col * (colWidth + gap);
    const top = heights[col];
    const height = colWidth / ratio;
    heights[col] = top + height + gap;
    return { item, index, left, top, height };
  });
  const totalHeight = Math.max(0, ...heights) - (items.length > 0 ? gap : 0);

  return (
    <div ref={ref} className={className}>
      {measured ? (
        <div className="relative w-full" style={{ height: String(totalHeight) + "px" }}>
          {placed.map((p) => (
            <div
              key={keyOf(p.item, p.index)}
              className="absolute"
              style={{
                left: String(p.left) + "px",
                top: String(p.top) + "px",
                width: String(colWidth) + "px",
                height: String(p.height) + "px",
              }}
            >
              {renderItem(p.item, p.index)}
            </div>
          ))}
        </div>
      ) : (
        <div
          className="grid"
          style={{
            gridTemplateColumns: "repeat(" + cols + ", minmax(0, 1fr))",
            gap: String(gap) + "px",
            padding: "0 " + rule.padding + "px",
          }}
        >
          {items.map((item, index) => (
            <div key={keyOf(item, index)}>{renderItem(item, index)}</div>
          ))}
        </div>
      )}
    </div>
  );
}
