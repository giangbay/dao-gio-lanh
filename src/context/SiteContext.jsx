import { createContext, useCallback, useContext, useEffect, useMemo } from "react";
import { fetchApi, useApiResource } from "../api.js";
import { HOURS_LABEL } from "../data/cafe.js";

const SiteContext = createContext(null);
const FALLBACK = { ordering: { enabled: true, open: true, message: "" }, isOpenNow: false, hasShop: false };

/** Trạng thái chung của trang: quán có đang nhận đơn không, cửa hàng đã có sản phẩm chưa. */
export function SiteProvider({ children }) {
  const { data, setData } = useApiResource("/site");
  const site = data?.ordering ? data : FALLBACK;
  const refreshSite = useCallback(
    () => fetchApi("/site").then(setData).catch(() => {}),
    [setData],
  );
  // Trang mở sẵn từ trước giờ mở cửa vẫn tự chuyển sang nhận đơn.
  useEffect(() => {
    const refresh = () => !document.hidden && refreshSite();
    const timer = window.setInterval(refresh, 5 * 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [refreshSite]);
  const value = useMemo(
    () => ({
      isKnown: Boolean(data?.ordering),
      isOpenNow: site.isOpenNow,
      orderingOpen: site.ordering.open,
      orderingEnabled: site.ordering.enabled,
      orderingMessage: site.ordering.message,
      hasShop: site.hasShop,
      hours: HOURS_LABEL,
      refreshSite,
      setSite: setData,
    }),
    [data, site, refreshSite, setData],
  );
  return <SiteContext.Provider value={value}>{children}</SiteContext.Provider>;
}

export function useSite() {
  const context = useContext(SiteContext);
  if (!context) throw new Error("useSite must be used within SiteProvider.");
  return context;
}
