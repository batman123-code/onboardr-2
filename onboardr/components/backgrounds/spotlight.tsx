"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { useAdaptivePerf } from "@/hooks/use-adaptive-perf";

interface SpotlightProps {
  className?: string;
  size?: number;
  color?: string;
}

/**
 * A radial glow that follows the cursor. There's no useful version of this on
 * touch — the "cursor" is the finger, which would just be wherever the user
 * last tapped. Skip entirely on coarse pointers; on desktop, attach the listener
 * with `passive: true` so it can never delay scroll.
 */
export function Spotlight({
  className,
  size = 600,
  color = "rgba(99,102,241,0.18)",
}: SpotlightProps) {
  const ref = useRef<HTMLDivElement>(null);
  const perf = useAdaptivePerf();
  const interactive = perf.ready && !perf.coarsePointer && !perf.reduceMotion;

  useEffect(() => {
    if (!interactive) return;
    const node = ref.current;
    if (!node) return;
    let raf = 0;
    let pendingX = 0;
    let pendingY = 0;
    const apply = () => {
      node.style.setProperty("--mx", `${pendingX}px`);
      node.style.setProperty("--my", `${pendingY}px`);
      raf = 0;
    };
    const onMove = (e: MouseEvent) => {
      const rect = node.getBoundingClientRect();
      pendingX = e.clientX - rect.left;
      pendingY = e.clientY - rect.top;
      // Coalesce to one CSS-var update per frame — multiple mousemoves per
      // frame would otherwise dirty the variable repeatedly and force the
      // browser to recompose every time.
      if (!raf) raf = requestAnimationFrame(apply);
    };
    window.addEventListener("mousemove", onMove, { passive: true });
    return () => {
      window.removeEventListener("mousemove", onMove);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [interactive]);

  return (
    <div
      ref={ref}
      aria-hidden
      className={cn("pointer-events-none absolute inset-0", className)}
      style={{
        background: interactive
          ? `radial-gradient(${size}px circle at var(--mx, 50%) var(--my, 30%), ${color}, transparent 60%)`
          : `radial-gradient(${size}px circle at 50% 30%, ${color}, transparent 60%)`,
      }}
    />
  );
}
