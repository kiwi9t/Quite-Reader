import { useEffect, type ReactNode } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";

import { useApp } from "./AppContext";
import { Spinner } from "../components/ui";
import { needsOnboarding } from "../lib/readerProfile";
import { LandingPage } from "../pages/Landing";
import { SignInPage } from "../pages/SignIn";
import { WelcomePage } from "../pages/Welcome";
import { ShelfPage } from "../pages/Shelf";
import { BookPage } from "../pages/Book";
import { ReaderPage } from "../pages/Reader";
import { SettingsPage } from "../pages/Settings";

/** Pages that need a reading profile first. Guests are welcome. */
function NeedsProfile({ children }: { children: ReactNode }) {
  const { settingsReady, settings, isGuest, t } = useApp();
  if (!settingsReady) {
    return (
      <div style={{ minHeight: "60vh", display: "flex", alignItems: "center", justifyContent: "center", gap: 12, color: "var(--muted)" }}>
        <Spinner /> {t.common.loading}
      </div>
    );
  }
  if (needsOnboarding(settings, isGuest)) return <Navigate to="/welcome" replace />;
  return <>{children}</>;
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export function App() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/signin" element={<SignInPage />} />
        <Route path="/welcome" element={<WelcomePage />} />
        <Route path="/shelf" element={<NeedsProfile><ShelfPage /></NeedsProfile>} />
        <Route path="/book/:bookId" element={<NeedsProfile><BookPage /></NeedsProfile>} />
        <Route path="/book/:bookId/read/:chapter" element={<NeedsProfile><ReaderPage /></NeedsProfile>} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}
