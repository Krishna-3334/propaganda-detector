/**
 * Host for a WebGL scene. Contains no Three.js itself: the scene is a lazily imported component, so the
 * 3D bundle is downloaded only when a scene is about to be shown on a device that can run it.
 *
 * The frame
 *  - shows a static fallback until the scene has drawn its first frame, and permanently when 3D is off or fails;
 *  - mounts the scene only when it is near the viewport, and tells it to stop rendering when it scrolls away
 *    or the tab is hidden;
 *  - never takes pointer events, so the canvas cannot trap scrolling or touch.
 */
import type { ComponentType, LazyExoticComponent, MutableRefObject, ReactNode } from "react";
import { Component, Suspense, useEffect, useRef, useState } from "react";
import { cx } from "../lib/util";
import type { Tier } from "./capability";
import { useTier } from "./capability";

export interface SceneProps<D = undefined> {
  tier: Exclude<Tier, "off">;
  /** False while the scene is off-screen or the tab is hidden: stop the render loop. */
  active: boolean;
  /** Call once the first frame is on screen. */
  onReady: () => void;
  /** Pointer position in the window, each axis in [-1, 1]. Read inside the render loop. */
  pointer: MutableRefObject<{ x: number; y: number }>;
  /** Scroll progress supplied by the page, in [0, 1]. */
  progress?: MutableRefObject<number>;
  data: D;
}

class Boundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onError(); }
  render() { return this.state.failed ? null : this.props.children; }
}

const pointer = { current: { x: 0, y: 0 } };
let pointerUsers = 0;
function onPointer(e: PointerEvent) {
  pointer.current.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.current.y = -((e.clientY / window.innerHeight) * 2 - 1);
}

interface Props<D> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  scene: LazyExoticComponent<ComponentType<SceneProps<any>>>;
  fallback: ReactNode;
  className?: string;
  progress?: MutableRefObject<number>;
  data?: D;
  /** Force the fallback regardless of device, e.g. while a parent is collapsed. */
  disabled?: boolean;
}

export default function SceneFrame<D>({ scene: Scene, fallback, className, progress, data, disabled }: Props<D>) {
  const tier = useTier();
  const host = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [visible, setVisible] = useState(false);
  const [tabVisible, setTabVisible] = useState(true);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const enabled = tier !== "off" && !failed && !disabled;

  useEffect(() => {
    const el = host.current;
    if (!el || !enabled) return;
    const nearIO = new IntersectionObserver(([e]) => { if (e.isIntersecting) setNear(true); }, { rootMargin: "300px" });
    const visIO = new IntersectionObserver(([e]) => setVisible(e.isIntersecting));
    nearIO.observe(el);
    visIO.observe(el);
    const onVis = () => setTabVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVis);
    return () => { nearIO.disconnect(); visIO.disconnect(); document.removeEventListener("visibilitychange", onVis); };
  }, [enabled]);

  useEffect(() => {
    if (!enabled || tier === "still") return;
    if (pointerUsers++ === 0) window.addEventListener("pointermove", onPointer, { passive: true });
    return () => { if (--pointerUsers === 0) window.removeEventListener("pointermove", onPointer); };
  }, [enabled, tier]);

  useEffect(() => { if (!enabled) setReady(false); }, [enabled]);

  return (
    <div ref={host} className={cx("pointer-events-none relative", className)} aria-hidden data-scene={enabled && ready ? "webgl" : "fallback"} data-tier={tier}>
      <div className={cx("absolute inset-0 transition-opacity duration-1000", enabled && ready ? "opacity-0" : "opacity-100")}>{fallback}</div>
      {enabled && near && (
        <Boundary onError={() => setFailed(true)}>
          <Suspense fallback={null}>
            <div className={cx("absolute inset-0 transition-opacity duration-1000", ready ? "opacity-100" : "opacity-0")}>
              <Scene tier={tier as Exclude<Tier, "off">} active={visible && tabVisible} onReady={() => setReady(true)} pointer={pointer} progress={progress} data={data} />
            </div>
          </Suspense>
        </Boundary>
      )}
    </div>
  );
}
