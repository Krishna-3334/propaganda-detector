import { motion, useMotionValue, useSpring, useTransform } from "framer-motion";
import type { MouseEvent as ReactMouseEvent, ReactNode } from "react";
import { cx, usePrefs } from "../../lib/util";

interface TiltCardProps {
  children: ReactNode;
  className?: string;
  maxTilt?: number;
  glow?: boolean;
}

/**
 * 3D interactive tilt container with dynamic perspective and specular glare.
 * Automatically flattens and disables motion when reduced motion is requested.
 */
export function TiltCard({ children, className, maxTilt = 10, glow = true }: TiltCardProps) {
  const prefs = usePrefs();
  const x = useMotionValue(0.5);
  const y = useMotionValue(0.5);

  const rotateX = useSpring(useTransform(y, [0, 1], [maxTilt, -maxTilt]), { damping: 20, stiffness: 220 });
  const rotateY = useSpring(useTransform(x, [0, 1], [-maxTilt, maxTilt]), { damping: 20, stiffness: 220 });
  const glareX = useTransform(x, [0, 1], ["0%", "100%"]);
  const glareY = useTransform(y, [0, 1], ["0%", "100%"]);

  if (prefs.reduceMotion) {
    return <div className={className}>{children}</div>;
  }

  function handleMouseMove(e: ReactMouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width && rect.height) {
      x.set((e.clientX - rect.left) / rect.width);
      y.set((e.clientY - rect.top) / rect.height);
    }
  }

  function handleMouseLeave() {
    x.set(0.5);
    y.set(0.5);
  }

  return (
    <div style={{ perspective: 1200 }} className="relative">
      <motion.div
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={{
          rotateX,
          rotateY,
          transformStyle: "preserve-3d",
        }}
        className={cx(
          "relative overflow-hidden rounded-[2px] transition-shadow duration-300",
          "hover:shadow-[0_22px_45px_-12px_rgba(0,0,0,0.5),0_0_24px_-4px_var(--color-bronze-400)]",
          className
        )}
      >
        <div style={{ transform: "translateZ(18px)" }} className="relative z-10 size-full">
          {children}
        </div>

        {glow && (
          <motion.div
            aria-hidden
            className="pointer-events-none absolute -inset-full z-20 opacity-0 transition-opacity duration-300 group-hover:opacity-100 hover:opacity-100"
            style={{
              background: useTransform(
                [glareX, glareY],
                ([gx, gy]) =>
                  `radial-gradient(circle 320px at ${gx} ${gy}, rgba(255,255,255,0.08), transparent 75%)`
              ),
            }}
          />
        )}
      </motion.div>
    </div>
  );
}

/** 3D floating orb or interactive depth badge */
export function DepthBadge({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cx(
        "relative inline-flex items-center gap-2 rounded-[2px] border border-graphite-600 bg-graphite-800/80 px-3 py-1.5 backdrop-blur-md",
        "shadow-[0_4px_12px_rgba(0,0,0,0.25),inset_0_1px_1px_rgba(255,255,255,0.12)]",
        className
      )}
    >
      {children}
    </div>
  );
}
