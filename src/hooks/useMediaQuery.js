import { useCallback, useSyncExternalStore } from "react";

/** Theo dõi một điều kiện màn hình. Lúc máy chủ dựng trang thì coi như đúng. */
export function useMediaQuery(query) {
  const watch = useCallback((notify) => {
    const list = window.matchMedia(query);
    list.addEventListener("change", notify);
    return () => list.removeEventListener("change", notify);
  }, [query]);
  return useSyncExternalStore(watch, () => window.matchMedia(query).matches, () => true);
}
