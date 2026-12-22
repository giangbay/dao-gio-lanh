// Chạy máy chủ thật với một cơ sở dữ liệu MySQL riêng cho mỗi file test.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import mysql from "mysql2/promise";

export const appRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));
export const repoRoot = resolve(appRoot, "..");
export const mysqlConfig = {
  host: process.env.TEST_MYSQL_HOST ?? "127.0.0.1",
  port: Number(process.env.TEST_MYSQL_PORT ?? 3399),
  user: process.env.TEST_MYSQL_USER ?? "root",
  password: process.env.TEST_MYSQL_PASSWORD ?? "testroot",
  allowPublicKeyRetrieval: true,
};

function freePort() {
  return new Promise((done, fail) => {
    const probe = createServer();
    probe.once("error", fail);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => done(port));
    });
  });
}

/** env đè lên cấu hình mặc định; truyền lại { database, dataDir } để khởi động lần hai trên cùng dữ liệu. */
export async function startApp({ env = {}, production = false, database, dataDir, keep = false } = {}) {
  const root = await mysql.createConnection(mysqlConfig);
  const databaseName = database ?? `t_${randomBytes(6).toString("hex")}`;
  await root.query(
    `CREATE DATABASE IF NOT EXISTS ${databaseName} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
  );
  const directory = dataDir ?? mkdtempSync(join(tmpdir(), "cafe448-"));
  const port = await freePort();
  const child = spawn(
    process.execPath,
    ["server/index.js", ...(production ? ["--production"] : [])],
    {
      cwd: appRoot,
      env: {
        PATH: process.env.PATH,
        HOME: process.env.HOME,
        NODE_ENV: production ? "production" : "test",
        PORT: String(port),
        MYSQL_HOST: mysqlConfig.host,
        MYSQL_PORT: String(mysqlConfig.port),
        MYSQL_USER: mysqlConfig.user,
        MYSQL_PASSWORD: mysqlConfig.password,
        MYSQL_DATABASE: databaseName,
        MYSQL_CONNECTION_LIMIT: "5",
        DATA_DIR: directory,
        ADMIN_EMAIL: "admin@example.test",
        ADMIN_PASSWORD: "mat-khau-thu-nghiem-448",
        DISABLE_RATE_LIMIT: "1",
        TEST_NOW: "2026-12-22T05:00:00Z", // 12:00 trưa ở Hà Nội
        DOTENV_CONFIG_PATH: "/dev/null",
        ...env,
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  let output = "";
  child.stdout.on("data", (chunk) => { output += chunk; });
  child.stderr.on("data", (chunk) => { output += chunk; });
  const url = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 25_000;
  for (;;) {
    if (child.exitCode !== null) {
      await root.end();
      throw Object.assign(new Error(`Máy chủ dừng khi khởi động:\n${output}`), { output });
    }
    if (output.includes("đang chạy tại")) break;
    if (Date.now() > deadline) {
      child.kill("SIGKILL");
      await root.end();
      throw new Error(`Máy chủ không khởi động kịp:\n${output}`);
    }
    await new Promise((done) => setTimeout(done, 40));
  }
  await root.query(`USE ${databaseName}`);

  async function api(path, { method = "GET", body, cookie, headers = {}, raw = false } = {}) {
    const isPlain = body !== undefined && !(body instanceof FormData) && !Buffer.isBuffer(body);
    const response = await fetch(url + path, {
      method,
      redirect: "manual",
      headers: {
        "X-Requested-With": "XMLHttpRequest",
        ...(isPlain ? { "Content-Type": "application/json" } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
        ...headers,
      },
      body: isPlain ? JSON.stringify(body) : body,
    });
    if (raw) return response;
    const text = await response.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    return { status: response.status, data, headers: response.headers };
  }
  async function login(email, password) {
    const response = await api("/api/auth/login", { method: "POST", body: { email, password }, raw: true });
    if (response.status !== 200) throw new Error(`Đăng nhập lỗi ${response.status}: ${await response.text()}`);
    return response.headers.getSetCookie()[0].split(";")[0];
  }
  let adminCookie;
  return {
    url,
    port,
    api,
    login,
    dataDir: directory,
    database: databaseName,
    output: () => output,
    admin: async () => (adminCookie ??= await login("admin@example.test", "mat-khau-thu-nghiem-448")),
    query: async (sql, parameters) => (await root.query(sql, parameters))[0],
    async stop({ drop = !keep } = {}) {
      if (child.exitCode === null) {
        const closed = new Promise((done) => child.once("exit", done));
        child.kill("SIGTERM");
        const force = setTimeout(() => child.kill("SIGKILL"), 4000);
        await closed;
        clearTimeout(force);
      }
      if (drop) {
        await root.query(`DROP DATABASE IF EXISTS ${databaseName}`);
        rmSync(directory, { recursive: true, force: true });
      }
      await root.end();
    },
  };
}
