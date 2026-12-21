import React from "react";
import { useInitialData } from "./initialData.jsx";

export async function fetchApi(path, options = {}) {
  const response = await fetch(`/api${path}`, {
    ...options,
    headers: {
      "X-Requested-With": "XMLHttpRequest",
      "Content-Type": "application/json",
      ...options.headers,
    },
  });
  // Máy chủ đang khởi động lại thì proxy trả trang HTML chứ không phải JSON.
  const payload = response.status === 204 ? null : await response.json().catch(() => null);

  if (!response.ok) {
    throw Object.assign(new Error(payload?.error ?? "Chưa kết nối được máy chủ. Bạn thử lại sau ít phút nhé."), {
      status: response.status,
      details: payload?.errors,
    });
  }

  return payload;
}

/** Tải một ảnh hoặc video lên (chỉ admin). Trả về { url, type, size }. */
export const uploadMedia = (file) =>
  fetchApi("/admin/cms/media", { method: "POST", body: file, headers: { "Content-Type": file.type } });

const PUBLIC_PATHS = /^\/(site|menu|blog|locations)(\/[\w-]+)?$/;

export function useApiResource(path) {
  const cache = useInitialData();
  const [state, setState] = React.useState(() => readCache(cache, path));

  const setData = React.useCallback((dataOrUpdater) => {
    setState((current) => ({
      ...current,
      data:
        typeof dataOrUpdater === "function"
          ? dataOrUpdater(current.data)
          : dataOrUpdater,
    }));
  }, []);

  React.useEffect(() => {
    const controller = new AbortController();
    setState((current) =>
      current.path === path ? current : readCache(cache, path),
    );

    fetchApi(path, { signal: controller.signal })
      .then((data) => {
        // Chỉ nhớ dữ liệu ai cũng xem được, để đăng xuất không còn sót đơn hàng hay tài khoản.
        if (PUBLIC_PATHS.test(path)) cache[path] = data;
        setState({ path, data, loading: false, error: "" });
      })
      .catch((error) => {
        if (error.name === "AbortError") return;
        // Mất mạng giữa chừng: giữ nội dung đang có thay vì xoá trắng trang.
        setState((current) =>
          current.path === path && !current.loading
            ? current
            : { path, data: [], loading: false, error: error.message, status: error.status },
        );
      });

    return () => controller.abort();
  }, [cache, path]);

  // Vừa đổi sang đường dẫn khác thì không được hiện dữ liệu của đường dẫn cũ.
  const visible = state.path === path ? state : readCache(cache, path);
  return { ...visible, setData };
}

function readCache(cache, path) {
  return cache[path] === undefined
    ? { path, data: [], loading: true, error: "" }
    : { path, data: cache[path], loading: false, error: "" };
}
