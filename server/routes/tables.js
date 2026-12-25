import express from "express";
import { requireAdmin, requireAuth } from "../auth.js";
import { asyncRoute, userError } from "../lib/http.js";
import { findTable, listTables, renewTable, saveTables } from "../services/tables.js";

export function createTablesRouter() {
  const router = express.Router();

  // Địa chỉ ngắn trong mã QR. Mã lạ vẫn xem được thực đơn, trang sẽ tự nói mã không còn dùng.
  router.get("/ban/:code", (request, response) => {
    response.setHeader("Cache-Control", "no-store");
    response.redirect(302, `/tai-ban?ban=${encodeURIComponent(request.params.code)}`);
  });
  router.get("/api/tables/:code", asyncRoute(async (request, response) => {
    response.setHeader("Cache-Control", "no-store");
    const table = await findTable(request.params.code);
    if (!table) throw userError(404, "Mã bàn này không còn dùng.");
    response.json({ name: table.name });
  }));

  router.use("/api/admin/tables", requireAuth, requireAdmin, (_request, response, next) => {
    response.setHeader("Cache-Control", "no-store");
    next();
  });
  router.get("/api/admin/tables", asyncRoute(async (_request, response) => response.json(await listTables())));
  router.put("/api/admin/tables", asyncRoute(async (request, response) => response.json(await saveTables(request.body?.names))));
  router.post("/api/admin/tables/renew", asyncRoute(async (request, response) => response.json(await renewTable(request.body?.name))));
  return router;
}
