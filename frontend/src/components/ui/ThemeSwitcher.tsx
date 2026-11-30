import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown, Laptop, Moon, Sun } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { THEME_LIST, type ThemeId, type ThemeSetting } from "../../lib/theme";
import { cx, useTheme } from "../../lib/util";

export function ThemeSwitcher({ compact = false, showLabel = true }: { compact?: boolean; showLabel?: boolean }) {
  const { setting, effectiveTheme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const activeThemeMeta = THEME_LIST.find((t) => t.id === effectiveTheme) ?? THEME_LIST[0];

  const getIcon = () => {
    if (setting === "system") return <Laptop size={14} className="shrink-0 text-bronze-300" />;
    if (effectiveTheme === "clean-light") return <Sun size={14} className="shrink-0 text-bronze-400" />;
    return <Moon size={14} className="shrink-0 text-bronze-300" />;
  };

  return (
    <div ref={containerRef} className="relative inline-block text-left">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Select theme"
        className={cx(
          "group flex items-center gap-2.5 rounded-[2px] border border-graphite-600 bg-ink-900/80 px-3 py-2 text-[13px] text-bone-50 transition-colors duration-200 hover:border-bronze-500 hover:text-bone-50 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-bronze-400",
          compact ? "h-9 px-2.5" : "h-10"
        )}
      >
        <span
          className="flex size-3.5 shrink-0 rounded-full border border-black/20 shadow-xs"
          style={{ backgroundColor: activeThemeMeta.preview.accent }}
          aria-hidden
        />
        {getIcon()}
        {showLabel && (
          <span className="hidden text-xs font-medium tracking-wide sm:inline-block">
            {setting === "system" ? "System" : activeThemeMeta.name}
          </span>
        )}
        <ChevronDown size={13} className={cx("text-bone-400 transition-transform duration-200", open && "rotate-180")} aria-hidden />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
            role="listbox"
            aria-label="Themes"
            className="absolute right-0 z-50 mt-2 w-72 origin-top-right rounded-[2px] border border-graphite-600 bg-graphite-800 p-2 shadow-2xl backdrop-blur-md outline-none"
          >
            <div className="border-b border-graphite-700 px-3 py-2">
              <p className="label-caps-s text-bone-400">Theme Customization</p>
            </div>

            <div className="flex flex-col gap-1 py-1.5">
              {THEME_LIST.map((theme) => {
                const isSelected = setting === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      setTheme(theme.id);
                      setOpen(false);
                    }}
                    className={cx(
                      "group flex w-full items-center justify-between gap-3 rounded-[2px] px-3 py-2.5 text-left transition-colors duration-150",
                      isSelected
                        ? "bg-bronze-900/40 text-bone-50"
                        : "text-bone-200 hover:bg-graphite-700/60 hover:text-bone-50"
                    )}
                  >
                    <div className="flex items-center gap-3">
                      {/* Theme Color Palette Preview */}
                      <div
                        className="flex size-6 shrink-0 items-center justify-center overflow-hidden rounded-full border border-graphite-500 shadow-xs"
                        style={{ backgroundColor: theme.preview.bg }}
                        aria-hidden
                      >
                        <div
                          className="size-3 rounded-full"
                          style={{ backgroundColor: theme.preview.accent }}
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[13px] font-medium leading-none text-bone-50">{theme.name}</p>
                        <p className="mt-1 line-clamp-1 text-[11px] text-bone-400">{theme.description}</p>
                      </div>
                    </div>
                    {isSelected && <Check size={14} className="shrink-0 text-bronze-300" />}
                  </button>
                );
              })}

              {/* System Option */}
              <div className="mt-1 border-t border-graphite-700 pt-1">
                <button
                  type="button"
                  role="option"
                  aria-selected={setting === "system"}
                  onClick={() => {
                    setTheme("system");
                    setOpen(false);
                  }}
                  className={cx(
                    "group flex w-full items-center justify-between gap-3 rounded-[2px] px-3 py-2.5 text-left transition-colors duration-150",
                    setting === "system"
                      ? "bg-bronze-900/40 text-bone-50"
                      : "text-bone-200 hover:bg-graphite-700/60 hover:text-bone-50"
                  )}
                >
                  <div className="flex items-center gap-3">
                    <div className="flex size-6 shrink-0 items-center justify-center rounded-full border border-graphite-500 bg-graphite-700 text-bone-300">
                      <Laptop size={12} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[13px] font-medium leading-none text-bone-50">System Default</p>
                      <p className="mt-1 text-[11px] text-bone-400">Match operating system preference</p>
                    </div>
                  </div>
                  {setting === "system" && <Check size={14} className="shrink-0 text-bronze-300" />}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Theme preview card grid for Settings > Appearance */
export function ThemePreviewGrid() {
  const { setting, setTheme } = useTheme();

  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {THEME_LIST.map((theme) => {
        const isSelected = setting === theme.id;
        return (
          <button
            key={theme.id}
            type="button"
            onClick={() => setTheme(theme.id)}
            aria-pressed={isSelected}
            className={cx(
              "group relative flex flex-col rounded-[2px] border p-4 text-left transition-all duration-200",
              isSelected
                ? "border-bronze-400 bg-bronze-900/20 shadow-sm"
                : "border-graphite-600 bg-ink-900/60 hover:border-graphite-500 hover:bg-graphite-800/40"
            )}
          >
            {/* Visual Mini Mockup */}
            <div
              className="relative mb-3.5 h-20 w-full overflow-hidden rounded-[2px] border border-black/10 p-2 shadow-inner"
              style={{ backgroundColor: theme.preview.bg }}
              aria-hidden
            >
              {/* Header simulation */}
              <div
                className="flex h-3 items-center justify-between border-b pb-1"
                style={{ borderColor: theme.preview.border }}
              >
                <div
                  className="h-1.5 w-8 rounded-xs"
                  style={{ backgroundColor: theme.preview.accent }}
                />
                <div
                  className="h-1.5 w-3 rounded-full"
                  style={{ backgroundColor: theme.preview.border }}
                />
              </div>

              {/* Body layout simulation */}
              <div className="mt-2 flex gap-1.5">
                <div
                  className="h-9 w-5 rounded-xs"
                  style={{ backgroundColor: theme.preview.surface, borderColor: theme.preview.border }}
                />
                <div className="flex flex-1 flex-col gap-1">
                  <div
                    className="h-2 w-3/4 rounded-xs"
                    style={{ backgroundColor: theme.preview.text, opacity: 0.85 }}
                  />
                  <div
                    className="h-1.5 w-full rounded-xs"
                    style={{ backgroundColor: theme.preview.text, opacity: 0.35 }}
                  />
                  <div className="mt-1 flex gap-1">
                    <div
                      className="h-2 w-6 rounded-xs"
                      style={{ backgroundColor: theme.preview.accent }}
                    />
                    <div
                      className="h-2 w-4 rounded-xs"
                      style={{ backgroundColor: theme.preview.border }}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-[13px] font-semibold text-bone-50">{theme.name}</span>
              {isSelected ? (
                <span className="label-caps-s flex items-center gap-1 text-bronze-300">
                  <Check size={12} /> Active
                </span>
              ) : (
                <span className="size-2 rounded-full" style={{ backgroundColor: theme.preview.accent }} />
              )}
            </div>
            <p className="mt-1.5 text-[12px] leading-relaxed text-bone-400">{theme.description}</p>
          </button>
        );
      })}

      {/* System Option Card */}
      <button
        type="button"
        onClick={() => setTheme("system")}
        aria-pressed={setting === "system"}
        className={cx(
          "group relative flex flex-col rounded-[2px] border p-4 text-left transition-all duration-200 sm:col-span-3",
          setting === "system"
            ? "border-bronze-400 bg-bronze-900/20 shadow-sm"
            : "border-graphite-600 bg-ink-900/60 hover:border-graphite-500 hover:bg-graphite-800/40"
        )}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Laptop size={15} className="text-bronze-300" />
            <span className="text-[13px] font-semibold text-bone-50">System Default</span>
          </div>
          {setting === "system" && (
            <span className="label-caps-s flex items-center gap-1 text-bronze-300">
              <Check size={12} /> Active
            </span>
          )}
        </div>
        <p className="mt-1 text-[12px] text-bone-400">
          Automatically mirrors your operating system light or dark mode setting in real-time.
        </p>
      </button>
    </div>
  );
}
