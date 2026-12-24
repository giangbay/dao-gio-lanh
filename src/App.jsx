import { lazy, Suspense, useEffect, useRef } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import { fetchApi } from "./api.js";
import PageDock from "./components/layout/PageDock.jsx";
import ScrollToLocation from "./components/layout/ScrollToLocation.jsx";
import { RouteMetadata } from "./components/layout/SeoMetadata.jsx";
import SiteFooter from "./components/layout/SiteFooter.jsx";
import SiteHeader from "./components/layout/SiteHeader.jsx";
import { useAuth } from "./context/AuthContext.jsx";
import { OrderProvider } from "./context/OrderContext.jsx";
import { ShiftNotificationProvider } from "./context/ShiftNotificationContext.jsx";
import { SiteProvider } from "./context/SiteContext.jsx";
import { StaffOrdersProvider } from "./context/StaffOrdersContext.jsx";
import { useSmoothLinks } from "./utils/pageMotion.js";
import { useSmartFocus } from "./utils/photoFocus.js";
import AppRoutes from "./routes/AppRoutes.jsx";
import { STATION_PATH, useStationPopup, useStationPopupView } from "./hooks/stationPopup.js";
import { useReveal } from "./hooks/useReveal.js";
import { useSwipePages } from "./hooks/useSwipePages.js";
import { BARE_PAGES, usesWorkShell } from "./data/workPages.js";

// Khung làm việc có bộ kiểu riêng, chỉ nhân viên và quản trị viên tải.
const WorkShell = lazy(() => import("./components/layout/WorkShell.jsx"));

export default function App() {
  const { user } = useAuth();
  useSmartFocus();
  const station = useStationPopup(useLocation());
  const StationPopup = useStationPopupView(station.isMounted);

  return (
    <SiteProvider>
      <OrderProvider>
        <ShiftNotificationProvider user={user}>
          <StaffOrdersProvider>
            {/* Khi màn hình gọi món mở nổi lên trên, trang phía sau vẫn đứng yên ở địa chỉ và chỗ đang cuộn của nó. */}
            <div className="page-under" inert={station.isOpen}>
              <Routes location={station.shown}>
                <Route path="*" element={<Page user={user} isCounted={station.isUnderVisited} />} />
              </Routes>
            </div>
            {station.isOpen && <PageViewTracker pathname={STATION_PATH} />}
            {StationPopup && <StationPopup isOpen={station.isOpen} onClose={station.close} onClosed={station.onClosed} />}
          </StaffOrdersProvider>
        </ShiftNotificationProvider>
      </OrderProvider>
    </SiteProvider>
  );
}

function Page({ user, isCounted }) {
  const { pathname } = useLocation();
  return (
    <>
      <RouteMetadata />
      {isCounted && <PageViewTracker pathname={pathname} />}
      {BARE_PAGES.test(pathname) ? (
        <AppRoutes />
      ) : usesWorkShell(pathname, user) ? (
        <Suspense fallback={null}><WorkShell /></Suspense>
      ) : (
        <PublicShell />
      )}
    </>
  );
}

function PublicShell() {
  useReveal();
  useSwipePages(useSmoothLinks());
  return (
    <div className="app-shell site">
      <SiteHeader />
      <main className="app-main" tabIndex={-1}>
        <AppRoutes />
        <SiteFooter />
      </main>
      <PageDock />
      <ScrollToLocation />
    </div>
  );
}

function PageViewTracker({ pathname }) {
  const lastPath = useRef("");

  useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    if (/^\/(admin|login|reset-password|ho-so|chat|shifts|orders|payroll|hoa-don)(\/|$)/.test(pathname)) {
      return;
    }

    fetchApi("/analytics/page-view", {
      method: "POST",
      body: JSON.stringify({ path: pathname }),
    }).catch((error) => {
      console.error("Could not record the page view.", error);
    });
  }, [pathname]);

  return null;
}
