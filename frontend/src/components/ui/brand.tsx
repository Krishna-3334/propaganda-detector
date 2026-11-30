import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { useEffect, useMemo, useRef } from "react";
import { cx } from "../../lib/util";

export function Mark({ size = 30, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={cx("shrink-0 text-bronze-400", className)} aria-hidden>
      <circle cx="16" cy="16" r="14.500" stroke="currentColor" />
      <path d="M4 16c3.200-5.200 7.300-7.800 12-7.800s8.800 2.600 12 7.800c-3.200 5.200-7.300 7.800-12 7.800S7.200 21.200 4 16Z" stroke="currentColor" />
      <circle cx="16" cy="16" r="3.200" fill="currentColor" />
    </svg>
  );
}

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-3" aria-label="Propaganda Intelligence">
      <Mark />
      {!compact && (
        <span className="label-caps flex flex-col leading-[1.35]" aria-hidden>
          <span className="text-bone-50">Propaganda</span>
          <span className="text-bronze-300">Intelligence</span>
        </span>
      )}
    </span>
  );
}

/**
 * Abstract "narrative network": seeded points in a disc, each joined to its nearest neighbours,
 * with a few bronze hubs. Same construction as the Figma hero visual. Decorative only.
 */
export function Network({ seed = 7, count = 120, className, drift = true }: { seed?: number; count?: number; className?: string; drift?: boolean }) {
  const { lines, dots } = useMemo(() => {
    let s = seed;
    const rnd = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
    const pts: [number, number, number][] = [];
    for (let i = 0; i < count; i++) {
      const a = rnd() * Math.PI * 2, r = Math.pow(rnd(), 0.62);
      pts.push([500 + Math.cos(a) * r * 470, 500 + Math.sin(a) * r * 470, rnd()]);
    }
    const ln: { x1: number; y1: number; x2: number; y2: number; hot: boolean }[] = [];
    pts.forEach((p, i) => {
      const near = pts.map((q, j) => [Math.hypot(q[0] - p[0], q[1] - p[1]), j] as const).sort((a, b) => a[0] - b[0]);
      for (let k = 1; k <= 3; k++) {
        const j = near[k][1];
        if (j > i) ln.push({ x1: p[0], y1: p[1], x2: pts[j][0], y2: pts[j][1], hot: p[2] > 0.88 || pts[j][2] > 0.88 });
      }
    });
    return { lines: ln, dots: pts };
  }, [seed, count]);
  return (
    <svg viewBox="0 0 1000 1000" className={cx(drift && "pi-drift", className)} aria-hidden focusable="false">
      {[200, 330, 470].map((r) => <circle key={r} cx="500" cy="500" r={r} fill="none" stroke="#F3EEE4" strokeOpacity="0.07" />)}
      {lines.map((l, i) => <line key={i} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} stroke={l.hot ? "#BF965E" : "#F3EEE4"} strokeOpacity={l.hot ? 0.6 : 0.14} strokeWidth={l.hot ? 1 : 0.75} />)}
      {dots.map((p, i) => {
        const hot = p[2] > 0.88;
        return (
          <g key={i}>
            <circle cx={p[0]} cy={p[1]} r={hot ? 3.5 : 1 + p[2] * 1.6} fill={hot ? "#E6CFA8" : "#F3EEE4"} fillOpacity={hot ? 1 : 0.6} />
            {hot && <circle cx={p[0]} cy={p[1]} r="13" fill="none" stroke="#BF965E" strokeOpacity="0.4" />}
          </g>
        );
      })}
    </svg>
  );
}

/** Modal dialog: closes on Escape and backdrop click, returns focus to the opener. */
export function Modal({ open, onClose, kicker, title, children, actions }: { open: boolean; onClose: () => void; kicker?: string; title: string; children?: ReactNode; actions?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab" && ref.current) {
        const f = ref.current.querySelectorAll<HTMLElement>("button, [href], input, select, textarea");
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    ref.current?.focus();
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; prev?.focus?.(); };
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 grid place-items-end bg-ink-950/80 p-0 backdrop-blur-sm md:place-items-center md:p-6"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
          <motion.div ref={ref} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}
            className="relative max-h-[90dvh] w-full overflow-y-auto border border-graphite-600 bg-graphite-800 p-6 shadow-[0_24px_64px_-12px_rgba(0,0,0,0.5)] outline-none md:w-[520px] md:p-12"
            initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}>
            <button type="button" onClick={onClose} aria-label="Close" className="absolute top-3 right-3 grid size-11 place-items-center text-bone-400 hover:text-bone-50"><X size={18} /></button>
            {kicker ? <p className="label-caps text-bronze-300">{kicker}</p> : null}
            <h2 className="display-m mt-4 pr-8">{title}</h2>
            {children ? <div className="mt-5 text-bone-200">{children}</div> : null}
            {actions ? <div className="mt-8 flex flex-col-reverse gap-4 md:flex-row">{actions}</div> : null}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
