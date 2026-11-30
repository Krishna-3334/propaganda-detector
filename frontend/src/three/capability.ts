/**
 * Decides how much 3D a device gets. Kept free of Three.js imports so it stays in the main bundle
 * and the WebGL code can be loaded only when it will actually run.
 *
 *   full   desktop-class device: complete scenes
 *   lite   tablets, phones and low-core machines: fewer particles and segments, lower pixel ratio
 *   still  reduced motion: the scene renders one frame and does not animate
 *   off    no WebGL or data-saver: the static fallback is shown and no 3D code is downloaded
 */
import { useEffect, useState } from "react";
import { useMedia, usePrefs } from "../lib/util";

export type Tier = "full" | "lite" | "still" | "off";

export interface DeviceFacts { webgl: boolean; reducedMotion: boolean; width: number; cores: number; saveData: boolean }

export function detectTier(d: DeviceFacts): Tier {
  if (!d.webgl || d.saveData) return "off";
  if (d.reducedMotion) return "still";
  if (d.width < 1024 || d.cores <= 4) return "lite";
  return "full";
}

let webglCache: boolean | null = null;
export function hasWebGL(): boolean {
  if (webglCache !== null) return webglCache;
  try {
    const c = document.createElement("canvas");
    webglCache = !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    webglCache = false;
  }
  return webglCache;
}

/** True when motion should be avoided: the operating system setting or the toggle in Settings. */
export function useReducedMotion(): boolean {
  const os = useMedia("(prefers-reduced-motion: reduce)");
  return usePrefs().reduceMotion || os;
}

export function useTier(): Tier {
  const reducedMotion = useReducedMotion();
  const wide = useMedia("(min-width: 64rem)");
  const [facts, setFacts] = useState<{ webgl: boolean; cores: number; saveData: boolean } | null>(null);
  useEffect(() => {
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    setFacts({ webgl: hasWebGL(), cores: navigator.hardwareConcurrency ?? 8, saveData: !!conn?.saveData });
  }, []);
  if (!facts) return "off"; // first paint shows the static fallback; the scene replaces it once the device is known
  return detectTier({ ...facts, reducedMotion, width: wide ? 1280 : 800 });
}

/** Budgets per tier. Scenes read these instead of branching on the tier themselves. */
export const BUDGET = {
  full: { dpr: [1, 1.75] as [number, number], sphereSegments: 64, particles: 1400, arcSamples: 28, packets: 28, latticeNodes: 150 },
  lite: { dpr: [1, 1.25] as [number, number], sphereSegments: 40, particles: 450, arcSamples: 16, packets: 10, latticeNodes: 70 },
  still: { dpr: [1, 1.5] as [number, number], sphereSegments: 64, particles: 900, arcSamples: 24, packets: 0, latticeNodes: 110 },
  off: { dpr: [1, 1] as [number, number], sphereSegments: 0, particles: 0, arcSamples: 0, packets: 0, latticeNodes: 0 },
} satisfies Record<Tier, object>;
