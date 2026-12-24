"use client";

import { useEffect } from "react";

export default function useDragAutoScroll(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const EDGE = 140;
    const MAX_SPEED = 26;
    let raf = 0;
    let speed = 0;
    let target: HTMLElement | Window = window;

    const onDragOver = (e: DragEvent) => {
      if (e.dataTransfer?.types?.includes("application/x-wedding-order")) {
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
      }
      const under = document.elementFromPoint(e.clientX, e.clientY);
      let el = under as HTMLElement | null;
      let found: HTMLElement | Window = window;
      while (el) {
        const cs = getComputedStyle(el);
        if ((cs.overflowY === "auto" || cs.overflowY === "scroll") && el.scrollHeight > el.clientHeight + 4) {
          found = el;
          break;
        }
        el = el.parentElement;
      }
      target = found;
      const rect = found === window
        ? { top: 0, bottom: window.innerHeight }
        : (found as HTMLElement).getBoundingClientRect();
      const fromTop = e.clientY - rect.top;
      const fromBottom = rect.bottom - e.clientY;
      if (fromTop < EDGE) speed = -Math.ceil(((EDGE - fromTop) / EDGE) * MAX_SPEED);
      else if (fromBottom < EDGE) speed = Math.ceil(((EDGE - fromBottom) / EDGE) * MAX_SPEED);
      else speed = 0;
    };

    const stop = () => { speed = 0; };
    const tick = () => {
      if (speed !== 0) {
        if (target === window) window.scrollBy(0, speed);
        else (target as HTMLElement).scrollTop += speed;
      }
      raf = requestAnimationFrame(tick);
    };

    window.addEventListener("dragover", onDragOver, true);
    window.addEventListener("drop", stop, true);
    window.addEventListener("dragend", stop, true);
    raf = requestAnimationFrame(tick);
    return () => {
      window.removeEventListener("dragover", onDragOver, true);
      window.removeEventListener("drop", stop, true);
      window.removeEventListener("dragend", stop, true);
      cancelAnimationFrame(raf);
    };
  }, [active]);
}
