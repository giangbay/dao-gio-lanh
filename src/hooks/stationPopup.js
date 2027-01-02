import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { STATION_POPUP } from "../pages/station/stationWidth.js";
import { isLayerOpen } from "../utils/backLayer.js";

export const STATION_PATH = "/dat-mon";
const HOME = { pathname: "/", search: "", hash: "", state: null, key: "nen-trang-chu" };

/** Nút vừa mở màn hình gọi món: cửa sổ bung ra từ đây và thu về đây. */
export const opener = { element: null };

let loaded = null;
/** Tải trước mã của cửa sổ khi con trỏ chạm nút, để bấm là mở ngay. */
export const loadStationPopup = () => import("../pages/station/StationPopup.jsx").then((module) => (loaded = module.default));

/**
 * Cửa sổ gọi món khi đã tải xong. Không dùng React.lazy: React giữ phần tải sau thêm 0,3 giây
 * trước khi cho hiện, kể cả khi đã tải trước.
 */
export function useStationPopupView(isNeeded) {
  const [View, setView] = useState(() => loaded);
  useEffect(() => {
    if (isNeeded && !View) loadStationPopup().then((view) => setView(() => view));
  }, [isNeeded, View]);
  return isNeeded ? View ?? loaded : null;
}

/** Mở màn hình gọi món ngay trên trang đang xem; cửa sổ bung ra từ `element`. */
export function useShowStation(location) {
  const navigate = useNavigate();
  return (element) => {
    opener.element = element;
    navigate(STATION_PATH, { state: { under: location } });
  };
}

/** Bấm "Đặt món": như trên. Mở ở thẻ mới thì theo liên kết tới /menu. */
export function useOpenStation(location) {
  const show = useShowStation(location);
  return (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    show(event.currentTarget);
  };
}

/**
 * /dat-mon mở từ trong website thì nằm trên trang đang xem (`under`). Mở thẳng địa chỉ trên máy tính thì
 * nằm trên trang chủ; mở thẳng trên máy tính bảng hay điện thoại thì chiếm cả màn hình, không có trang phía sau.
 */
export function useStationPopup(location) {
  const navigate = useNavigate();
  const isStation = location.pathname === STATION_PATH;
  const cameFrom = isStation ? location.state?.under : null;
  // Quyết định một lần cho mỗi lượt mở, để kéo nhỏ cửa sổ giữa chừng không làm đổi trang.
  const directUnder = useMemo(
    () => (isStation && window.matchMedia(STATION_POPUP).matches ? HOME : null),
    [isStation, location.key],
  );
  const under = cameFrom ?? directUnder;
  const isOpen = Boolean(under);
  // Còn hiện thêm một nhịp sau khi đóng để kịp thu lại.
  const [isMounted, setIsMounted] = useState(isOpen);
  if (isOpen && !isMounted) setIsMounted(true);

  return {
    shown: under ?? location,
    isOpen,
    isMounted,
    // Trang phía sau chỉ là nền khi mở thẳng địa chỉ, nên không tính là một lượt xem.
    isUnderVisited: !isOpen || Boolean(cameFrom),
    // Đang mở bảng món hay tờ đơn thì bảng đó chiếm thêm một bước trong lịch sử (useBackToClose).
    close: () => (cameFrom ? navigate(isLayerOpen(window.history) ? -2 : -1) : navigate("/", { replace: true })),
    onClosed: useCallback(() => setIsMounted(false), []),
  };
}
