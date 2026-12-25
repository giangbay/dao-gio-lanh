// Lịch nội dung lấy từ máy chủ: tự tải lại mỗi 20 giây khi trang đang mở, và mỗi thao tác ghi đều trả lại cả lịch mới.
import { useCallback, useEffect, useRef, useState } from "react";
import { fetchApi } from "../../../api.js";

const REFRESH_MS = 20_000;
export const sendPlan = (path, body) => fetchApi(`/admin/cms/plan${path}`, { method: "POST", body: JSON.stringify(body) });

export function usePlanBoard() {
  const [board, setBoard] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState({ text: "" });
  const writing = useRef(0);

  const show = useCallback((next) => {
    setBoard({ ...next, receivedAt: Date.now() });
    setLoadError("");
  }, []);

  useEffect(() => {
    const refresh = async () => {
      const turn = writing.current;
      try {
        const next = await fetchApi("/admin/cms/plan");
        if (turn === writing.current) show(next); // vừa sửa xong thì bỏ câu trả lời cũ
      } catch (error) {
        setLoadError(error.message);
      }
    };
    const whenSeen = () => document.visibilityState === "visible" && refresh();
    refresh();
    const timer = setInterval(whenSeen, REFRESH_MS);
    document.addEventListener("visibilitychange", whenSeen);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", whenSeen); };
  }, [show]);

  // Lời báo thành công tự tắt; lời báo lỗi ở lại tới khi bấm đóng.
  useEffect(() => {
    if (!notice.text || notice.error) return undefined;
    const timer = setTimeout(() => setNotice({ text: "" }), notice.undo ? 12_000 : 7000);
    return () => clearTimeout(timer);
  }, [notice]);

  /** Trả về lịch mới, hoặc null khi lỗi. */
  const write = useCallback(async (request, done) => {
    writing.current += 1;
    setBusy(true);
    try {
      const next = await request();
      show(next);
      const text = typeof done === "function" ? done(next) : done;
      if (text) setNotice(typeof text === "string" ? { text } : text);
      window.dispatchEvent(new Event("work-changed"));
      return next;
    } catch (error) {
      setNotice({ text: error.message, error: true });
      return null;
    } finally {
      writing.current += 1;
      setBusy(false);
    }
  }, [show]);

  return { board, loadError, busy, notice, setNotice, write };
}
