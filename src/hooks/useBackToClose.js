import { useEffect, useEffectEvent, useRef } from "react";
import { createBackLayer } from "../utils/backLayer.js";

/** Nút Back (hay vuốt ngược trên điện thoại) đóng bảng đang mở trước, bấm lần nữa mới rời trang. */
export function useBackToClose(isOpen, onClose) {
  const layerRef = useRef(null);
  useEffect(() => {
    layerRef.current ??= createBackLayer(window.history);
    layerRef.current.sync(isOpen);
  }, [isOpen]);

  const onPop = useEffectEvent(() => {
    if (layerRef.current.onPop(isOpen)) onClose();
    else layerRef.current.sync(isOpen);
  });
  useEffect(() => {
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
}
