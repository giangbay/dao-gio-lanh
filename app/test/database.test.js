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

// Giờ đơn, dashboard và ca làm đều tính giờ Hà Nội = giờ UTC + 7. Nếu MySQL trên máy chủ đặt sẵn
// múi giờ khác UTC thì mọi giờ bị lệch, nên mỗi kết nối của website phải tự đặt múi giờ UTC.
test("mỗi kết nối MySQL của website dùng giờ UTC dù MySQL đặt múi giờ khác", async () => {
  Object.assign(process.env, {
    MYSQL_HOST: mysqlConfig.host,
    MYSQL_PORT: String(mysqlConfig.port),
    MYSQL_USER: mysqlConfig.user,
    MYSQL_PASSWORD: mysqlConfig.password,
    MYSQL_DATABASE: "mysql",
  });
  const { database } = await import("../server/database.js");
  try {
    const connections = await Promise.all([database.getConnection(), database.getConnection()]);
    for (const connection of connections) {
      const [[row]] = await connection.query("SELECT @@session.time_zone AS zone");
      assert.equal(row.zone, "+00:00");
      connection.release();
    }
  } finally {
    await database.end();
  }
});
