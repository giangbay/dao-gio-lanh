import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { connectLive } from "../utils/liveSocket.js";
import { fetchApi } from "../api.js";
import { useAuth } from "./AuthContext.jsx";
import { useShiftNotifications } from "./ShiftNotificationContext.jsx";

const StaffOrdersContext = createContext({ waitingCount: 0 });
const SOUND_KEY = "cafe448:chuong-don-moi";

function playChime(audioContext) {
  const start = audioContext.currentTime;
  [784, 988, 1175].forEach((frequency, index) => {
    const oscillator = audioContext.createOscillator();
    const volume = audioContext.createGain();
    const at = start + index * 0.18;
    oscillator.frequency.value = frequency;
    volume.gain.setValueAtTime(0.0001, at);
    volume.gain.exponentialRampToValueAtTime(0.35, at + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.0001, at + 0.5);
    oscillator.connect(volume).connect(audioContext.destination);
    oscillator.start(at);
    oscillator.stop(at + 0.55);
  });
}

/** Đơn hàng cho nhân viên và admin: tự cập nhật, kêu chuông khi có đơn mới. */
export function StaffOrdersProvider({ children }) {
  const { user } = useAuth();
  const notify = useShiftNotifications();
  const isStaff = ["staff", "admin"].includes(user?.role);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [connected, setConnected] = useState(true);
  const [soundOn, setSoundOn] = useState(true);
  const soundOnRef = useRef(true);
  const audioRef = useRef(null);

  const ring = useCallback(() => {
    try {
      audioRef.current ??= new window.AudioContext();
      audioRef.current.resume().then(() => playChime(audioRef.current)).catch(() => {});
    } catch {
      // Trình duyệt không phát được âm thanh thì vẫn còn thông báo trên màn hình.
    }
  }, []);

  const toggleSound = useCallback(() => {
    const next = !soundOnRef.current;
    soundOnRef.current = next;
    setSoundOn(next);
    window.localStorage.setItem(SOUND_KEY, next ? "bat" : "tat");
    if (next) ring();
  }, [ring]);

  const reload = useCallback(
    () =>
      fetchApi("/orders")
        .then(({ orders: result }) => {
          setOrders(result);
          setError("");
        })
        .catch((requestError) => setError(requestError.message))
        .finally(() => setLoading(false)),
    [],
  );

  useEffect(() => {
    if (!isStaff) {
      setOrders([]);
      setLoading(true);
      return undefined;
    }
    soundOnRef.current = window.localStorage.getItem(SOUND_KEY) !== "tat";
    setSoundOn(soundOnRef.current);

    return connectLive((socket) => {
      // "connect" chạy cả khi nối lại sau lúc mất mạng, nên không sót đơn nào.
      socket.on("connect", () => {
        setConnected(true);
        reload();
      });
      socket.on("disconnect", () => setConnected(false));
      socket.on("connect_error", () => {
        setConnected(false);
        reload();
      });
      socket.on("orders:changed", ({ id, reason }) => {
        reload();
        if (!["created", "waiting"].includes(reason)) return;
        notify(reason === "created" ? `Có đơn mới #${id}` : `Đơn #${id} chờ hơn 3 phút chưa ai nhận`);
        if (soundOnRef.current) ring();
      });
    });
  }, [isStaff, user?.id, notify, reload, ring]);

  const value = useMemo(
    () => ({
      orders,
      loading,
      error,
      connected,
      reload,
      soundOn,
      toggleSound,
      waitingCount: orders.filter(({ status }) => ["awaiting_payment", "pending"].includes(status)).length,
    }),
    [orders, loading, error, connected, reload, soundOn, toggleSound],
  );
  return <StaffOrdersContext.Provider value={value}>{children}</StaffOrdersContext.Provider>;
}

export const useStaffOrders = () => useContext(StaffOrdersContext);
