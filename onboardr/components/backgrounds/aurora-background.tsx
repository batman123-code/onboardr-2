"use client";

import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { useAdaptivePerf } from "@/hooks/use-adaptive-perf";

interface AuroraBackgroundProps {
  className?: string;
  intensity?: "soft" | "default" | "strong";
}

/**
 * Three overlapping radial glows that drift indefinitely. On mobile / reduced-motion
 * the motion layer is replaced with static positioning — the gradients look identical
 * to a still frame of the animation, but cost zero per-frame compositor work.
 *
 * `blur-3xl` is the visual but expensive bit; we keep it on the static version too
 * because globals.css already drops `backdrop-blur-3xl` to a cheap radius on coarse
 * pointers, and a single `filter: blur` on a position:absolute element composites
 * once per layer change, not per frame.
 */
export function AuroraBackground({
  className,
  intensity = "default",
}: AuroraBackgroundProps) {
  const opacity = intensity === "soft" ? 0.4 : intensity === "strong" ? 0.85 : 0.6;
  const perf = useAdaptivePerf();
  const animate = perf.ready && !perf.disableHeavy;

  return (
    <div
      className={cn(
        "pointer-events-none absolute inset-0 overflow-hidden",
        className
      )}
      aria-hidden
    >
      <Blob
        animate={animate}
        from={{ x: "-10%", y: "-8%" }}
        to={{ x: "12%", y: "8%" }}
        duration={22}
        opacity={opacity}
        className="-top-1/3 left-1/3 h-[60vh] w-[60vh] bg-[radial-gradient(closest-side,rgba(99,102,241,0.55),transparent)]"
      />
      <Blob
        animate={animate}
        from={{ x: "8%", y: "6%" }}
        to={{ x: "-12%", y: "-6%" }}
        duration={26}
        opacity={opacity}
        className="-bottom-1/3 right-0 h-[55vh] w-[55vh] bg-[radial-gradient(closest-side,rgba(217,70,239,0.45),transparent)]"
      />
      <Blob
        animate={animate}
        from={{ x: "-6%", y: "10%" }}
        to={{ x: "10%", y: "-10%" }}
        duration={30}
        opacity={opacity * 0.85}
        className="-bottom-1/4 left-0 h-[45vh] w-[45vh] bg-[radial-gradient(closest-side,rgba(34,211,238,0.4),transparent)]"
      />
      <div className="absolute inset-0 bg-background/30" />
      <div className="absolute inset-0 noise" />
    </div>
  );
}

interface BlobProps {
  animate: boolean;
  from: { x: string; y: string };
  to: { x: string; y: string };
  duration: number;
  opacity: number;
  className: string;
}

function Blob({ animate, from, to, duration, opacity, className }: BlobProps) {
  const common = `absolute rounded-full blur-3xl ${className}`;
  if (!animate) {
    // Park the blob at the midpoint of its animation range — looks like a still
    // frame of the loop, but no motion.div, no rAF, no compositor churn.
    return (
      <div
        className={common}
        style={{
          opacity,
          transform: `translate(${from.x}, ${from.y})`,
        }}
      />
    );
  }
  return (
    <motion.div
      animate={{ x: [from.x, to.x, from.x], y: [from.y, to.y, from.y] }}
      transition={{ duration, ease: "easeInOut", repeat: Infinity }}
      style={{ opacity }}
      className={common}
    />
  );
}
