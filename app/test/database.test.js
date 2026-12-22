// Đăng nhập MySQL khi máy chủ MySQL chưa nhớ phiên nào: tài khoản mới tạo, hoặc MySQL vừa khởi động lại.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import mysql from "mysql2/promise";
import { mysqlConfig, startApp } from "./helpers.js";

test("nối được MySQL trên cùng máy ngay cả khi MySQL vừa khởi động lại", async () => {
  const user = `u_${randomBytes(6).toString("hex")}`;
  const root = await mysql.createConnection(mysqlConfig);
  await root.query(`CREATE USER '${user}'@'%' IDENTIFIED BY 'mat-khau-moi'`);
  await root.query(`GRANT ALL ON *.* TO '${user}'@'%'`);
  let app;
  try {
    app = await startApp({ env: { MYSQL_USER: user, MYSQL_PASSWORD: "mat-khau-moi" } });
    assert.equal((await fetch(`${app.url}/healthz`)).status, 200);
  } finally {
    await app?.stop();
    await root.query(`DROP USER '${user}'@'%'`);
    await root.end();
  }
});
