import { useCallback, useEffect, useState } from "react";
import { fetchApi } from "../api.js";

/** Menu cho các màn hình bán hàng: lấy lại mỗi khi quay về trang, vì giá và món hết đổi trong ngày. */
export function useMenu() {
  const [state, setState] = useState({ menu: [], loading: true, error: "" });
  const load = useCallback(
    () => fetchApi("/menu")
      .then((menu) => setState({ menu, loading: false, error: "" }))
      .catch((error) => setState((current) => ({ ...current, loading: false, error: error.message }))),
    [],
  );
  useEffect(() => {
    load();
    window.addEventListener("focus", load);
    return () => window.removeEventListener("focus", load);
  }, [load]);
  return { ...state, reload: load };
}
