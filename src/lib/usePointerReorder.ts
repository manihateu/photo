"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

type DragState = {
  key: string;
  pointerId: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  moved: boolean;
  overKey: string | null;
  overRect: DOMRect | null;
};

export default function usePointerReorder({
  kind,
  axis = "x",
  onDrop,
}: {
  kind: string;
  axis?: "x" | "y";
  onDrop: (sourceKey: string, targetKey: string, after: boolean) => void;
}) {
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [overKey, setOverKey] = useState<string | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const timerRef = useRef<number | null>(null);
  const onDropRef = useRef(onDrop);
  onDropRef.current = onDrop;

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const findTarget = useCallback((x: number, y: number) => {
    const el = document.elementFromPoint(x, y) as HTMLElement | null;
    const card = el?.closest<HTMLElement>(`[data-drop-kind="${kind}"]`);
    if (!card) return { key: null as string | null, rect: null as DOMRect | null };
    return { key: card.dataset.dropKey ?? null, rect: card.getBoundingClientRect() };
  }, [kind]);

  const stop = useCallback(() => {
    clearTimer();
    dragRef.current = null;
    setActiveKey(null);
    setOverKey(null);
  }, [clearTimer]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d || e.pointerId !== d.pointerId) return;
      d.x = e.clientX;
      d.y = e.clientY;
      if (!d.moved) {
        if (Math.hypot(d.x - d.startX, d.y - d.startY) < 5) return;
        d.moved = true;
        setActiveKey(d.key);
        clearTimer();
        // HTML5 native drag suspends rAF in Chromium; setInterval keeps running
        // even when the pointer is held still near a viewport edge.
        timerRef.current = window.setInterval(() => {
          const cur = dragRef.current;
          if (!cur || !cur.moved) return;
          const EDGE = 140;
          const MAX_SPEED = 28;
          let scrollTarget: HTMLElement | Window = window;
          let anc = document.elementFromPoint(cur.x, cur.y) as HTMLElement | null;
          while (anc) {
            const cs = getComputedStyle(anc);
            if ((cs.overflowY === "auto" || cs.overflowY === "scroll") && anc.scrollHeight > anc.clientHeight + 4) {
              scrollTarget = anc;
              break;
            }
            anc = anc.parentElement;
          }
          const rect = scrollTarget === window
            ? { top: 0, bottom: window.innerHeight }
            : (scrollTarget as HTMLElement).getBoundingClientRect();
          const fromTop = cur.y - rect.top;
          const fromBottom = rect.bottom - cur.y;
          let speed = 0;
          if (fromTop < EDGE) speed = -Math.ceil(((EDGE - fromTop) / EDGE) * MAX_SPEED);
          else if (fromBottom < EDGE) speed = Math.ceil(((EDGE - fromBottom) / EDGE) * MAX_SPEED);
          if (speed !== 0) {
            if (scrollTarget === window) window.scrollBy(0, speed);
            else (scrollTarget as HTMLElement).scrollTop += speed;
          }
          // Re-evaluate drop target as content scrolls under a stationary pointer.
          const hit = findTarget(cur.x, cur.y);
          const next = hit.key === cur.key ? null : hit.key ?? cur.overKey;
          cur.overKey = next;
          cur.overRect = hit.rect;
          setOverKey((prev) => (prev === next ? prev : next));
        }, 20);
      }
      e.preventDefault();
      const hit = findTarget(d.x, d.y);
      const next = hit.key === d.key ? null : hit.key ?? d.overKey;
      d.overKey = next;
      d.overRect = hit.rect;
      setOverKey((prev) => (prev === next ? prev : next));
    };

    const onUp = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d || e.pointerId !== d.pointerId) return;
      const hit = findTarget(e.clientX, e.clientY);
      const targetKey = hit.key ?? d.overKey;
      const rect = hit.rect ?? d.overRect;
      const after = rect
        ? axis === "y"
          ? e.clientY > rect.top + rect.height / 2
          : e.clientX > rect.left + rect.width / 2
        : false;
      stop();
      if (d.moved && targetKey && targetKey !== d.key) onDropRef.current(d.key, targetKey, after);
    };

    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", stop);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", stop);
    };
  }, [axis, clearTimer, findTarget, stop]);

  useEffect(() => () => clearTimer(), [clearTimer]);

  const dragProps = useCallback((key: string) => ({
    "data-drop-kind": kind,
    "data-drop-key": key,
    onPointerDown: (e: ReactPointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (e.pointerType === "touch") return;
      const el = e.target as HTMLElement;
      const owner = el.closest<HTMLElement>(`[data-drop-kind="${kind}"]`);
      if (!owner || owner.dataset.dropKey !== key) return;
      const control = el.closest("button, a, input, select, textarea");
      if (control && control !== owner) return;
      dragRef.current = {
        key,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        x: e.clientX,
        y: e.clientY,
        moved: false,
        overKey: null,
        overRect: null,
      };
    },
  }), [kind]);

  return { activeKey, overKey, dragProps };
}
