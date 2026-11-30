import { MotionConfig } from "framer-motion";
import { lazy, Suspense, useEffect } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import AppShell from "./components/layout/AppShell";
import { Loading } from "./components/ui/primitives";
import { AuthProvider, RequireAuth } from "./features/auth/AuthContext";
import AuthPage from "./features/auth/AuthPage";
import LandingPage from "./features/landing/LandingPage";
import { usePrefs, useTheme } from "./lib/util";

const DashboardPage = lazy(() => import("./features/dashboard/DashboardPage"));
const TextPage = lazy(() => import("./features/text/TextPage"));
const MemePage = lazy(() => import("./features/meme/MemePage"));
const InvestigationPage = lazy(() => import("./features/investigation/InvestigationPage"));
const HistoryPage = lazy(() => import("./features/history/HistoryPage"));
const PerformancePage = lazy(() => import("./features/performance/PerformancePage"));
const ReportsPage = lazy(() => import("./features/reports/ReportsPage"));
const ProfilePage = lazy(() => import("./features/profile/ProfilePage"));
const SettingsPage = lazy(() => import("./features/settings/SettingsPage"));

function ScrollToTop() {
  const { pathname } = useLocation();
  // Braces matter: newer browsers return a Promise from scrollTo, and an effect may only return a cleanup function.
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

export default function App() {
  const prefs = usePrefs();
  useTheme(); // Initialize and synchronize theme immediately
  useEffect(() => { document.documentElement.dataset.reduceMotion = String(prefs.reduceMotion); }, [prefs.reduceMotion]);
  return (
    // "user" follows the operating system setting; the Settings toggle forces reduced motion on.
    <MotionConfig reducedMotion={prefs.reduceMotion ? "always" : "user"}>
      <AuthProvider>
        <ScrollToTop />
        <Suspense fallback={<div className="grid min-h-dvh place-items-center"><Loading /></div>}>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/auth" element={<AuthPage />} />
            <Route path="/app" element={<RequireAuth><AppShell /></RequireAuth>}>
              <Route index element={<DashboardPage />} />
              <Route path="text" element={<TextPage />} />
              <Route path="meme" element={<MemePage />} />
              <Route path="investigation" element={<InvestigationPage />} />
              <Route path="investigation/:id" element={<InvestigationPage />} />
              <Route path="history" element={<HistoryPage />} />
              <Route path="performance" element={<PerformancePage />} />
              <Route path="reports" element={<ReportsPage />} />
              <Route path="profile" element={<ProfilePage />} />
              <Route path="settings" element={<SettingsPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </AuthProvider>
    </MotionConfig>
  );
}
