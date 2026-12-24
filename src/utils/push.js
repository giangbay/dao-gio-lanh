// Bật và tắt thông báo đơn mới cho máy đang dùng. Phần hiện thông báo nằm ở public/sw.js.
import { fetchApi } from "../api.js";

const isAppleMobile = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const isInstalled = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const isSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

async function getSubscription() {
  const registration = await navigator.serviceWorker.getRegistration("/");
  return (await registration?.pushManager.getSubscription()) ?? null;
}

/** "on", "off", "denied" (đã chặn), "install" (iPhone cần thêm vào màn hình chính trước), "unsupported" */
export async function getPushState() {
  if (isAppleMobile() && !isInstalled()) return "install";
  if (!isSupported()) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  return Notification.permission === "granted" && (await getSubscription()) ? "on" : "off";
}

function toBytes(base64url) {
  const text = atob(base64url.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(text, (character) => character.charCodeAt(0));
}

const register = (subscription) =>
  fetchApi("/push/subscriptions", { method: "POST", body: JSON.stringify({ subscription }) });

export async function enablePush() {
  // Hỏi quyền ngay trong lần bấm nút; Safari từ chối nếu hỏi sau khi đã chờ việc khác.
  if ((await Notification.requestPermission()) !== "granted") return getPushState();
  await navigator.serviceWorker.register("/sw.js");
  const { pushManager } = await navigator.serviceWorker.ready;
  const { key } = await fetchApi("/push/key");
  const subscription = (await pushManager.getSubscription()) ?? (await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(key) }));
  await register(subscription);
  return "on";
}

export async function disablePush() {
  if (!isSupported()) return;
  const subscription = await getSubscription();
  if (!subscription) return;
  await fetchApi("/push/subscriptions", { method: "DELETE", body: JSON.stringify({ endpoint: subscription.endpoint }) });
  await subscription.unsubscribe();
}

/** Máy đã bật từ trước: ghi lại với tài khoản đang đăng nhập, phòng khi máy đổi người dùng. */
export async function refreshPush() {
  if (isSupported() && Notification.permission === "granted") {
    const subscription = await getSubscription();
    if (subscription) await register(subscription);
  }
}

export async function testPush() {
  const subscription = await getSubscription();
  await fetchApi("/push/test", { method: "POST", body: JSON.stringify({ endpoint: subscription?.endpoint }) });
}
