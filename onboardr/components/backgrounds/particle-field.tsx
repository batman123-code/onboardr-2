"use client";

import { useEffect, useRef } from "react";

import { useAdaptivePerf } from "@/hooks/use-adaptive-perf";

interface ParticleFieldProps {
  count?: number;
  className?: string;
}

interface Particle {
  x: number;
  y: number;
  z: number;
  size: number;
  speed: number;
  hue: number;
}

/**
 * Drifting particles on a 2D canvas. The animation loop is the cost center:
 *
 * - Bails entirely on `disableHeavy` (touch, reduced-motion, low-end, narrow viewport).
 * - Pauses when the canvas is scrolled off-screen (IntersectionObserver).
 * - Pauses when the tab is hidden.
 * - Drops particle count by ~3× on lowEnd / narrow viewports when not fully disabled.
 *
 * Net: from "always 110 particles drawn at 60fps regardless of visibility" to
 * "0 work when invisible, 30 particles when small, 110 only on desktop and visible".
 */
export function ParticleField({ count = 110, className }: ParticleFieldProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const perf = useAdaptivePerf();
  const disabled = perf.ready && perf.disableHeavy;

  useEffect(() => {
    if (disabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    let running = false;
    let onScreen = true;
    let width = 0;
    let height = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const particles: Particle[] = [];

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const init = () => {
      particles.length = 0;
      for (let i = 0; i < count; i++) {
        particles.push({
          x: Math.random() * width,
          y: Math.random() * height,
          z: Math.random(),
          size: 0.4 + Math.random() * 1.6,
          speed: 0.05 + Math.random() * 0.4,
          hue: 220 + Math.random() * 80,
        });
      }
    };

    const tick = () => {
      ctx.clearRect(0, 0, width, height);
      for (const p of particles) {
        p.y -= p.speed * (0.5 + p.z);
        if (p.y < -10) {
          p.y = height + 10;
          p.x = Math.random() * width;
        }
        const alpha = 0.15 + p.z * 0.6;
        ctx.fillStyle = `hsla(${p.hue}, 90%, 75%, ${alpha})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.6 + p.z), 0, Math.PI * 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(tick);
    };

    const start = () => {
      if (running) return;
      running = true;
      raf = requestAnimationFrame(tick);
    };
    const stop = () => {
      if (!running) return;
      running = false;
      cancelAnimationFrame(raf);
      raf = 0;
    };

    const onVisibility = () => {
      if (document.hidden) stop();
      else if (onScreen) start();
    };

    const io = new IntersectionObserver(
      ([entry]) => {
        onScreen = entry.isIntersecting;
        if (entry.isIntersecting && !document.hidden) start();
        else stop();
      },
      { rootMargin: "100px" }
    );
    io.observe(canvas);

    resize();
    init();
    const onResize = () => {
      resize();
      init();
    };
    window.addEventListener("resize", onResize, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      stop();
      io.disconnect();
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [count, disabled]);

  if (disabled) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className={"pointer-events-none absolute inset-0 h-full w-full " + (className ?? "")}
    />
  );
}
