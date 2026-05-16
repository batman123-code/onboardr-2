"use client";

import * as React from "react";
import { motion, useInView } from "framer-motion";
import { useRef } from "react";
import { cn } from "@/lib/utils";

interface RevealProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  y?: number;
  /**
   * @deprecated — kept for backwards compat but ignored. Animating `filter: blur`
   * forces a full paint of the element + descendants every frame and was the
   * single largest contributor to scroll jank on this site. We now animate only
   * `opacity` and `transform: translateY()`, both compositor-only.
   */
  blur?: number;
  once?: boolean;
}

/**
 * One-shot enter animation. Uses `whileInView` semantics via `useInView` with
 * `once: true` by default — once an element has animated in, the observer is
 * disconnected and the motion subtree settles to a static DOM node, so a page
 * with 40 Reveals doesn't keep 40 IntersectionObservers alive for the lifetime
 * of the route.
 */
export function Reveal({
  children,
  className,
  delay = 0,
  y = 18,
  once = true,
}: RevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once, margin: "-10% 0px" });

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y }}
      animate={inView ? { opacity: 1, y: 0 } : { opacity: 0, y }}
      transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1], delay }}
      className={cn(className)}
    >
      {children}
    </motion.div>
  );
}

interface RevealStaggerProps {
  children: React.ReactNode;
  className?: string;
  step?: number;
}

export function RevealStagger({ children, className, step = 0.06 }: RevealStaggerProps) {
  const items = React.Children.toArray(children);
  return (
    <div className={className}>
      {items.map((child, i) => (
        <Reveal key={i} delay={i * step}>
          {child}
        </Reveal>
      ))}
    </div>
  );
}
