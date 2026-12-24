// Danh sách tài khoản, cấp vai trò và phòng ban. Chỉ quản trị viên dùng được.
import express from "express";
import { DEPARTMENTS, GRANTABLE_ROLES, ROLES } from "../../src/data/departments.js";
import { requireAdmin, requireAuth } from "../auth.js";
import { execute, many, one } from "../database.js";
import { asyncRoute, userError } from "../lib/http.js";

const ACCOUNT = "SELECT id, name, email, role, department, created_at AS createdAt FROM users";
const departmentName = (key) => (key ? (DEPARTMENTS[key] ?? key) : "chưa xếp");

/** onRoleChange(userId, role): đổi ngay quyền nhận tin trực tiếp của người đang mở trang. */
export function createAccountsRouter({ onRoleChange }) {
  const router = express.Router();
  const admin = [requireAuth, requireAdmin];

  router.get("/api/admin/users", ...admin, asyncRoute(async (_request, response) => {
    response.setHeader("Cache-Control", "no-store");
    response.json(await many(`${ACCOUNT} ORDER BY id DESC`));
  }));

  router.get("/api/admin/account-changes", ...admin, asyncRoute(async (_request, response) => {
    response.setHeader("Cache-Control", "no-store");
    response.json(await many(
      `SELECT account_changes.id, users.name, actor_name AS actorName, summary, account_changes.created_at AS createdAt
       FROM account_changes JOIN users ON users.id = account_changes.user_id ORDER BY account_changes.id DESC LIMIT 20`,
    ));
  }));

  router.patch("/api/admin/users/:userId", ...admin, asyncRoute(async (request, response) => {
    const userId = Number(request.params.userId);
    const account = Number.isSafeInteger(userId) ? await one(`${ACCOUNT} WHERE id = ?`, [userId]) : null;
    if (!account) throw userError(404, "Không tìm thấy tài khoản này.");
    const role = request.body?.role ?? account.role;
    if (role !== account.role) {
      if (account.role === "admin") throw userError(409, "Không đổi được vai trò của quản trị viên ở đây.");
      if (!GRANTABLE_ROLES.includes(role)) throw userError(400, "Chỉ cấp được vai trò Khách hàng hoặc Nhân viên.");
    }
    // Khách hàng thì không thuộc phòng ban nào.
    const wanted = request.body?.department === undefined ? account.department : request.body.department || null;
    if (wanted !== null && wanted !== account.department && !Object.hasOwn(DEPARTMENTS, wanted)) throw userError(400, "Phòng ban không có trong danh sách.");
    const department = role === "customer" ? null : wanted;

    const changes = [
      role !== account.role && `Vai trò: ${ROLES[account.role].label} thành ${ROLES[role].label}`,
      department !== account.department && `Phòng ban: ${departmentName(account.department)} thành ${departmentName(department)}`,
    ].filter(Boolean);
    if (changes.length > 0) {
      // Kèm vai trò cũ trong điều kiện, để hai người cùng sửa một lúc thì không đè lên nhau.
      const { affectedRows } = await execute("UPDATE users SET role = ?, department = ? WHERE id = ? AND role = ?", [role, department, userId, account.role]);
      if (affectedRows !== 1) throw userError(409, "Tài khoản vừa được sửa ở nơi khác. Bạn tải lại trang nhé.");
      await execute("INSERT INTO account_changes (user_id, actor_id, actor_name, summary) VALUES (?, ?, ?, ?)", [userId, request.user.id, request.user.name, changes.join(". ")]);
      if (role === "customer") await execute("DELETE FROM push_subscriptions WHERE user_id = ?", [userId]);
      if (role !== account.role) await onRoleChange(userId, role);
    }
    response.json({ ...account, role, department });
  }));

  return router;
}
