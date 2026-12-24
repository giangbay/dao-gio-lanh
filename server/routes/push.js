// Bật, tắt và gửi thử thông báo cho một máy của nhân viên.
import express from "express";
import { requireAuth, requireStaffOrAdmin } from "../auth.js";
import { asyncRoute, userError } from "../lib/http.js";
import { getPublicKey, pushToDevice, removeSubscription, saveSubscription } from "../services/push.js";

export function createPushRouter() {
  const router = express.Router();
  router.use("/api/push", requireAuth, requireStaffOrAdmin);

  router.get("/api/push/key", asyncRoute(async (_request, response) => {
    response.setHeader("Cache-Control", "no-store");
    response.json({ key: await getPublicKey() });
  }));
  router.post("/api/push/subscriptions", asyncRoute(async (request, response) => {
    await saveSubscription(request.user.id, request.body?.subscription);
    response.status(201).json({ ok: true });
  }));
  router.delete("/api/push/subscriptions", asyncRoute(async (request, response) => {
    await removeSubscription(request.user.id, request.body?.endpoint);
    response.status(204).end();
  }));
  router.post("/api/push/test", asyncRoute(async (request, response) => {
    const count = await pushToDevice(request.user.id, request.body?.endpoint, {
      title: "Thông báo đã hoạt động", body: "Có đơn mới, máy này sẽ báo như vậy.", url: "/orders", tag: "thu",
    });
    if (!count) throw userError(404, "Máy này chưa bật thông báo.");
    response.json({ ok: true });
  }));
  return router;
}
