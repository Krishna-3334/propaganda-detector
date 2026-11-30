import { ArrowRight, ChevronDown, Loader2 } from "lucide-react";
import type { ButtonHTMLAttributes, InputHTMLAttributes, PointerEvent, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { forwardRef, useId } from "react";
import { Link } from "react-router-dom";
import { useReducedMotion } from "../../three/capability";
import { cx } from "../../lib/util";

/* ---- Button (Figma: Button · Variant × State with enhanced 3D tactile feedback) ---------------------------- */
type Variant = "primary" | "secondary" | "ghost";
const base = "label-caps inline-flex items-center justify-center gap-3 transition-all duration-200 disabled:opacity-40 select-none active:translate-y-[1px]";
const variants: Record<Variant, string> = {
  primary: "min-h-12 px-7 bg-bronze-400 text-ink-950 shadow-[0_4px_14px_rgba(0,0,0,0.25),inset_0_1px_1px_rgba(255,255,255,0.35)] hover:bg-bronze-300 hover:shadow-[0_6px_20px_rgba(191,150,94,0.35),inset_0_1px_1px_rgba(255,255,255,0.45)] hover:-translate-y-0.5 disabled:hover:translate-y-0 disabled:hover:bg-bronze-400 disabled:hover:shadow-none",
  secondary: "min-h-12 px-7 border border-graphite-500 bg-graphite-800/40 text-bone-50 shadow-[0_2px_8px_rgba(0,0,0,0.15),inset_0_1px_0_rgba(255,255,255,0.06)] hover:border-bronze-500 hover:bg-graphite-800/80 hover:text-bronze-300 hover:shadow-[0_4px_16px_rgba(0,0,0,0.3)] hover:-translate-y-0.5 disabled:hover:translate-y-0 disabled:hover:border-graphite-500 disabled:hover:text-bone-50",
  ghost: "min-h-11 border-b border-graphite-500 text-bone-50 hover:border-bronze-500 hover:text-bronze-300 hover:-translate-y-0.5",
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  to?: string;
  href?: string;
  loading?: boolean;
  arrow?: boolean;
  full?: boolean;
  icon?: ReactNode;
  /** Drifts slightly toward a mouse cursor while hovered. Off when reduced motion is on. */
  magnetic?: boolean;
}

const MAGNET_X = 0.25;
const MAGNET_Y = 0.35;

function magnetMove(e: PointerEvent<HTMLElement>) {
  if (e.pointerType !== "mouse") return;
  const el = e.currentTarget;
  const r = el.getBoundingClientRect();
  const x = (e.clientX - (r.left + r.width / 2)) * MAGNET_X;
  const y = (e.clientY - (r.top + r.height / 2)) * MAGNET_Y;
  el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
}

function magnetLeave(e: PointerEvent<HTMLElement>) {
  e.currentTarget.style.transform = "";
}

export function Button({ variant = "primary", to, href, loading, arrow = true, full, icon, magnetic, className, children, disabled, ...rest }: ButtonProps) {
  const reduced = useReducedMotion();
  const magnet = magnetic && !reduced && !disabled;
  const cls = cx(base, variants[variant], full && "w-full", className);
  const magnetHandlers = magnet ? { onPointerMove: magnetMove, onPointerLeave: magnetLeave } : {};
  const inner = (
    <>
      {icon}
      <span>{children}</span>
      {loading ? <Loader2 size={14} className="animate-spin" aria-hidden /> : arrow ? <ArrowRight size={14} aria-hidden /> : null}
    </>
  );
  if (to) return <Link to={to} className={cls} {...magnetHandlers}>{inner}</Link>;
  if (href) return <a href={href} className={cls} {...magnetHandlers}>{inner}</a>;
  const { onPointerMove, onPointerLeave, ...buttonRest } = rest;
  return (
    <button type="button" className={cls} disabled={disabled || loading} aria-busy={loading || undefined} {...buttonRest}
      onPointerMove={(e) => { if (magnet) magnetMove(e); onPointerMove?.(e); }}
      onPointerLeave={(e) => { if (magnet) magnetLeave(e); onPointerLeave?.(e); }}>
      {inner}
    </button>
  );
}

/* ---- Tag (Figma: Tag · Tone with subtle dimensional border/glow) ---------------------------------------------- */
type Tone = "neutral" | "accent" | "alert" | "clear";
const tones: Record<Tone, string> = {
  neutral: "border border-graphite-600 bg-graphite-800/50 text-bone-200 shadow-[0_1px_3px_rgba(0,0,0,0.2)]",
  accent: "border border-bronze-500 bg-bronze-900/60 text-bronze-300 shadow-[0_1px_6px_rgba(191,150,94,0.18)]",
  alert: "border border-ember-400/40 bg-ember-900 text-ember-400 shadow-[0_1px_6px_rgba(208,103,75,0.22)]",
  clear: "border border-sage-400/40 bg-sage-900 text-sage-400 shadow-[0_1px_6px_rgba(134,168,146,0.2)]",
};
export function Tag({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={cx("label-caps-s inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 whitespace-nowrap", tones[tone])}>
      <span className="size-[5px] rounded-full bg-current shadow-[0_0_6px_currentColor]" aria-hidden />
      {children}
    </span>
  );
}

/* ---- Toggle ---------------------------------------------------------------- */
export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}
      className="grid h-11 w-12 shrink-0 place-items-center">
      <span className={cx("flex h-[22px] w-10 items-center rounded-full p-[3px] shadow-inner transition-colors duration-200", checked ? "bg-bronze-400 shadow-[0_0_12px_rgba(191,150,94,0.4)]" : "bg-graphite-700")}>
        <span className={cx("size-4 rounded-full shadow-[0_1px_3px_rgba(0,0,0,0.4)] transition-transform duration-200", checked ? "translate-x-[18px] bg-ink-950" : "bg-bone-400")} />
      </span>
    </button>
  );
}

/* ---- Fields (with subtle inset lighting & tactile focus) ------------------------------------------------ */
const fieldCls = "w-full rounded-[2px] border bg-ink-900 px-4 py-3.5 text-[15px] text-bone-50 placeholder:text-bone-600 shadow-[inset_0_1px_3px_rgba(0,0,0,0.25)] transition-all duration-200 focus:border-bronze-500 focus:shadow-[inset_0_1px_2px_rgba(0,0,0,0.3),0_0_12px_rgba(191,150,94,0.2)] focus:outline-none disabled:opacity-60";

function FieldShell({ id, label, error, hint, children }: { id: string; label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="label-caps-s text-bone-400">{label}</label>
      {children}
      {error ? <p id={`${id}-msg`} role="alert" className="text-[13px] text-ember-400">{error}</p> : hint ? <p id={`${id}-msg`} className="text-[13px] text-bone-400">{hint}</p> : null}
    </div>
  );
}

interface InputProps extends InputHTMLAttributes<HTMLInputElement> { label: string; error?: string; hint?: string }
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ label, error, hint, className, ...rest }, ref) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} error={error} hint={hint}>
      <input ref={ref} id={id} aria-invalid={!!error || undefined} aria-describedby={error || hint ? `${id}-msg` : undefined}
        className={cx(fieldCls, error ? "border-ember-400" : "border-graphite-600", className)} {...rest} />
    </FieldShell>
  );
});

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> { label: string; error?: string }
export function Textarea({ label, error, className, ...rest }: TextareaProps) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} error={error}>
      <textarea id={id} className={cx(fieldCls, "min-h-56 resize-y p-6 text-[17px] leading-relaxed font-light", error ? "border-ember-400" : "border-graphite-600", className)} {...rest} />
    </FieldShell>
  );
}

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> { label: string; options: { value: string; label: string }[] }
export function Select({ label, options, className, ...rest }: SelectProps) {
  const id = useId();
  return (
    <FieldShell id={id} label={label}>
      <div className="relative">
        <select id={id} className={cx(fieldCls, "appearance-none border-graphite-600 pr-11", className)} {...rest}>
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <ChevronDown size={16} className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-bone-400" aria-hidden />
      </div>
    </FieldShell>
  );
}

/* ---- Tabs ------------------------------------------------------------------ */
export function Tabs<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="flex flex-wrap gap-x-8 gap-y-1">
      {options.map((o) => (
        <button key={o.value} type="button" role="tab" aria-selected={o.value === value} onClick={() => onChange(o.value)}
          className={cx("min-h-11 border-b pb-2 text-sm font-medium transition-all duration-200", o.value === value ? "border-bronze-400 text-bone-50 shadow-[0_1px_8px_rgba(191,150,94,0.3)]" : "border-transparent text-bone-400 hover:text-bone-50")}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ---- Panel (editorial section: rule + caps label, elevated backdrop card option) ----------------- */
export function Panel({ title, meta, children, className }: { title: string; meta?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx("min-w-0 border-t border-graphite-500 pt-5", className)}>
      <header className="mb-6 flex items-baseline justify-between gap-4">
        <h2 className="label-caps min-w-0 text-bone-200">{title}</h2>
        {meta ? <span className="data-m min-w-0 text-right text-bone-400 md:shrink-0">{meta}</span> : null}
      </header>
      {children}
    </section>
  );
}

export function Metric({ label, value, note }: { label: string; value: ReactNode; note?: ReactNode }) {
  return (
    <div className="group min-w-0 border-t border-graphite-600 pt-6 transition-all duration-200 hover:-translate-y-0.5">
      <p className="label-caps-s text-bone-400">{label}</p>
      <p className="display-l mt-4 text-bone-50 drop-shadow-[0_2px_10px_rgba(0,0,0,0.35)]">{value}</p>
      {note ? <p className="data-m mt-4 text-bronze-300">{note}</p> : null}
    </div>
  );
}

export function PageHeader({ kicker, title, note, action }: { kicker: string; title: string; note?: string; action?: ReactNode }) {
  return (
    <header className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        <p className="label-caps text-bronze-300 drop-shadow-[0_1px_4px_rgba(191,150,94,0.25)]">{kicker}</p>
        <h1 className="display-l mt-4 max-w-[760px] text-balance drop-shadow-[0_4px_16px_rgba(0,0,0,0.35)]">{title}</h1>
        {note ? <p className="mt-4 max-w-[560px] text-bone-400">{note}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </header>
  );
}

/* ---- States ---------------------------------------------------------------- */
export function Loading({ label = "Loading" }: { label?: string }) {
  return (
    <div role="status" className="flex items-center gap-3 py-10 text-bone-400">
      <Loader2 size={16} className="animate-spin text-bronze-300" aria-hidden />
      <span className="label-caps-s">{label}</span>
    </div>
  );
}

export function Notice({ tone = "alert", title, children, action }: { tone?: "alert" | "accent"; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div role={tone === "alert" ? "alert" : "status"} className={cx("border-l py-1 pl-5 shadow-[inset_1px_0_8px_rgba(0,0,0,0.15)]", tone === "alert" ? "border-ember-400 shadow-[0_0_12px_rgba(208,103,75,0.15)]" : "border-bronze-500 shadow-[0_0_12px_rgba(191,150,94,0.15)]")}>
      <p className={cx("label-caps", tone === "alert" ? "text-ember-400" : "text-bronze-300")}>{title}</p>
      {children ? <div className="mt-2 max-w-[60ch] text-bone-200">{children}</div> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="py-10">
      <p className="display-s text-bone-200">{title}</p>
      {children ? <p className="mt-3 max-w-[52ch] text-bone-400">{children}</p> : null}
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  );
}

export function KeyValue({ k, v }: { k: string; v: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-6 border-b border-graphite-700 py-3 transition-colors duration-150 hover:bg-graphite-800/30">
      <dt className="text-[13px] text-bone-400">{k}</dt>
      <dd className="data-m min-w-0 text-right break-words text-bone-50">{v}</dd>
    </div>
  );
}
