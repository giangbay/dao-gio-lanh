// Thông báo về điện thoại và máy tính của nhân viên, kể cả khi không mở trang (web push).
import { createHash } from "node:crypto";
import { appendFileSync } from "node:fs";
import { resolve } from "node:path";
import * as webpush from "web-push";
import { SITE_URL } from "../../src/data/cafe.js";
import { execute, many, one } from "../database.js";
import { userError } from "../lib/http.js";
import { DATA_DIR } from "../lib/paths.js";
import { getSetting } from "./settings.js";

const KEYS = "push-keys";
// Máy chủ sẽ gửi yêu cầu tới địa chỉ do trình duyệt đưa, nên chỉ nhận các dịch vụ thông báo có thật.
const PUSH_SERVICES = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([\w-]+\.)*push\.apple\.com|([\w-]+\.)*notify\.windows\.com)$/;

const testOutbox = () =>
  process.env.NODE_ENV === "test" && process.env.TEST_PUSH_OUTBOX ? resolve(DATA_DIR, process.env.TEST_PUSH_OUTBOX) : null;
const hashOf = (endpoint) => createHash("sha256").update(endpoint).digest("hex");

/** Cặp khoá của website, tạo một lần rồi giữ trong cơ sở dữ liệu. Đổi khoá thì mọi máy phải bật lại. */
let keys = null;
async function getKeys() {
  if (keys) return keys;
  const created = webpush.generateVAPIDKeys();
  await execute("INSERT IGNORE INTO settings (name, value) VALUES (?, ?)", [KEYS, JSON.stringify(created)]);
  keys = await getSetting(KEYS, created);
  return keys;
}
export const getPublicKey = async () => (await getKeys()).publicKey;

function readSubscription(value) {
  let host = "";
  try {
    const url = new URL(value.endpoint);
    if (url.protocol === "https:" && !url.port) host = url.hostname;
  } catch {
    // Báo lỗi ở dưới.
  }
  const { p256dh, auth } = value?.keys ?? {};
  const isKey = (text, longest) => typeof text === "string" && /^[\w-]+={0,2}$/.test(text) && text.length <= longest;
  if (!PUSH_SERVICES.test(host) || value.endpoint.length > 1000 || !isKey(p256dh, 200) || !isKey(auth, 60)) {
    throw userError(400, "Trình duyệt này chưa nhận được thông báo.");
  }
  return { endpoint: value.endpoint, keys: { p256dh, auth } };
}

export async function saveSubscription(userId, value) {
  const subscription = readSubscription(value);
  await execute(
    `INSERT INTO push_subscriptions (user_id, endpoint_hash, subscription) VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE user_id = VALUES(user_id), subscription = VALUES(subscription)`,
    [userId, hashOf(subscription.endpoint), JSON.stringify(subscription)],
  );
}

export const removeSubscription = (userId, endpoint) =>
  execute("DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint_hash = ?", [userId, hashOf(String(endpoint))]);

async function deliver(row, message) {
  const subscription = typeof row.subscription === "string" ? JSON.parse(row.subscription) : row.subscription;
  const outbox = testOutbox();
  if (outbox) {
    appendFileSync(outbox, `${JSON.stringify({ endpoint: subscription.endpoint, message })}\n`);
    return;
  }
  const { publicKey, privateKey } = await getKeys();
  try {
    await webpush.sendNotification(subscription, JSON.stringify(message), {
      TTL: 15 * 60, urgency: "high", timeout: 10_000, vapidDetails: { subject: SITE_URL, publicKey, privateKey },
    });
  } catch (error) {
    // Máy đã gỡ quyền hoặc xoá ứng dụng: dịch vụ trả 404 hoặc 410, bỏ máy đó đi.
    if ([404, 410].includes(error.statusCode)) await execute("DELETE FROM push_subscriptions WHERE id = ?", [row.id]);
    else console.error("Không gửi được thông báo.", error.statusCode ?? error.message);
  }
}

/** message: { title, body, url, tag }. Không đưa tên hay số điện thoại khách vào, vì nó hiện trên màn hình khoá. */
async function send(where, parameters, message) {
  try {
    const rows = await many(
      `SELECT push_subscriptions.id, subscription FROM push_subscriptions
       JOIN users ON users.id = push_subscriptions.user_id
       WHERE users.role IN ('staff', 'admin') AND ${where}`,
      parameters,
    );
    await Promise.all(rows.map((row) => deliver(row, message)));
    return rows.length;
  } catch (error) {
    // Thông báo hỏng không được làm hỏng đơn hàng hay lịch ca.
    console.error("Không gửi được thông báo.", error);
    return 0;
  }
}
export const pushToWorkers = (message) => send("TRUE", [], message);
export const pushToAdmins = (message, exceptUserId = 0) => send("users.role = 'admin' AND users.id <> ?", [exceptUserId], message);
export const pushToUser = (userId, message) => send("users.id = ?", [userId], message);
export const pushToDevice = (userId, endpoint, message) =>
  send("users.id = ? AND endpoint_hash = ?", [userId, hashOf(String(endpoint))], message);

export const hasSubscription = async (userId, endpoint) =>
  Boolean(await one("SELECT id FROM push_subscriptions WHERE user_id = ? AND endpoint_hash = ?", [userId, hashOf(String(endpoint))]));
