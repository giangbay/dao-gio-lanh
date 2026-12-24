import {
  createHash,
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto";
import { escapeHtml, isMailConfigured, mailLayout, sendMail } from "./services/mailer.js";
import { promisify } from "node:util";
import { database, execute, one } from "./database.js";

const scrypt = promisify(scryptCallback);
const SESSION_DURATION = 24 * 60 * 60 * 1000;
export const SESSION_COOKIE = "cafe448_session";

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const derivedKey = await scrypt(password, salt, 64, { N: 16384 });
  return `scrypt$16384$${salt.toString("base64url")}$${derivedKey.toString("base64url")}`;
}

export async function verifyPassword(password, storedHash) {
  const [algorithm, cost, saltValue, keyValue] = storedHash.split("$");
  if (algorithm !== "scrypt" || cost !== "16384" || !saltValue || !keyValue) {
    return false;
  }

  const expectedKey = Buffer.from(keyValue, "base64url");
  const actualKey = await scrypt(
    password,
    Buffer.from(saltValue, "base64url"),
    expectedKey.length,
    { N: 16384 },
  );
  return timingSafeEqual(expectedKey, actualKey);
}

export function hashSessionToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

export function readSessionToken(request) {
  const cookies = request.headers.cookie?.split(";") ?? [];
  for (const cookie of cookies) {
    const separator = cookie.indexOf("=");
    if (separator < 0) continue;
    if (cookie.slice(0, separator).trim() === SESSION_COOKIE) {
      return decodeURIComponent(cookie.slice(separator + 1).trim());
    }
  }
  return null;
}

export async function getSessionUser(token) {
  if (!token) return null;
  return await one(`
    SELECT users.id, users.name, users.email, users.role
    FROM sessions
    JOIN users ON users.id = sessions.user_id
    WHERE sessions.token_hash = ? AND sessions.expires_at > ?
  `, [hashSessionToken(token), Date.now()]);
}

export async function createSession(userId) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = Date.now() + SESSION_DURATION;
  await execute(
    "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
    [hashSessionToken(token), userId, expiresAt],
  );
  return { token, expiresAt };
}

export async function requireAuth(request, response, next) {
  try {
    const token = readSessionToken(request);
    const user = await getSessionUser(token);
    if (!user) {
      response.status(401).json({ error: "Vui lòng đăng nhập để tiếp tục." });
      return;
    }
    request.sessionToken = token;
    request.user = user;
    next();
  } catch (error) {
    next(error);
  }
}

export function requireAdmin(request, response, next) {
  if (request.user?.role !== "admin") {
    response.status(403).json({ error: "Chức năng này chỉ dành cho quản trị viên." });
    return;
  }
  next();
}

export function requireStaffOrAdmin(request, response, next) {
  if (!["staff", "admin"].includes(request.user?.role)) {
    response.status(403).json({
      error: "Chức năng này chỉ dành cho nhân viên hoặc quản trị viên.",
    });
    return;
  }
  next();
}

export function sessionCookie(token, expiresAt, secure) {
  const maxAge = Math.max(0, expiresAt - Date.now());
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(maxAge / 1000)}${secure ? "; Secure" : ""}`;
}

export function clearSessionCookie(secure) {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? "; Secure" : ""}`;
}

export async function bootstrapAdmin() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email && !password) return;
  if (!email || !password || password.length < 14 || password.length > 128) {
    throw new Error(
      "ADMIN_EMAIL and ADMIN_PASSWORD must both be set; the password must be 14-128 characters.",
    );
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("ADMIN_EMAIL must be a valid email address.");
  }

  const existingUser = await one(
    "SELECT id, role FROM users WHERE email = ?",
    [email],
  );
  if (existingUser) {
    if (existingUser.role !== "admin") {
      throw new Error("ADMIN_EMAIL is already assigned to a non-admin account.");
    }
    return;
  }

  const passwordHash = await hashPassword(password);
  await execute(`
    INSERT INTO users (name, email, role, password_hash)
    VALUES (?, ?, 'admin', ?)
  `, ["Quản trị viên", email, passwordHash]);
  console.log("Created the configured administrator account.");
}

const RESET_TOKEN_DURATION = 15 * 60 * 1000; // 15 phút

function hashResetToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

function isProductionEnvironment() {
  return (
    process.env.NODE_ENV === "production" ||
    process.argv.includes("--production")
  );
}

function getPasswordResetUrl(token) {
  const configuredUrl =
    process.env.APP_URL?.trim() ||
    process.env.SITE_URL?.trim() ||
    (!isProductionEnvironment() ? "http://localhost:5173" : "");

  if (!configuredUrl) {
    throw new Error("APP_URL or SITE_URL must be configured for password reset.");
  }

  let resetUrl;
  try {
    resetUrl = new URL("/reset-password", configuredUrl);
  } catch {
    throw new Error("APP_URL or SITE_URL must be a valid absolute URL.");
  }

  if (
    !["http:", "https:"].includes(resetUrl.protocol) ||
    resetUrl.username ||
    resetUrl.password
  ) {
    throw new Error("Password reset URL must be a valid HTTP or HTTPS URL.");
  }
  if (isProductionEnvironment() && resetUrl.protocol !== "https:") {
    throw new Error("Password reset URL must use HTTPS in production.");
  }

  resetUrl.searchParams.set("token", token);
  return resetUrl.toString();
}

function buildPasswordResetHtml(name, resetLink) {
  const safeLink = escapeHtml(resetLink);
  return mailLayout(
    "Đặt lại mật khẩu",
    `Xin chào ${name},`,
    `<p style="margin:0 0 18px;font-size:15px;line-height:1.65;">Có yêu cầu đặt lại mật khẩu cho tài khoản Cafe 448 của bạn. Bấm nút bên dưới để chọn mật khẩu mới.</p>
<p style="margin:0 0 18px;"><a href="${safeLink}" style="display:inline-block;background:#465b43;color:#ffffff;text-decoration:none;font-size:14px;font-weight:bold;padding:14px 26px;">Đặt mật khẩu mới</a></p>
<p style="margin:0 0 12px;font-size:13px;line-height:1.6;color:#766b60;">Liên kết chỉ dùng được <strong>một lần</strong> và hết hạn sau <strong>15 phút</strong>. Nếu nút không bấm được, hãy sao chép đường dẫn sau vào trình duyệt:<br><a href="${safeLink}" style="color:#b66a43;word-break:break-all;">${safeLink}</a></p>
<p style="margin:0;font-size:13px;line-height:1.6;color:#766b60;">Nếu bạn không yêu cầu đổi mật khẩu, hãy bỏ qua email này. Mật khẩu hiện tại vẫn giữ nguyên.</p>`,
  );
}

async function sendPasswordResetEmail(user, resetLink) {
  if (!isMailConfigured()) {
    console.log(`[DEV] Reset password link for ${user.email}: ${resetLink}`);
    return;
  }

  await sendMail({
    to: user.email,
    subject: "Đặt lại mật khẩu tài khoản Cafe 448",
    text: [
      `Xin chào ${user.name},`,
      "",
      "Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản của bạn.",
      `Mở liên kết sau trong vòng 15 phút: ${resetLink}`,
      "",
      "Nếu bạn không yêu cầu thay đổi mật khẩu, hãy bỏ qua email này.",
    ].join("\n"),
    html: buildPasswordResetHtml(user.name, resetLink),
  });
}

export async function requestPasswordReset(email) {
  const normalizedEmail =
    typeof email === "string" ? email.trim().toLowerCase() : "";
  if (
    !normalizedEmail ||
    normalizedEmail.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
  ) {
    return { ok: true };
  }

  if (!isMailConfigured() && isProductionEnvironment()) {
    throw new Error("Chưa cấu hình gửi email nên không gửi được liên kết đặt lại mật khẩu.");
  }
  // Kiểm tra cấu hình URL trước khi tra cứu người dùng, để lỗi cấu hình
  // xảy ra giống nhau với mọi email và không làm lộ email nào đã đăng ký.
  getPasswordResetUrl("config-check");
  const now = Date.now();
  await execute(
    "DELETE FROM password_resets WHERE used = 1 OR expires_at <= ?",
    [now],
  );

  const user = await one(
    "SELECT id, email, name FROM users WHERE email = ?",
    [normalizedEmail],
  );
  if (!user) {
    return { ok: true };
  }

  await execute(
    "UPDATE password_resets SET used = 1 WHERE user_id = ? AND used = 0",
    [user.id],
  );

  const rawToken = randomBytes(32).toString("base64url");
  const tokenHash = hashResetToken(rawToken);
  const expiresAt = now + RESET_TOKEN_DURATION;

  await execute(
    `INSERT INTO password_resets (user_id, token_hash, expires_at, used, created_at)
     VALUES (?, ?, ?, 0, ?)`,
    [user.id, tokenHash, expiresAt, now],
  );

  // Gửi email chạy nền: phản hồi trả về ngay và giống hệt nhau dù email có
  // tồn tại hay không, kể cả khi máy chủ SMTP chậm hoặc đang lỗi.
  sendPasswordResetEmail(user, getPasswordResetUrl(rawToken)).catch(
    async (error) => {
      console.error(`Could not send the password reset email to user ${user.id}.`, error);
      try {
        await execute(
          "UPDATE password_resets SET used = 1 WHERE token_hash = ?",
          [tokenHash],
        );
      } catch (cleanupError) {
        console.error("Could not invalidate the unsent reset token.", cleanupError);
      }
    },
  );

  return { ok: true };
}

export async function resetPasswordWithToken(token, newPassword) {
  if (!token || typeof token !== "string") {
    return { error: "Token đặt lại mật khẩu không hợp lệ." };
  }
  if (typeof newPassword !== "string" || newPassword.length < 10 || newPassword.length > 128) {
    return { error: "Mật khẩu mới phải từ 10 đến 128 ký tự." };
  }

  const tokenHash = hashResetToken(token.trim());
  const now = Date.now();
  const connection = await database.getConnection();
  let transactionStarted = false;

  try {
    await connection.beginTransaction();
    transactionStarted = true;
    const [rows] = await connection.execute(
      `SELECT id, user_id, expires_at, used
       FROM password_resets
       WHERE token_hash = ?
       FOR UPDATE`,
      [tokenHash],
    );
    const record = rows[0];

    if (!record || record.used || record.expires_at <= now) {
      transactionStarted = false;
      await connection.rollback();
      return { error: "Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn." };
    }

    const newHash = await hashPassword(newPassword);
    await connection.execute(
      "UPDATE users SET password_hash = ? WHERE id = ?",
      [newHash, record.user_id],
    );
    await connection.execute(
      "UPDATE password_resets SET used = 1 WHERE user_id = ? AND used = 0",
      [record.user_id],
    );
    await connection.execute(
      "DELETE FROM sessions WHERE user_id = ?",
      [record.user_id],
    );
    await connection.commit();
    transactionStarted = false;
    return { ok: true };
  } catch (error) {
    if (transactionStarted) {
      transactionStarted = false;
      await connection.rollback();
    }
    throw error;
  } finally {
    connection.release();
  }
}