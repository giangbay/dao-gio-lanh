// Nối file Google Sheets "Số quán" ở trang Lịch trình, kết nối. Chỉ quản trị viên.
import express from "express";
import { requireAdmin, requireAuth } from "../auth.js";
import { asyncRoute } from "../lib/http.js";
import { connectShopSheet, shopSheetReport, syncShopSheet } from "../services/shopSheet.js";

export function createShopSheetRouter() {
  const router = express.Router();
  router.use("/api/admin/shop-sheet", requireAuth, requireAdmin, (_request, response, next) => {
    response.setHeader("Cache-Control", "no-store");
    next();
  });
  router.get("/api/admin/shop-sheet", asyncRoute(async (_request, response) => response.json(await shopSheetReport())));
  router.put("/api/admin/shop-sheet", asyncRoute(async (request, response) => {
    await connectShopSheet(request.body?.url);
    response.json(await shopSheetReport());
  }));
  router.post("/api/admin/shop-sheet/sync", asyncRoute(async (_request, response) => {
    await syncShopSheet();
    response.json(await shopSheetReport());
  }));
  return router;
}
