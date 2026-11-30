import { motion } from "framer-motion";
import type { ReactNode } from "react";
import type { Span } from "../../lib/types";
import { cx, fmt } from "../../lib/util";

const EASE = [0.22, 1, 0.36, 1] as const;

/** Thin labelled bar. `max` is the value that fills the track (1 for probabilities). */
export function ScoreBar({ label, value, max = 1, display, tone = "accent", sub }: { label: string; value: number; max?: number; display?: string; tone?: "accent" | "deep"; sub?: ReactNode }) {
  const ratio = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-4">
        <span className="min-w-0 text-[13px] text-bone-200">{label}</span>
        <span className={cx("data-m shrink-0", value > 0 ? "text-bone-50" : "text-bone-400")}>{display ?? fmt.score(value)}</span>
      </div>
      <div className="mt-2.5 h-0.5 bg-graphite-600" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Number(value.toFixed(3))}>
        <motion.div className={cx("h-full origin-left", tone === "accent" ? "bg-bronze-400" : "bg-bronze-700")} style={{ width: `${ratio * 100}%` }}
          initial={{ scaleX: 0 }} whileInView={{ scaleX: 1 }} viewport={{ once: true }} transition={{ duration: 0.7, ease: EASE }} />
      </div>
      {sub ? <div className="mt-1.5 text-[12px] text-bone-400">{sub}</div> : null}
    </div>
  );
}

/** Confidence ring. `value` is a probability in [0, 1]. */
export function Ring({ value, size = 148, label }: { value: number; size?: number; label: string }) {
  const r = 46;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`${label}: ${fmt.pct(value)}`}>
      <svg viewBox="0 0 100 100" className="size-full -rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" strokeWidth="3" className="stroke-graphite-600" />
        <motion.circle cx="50" cy="50" r={r} fill="none" strokeWidth="3" className="stroke-bronze-400" strokeDasharray={c}
          initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - Math.max(0, Math.min(1, value))) }} transition={{ duration: 0.9, ease: EASE }} />
      </svg>
      <span className="absolute inset-0 grid place-items-center font-serif leading-none" style={{ fontSize: size * 0.3 }}>{fmt.pct(value)}</span>
    </div>
  );
}

/** Render text with the model-marked fragments underlined. Offsets index into `text`. */
export function Highlighted({ text, spans, enabled = true, className }: { text: string; spans: Span[]; enabled?: boolean; className?: string }) {
  const parts: ReactNode[] = [];
  let pos = 0;
  if (enabled) {
    [...spans].sort((a, b) => a.start - b.start).forEach((sp, i) => {
      const b = Math.max(sp.start, pos);
      if (b >= sp.end) return;
      if (b > pos) parts.push(text.slice(pos, b));
      parts.push(<mark key={i} className="bg-transparent text-bronze-200 underline decoration-bronze-400 decoration-1 underline-offset-[0.18em]">{text.slice(b, sp.end)}</mark>);
      pos = sp.end;
    });
  }
  parts.push(text.slice(pos));
  return <p className={cx("whitespace-pre-wrap break-words text-bone-200", className)}>{parts}</p>;
}

/** Tooltip body shared by the Recharts charts. */
export function ChartTooltip({ active, payload, label, format }: { active?: boolean; payload?: { name?: string; value?: number; color?: string }[]; label?: string | number; format?: (v: number) => string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="border border-graphite-600 bg-graphite-800 px-3 py-2 shadow-xl">
      {label !== undefined ? <p className="label-caps-s mb-1 text-bone-400">{label}</p> : null}
      {payload.map((p, i) => (
        <p key={i} className="data-m flex items-center gap-2 text-bone-50">
          <span className="size-1.5 rounded-full" style={{ background: p.color }} />
          {p.name}: {typeof p.value === "number" ? (format ? format(p.value) : p.value) : "—"}
        </p>
      ))}
    </div>
  );
}

export const chartColors = {
  get bronze() {
    return "var(--chart-primary, #BF965E)";
  },
  get bronzeDeep() {
    return "var(--chart-secondary, #574024)";
  },
  get bone() {
    return "var(--chart-axis, #989287)";
  },
  get grid() {
    return "var(--chart-grid, #1B1F25)";
  },
  get ember() {
    return "var(--color-ember-400, #D0674B)";
  },
};

export const axisTick = {
  fill: "var(--chart-axis, #989287)",
  fontSize: 11,
  fontFamily: "Geist Mono Variable, ui-monospace, monospace",
};

/** Scroll-triggered reveal used on the landing page. */
export function Reveal({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div className={className} initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-10% 0px" }}
      transition={{ duration: 0.8, delay, ease: EASE }}>
      {children}
    </motion.div>
  );
}
