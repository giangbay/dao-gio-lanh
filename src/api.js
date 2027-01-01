import React from "react";
import { useInitialData } from "./context/initialData.jsx";

export async function fetchApi(path, options = {}) {
  const response = await fetch(`/api${path}`, {
    ...options,
    headers: {
      "X-Requested-With": "XMLHttpRequest",
      "Content-Type": "application/json",
      ...options.headers,
    },
  }).catch((error) => {
    if (error.name === "AbortError") throw error;
    throw new Error("Không kết nối được. Bạn kiểm tra mạng rồi thử lại nhé."); // trình duyệt chỉ báo "Failed to fetch"
  });
  // Máy chủ đang khởi động lại thì proxy trả trang HTML chứ không phải JSON.
  const payload = response.status === 204 ? null : await response.json().catch(() => null);

  if (!response.ok) {
    throw Object.assign(new Error(payload?.error ?? "Chưa kết nối được máy chủ. Bạn thử lại sau ít phút nhé."), {
      status: response.status,
      details: payload?.errors,
      unavailable: payload?.unavailable,
      tableCode: payload?.tableCode,
      sentOrder: payload?.sentOrder,
    });
  }

  return payload;
}

/** Tải một ảnh hoặc video lên (chỉ admin). onProgress nhận số từ 0 đến 1. Trả về { url, type, size }. */
export function uploadMedia(file, onProgress) {
  // fetch không báo được tiến độ gửi, mà video có thể nặng tới 80 MB.
  return new Promise((done, fail) => {
    const request = new XMLHttpRequest();
    request.open("POST", "/api/admin/cms/media");
    request.setRequestHeader("X-Requested-With", "XMLHttpRequest");
    request.setRequestHeader("Content-Type", file.type);
    request.responseType = "json";
    request.upload.onprogress = (event) => event.lengthComputable && onProgress?.(event.loaded / event.total);
    request.onerror = () => fail(new Error("Mất kết nối khi đang tải lên. Bạn thử lại nhé."));
    request.onload = () =>
      request.status === 201
        ? done(request.response)
        : fail(new Error(request.response?.error ?? "Không tải lên được. Bạn thử lại nhé."));
    request.send(file);
  });
}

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
