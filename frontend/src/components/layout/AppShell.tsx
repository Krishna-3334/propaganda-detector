import { AnimatePresence, motion } from "framer-motion";
import type { LucideIcon } from "lucide-react";
import { BarChart3, Clock, Crosshair, FileText, Image as ImageIcon, LayoutGrid, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Search, SlidersHorizontal, Type, User as UserIcon, X } from "lucide-react";
import type { FormEvent } from "react";
import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../features/auth/AuthContext";
import { cx, setPrefs, useMedia, usePrefs } from "../../lib/util";
import { ThemeSwitcher } from "../ui/ThemeSwitcher";
import { Logo } from "../ui/brand";

interface NavItem { to: string; label: string; icon: LucideIcon; end?: boolean }
const PRIMARY: NavItem[] = [
  { to: "/app", label: "Overview", icon: LayoutGrid, end: true },
  { to: "/app/text", label: "Text Intelligence", icon: Type },
  { to: "/app/meme", label: "Meme Intelligence", icon: ImageIcon },
  { to: "/app/investigation", label: "Investigation", icon: Crosshair },
  { to: "/app/history", label: "History", icon: Clock },
  { to: "/app/performance", label: "Performance", icon: BarChart3 },
  { to: "/app/reports", label: "Reports", icon: FileText },
];
const SECONDARY: NavItem[] = [
  { to: "/app/settings", label: "Settings", icon: SlidersHorizontal },
  { to: "/app/profile", label: "Profile", icon: UserIcon },
];
const BOTTOM: NavItem[] = [PRIMARY[0], { ...PRIMARY[1], label: "Text" }, { ...PRIMARY[2], label: "Meme" }, PRIMARY[4]];

function isActive(item: NavItem, path: string): boolean {
  if (item.end) return path === item.to;
  if (item.to === "/app/investigation") return path.startsWith("/app/investigation");
  return path === item.to || path.startsWith(item.to + "/");
}

function RailLink({ item, rail, onNavigate }: { item: NavItem; rail: boolean; onNavigate?: () => void }) {
  const path = useLocation().pathname;
  const active = isActive(item, path);
  const Icon = item.icon;
  return (
    <NavLink to={item.to} end={item.end} onClick={onNavigate} title={rail ? item.label : undefined} aria-label={rail ? item.label : undefined} aria-current={active ? "page" : undefined}
      className={cx("flex min-h-11 items-center gap-3 border-l px-3 text-[13px] transition-colors duration-200", rail && "justify-center px-0",
        active ? "border-bronze-500 bg-graphite-800 text-bone-50" : "border-transparent text-bone-400 hover:text-bone-50")}>
      <Icon size={16} strokeWidth={1.5} className="shrink-0" aria-hidden />
      {!rail && <span className="truncate">{item.label}</span>}
    </NavLink>
  );
}

export default function AppShell() {
  const { user, signOut } = useAuth();
  const prefs = usePrefs();
  const location = useLocation();
  const navigate = useNavigate();
  const isDesktop = useMedia("(min-width: 64rem)");
  const [drawer, setDrawer] = useState(false); // tablet: expanded sidebar overlay. mobile: full-screen menu.
  const [search, setSearch] = useState("");

  useEffect(() => setDrawer(false), [location.pathname]);
  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDrawer(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [drawer]);

  // Desktop: the user's saved choice. Tablet: icon rail unless the drawer is open.
  const rail = isDesktop ? prefs.sidebarCollapsed : !drawer;
  const toggle = () => (isDesktop ? setPrefs({ sidebarCollapsed: !prefs.sidebarCollapsed }) : setDrawer((d) => !d));
  const current = [...PRIMARY, ...SECONDARY].find((i) => isActive(i, location.pathname));
  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    navigate(`/app/history${search.trim() ? `?q=${encodeURIComponent(search.trim())}` : ""}`);
    setSearch("");
  };
  const initial = (user?.full_name ?? "?").trim().charAt(0).toUpperCase();

  return (
    <div className="flex min-h-dvh">
      {/* Sidebar: full at >=1024 (collapsible), icon rail at 768-1023 (expands as an overlay), hidden on mobile */}
      {drawer && !isDesktop && <div className="fixed inset-0 z-30 hidden bg-ink-950/70 md:block" onClick={() => setDrawer(false)} aria-hidden />}
      <aside className={cx("sticky top-0 z-40 hidden h-dvh shrink-0 flex-col justify-between border-r border-graphite-700 bg-ink-900 py-6 transition-[width] duration-300 ease-out-soft md:flex",
        rail ? "w-[72px] px-3" : "w-[248px] px-4", drawer && !isDesktop && "fixed left-0")}>
        <div className="flex flex-col gap-10">
          <div className={cx("flex items-center", rail ? "flex-col gap-4" : "justify-between pl-3")}>
            <Link to="/app" aria-label="Overview"><Logo compact={rail} /></Link>
            <button type="button" onClick={toggle} aria-label={rail ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!rail}
              className="grid size-11 place-items-center text-bone-400 hover:text-bone-50">
              {rail ? <PanelLeftOpen size={16} strokeWidth={1.5} /> : <PanelLeftClose size={16} strokeWidth={1.5} />}
            </button>
          </div>
          <nav aria-label="Workspace" className="flex flex-col gap-1">
            {!rail && <p className="label-caps-s px-3 pb-2 text-bone-600">Workspace</p>}
            {PRIMARY.map((i) => <RailLink key={i.to} item={i} rail={rail} />)}
          </nav>
        </div>
        <nav aria-label="Account" className="flex flex-col gap-1">
          {SECONDARY.map((i) => <RailLink key={i.to} item={i} rail={rail} />)}
        </nav>
      </aside>
      {/* keeps the content from sliding under the fixed tablet drawer */}
      {drawer && !isDesktop && <div className="hidden w-[72px] shrink-0 md:block" aria-hidden />}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-graphite-700 bg-ink-950/90 px-5 backdrop-blur md:h-[69px] md:px-8 xl:px-12">
          <Link to="/app" className="md:hidden" aria-label="Overview"><Logo /></Link>
          <p className="label-caps-s hidden text-bone-400 md:block">Workspace<span className="px-3 text-bone-600">/</span>{current?.label ?? "Investigation"}</p>
          <div className="flex items-center gap-2 md:gap-6">
            <form onSubmit={onSearch} role="search" className="hidden h-10 w-[260px] items-center gap-2 border border-graphite-600 px-3 focus-within:border-bronze-500 lg:flex">
              <Search size={14} className="shrink-0 text-bone-400" aria-hidden />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search investigations" aria-label="Search investigations"
                className="w-full bg-transparent text-[13px] placeholder:text-bone-600 focus:outline-none" />
            </form>
            <span className="data-m hidden text-bone-400 md:block">{new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}</span>
            <ThemeSwitcher />
            <Link to="/app/profile" aria-label="Profile" className="grid size-11 place-items-center">
              <span className="label-caps-s grid size-7 place-items-center rounded-full border border-bronze-500 bg-bronze-900 text-bronze-300">{initial}</span>
            </Link>
            <button type="button" onClick={() => setDrawer(true)} aria-label="Open menu" aria-expanded={drawer} className="grid size-11 place-items-center md:hidden"><Menu size={20} strokeWidth={1.5} /></button>
          </div>
        </header>

        <AnimatePresence mode="wait" initial={false}>
          <motion.main key={location.pathname} className="mx-auto w-full max-w-[1320px] flex-1 px-5 pt-10 pb-28 md:px-8 md:pt-14 md:pb-24 xl:px-12 xl:pt-16"
            initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}>
            <Outlet />
          </motion.main>
        </AnimatePresence>

        {/* Restrained In-App Footer with Glass Detail & Academic Provenance */}
        <footer className="border-t border-graphite-700/80 bg-ink-950/70 px-5 py-6 backdrop-blur-md md:px-8 xl:px-12">
          <div className="mx-auto flex max-w-[1320px] flex-col gap-4 text-xs text-bone-400 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-bronze-400 shadow-[0_0_6px_var(--color-bronze-400)]" aria-hidden />
              <span>Propaganda Intelligence · GD Goenka University School of Engineering &amp; Sciences</span>
            </div>
            <div className="flex items-center gap-4">
              <span className="label-caps-s text-[10px] tracking-widest text-bone-500">PTC MODEL v1.0.0</span>
              <span className="data-m text-[11px]">© {new Date().getFullYear()}</span>
            </div>
          </div>
        </footer>

        {/* Mobile bottom navigation */}
        <nav aria-label="Primary" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-graphite-700 bg-ink-900/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
          {BOTTOM.map((i) => {
            const active = isActive(i, location.pathname);
            const Icon = i.icon;
            return (
              <NavLink key={i.to} to={i.to} end={i.end} aria-current={active ? "page" : undefined}
                className={cx("flex h-16 flex-col items-center justify-center gap-1.5 border-t", active ? "border-bronze-400 text-bone-50" : "border-transparent text-bone-400")}>
                <Icon size={18} strokeWidth={1.5} aria-hidden />
                <span className="label-caps-s !text-[9px] !tracking-[0.1em]">{i.label}</span>
              </NavLink>
            );
          })}
          <button type="button" onClick={() => setDrawer(true)} className="flex h-16 flex-col items-center justify-center gap-1.5 border-t border-transparent text-bone-400">
            <Menu size={18} strokeWidth={1.5} aria-hidden />
            <span className="label-caps-s !text-[9px] !tracking-[0.1em]">More</span>
          </button>
        </nav>
      </div>

      {/* Mobile full-screen menu */}
      <AnimatePresence>
        {drawer && (
          <motion.div role="dialog" aria-modal="true" aria-label="Menu" className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-ink-950 px-5 pb-8 md:hidden"
            initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }} transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}>
            <div className="flex h-16 shrink-0 items-center justify-between">
              <Logo />
              <button type="button" onClick={() => setDrawer(false)} aria-label="Close menu" className="grid size-11 place-items-center"><X size={20} strokeWidth={1.5} /></button>
            </div>
            <nav aria-label="All pages" className="mt-4 flex flex-col">
              {[...PRIMARY, ...SECONDARY].map((i, n) => (
                <NavLink key={i.to} to={i.to} end={i.end} onClick={() => setDrawer(false)}
                  className={cx("flex min-h-14 items-baseline gap-4 border-b border-graphite-700 py-3", isActive(i, location.pathname) ? "text-bronze-200" : "text-bone-50")}>
                  <span className="data-m text-bone-600">{String(n + 1).padStart(2, "0")}</span>
                  <span className="display-s">{i.label}</span>
                </NavLink>
              ))}
            </nav>
            <button type="button" onClick={signOut} className="label-caps mt-8 flex min-h-11 items-center gap-3 self-start text-bone-400"><LogOut size={14} /> Sign out</button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
