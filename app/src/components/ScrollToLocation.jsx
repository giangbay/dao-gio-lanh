import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";

export default function ScrollToLocation() {
  const { pathname, hash, key } = useLocation();

  const lastPath = useRef(null);

  useEffect(() => {
    // Chỉ về đầu trang khi sang trang khác; đổi bộ lọc hay mở biểu mẫu thì giữ nguyên chỗ đang xem.
    const isNewPage = lastPath.current !== pathname;
    lastPath.current = pathname;
    const scrollContainer = document.querySelector(".app-main");
    if (!scrollContainer) return;

    if (!hash) {
      if (isNewPage) scrollContainer.scrollTo({ top: 0 });
      return;
    }

    requestAnimationFrame(() => {
      const target = document.getElementById(hash.slice(1));
      if (!target) return;
      const containerBounds = scrollContainer.getBoundingClientRect();
      const targetBounds = target.getBoundingClientRect();
      scrollContainer.scrollTo({
        top:
          scrollContainer.scrollTop +
          targetBounds.top -
          containerBounds.top -
          (parseFloat(getComputedStyle(target).scrollMarginTop) || 12),
        behavior: "smooth",
      });
    });
  }, [pathname, hash, key]);

  return null;
}
