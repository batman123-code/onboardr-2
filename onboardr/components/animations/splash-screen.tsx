"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { OnboardrMark } from "@/components/layout/logo";
import { FloatingPaths } from "@/components/ui/background-paths";

const BOOT_LINES = [
  "INIT  ▸ neural fabric · online",
  "LOAD  ▸ embeddings · 1.4M tokens",
  "MAP   ▸ dependency graph · 18,402 edges",
  "INDEX ▸ symbols · resolved",
  "READY ▸ onboardr operating system",
];

/**
 * Boot splash. Adaptive timing:
 *
 * - First load only (sessionStorage-gated). Subsequent navigations skip.
 * - On `prefers-reduced-motion`: skip entirely. The user already told us they
 *   don't want decorative motion blocking content.
 * - On narrow/touch viewports: cut the duration roughly in half. Phones have
 *   smaller screens and slower paint pipelines — a 3.2s decorative boot is
 *   real lost time on a flaky mobile network.
 * - Desktop: original cinematic timing.
 *
 * SSR returns `visible: true` so the splash paints on hydration; once we read
 * client signals we either dismiss it immediately or run the appropriately
 * short timer.
 */
export function SplashScreen() {
  const [visible, setVisible] = useState(true);
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Already booted in this session → never show again.
    if (sessionStorage.getItem("onboardr-booted") === "1") {
      setVisible(false);
      return;
    }

    // Respect reduced-motion as a hard out: dismiss on next paint, mark booted.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setVisible(false);
      sessionStorage.setItem("onboardr-booted", "1");
      return;
    }

    // Mobile / narrow / touch → shorter boot. Desktop → full cinematic.
    const isNarrow =
      window.matchMedia("(max-width: 768px)").matches ||
      window.matchMedia("(pointer: coarse)").matches;
    const totalDuration = isNarrow ? 1400 : 2400;
    const stepInterval = totalDuration / (BOOT_LINES.length + 1);

    const interval = setInterval(() => {
      setStep((s) => (s < BOOT_LINES.length ? s + 1 : s));
    }, stepInterval);
    const finish = setTimeout(() => {
      setVisible(false);
      sessionStorage.setItem("onboardr-booted", "1");
    }, totalDuration);

    return () => {
      clearInterval(interval);
      clearTimeout(finish);
    };
  }, []);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, filter: "blur(12px)" }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-0 z-[100] flex items-center justify-center overflow-hidden bg-background"
          aria-hidden="true"
        >
          <div className="absolute inset-0 grid-bg opacity-[0.18]" />
          <div className="absolute inset-0 [background:radial-gradient(circle_at_50%_50%,rgba(99,102,241,0.18),transparent_60%)]" />
          {/* FloatingPaths are SVG-only and cheap, keep them. */}
          <div className="pointer-events-none absolute inset-0 opacity-60 [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_75%)]">
            <FloatingPaths position={1} />
            <FloatingPaths position={-1} />
          </div>
          <SplashRings />

          <div className="relative z-10 flex flex-col items-center gap-8 px-6 sm:gap-10">
            <motion.div
              initial={{ opacity: 0, scale: 0.85, filter: "blur(14px)" }}
              animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
              transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
              className="relative"
            >
              <div className="absolute -inset-12 rounded-full conic-glow animate-[border-spin_8s_linear_infinite]" />
              <div className="relative flex items-center gap-4 rounded-full border border-white/10 bg-background/60 px-6 py-3 backdrop-blur-xl">
                <OnboardrMark className="h-7 w-7" />
                <span className="font-display text-2xl font-semibold tracking-tight text-gradient">
                  Onboardr
                </span>
              </div>
            </motion.div>

            <div className="flex w-full max-w-[22rem] flex-col gap-1.5 font-mono text-[11px] text-muted-foreground sm:max-w-96">
              {BOOT_LINES.map((line, i) => (
                <motion.div
                  key={line}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{
                    opacity: i < step ? 1 : 0,
                    x: i < step ? 0 : -8,
                  }}
                  transition={{ duration: 0.3 }}
                  className="flex items-center justify-between"
                >
                  <span className="truncate pr-2">{line}</span>
                  <motion.span
                    initial={{ opacity: 0 }}
                    animate={{ opacity: i < step ? 1 : 0 }}
                    className="text-emerald-300"
                  >
                    ok
                  </motion.span>
                </motion.div>
              ))}
            </div>

            <div className="relative h-px w-full max-w-[22rem] overflow-hidden rounded bg-white/[0.04] sm:max-w-96">
              <motion.div
                initial={{ width: "0%" }}
                animate={{ width: "100%" }}
                transition={{ duration: 2, ease: [0.65, 0, 0.35, 1] }}
                className="absolute inset-y-0 left-0 bg-gradient-to-r from-neural-500 via-plasma-500 to-cyan-glow"
              />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function SplashRings() {
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
      {[0, 1, 2].map((i) => (
        <motion.div
          key={i}
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: [0.6, 1.6], opacity: [0.5, 0] }}
          transition={{
            duration: 2.4,
            repeat: Infinity,
            delay: i * 0.5,
            ease: "easeOut",
          }}
          className="absolute h-60 w-60 rounded-full border border-white/10 sm:h-[420px] sm:w-[420px]"
        />
      ))}
    </div>
  );
}
