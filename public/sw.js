// Nhận thông báo đơn mới, ca làm cho nhân viên quán. Không lưu trang hay dữ liệu nào.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  const { title = "Cafe 448", body = "", url = "/orders", tag } = event.data?.json() ?? {};
  event.waitUntil(
    self.registration.showNotification(title, {
      body, tag, renotify: Boolean(tag), icon: "/icons/448-192.png", badge: "/icons/448-dau.png", vibrate: [200, 100, 200], data: { url },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url ?? "/orders", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (windows) => {
      const open = windows.find((client) => new URL(client.url).origin === self.location.origin);
      if (!open) return self.clients.openWindow(url);
      await open.focus();
      return open.navigate(url).catch(() => self.clients.openWindow(url));
    }),
  );
});
