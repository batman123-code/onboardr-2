"use client";

import { useEffect, useState } from "react";

export interface AdaptivePerf {
  /** User explicitly opted out of motion. */
  reduceMotion: boolean;
  /** Coarse pointer (touch). Skip cursor-follow effects. */
  coarsePointer: boolean;
  /** Likely-low-power device. Skip canvas/3D backgrounds, lower particle counts. */
  lowEnd: boolean;
  /** Narrow viewport (<=768px CSS px). Phones, foldables in narrow mode. */
  narrowViewport: boolean;
  /** Single flag: everything heavy should fall back to a static render. */
  disableHeavy: boolean;
  /** Hydrated on client. SSR returns the conservative defaults so heavy effects opt in, not out. */
  ready: boolean;
}

const SAFE_DEFAULTS: AdaptivePerf = {
  reduceMotion: false,
  coarsePointer: false,
  lowEnd: false,
  narrowViewport: false,
  disableHeavy: false,
  ready: false,
};

/**
 * Detects user motion preferences, pointer type, viewport size, and a coarse
 * "is this a low-end machine" signal so heavy effects (canvas backgrounds, 3D,
 * shaders, blur stacks) can downgrade gracefully without a config knob per
 * consumer.
 *
 * `disableHeavy` is the single flag every expensive component should consult:
 * it's true when ANY of `reduceMotion | coarsePointer | lowEnd | narrowViewport`
 * is true. The rationale: on a phone, even a "high-end" device thermally throttles
 * fast under sustained shader/canvas load, and battery cost is the user-facing
 * issue.
 *
 * Returns conservative defaults during SSR — `ready: false` lets callers wait for
 * the real values before mounting expensive work, so the first paint never includes
 * a render the device can't sustain.
 */
export function useAdaptivePerf(): AdaptivePerf {
  const [state, setState] = useState<AdaptivePerf>(SAFE_DEFAULTS);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const mqMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const mqPointer = window.matchMedia("(pointer: coarse)");
    const mqNarrow = window.matchMedia("(max-width: 768px)");

    type ConnectionLike = { saveData?: boolean; effectiveType?: string };
    type NavigatorWithExtras = Navigator & {
      deviceMemory?: number;
      connection?: ConnectionLike;
    };
    const nav = navigator as NavigatorWithExtras;
    const cores = nav.hardwareConcurrency ?? 8;
    const memory = nav.deviceMemory ?? 8;
    const connection = nav.connection;
    const saveData = connection?.saveData === true;
    const slowNet =
      connection?.effectiveType === "2g" || connection?.effectiveType === "slow-2g";

    const lowEnd = saveData || slowNet || cores <= 4 || memory <= 4;

    const compute = (): AdaptivePerf => {
      const reduceMotion = mqMotion.matches;
      const coarsePointer = mqPointer.matches;
      const narrowViewport = mqNarrow.matches;
      return {
        reduceMotion,
        coarsePointer,
        lowEnd,
        narrowViewport,
        disableHeavy: reduceMotion || coarsePointer || lowEnd || narrowViewport,
        ready: true,
      };
    };

    setState(compute());

    const onChange = () => setState(compute());
    mqMotion.addEventListener("change", onChange);
    mqPointer.addEventListener("change", onChange);
    mqNarrow.addEventListener("change", onChange);
    return () => {
      mqMotion.removeEventListener("change", onChange);
      mqPointer.removeEventListener("change", onChange);
      mqNarrow.removeEventListener("change", onChange);
    };
  }, []);

  return state;
}
