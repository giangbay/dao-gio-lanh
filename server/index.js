import "dotenv/config";
import compression from "compression";
import { createServer } from "node:http";
import express from "express";
import helmet from "helmet";
import { Server as SocketServer } from "socket.io";
import {
  closeDatabase,
  database,
  execute,
  initializeDatabase,
  many,
  one,
} from "./database.js";
import {
  getCategoryIllustration,
  MENU_CATEGORIES,
  SHOP_CATEGORIES,
} from "../src/menuCategories.js";
import { hasStory, itemIllustration, MAX_PHOTOS } from "../src/data/productGuides.js";
import { SITE_URL } from "../src/data/cafe.js";
import { displayImage } from "../src/data/stockPhotos.js";
import { SCHEDULE_WEEKS, THIS_WEEK, WEEKS_AHEAD } from "../src/data/shifts.js";
import { now, vietnamDate, vietnamDateTime, shiftVietnamDate } from "./lib/clock.js";
import { importLegacy } from "./content/legacyImport.js";
import { loadStore } from "./content/store.js";
import { asyncRoute, rateLimit, userError } from "./lib/http.js";
import { sendOrderMail } from "./services/mailer.js";
import { createPages } from "./lib/pages.js";
import { UPLOADS_DIR } from "./lib/paths.js";
import { createContentRouter } from "./routes/content.js";
import { changeStatus, CLIENT_KEY, CUSTOMER_STATUS, getOrderByClientKey, getResentOrder, NEXT_STATUSES, ORDER_STATUS, PAID_AMOUNT, priceItems, recordPayment, saveOrder, undoPayment } from "./services/orders.js";
import { createCounterRouter } from "./routes/counter.js";
import { createDashboardRouter, UNCONFIRMED_SHIFTS } from "./routes/dashboard.js";
import { createObjectRouter } from "./routes/object.js";
import { createAccountsRouter } from "./routes/accounts.js";
import { trackVisitor, visitorReport } from "./services/visitors.js";
import { createPushRouter } from "./routes/push.js";
import { createProfileRouter } from "./routes/profile.js";
import { createShopSheetRouter } from "./routes/shopSheet.js";
import { createTablesRouter } from "./routes/tables.js";
import { pushToAdmins, pushToUser, pushToWorkers } from "./services/push.js";
import { startPlanClock } from "./services/planClock.js";
import { startShopSheetClock } from "./services/shopSheet.js";
import { startOrderReminders } from "./services/reminders.js";
import { findTable } from "./services/tables.js";
import { tableLabel } from "../src/utils/tableLabel.js";
import { createSeoRouter, sitemapEntries } from "./routes/seo.js";
import { currentCommit, RUNNING_COMMIT } from "./services/ops.js";
import { getOrderingState, isOpenNow, setSetting } from "./services/settings.js";
import {
  bootstrapAdmin,
  clearSessionCookie,
  createSession,
  getSessionUser,
  hashPassword,
  hashSessionToken,
  readSessionToken,
  requireAdmin,
  requireAuth,
  requireStaffOrAdmin,
  requestPasswordReset,
  SESSION_COOKIE,
  resetPasswordWithToken,
  sessionCookie,
  verifyPassword,
} from "./auth.js";

const isProduction =
  process.env.NODE_ENV === "production" ||
  process.argv.includes("--production");
const port = Number(process.env.PORT ?? 3001);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be an integer between 1 and 65535.");
}
const pages = isProduction
  ? await createPages({ getMenu: getPublicMenu, getSite: getSiteState })
  : null;

await initializeDatabase();
await bootstrapAdmin();
await loadStore();
await importLegacy();

const app = express();
const httpServer = createServer(app);
const io = new SocketServer(httpServer);

/** Từ thứ Hai của tuần đầu tới Chủ nhật của tuần cuối trên Lịch ca (tuần trước tới 2 tuần nữa). */
function getScheduleRange(today) {
  const monday = new Date(`${today}T00:00:00Z`);
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7) - THIS_WEEK * 7);
  const lastSunday = new Date(monday);
  lastSunday.setUTCDate(lastSunday.getUTCDate() + SCHEDULE_WEEKS.length * 7 - 1);
  return [monday, lastSunday].map((date) => date.toISOString().slice(0, 10));
}

function toUtcSqlDateTime(date) {
  return date.toISOString().slice(0, 23).replace("T", " ");
}

/** Giờ bắt đầu ca kế tiếp đã duyệt của cùng người trong cùng ngày, theo giờ Việt Nam. */
const NEXT_SHIFT_START = `(SELECT MIN(later.start_time) FROM staff_shifts AS later
        WHERE later.user_id = staff_shifts.user_id AND later.shift_date = staff_shifts.shift_date
          AND later.start_time >= staff_shifts.end_time AND later.is_approved = 1)`;

const SHIFT_START = "(TIMESTAMP(staff_shifts.shift_date, staff_shifts.start_time) - INTERVAL 7 HOUR)";
/** Giờ ra của ca trước khi người đó làm lố sang giờ của ca này; không có thì NULL. */
const PREVIOUS_OUT = `(SELECT MAX(earlier.check_out_at) FROM staff_shifts AS earlier
        WHERE earlier.user_id = staff_shifts.user_id AND earlier.shift_date = staff_shifts.shift_date
          AND earlier.end_time <= staff_shifts.start_time AND earlier.uses_old_overtime = 0
          AND staff_shifts.is_approved = 1 AND staff_shifts.uses_old_overtime = 0 AND earlier.check_out_at > ${SHIFT_START})`;

/** Giờ vào được tính: phần ca trước làm lố sang ca này cộng vào đây. Ra ca trước rồi vào ngay trong vòng một phút thì coi là làm liền. */
const COUNTED_IN = `CASE
          WHEN staff_shifts.check_in_at <= ${SHIFT_START} OR ${PREVIOUS_OUT} IS NULL THEN staff_shifts.check_in_at
          WHEN ${PREVIOUS_OUT} > staff_shifts.check_in_at - INTERVAL 1 MINUTE THEN ${SHIFT_START}
          ELSE staff_shifts.check_in_at - INTERVAL TIMESTAMPDIFF(SECOND, ${SHIFT_START}, ${PREVIOUS_OUT}) SECOND
        END`;

/**
 * Số phút tính công: theo giờ vào, giờ ra; ca được xác nhận đủ ca thì lấy đúng thời lượng của ca. Bấm ra khi đã sang ca kế tiếp
 * của chính mình thì chỉ tính tới đầu ca đó, phần còn lại cộng vào ca kế tiếp: một giờ làm không vào hai ca và cũng không mất
 * (countedIn, countedOut trong src/utils/payroll.js).
 */
const WORKED_MINUTES = `CASE
        WHEN staff_shifts.is_full_shift THEN TIME_TO_SEC(TIMEDIFF(staff_shifts.end_time, staff_shifts.start_time)) DIV 60
        WHEN staff_shifts.check_in_at IS NOT NULL AND staff_shifts.check_out_at IS NOT NULL THEN GREATEST(0, TIMESTAMPDIFF(MINUTE, ${COUNTED_IN},
          IF(staff_shifts.uses_old_overtime, staff_shifts.check_out_at,
            LEAST(staff_shifts.check_out_at, COALESCE(TIMESTAMP(staff_shifts.shift_date, ${NEXT_SHIFT_START}) - INTERVAL 7 HOUR, staff_shifts.check_out_at)))))
      END`;

async function getStaffAttendance(shiftId) {
  return one(
    `
    SELECT id, user_id AS userId,
      DATE_FORMAT(shift_date, '%Y-%m-%d') AS shiftDate,
      TIME_FORMAT(start_time, '%H:%i') AS startTime,
      TIME_FORMAT(end_time, '%H:%i') AS endTime,
      DATE_FORMAT(check_in_at, '%Y-%m-%dT%H:%i:%s.%fZ') AS checkInAt,
      DATE_FORMAT(check_out_at, '%Y-%m-%dT%H:%i:%s.%fZ') AS checkOutAt,
      DATE_FORMAT(claimed_in_at, '%Y-%m-%dT%H:%i:%s.%fZ') AS claimedInAt,
      DATE_FORMAT(claimed_out_at, '%Y-%m-%dT%H:%i:%s.%fZ') AS claimedOutAt,
      claim_note AS claimNote,
      ${WORKED_MINUTES} AS workedMinutes,
      TIME_FORMAT(${NEXT_SHIFT_START}, '%H:%i') AS nextShiftStart,
      DATE_FORMAT(${PREVIOUS_OUT}, '%Y-%m-%dT%H:%i:%s.%fZ') AS previousOut,
      is_full_shift AS isFullShift, uses_old_overtime AS usesOldOvertime,
      is_approved AS isApproved,
      is_completed AS isCompleted
    FROM staff_shifts
    WHERE id = ?
  `,
    [shiftId],
  );
}

app.disable("x-powered-by");

// Trên VPS, ứng dụng thường chạy sau Nginx/Caddy. Nếu không tin proxy, mọi
// người dùng sẽ chung một IP (127.0.0.1) và giới hạn đăng nhập/đặt lại mật khẩu
// sẽ chặn tất cả mọi người cùng lúc. Mặc định chỉ tin proxy chạy trên cùng máy.
app.set("trust proxy", parseTrustProxy(process.env.TRUST_PROXY ?? "loopback"));
app.use(compression());
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        "default-src": ["'self'"],
        "frame-src": [
          "https://www.google.com",
          "https://*.google.com",
          "https://www.youtube-nocookie.com",
        ],
        "style-src": ["'self'", "'unsafe-inline'"],
        "font-src": ["'self'"],
        // Bài viết được chèn ảnh từ trang khác bằng địa chỉ https.
        "img-src": ["'self'", "data:", "blob:", "https:"],
        "media-src": ["'self'", "blob:"],
        "connect-src": ["'self'", "ws:", "wss:"],
      },
    },
  }),
);
// Tên file tải lên luôn là mã ngẫu nhiên và không bao giờ bị ghi đè, nên cache được lâu.
app.use(
  "/uploads",
  express.static(UPLOADS_DIR, { index: false, immutable: true, maxAge: "1y" }),
  (_request, response) => response.status(404).end(),
);

app.use("/api/auth", (_request, response, next) => {
  response.setHeader("Cache-Control", "no-store");
  next();
});
app.use("/api", (request, response, next) => {
  if (
    !["GET", "HEAD", "OPTIONS"].includes(request.method) &&
    request.get("x-requested-with") !== "XMLHttpRequest"
  ) {
    response.status(403).json({ error: "Yêu cầu không hợp lệ." });
    return;
  }
  next();
});

// Admin vừa sửa món, bài viết hay tạm ngừng nhận đơn thì trang HTML phải theo ngay.
app.use("/api", (request, response, next) => {
  const changesPages = request.method !== "GET" && !request.path.startsWith("/analytics/");
  if (pages && changesPages) response.on("finish", pages.clearCache);
  next();
});
app.use(createContentRouter());
app.use(createSeoRouter({ getMenu: getPublicMenu }));
app.use(createDashboardRouter());
app.use(express.json({ limit: "32kb" }));
app.use(createObjectRouter());
app.use(createAccountsRouter({ onRoleChange: (...change) => moveSockets(...change) }));
app.use(createCounterRouter({ announceOrder }));
app.use(createPushRouter());
app.use(createTablesRouter());
app.use(createShopSheetRouter());
app.use(createProfileRouter());

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  message: { error: "Bạn đã thử quá nhiều lần. Vui lòng chờ và thử lại." },
});
const forgotPasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  message: {
    error:
      "Bạn đã yêu cầu đặt lại mật khẩu quá nhiều lần. Vui lòng thử lại sau.",
  },
});
const resetPasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  message: {
    error: "Bạn đã thử đặt mật khẩu mới quá nhiều lần. Vui lòng thử lại sau.",
  },
});
const registrationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  message: { error: "Bạn đã tạo quá nhiều tài khoản. Vui lòng thử lại sau." },
});
const chatWriteLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  message: { error: "Bạn đang gửi quá nhanh. Vui lòng chờ một chút." },
});
const pageViewLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 90,
  message: { error: "Đã ghi nhận quá nhiều lượt xem. Vui lòng thử lại sau." },
});
const orderWriteLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  message: { error: "Bạn đang đặt món quá nhanh. Vui lòng thử lại sau." },
});

const menuItemSelect = `
  SELECT id, name, english_name AS englishName, category, description,
    introduction, price, image, image_alt AS imageAlt,
    gallery_images AS galleryImages, best_seller AS bestSeller, status
  FROM menu_items
`;
/** "2026-12-25" thành "25/12" cho các câu thông báo. */
const shortDate = (date) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;
const MENU_STATUSES = ["active", "soldout", "hidden"];

function validateMenuItem(body) {
  const text = (value) => (typeof value === "string" ? value.trim() : "");
  const name = text(body?.name);
  const englishName = text(body?.englishName);
  const category = text(body?.category);
  const description = text(body?.description);
  const introduction = text(body?.introduction);
  const price = body?.price;
  const bestSeller = body?.bestSeller === true;
  const status = body?.status ?? "active";
  const galleryImages = body?.galleryImages ?? [];

  if (name.length < 2 || name.length > 120) {
    return { error: "Tên món cần có từ 2 đến 120 ký tự." };
  }
  if (englishName.length > 120) {
    return { error: "Tên tiếng Anh tối đa 120 ký tự." };
  }
  if (!MENU_CATEGORIES.some((item) => item.value === category)) {
    return { error: "Vui lòng chọn một danh mục sản phẩm hợp lệ." };
  }
  if (description.length > 500) {
    return { error: "Mô tả tối đa 500 ký tự." };
  }
  if (introduction.length > 5000) {
    return { error: "Phần giới thiệu tối đa 5.000 ký tự." };
  }
  if (!Number.isSafeInteger(price) || price < 0 || price > 100_000_000) {
    return { error: "Giá món cần là số nguyên từ 0 đến 100.000.000." };
  }
  if (!MENU_STATUSES.includes(status)) {
    return { error: "Trạng thái món không hợp lệ." };
  }
  if (!Array.isArray(galleryImages) || galleryImages.length > MAX_PHOTOS) {
    return { error: `Mỗi món có tối đa ${MAX_PHOTOS} hình ảnh.` };
  }

  const validatedGallery = [];
  for (const galleryImage of galleryImages) {
    const url = text(galleryImage?.url);
    const alt = text(galleryImage?.alt);
    if (url.length > 1000 || alt.length < 2 || alt.length > 250) {
      return { error: "Vui lòng nhập đủ đường dẫn và mô tả cho từng hình ảnh." };
    }
    if (!/^\/(uploads|photos)\/[\w./-]+$/.test(url) || url.includes("..")) {
      return { error: "Hình ảnh cần được tải lên từ trang quản trị." };
    }
    validatedGallery.push({ url, alt });
  }
  if (
    new Set(validatedGallery.map(({ url }) => url)).size !==
    validatedGallery.length
  ) {
    return { error: "Các hình ảnh cần có đường dẫn khác nhau." };
  }

  return {
    value: {
      name,
      englishName,
      category,
      description,
      introduction,
      price,
      bestSeller,
      status,
      galleryImages: validatedGallery,
    },
  };
}

// Món chưa có ảnh thật (hoặc vừa bỏ hết ảnh thật) dùng hình riêng của món; món lạ giữ hình đang có, đổi nhóm thì theo nhóm mới.
function getMainImage(item, existing) {
  const [photo] = item.galleryImages;
  if (photo) return photo;
  const drawing = itemIllustration(item);
  const keepsDrawing = existing?.image.startsWith("/minh-hoa/") && existing.category === item.category && drawing === getCategoryIllustration(item.category);
  return { url: keepsDrawing ? existing.image : drawing, alt: `Hình minh hoạ ${item.name}` };
}

function normalizeMenuItem(item) {
  return {
    ...item,
    image: displayImage(item.image),
    imageAlt: item.imageAlt.replace(/^Hình minh hoạ/, "Ảnh minh hoạ"),
    bestSeller: Boolean(item.bestSeller),
    galleryImages:
      typeof item.galleryImages === "string"
        ? JSON.parse(item.galleryImages)
        : item.galleryImages,
  };
}

function setSessionCookie(response, token, expiresAt) {
  response.setHeader(
    "Set-Cookie",
    sessionCookie(token, expiresAt, isProduction),
  );
}

async function getUserById(id) {
  return await one(
    `
    SELECT id, name, email, role
    FROM users
    WHERE id = ?
  `,
    [id],
  );
}

async function getPostById(id) {
  const post = await one(
    `
    SELECT posts.id, posts.content, posts.created_at AS createdAt,
      users.id AS userId, users.name AS authorName, users.role AS authorRole
    FROM posts
    JOIN users ON users.id = posts.user_id
    WHERE posts.id = ?
  `,
    [id],
  );
  if (!post) return null;

  const comments = await many(
    `
    SELECT comments.id, comments.message, comments.created_at AS createdAt,
      users.id AS userId, users.name AS authorName, users.role AS authorRole
    FROM comments
    JOIN users ON users.id = comments.user_id
    WHERE comments.post_id = ?
    ORDER BY comments.id
  `,
    [id],
  );

  return {
    id: post.id,
    content: post.content,
    createdAt: post.createdAt,
    author: { id: post.userId, name: post.authorName, role: post.authorRole },
    comments: comments.map((comment) => ({
      id: comment.id,
      message: comment.message,
      createdAt: comment.createdAt,
      author: {
        id: comment.userId,
        name: comment.authorName,
        role: comment.authorRole,
      },
    })),
  };
}

async function authenticateSocket(socket, next) {
  try {
    const cookies = socket.handshake.headers.cookie ?? "";
    const token = cookies
      .split(";")
      .map((cookie) => cookie.trim())
      .find((cookie) => cookie.startsWith(`${SESSION_COOKIE}=`))
      ?.slice(SESSION_COOKIE.length + 1);
    socket.data.user = await getSessionUser(
      token ? decodeURIComponent(token) : null,
    );
    next();
  } catch (error) {
    next(error);
  }
}

io.use(authenticateSocket);
/** Mỗi người chỉ nhận tin mà họ cũng xem được qua API. */
function placeSocket(socket) {
  if (socket.data.user) socket.join("chat");
  if (["staff", "admin"].includes(socket.data.user?.role)) {
    socket.join("orders:staff");
    socket.join("staff-shift:schedule");
  }
  if (socket.data.user?.role === "admin") {
    socket.join("staff-shift:admins");
  } else if (socket.data.user?.role === "staff") {
    socket.join(`staff-shift:user:${socket.data.user.id}`);
  }
}
io.on("connection", placeSocket);

/** Vừa cấp hoặc thu vai trò: người đang mở trang vào đúng nhóm nhận tin ngay, không đợi tải lại. */
async function moveSockets(userId, role) {
  for (const socket of await io.fetchSockets()) {
    if (String(socket.data.user?.id) !== String(userId)) continue;
    for (const room of socket.rooms) if (room !== socket.id) socket.leave(room);
    socket.data.user = { ...socket.data.user, role };
    placeSocket(socket);
  }
}

app.post(
  "/api/auth/forgot-password",
  forgotPasswordLimiter,
  asyncRoute(async (request, response) => {
    const email =
      typeof request.body?.email === "string" ? request.body.email : "";
    await requestPasswordReset(email);
    response.json({
      message:
        "Nếu email tồn tại trong hệ thống, liên kết đặt lại mật khẩu đã được tạo.",
    });
  }),
);

app.post(
  "/api/auth/reset-password",
  resetPasswordLimiter,
  asyncRoute(async (request, response) => {
    const token =
      typeof request.body?.token === "string" ? request.body.token : "";
    const newPassword =
      typeof request.body?.newPassword === "string"
        ? request.body.newPassword
        : "";

    const result = await resetPasswordWithToken(token, newPassword);
    if (result.error) {
      response.status(400).json({ error: result.error });
      return;
    }

    response.json({
      message:
        "Đặt lại mật khẩu thành công. Bạn có thể đăng nhập bằng mật khẩu mới.",
    });
  }),
);

app.get(
  "/api/auth/me",
  asyncRoute(async (request, response) => {
    response.json({ user: await getSessionUser(readSessionToken(request)) });
  }),
);

app.post(
  "/api/analytics/page-view",
  pageViewLimiter,
  asyncRoute(async (request, response) => {
    const rawPath = request.body?.path;
    if (
      typeof rawPath !== "string" ||
      !rawPath.startsWith("/") ||
      rawPath.length > 500
    ) {
      response.status(400).json({ error: "Đường dẫn trang không hợp lệ." });
      return;
    }

    let path;
    try {
      const parsedPath = new URL(rawPath, "http://localhost");
      if (parsedPath.origin !== "http://localhost") {
        response.status(400).json({ error: "Đường dẫn trang không hợp lệ." });
        return;
      }
      path = parsedPath.pathname;
    } catch {
      response.status(400).json({ error: "Đường dẫn trang không hợp lệ." });
      return;
    }

    if (path.length > 300) {
      response.status(400).json({ error: "Đường dẫn trang quá dài." });
      return;
    }
    if (/^\/(admin|login|ho-so|chat|shifts|orders|payroll|hoa-don)(\/|$)/.test(path)) {
      response.status(204).end();
      return;
    }

    await execute(
      `
      INSERT INTO site_page_views (view_date, path, views)
      VALUES (?, ?, 1)
      ON DUPLICATE KEY UPDATE views = views + 1
    `,
      [vietnamDate(), path],
    );
    await trackVisitor(request, response, { secure: isProduction });
    response.status(204).end();
  }),
);

app.post(
  "/api/auth/register",
  registrationLimiter,
  asyncRoute(async (request, response) => {
    const name =
      typeof request.body?.name === "string" ? request.body.name.trim() : "";
    const email =
      typeof request.body?.email === "string"
        ? request.body.email.trim().toLowerCase()
        : "";
    const password =
      typeof request.body?.password === "string" ? request.body.password : "";

    if (name.length < 2 || name.length > 60) {
      response.status(400).json({ error: "Tên cần có từ 2 đến 60 ký tự." });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      response.status(400).json({ error: "Vui lòng nhập email hợp lệ." });
      return;
    }
    if (password.length < 10 || password.length > 128) {
      response
        .status(400)
        .json({ error: "Mật khẩu cần có từ 10 đến 128 ký tự." });
      return;
    }

    const passwordHash = await hashPassword(password);
    let result;
    try {
      result = await execute(
        `
        INSERT INTO users (name, email, role, password_hash)
        VALUES (?, ?, 'customer', ?)
      `,
        [name, email, passwordHash],
      );
    } catch (error) {
      if (error.code === "ER_DUP_ENTRY") {
        response.status(409).json({ error: "Email này đã được đăng ký." });
        return;
      }
      throw error;
    }

    const user = await getUserById(result.insertId);
    const session = await createSession(user.id);
    setSessionCookie(response, session.token, session.expiresAt);
    response.status(201).json({ user });
  }),
);

app.post(
  "/api/auth/login",
  loginLimiter,
  asyncRoute(async (request, response) => {
    const email =
      typeof request.body?.email === "string"
        ? request.body.email.trim().toLowerCase()
        : "";
    const password =
      typeof request.body?.password === "string" ? request.body.password : "";
    const account = await one(
      `
      SELECT id, password_hash AS passwordHash
      FROM users
      WHERE email = ?
    `,
      [email],
    );

    if (
      !account?.passwordHash ||
      !(await verifyPassword(password, account.passwordHash))
    ) {
      response
        .status(401)
        .json({ error: "Email hoặc mật khẩu không chính xác." });
      return;
    }

    const user = await getUserById(account.id);
    const session = await createSession(user.id);
    setSessionCookie(response, session.token, session.expiresAt);
    response.json({ user });
  }),
);

app.post(
  "/api/auth/logout",
  requireAuth,
  asyncRoute(async (request, response) => {
    await execute("DELETE FROM sessions WHERE token_hash = ?", [
      hashSessionToken(request.sessionToken),
    ]);
    response.setHeader("Set-Cookie", clearSessionCookie(isProduction));
    response.status(204).end();
  }),
);

async function getPublicMenu() {
  const items = await many(
    `${menuItemSelect} WHERE status <> 'hidden' ORDER BY sort_order, id`,
  );
  return items.map(normalizeMenuItem);
}

app.get(
  "/api/menu",
  asyncRoute(async (_request, response) => {
    response.json(await getPublicMenu());
  }),
);

app.get(
  "/api/admin/menu",
  requireAuth,
  requireAdmin,
  asyncRoute(async (_request, response) => {
    const items = await many(`${menuItemSelect} ORDER BY sort_order, id`);
    response.setHeader("Cache-Control", "no-store");
    response.json(items.map(normalizeMenuItem));
  }),
);

async function getSiteState() {
  const [ordering, shopItem] = await Promise.all([
    getOrderingState(),
    one(
      `SELECT id FROM menu_items
       WHERE status <> 'hidden' AND category IN (${SHOP_CATEGORIES.map(() => "?").join(", ")})
       LIMIT 1`,
      SHOP_CATEGORIES.map(({ value }) => value),
    ),
  ]);
  return { ordering, isOpenNow: isOpenNow(), hasShop: Boolean(shopItem) };
}

app.get(
  "/api/site",
  asyncRoute(async (_request, response) => {
    response.setHeader("Cache-Control", "no-store");
    response.json(await getSiteState());
  }),
);

app.put(
  "/api/admin/ordering",
  requireAuth,
  requireStaffOrAdmin,
  asyncRoute(async (request, response) => {
    if (typeof request.body?.enabled !== "boolean") {
      response.status(400).json({ error: "Vui lòng chọn nhận đơn hay tạm ngừng." });
      return;
    }
    await setSetting("ordering", { enabled: request.body.enabled });
    response.json(await getOrderingState());
  }),
);

function announceOrder(id, reason) {
  // Chỉ báo mã đơn. Trang quản lý tự tải chi tiết bằng tài khoản của mình.
  // reason "created" là khách đặt trên web và "waiting" là đơn chờ quá lâu (máy nhân viên reo chuông),
  // "counter" là đơn tạo tại quầy, "updated" là đơn đổi trạng thái hoặc được sửa.
  io.to("orders:staff").emit("orders:changed", { id, reason });
}

app.get(
  "/api/orders/track/:clientKey",
  asyncRoute(async (request, response) => {
    const order = CLIENT_KEY.test(request.params.clientKey)
      ? await getOrderByClientKey(request.params.clientKey)
      : null;
    response.setHeader("Cache-Control", "no-store");
    if (!order) {
      response.status(404).json({ error: "Không tìm thấy đơn hàng." });
      return;
    }
    response.json({ id: order.id, status: order.status, total: order.total });
  }),
);

/** Hoá đơn cho khách xem bằng khoá riêng của đơn (mã QR trên hoá đơn). Không kèm số điện thoại, tên nhân viên. */
app.get(
  "/api/orders/receipt/:clientKey",
  asyncRoute(async (request, response) => {
    const order = CLIENT_KEY.test(request.params.clientKey)
      ? await one(
          `SELECT id, ${CUSTOMER_STATUS} AS status, total, payment, ${PAID_AMOUNT} AS paidAmount, fulfillment, table_number AS tableNumber,
             customer_name AS customerName, note, created_at AS createdAt
           FROM orders WHERE client_key = ?`,
          [request.params.clientKey],
        )
      : null;
    response.setHeader("Cache-Control", "no-store");
    if (!order) {
      response.status(404).json({ error: "Không tìm thấy hoá đơn này." });
      return;
    }
    const items = await many(
      "SELECT item_name AS name, quantity, unit_price AS unitPrice FROM order_items WHERE order_id = ? ORDER BY id",
      [order.id],
    );
    response.json({
      ...order,
      id: Number(order.id),
      total: Number(order.total),
      paidAmount: Number(order.paidAmount),
      items: items.map((item) => ({ name: item.name, quantity: Number(item.quantity), unitPrice: Number(item.unitPrice) })),
    });
  }),
);

app.post(
  "/api/orders",
  orderWriteLimiter,
  asyncRoute(async (request, response) => {
    const sessionUser = await getSessionUser(readSessionToken(request));
    // Khách quét mã trên bàn: số bàn lấy theo mã, không cần để lại tên và số điện thoại.
    const isFromTable = request.body?.tableCode !== undefined;
    const table = isFromTable ? await findTable(request.body.tableCode) : null;
    const customerName =
      (typeof request.body?.customerName === "string"
        ? request.body.customerName.trim()
        : (sessionUser?.name ?? "")) || (table ? "Khách tại bàn" : "");
    const customerPhone =
      typeof request.body?.customerPhone === "string"
        ? request.body.customerPhone.trim()
        : "";
    const phoneDigits = customerPhone.replace(/\D/g, "");
    const fulfillment = table ? "dine_in" : request.body?.fulfillment;
    const tableNumber =
      table?.name ??
      (typeof request.body?.tableNumber === "string"
        ? request.body.tableNumber.trim()
        : "");
    const note =
      typeof request.body?.note === "string" ? request.body.note.trim() : "";
    const clientKey = request.body?.clientKey ?? null;

    if (clientKey !== null && !CLIENT_KEY.test(clientKey)) {
      response.status(400).json({ error: "Đơn hàng không hợp lệ." });
      return;
    }
    // Khách bấm hai lần hoặc gửi lại sau khi rớt mạng: trả về đúng đơn đã nhận.
    const cart = { items: request.body?.items, toppings: request.body?.toppings ?? 0, note, fulfillment, tableNumber: fulfillment === "dine_in" ? tableNumber : "" };
    const sentOrder = clientKey ? await getResentOrder(clientKey, cart) : null;
    if (sentOrder) {
      response.json(sentOrder);
      return;
    }
    const ordering = await getOrderingState();
    if (!ordering.open) {
      response.status(409).json({ error: ordering.message });
      return;
    }
    if (isFromTable && !table) {
      response.status(400).json({ error: "Mã bàn này không còn dùng. Bạn quét lại mã trên bàn hoặc tự nhập số bàn nhé.", tableCode: "unknown" });
      return;
    }
    if (note.length > 300) {
      response.status(400).json({ error: "Ghi chú tối đa 300 ký tự." });
      return;
    }

    if (customerName.length < 2 || customerName.length > 120) {
      response
        .status(400)
        .json({ error: "Tên người nhận cần có từ 2 đến 120 ký tự." });
      return;
    }
    const mayOmitPhone = table && !customerPhone;
    if (!mayOmitPhone && (!/^[+\d().\s-]{7,40}$/.test(customerPhone) || phoneDigits.length < 7)) {
      response
        .status(400)
        .json({ error: "Vui lòng nhập số điện thoại hợp lệ." });
      return;
    }
    if (!["dine_in", "takeaway"].includes(fulfillment)) {
      response
        .status(400)
        .json({ error: "Vui lòng chọn tại quán hoặc mang đi." });
      return;
    }
    if (
      fulfillment === "dine_in" &&
      (tableNumber.length < 1 || tableNumber.length > 20)
    ) {
      response
        .status(400)
        .json({ error: "Vui lòng nhập số bàn từ 1 đến 20 ký tự." });
      return;
    }
    const toppings = request.body.toppings ?? 0;
    if (!Number.isSafeInteger(toppings) || toppings < 0 || toppings > 20) {
      response.status(400).json({ error: "Số topping cần từ 0 đến 20." });
      return;
    }
    const { items, total } = await priceItems(request.body.items, { toppings });
    const { isNew, payment: _payment, ...order } = await saveOrder({
      userId: sessionUser?.id,
      channel: "web",
      customerName,
      customerPhone,
      fulfillment,
      tableNumber: fulfillment === "dine_in" ? tableNumber : "",
      status: "pending",
      note,
      clientKey,
      items,
      total,
    });
    if (!isNew) {
      // Hai lần gửi tới cùng lúc: lần kia đã được nhận trong lúc lần này còn đang kiểm tra.
      response.json(await getResentOrder(clientKey, cart));
      return;
    }
    response.status(201).json(order);
    const { id } = order;
    announceOrder(id, "created");
    pushToWorkers({
      title: `Đơn mới #${id}`,
      body: `${items.reduce((sum, item) => sum + item.quantity, 0)} món, ${total.toLocaleString("vi-VN")}đ, ${fulfillment === "dine_in" ? tableLabel(tableNumber) : "mang đi"}`,
      url: `/orders#don-${id}`,
      tag: `don-${id}`,
    });
    // Gửi mail sau khi đã trả lời khách; mail lỗi không được làm hỏng đơn.
    sendOrderMail({ id, customerName, customerPhone, fulfillment, tableNumber, note, total, items })
      .then((mailStatus) => execute("UPDATE orders SET mail_status = ? WHERE id = ?", [mailStatus, id]))
      .catch((error) => console.error("Không ghi được trạng thái mail.", error));
  }),
);

app.get(
  "/api/orders",
  requireAuth,
  requireStaffOrAdmin,
  asyncRoute(async (request, response) => {
    const orders = await many(`
      SELECT orders.id, client_key AS clientKey, channel, customer_name AS customerName, customer_phone AS customerPhone,
        fulfillment, table_number AS tableNumber, ${ORDER_STATUS} AS status, total, payment, ${PAID_AMOUNT} AS paidAmount, note,
        mail_status AS mailStatus, creators.name AS createdBy, orders.created_at AS createdAt
      FROM orders
      LEFT JOIN users AS creators ON creators.id = orders.created_by
      ORDER BY orders.status IN ('completed', 'cancelled'), orders.created_at DESC, orders.id DESC
      LIMIT 300
    `);
    const orderIds = orders.map((order) => Number(order.id));
    const orderItems = orderIds.length
      ? await many(
          `SELECT id, order_id AS orderId, menu_item_id AS menuItemId, item_name AS name, quantity,
            unit_price AS unitPrice
          FROM order_items
          WHERE order_id IN (${orderIds.map(() => "?").join(", ")})
          ORDER BY id`,
          orderIds,
        )
      : [];
    const itemsByOrder = new Map();
    for (const item of orderItems) {
      const orderId = Number(item.orderId);
      const items = itemsByOrder.get(orderId) ?? [];
      items.push({
        id: Number(item.id),
        menuItemId: item.menuItemId === null ? null : Number(item.menuItemId),
        name: item.name,
        quantity: Number(item.quantity),
        unitPrice: Number(item.unitPrice),
      });
      itemsByOrder.set(orderId, items);
    }
    const changes = orderIds.length
      ? await many(
          `SELECT order_id AS orderId, actor_name AS \`by\`, summary, old_total AS oldTotal, new_total AS newTotal, created_at AS at
           FROM order_changes WHERE order_id IN (${orderIds.map(() => "?").join(", ")}) ORDER BY id`,
          orderIds,
        )
      : [];
    const receipts = orderIds.length
      ? await many(
          `SELECT order_id AS orderId, method, amount, actor_name AS \`by\`, created_at AS at
           FROM order_payments WHERE order_id IN (${orderIds.map(() => "?").join(", ")}) ORDER BY id`,
          orderIds,
        )
      : [];
    const lastReceipt = new Map(receipts.map(({ orderId, ...receipt }) => [Number(orderId), receipt]));
    // Đơn sửa nhiều lần thì chỉ cần lần gần nhất trên thẻ đơn.
    const lastChange = new Map(changes.map(({ orderId, ...change }) => [Number(orderId), change]));
    const [revenue, completedTransactions] =
      request.user.role === "admin"
        ? await Promise.all([
            one(`
            SELECT COALESCE(SUM(total), 0) AS total,
              COUNT(*) AS completedOrders
            FROM orders
            WHERE status = 'completed'
          `),
            many(`
            SELECT id, customer_name AS customerName,
              customer_phone AS customerPhone, fulfillment,
              table_number AS tableNumber, total, created_at AS createdAt
            FROM orders
            WHERE status = 'completed'
            ORDER BY created_at DESC, id DESC
            LIMIT 100
          `),
          ])
        : [null, null];

    response.setHeader("Cache-Control", "no-store");
    response.json({
      orders: orders.map((order) => ({
        ...order,
        id: Number(order.id),
        total: Number(order.total),
        paidAmount: Number(order.paidAmount),
        receipt: lastReceipt.get(Number(order.id)) ?? null,
        items: itemsByOrder.get(Number(order.id)) ?? [],
        change: lastChange.get(Number(order.id)) ?? null,
      })),
      revenue: revenue
        ? {
            total: Number(revenue.total),
            completedOrders: Number(revenue.completedOrders),
            transactions: completedTransactions.map((transaction) => ({
              ...transaction,
              id: Number(transaction.id),
              total: Number(transaction.total),
            })),
          }
        : null,
    });
  }),
);

app.get(
  "/api/admin/revenue",
  requireAuth,
  requireAdmin,
  asyncRoute(async (request, response) => {
    const month = request.query.month;
    if (
      typeof month !== "string" ||
      !/^\d{4}-(0[1-9]|1[0-2])$/.test(month) ||
      Number(month.slice(0, 4)) < 1000 ||
      Number(month.slice(0, 4)) > 9998
    ) {
      response.status(400).json({ error: "Tháng cần xem không hợp lệ." });
      return;
    }

    const year = month.slice(0, 4);
    const [daily, monthly] = await Promise.all([
      many(
        `
        SELECT DATE_FORMAT(DATE_ADD(created_at, INTERVAL 7 HOUR), '%Y-%m-%d') AS period,
          COALESCE(SUM(total), 0) AS total, COUNT(*) AS orderCount
        FROM orders
        WHERE status = 'completed'
          AND DATE_FORMAT(DATE_ADD(created_at, INTERVAL 7 HOUR), '%Y-%m') = ?
        GROUP BY DATE_FORMAT(DATE_ADD(created_at, INTERVAL 7 HOUR), '%Y-%m-%d')
        ORDER BY period
      `,
        [month],
      ),
      many(
        `
        SELECT DATE_FORMAT(DATE_ADD(created_at, INTERVAL 7 HOUR), '%Y-%m') AS period,
          COALESCE(SUM(total), 0) AS total, COUNT(*) AS orderCount
        FROM orders
        WHERE status = 'completed'
          AND DATE_FORMAT(DATE_ADD(created_at, INTERVAL 7 HOUR), '%Y') = ?
        GROUP BY DATE_FORMAT(DATE_ADD(created_at, INTERVAL 7 HOUR), '%Y-%m')
        ORDER BY period
      `,
        [year],
      ),
    ]);

    response.setHeader("Cache-Control", "no-store");
    response.json({
      month,
      year,
      daily: daily.map((item) => ({
        period: item.period,
        total: Number(item.total),
        orderCount: Number(item.orderCount),
      })),
      monthly: monthly.map((item) => ({
        period: item.period,
        total: Number(item.total),
        orderCount: Number(item.orderCount),
      })),
    });
  }),
);

app.patch(
  "/api/orders/:orderId/status",
  requireAuth,
  requireStaffOrAdmin,
  asyncRoute(async (request, response) => {
    const orderId = Number(request.params.orderId);
    if (!NEXT_STATUSES.includes(request.body?.status)) throw userError(400, "Trạng thái đơn hàng không hợp lệ.");
    response.json(await changeStatus(orderId, request.body.status, request.user));
    announceOrder(orderId, "updated");
  }),
);

/** Xác nhận đã nhận tiền, hoặc ghi rằng khách sẽ chuyển khoản và đang chờ tiền vào. */
app.post(
  "/api/orders/:orderId/payment",
  requireAuth,
  requireStaffOrAdmin,
  asyncRoute(async (request, response) => {
    const orderId = Number(request.params.orderId);
    response.json(await recordPayment(orderId, { method: request.body?.method, isReceived: request.body?.received === true }, request.user));
    announceOrder(orderId, "updated");
  }),
);

app.delete(
  "/api/orders/:orderId/payment",
  requireAuth,
  requireStaffOrAdmin,
  asyncRoute(async (request, response) => {
    const orderId = Number(request.params.orderId);
    response.json(await undoPayment(orderId, request.user));
    announceOrder(orderId, "updated");
  }),
);

app.get(
  "/api/menu/:menuId/reviews",
  asyncRoute(async (request, response) => {
    const menuId = Number(request.params.menuId);
    if (!Number.isSafeInteger(menuId) || menuId < 1) {
      response.status(400).json({ error: "Món ăn không hợp lệ." });
      return;
    }

    const menuItem = await one("SELECT id FROM menu_items WHERE id = ?", [
      menuId,
    ]);
    if (!menuItem) {
      response.status(404).json({ error: "Không tìm thấy món ăn." });
      return;
    }

    const [reviews, summary, currentUser] = await Promise.all([
      many(
        `
        SELECT menu_reviews.id, menu_reviews.rating, menu_reviews.content,
          menu_reviews.created_at AS createdAt,
          users.name AS authorName
        FROM menu_reviews
        JOIN users ON users.id = menu_reviews.user_id
        WHERE menu_reviews.menu_item_id = ?
        ORDER BY menu_reviews.created_at DESC, menu_reviews.id DESC
        LIMIT 50
      `,
        [menuId],
      ),
      one(
        `
        SELECT COUNT(*) AS totalReviews, AVG(rating) AS averageRating
        FROM menu_reviews
        WHERE menu_item_id = ?
      `,
        [menuId],
      ),
      getSessionUser(readSessionToken(request)),
    ]);

    const ownReview =
      currentUser?.role === "customer"
        ? await one(
            `
          SELECT id, rating, content
          FROM menu_reviews
          WHERE menu_item_id = ? AND user_id = ?
        `,
            [menuId, currentUser.id],
          )
        : null;

    response.setHeader("Cache-Control", "no-store");
    response.json({
      reviews,
      totalReviews: Number(summary.totalReviews),
      averageRating: summary.averageRating ? Number(summary.averageRating) : 0,
      ownReview,
    });
  }),
);

app.post(
  "/api/menu/:menuId/reviews",
  chatWriteLimiter,
  requireAuth,
  asyncRoute(async (request, response) => {
    if (request.user.role !== "customer") {
      response
        .status(403)
        .json({ error: "Chỉ tài khoản khách hàng mới có thể đánh giá món." });
      return;
    }

    const menuId = Number(request.params.menuId);
    if (!Number.isSafeInteger(menuId) || menuId < 1) {
      response.status(400).json({ error: "Món ăn không hợp lệ." });
      return;
    }
    const menuItem = await one("SELECT id FROM menu_items WHERE id = ?", [
      menuId,
    ]);
    if (!menuItem) {
      response.status(404).json({ error: "Không tìm thấy món ăn." });
      return;
    }

    const rating = request.body?.rating;
    const content =
      typeof request.body?.content === "string"
        ? request.body.content.trim()
        : "";
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      response.status(400).json({ error: "Điểm đánh giá cần từ 1 đến 5 sao." });
      return;
    }
    if (content.length < 3 || content.length > 600) {
      response
        .status(400)
        .json({ error: "Nhận xét cần có từ 3 đến 600 ký tự." });
      return;
    }

    await execute(
      `
      INSERT INTO menu_reviews (menu_item_id, user_id, rating, content)
      VALUES (?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        rating = VALUES(rating),
        content = VALUES(content),
        updated_at = CURRENT_TIMESTAMP
    `,
      [menuId, request.user.id, rating, content],
    );

    const review = await one(
      `
      SELECT menu_reviews.id, menu_reviews.rating, menu_reviews.content,
        menu_reviews.created_at AS createdAt, users.name AS authorName
      FROM menu_reviews
      JOIN users ON users.id = menu_reviews.user_id
      WHERE menu_reviews.menu_item_id = ? AND menu_reviews.user_id = ?
    `,
      [menuId, request.user.id],
    );
    response.status(201).json(review);
  }),
);

app.post(
  "/api/admin/menu",
  requireAuth,
  requireAdmin,
  asyncRoute(async (request, response) => {
    const validation = validateMenuItem(request.body);
    if (validation.error) {
      response.status(400).json({ error: validation.error });
      return;
    }
    const {
      name,
      englishName,
      category,
      description,
      introduction,
      price,
      bestSeller,
      status,
      galleryImages,
    } = validation.value;
    const mainImage = getMainImage(validation.value);

    let result;
    try {
      result = await execute(
        `
        INSERT INTO menu_items
          (name, english_name, category, description, introduction, price,
            image, image_alt, gallery_images, best_seller, status, sort_order)
        SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(MAX(sort_order), 0) + 1
        FROM menu_items
      `,
        [
          name,
          englishName,
          category,
          description,
          introduction,
          price,
          mainImage.url,
          mainImage.alt,
          JSON.stringify(galleryImages),
          bestSeller,
          status,
        ],
      );
    } catch (error) {
      if (error.code === "ER_DUP_ENTRY") {
        response
          .status(409)
          .json({ error: "Tên món này đã có trong thực đơn." });
        return;
      }
      throw error;
    }

    const item = await one(`${menuItemSelect} WHERE id = ?`, [result.insertId]);
    response.status(201).json(normalizeMenuItem(item));
  }),
);

app.put(
  "/api/admin/menu/:menuId",
  requireAuth,
  requireAdmin,
  asyncRoute(async (request, response) => {
    const menuId = Number(request.params.menuId);
    if (!Number.isSafeInteger(menuId) || menuId < 1) {
      response.status(400).json({ error: "Món ăn không hợp lệ." });
      return;
    }
    const existing = await one(
      "SELECT id, category, image FROM menu_items WHERE id = ?",
      [menuId],
    );
    if (!existing) {
      response.status(404).json({ error: "Không tìm thấy món ăn." });
      return;
    }

    const validation = validateMenuItem(request.body);
    if (validation.error) {
      response.status(400).json({ error: validation.error });
      return;
    }
    const {
      name,
      englishName,
      category,
      description,
      introduction,
      price,
      bestSeller,
      status,
      galleryImages,
    } = validation.value;
    const mainImage = getMainImage(validation.value, existing);
    try {
      await execute(
        `
        UPDATE menu_items
        SET name = ?, english_name = ?, category = ?, description = ?,
          introduction = ?, price = ?, image = ?, image_alt = ?,
          gallery_images = ?, best_seller = ?, status = ?
        WHERE id = ?
      `,
        [
          name,
          englishName,
          category,
          description,
          introduction,
          price,
          mainImage.url,
          mainImage.alt,
          JSON.stringify(galleryImages),
          bestSeller,
          status,
          menuId,
        ],
      );
    } catch (error) {
      if (error.code === "ER_DUP_ENTRY") {
        response
          .status(409)
          .json({ error: "Tên món này đã có trong thực đơn." });
        return;
      }
      throw error;
    }

    const updatedItem = await one(`${menuItemSelect} WHERE id = ?`, [menuId]);
    response.json(normalizeMenuItem(updatedItem));
  }),
);

app.get(
  "/api/locations",
  asyncRoute(async (_request, response) => {
    const locations = await many(`
    SELECT id, name, address, city, phone,
      opening_hours AS openingHours, amenities
    FROM locations
    ORDER BY id
  `);
    response.json(
      locations.map((location) => ({
        ...location,
        amenities:
          typeof location.amenities === "string"
            ? JSON.parse(location.amenities)
            : location.amenities,
      })),
    );
  }),
);

app.get(
  "/api/comments",
  asyncRoute(async (_request, response) => {
    const comments = await many(`
    SELECT comments.id, comments.name, comments.message,
      comments.created_at AS createdAt
    FROM comments
    WHERE comments.post_id IS NULL
    ORDER BY comments.id DESC
    LIMIT 50
  `);
    response.json(comments);
  }),
);

app.post(
  "/api/comments",
  chatWriteLimiter,
  requireAuth,
  asyncRoute(async (request, response) => {
    const message =
      typeof request.body?.message === "string"
        ? request.body.message.trim()
        : "";
    if (message.length < 2 || message.length > 600) {
      response
        .status(400)
        .json({ error: "Bình luận cần có từ 2 đến 600 ký tự." });
      return;
    }

    const result = await execute(
      `
      INSERT INTO comments (name, message, user_id)
      VALUES (?, ?, ?)
    `,
      [request.user.name, message, request.user.id],
    );
    const comment = await one(
      `
      SELECT id, name, message, created_at AS createdAt
      FROM comments
      WHERE id = ?
    `,
      [result.insertId],
    );
    io.emit("comments:created", comment);
    response.status(201).json(comment);
  }),
);

app.get(
  "/api/staff-shifts",
  requireAuth,
  requireStaffOrAdmin,
  asyncRoute(async (request, response) => {
    response.setHeader("Cache-Control", "no-store");
    const hasMonth = request.query.month !== undefined;
    if (
      hasMonth &&
      (typeof request.query.month !== "string" ||
        !/^\d{4}-(0[1-9]|1[0-2])$/.test(request.query.month))
    ) {
      response.status(400).json({ error: "Tháng cần xem không hợp lệ." });
      return;
    }
    const month = hasMonth ? request.query.month : "";
    const isUnconfirmedList = request.query.unconfirmed === "1";
    if (isUnconfirmedList && request.user.role !== "admin") {
      response.status(403).json({ error: "Chỉ quản trị viên mới xem được các ca chờ xác nhận." });
      return;
    }
    let whereClause = "";
    let parameters = [];
    if (isUnconfirmedList) {
      whereClause = `WHERE ${UNCONFIRMED_SHIFTS}`;
      parameters = [vietnamDate()];
    } else if (month) {
      if (!["staff", "admin"].includes(request.user.role)) {
        response.status(403).json({
          error: "Chỉ nhân viên hoặc quản trị viên mới có thể xem bảng công.",
        });
        return;
      }
      const [year, monthNumber] = month.split("-").map(Number);
      if (year < 1000 || year > 9998) {
        response.status(400).json({ error: "Tháng cần xem không hợp lệ." });
        return;
      }
      const nextMonth = new Date(Date.UTC(year, monthNumber, 1))
        .toISOString()
        .slice(0, 10);
      whereClause =
        "WHERE staff_shifts.shift_date >= ? AND staff_shifts.shift_date < ?";
      parameters = [`${month}-01`, nextMonth];
      if (request.user.role === "staff") {
        whereClause += " AND staff_shifts.user_id = ?";
        parameters.push(request.user.id);
      }
    } else {
      whereClause =
        "WHERE staff_shifts.shift_date >= ? AND staff_shifts.shift_date <= ?";
      parameters = getScheduleRange(vietnamDate());
    }
    const shifts = await many(
      `
      SELECT staff_shifts.id, staff_shifts.user_id AS userId,
        users.name AS staffName,
        DATE_FORMAT(staff_shifts.shift_date, '%Y-%m-%d') AS shiftDate,
        TIME_FORMAT(staff_shifts.start_time, '%H:%i') AS startTime,
        TIME_FORMAT(staff_shifts.end_time, '%H:%i') AS endTime,
        staff_shifts.note, staff_shifts.is_approved AS isApproved,
        staff_shifts.is_completed AS isCompleted,
        DATE_FORMAT(staff_shifts.check_in_at, '%Y-%m-%dT%H:%i:%s.%fZ') AS checkInAt,
        DATE_FORMAT(staff_shifts.check_out_at, '%Y-%m-%dT%H:%i:%s.%fZ') AS checkOutAt,
      DATE_FORMAT(staff_shifts.claimed_in_at, '%Y-%m-%dT%H:%i:%s.%fZ') AS claimedInAt,
      DATE_FORMAT(staff_shifts.claimed_out_at, '%Y-%m-%dT%H:%i:%s.%fZ') AS claimedOutAt,
      staff_shifts.claim_note AS claimNote,
        ${WORKED_MINUTES} AS workedMinutes,
        TIME_FORMAT(${NEXT_SHIFT_START}, '%H:%i') AS nextShiftStart,
        DATE_FORMAT(${PREVIOUS_OUT}, '%Y-%m-%dT%H:%i:%s.%fZ') AS previousOut,
        staff_shifts.is_full_shift AS isFullShift, staff_shifts.uses_old_overtime AS usesOldOvertime,
        ${
          month
            ? `users.role AS staffRole,
        staff_shifts.overtime_minutes AS overtimeMinutes,
        staff_shifts.completed_at AS completedAt,`
            : ""
        }
        staff_shifts.created_at AS createdAt
      FROM staff_shifts
      JOIN users ON users.id = staff_shifts.user_id
      ${whereClause}
      ORDER BY staff_shifts.shift_date, staff_shifts.start_time, staff_shifts.id
      ${month ? "" : "LIMIT 200"}
    `,
      parameters,
    );
    response.json(shifts);
  }),
);

app.get(
  "/api/admin/staff-shift-history",
  requireAuth,
  requireAdmin,
  asyncRoute(async (_request, response) => {
    response.setHeader("Cache-Control", "no-store");
    const history = await many(`
      SELECT id, shift_id AS shiftId, actor_name AS actorName,
        staff_name AS staffName, action,
        DATE_FORMAT(shift_date, '%Y-%m-%d') AS shiftDate,
        TIME_FORMAT(start_time, '%H:%i') AS startTime,
        TIME_FORMAT(end_time, '%H:%i') AS endTime,
        created_at AS createdAt
      FROM staff_shift_history
      ORDER BY created_at DESC, id DESC
      LIMIT 200
    `);
    response.json(history.map((item) => ({ ...item, id: Number(item.id) })));
  }),
);

const describeShift = (shift) => `${shift.startTime}–${shift.endTime} ngày ${shortDate(shift.shiftDate)}`;

/** Báo ngay trên trang đang mở và về điện thoại đã bật thông báo. */
function tellShiftOwner(actor, staffId, message) {
  io.to(`staff-shift:user:${staffId}`).emit("staff-shift:notification", { actorId: actor.id, message: `${message}.` });
  pushToUser(staffId, { title: message, body: "Bấm để xem lịch ca.", url: "/shifts", tag: "ca" });
}
function tellAdmins(actor, message) {
  io.to("staff-shift:admins").emit("staff-shift:notification", { actorId: actor.id, message: `${message}.` });
  pushToAdmins({ title: message, body: "Bấm để xem lịch ca.", url: "/shifts", tag: "ca" }, actor.id);
}

/** Thay đổi lịch ca do người khác làm trong 14 ngày qua, để ai không mở trang lúc đó vẫn biết. */
app.get(
  "/api/staff-shifts/changes",
  requireAuth,
  requireStaffOrAdmin,
  asyncRoute(async (request, response) => {
    const isAdmin = request.user.role === "admin";
    const changes = await many(
      `SELECT id, IF(action = 'registered' AND actor_id <> staff_id, 'assigned', action) AS action,
         actor_name AS actorName, staff_name AS staffName,
         DATE_FORMAT(shift_date, '%Y-%m-%d') AS shiftDate,
         TIME_FORMAT(start_time, '%H:%i') AS startTime, TIME_FORMAT(end_time, '%H:%i') AS endTime,
         created_at AS createdAt
       FROM staff_shift_history
       WHERE actor_id <> ? AND created_at > DATE_SUB(NOW(), INTERVAL 14 DAY) ${isAdmin ? "" : "AND staff_id = ?"}
       ORDER BY id DESC LIMIT 20`,
      isAdmin ? [request.user.id] : [request.user.id, request.user.id],
    );
    response.setHeader("Cache-Control", "no-store");
    response.json(changes);
  }),
);

app.post(
  "/api/staff-shifts",
  chatWriteLimiter,
  requireAuth,
  requireStaffOrAdmin,
  asyncRoute(async (request, response) => {
    const shiftDate =
      typeof request.body?.shiftDate === "string" ? request.body.shiftDate : "";
    const startTime =
      typeof request.body?.startTime === "string" ? request.body.startTime : "";
    const endTime =
      typeof request.body?.endTime === "string" ? request.body.endTime : "";
    const note =
      typeof request.body?.note === "string" ? request.body.note.trim() : "";
    const parsedDate = new Date(`${shiftDate}T00:00:00.000Z`);
    const allowedShiftTimes = new Map([
      ["07:00", "12:00"],
      ["12:00", "17:00"],
      ["17:00", "22:00"],
    ]);

    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(shiftDate) ||
      !Number.isFinite(parsedDate.getTime()) ||
      parsedDate.toISOString().slice(0, 10) !== shiftDate
    ) {
      response
        .status(400)
        .json({ error: "Vui lòng chọn ngày đăng ký hợp lệ." });
      return;
    }
    if (allowedShiftTimes.get(startTime) !== endTime) {
      response.status(400).json({ error: "Ca làm đã chọn không hợp lệ." });
      return;
    }
    const today = vietnamDate();
    const isAdmin = request.user.role === "admin";
    // Quản trị viên xếp ca cho người khác; nhân viên chỉ đăng ký cho mình.
    const staff = isAdmin && request.body?.userId !== undefined
      ? await one("SELECT id, name FROM users WHERE id = ? AND role IN ('staff', 'admin')", [Number(request.body.userId) || 0])
      : request.user;
    if (!staff) {
      response.status(400).json({ error: "Vui lòng chọn nhân viên cho ca này." });
      return;
    }
    const isAssigned = String(staff.id) !== String(request.user.id);
    const [firstDay, lastDay] = getScheduleRange(today);
    if (shiftDate < (isAssigned ? firstDay : today) || shiftDate > lastDay) {
      response.status(400).json({
        error: isAssigned
          ? `Chỉ xếp được ca từ tuần trước tới ${WEEKS_AHEAD} tuần nữa.`
          : `Chỉ có thể đăng ký ca từ hôm nay tới ${WEEKS_AHEAD} tuần nữa.`,
      });
      return;
    }
    if (!isAssigned && shiftDate === today && vietnamDateTime().slice(11, 16) >= endTime) {
      response.status(400).json({ error: "Ca làm này đã kết thúc." });
      return;
    }
    if (note.length > 300) {
      response.status(400).json({ error: "Ghi chú tối đa 300 ký tự." });
      return;
    }

    const connection = await database.getConnection();
    const lockName = `staff-shift:${shiftDate}:${startTime}`;
    let hasLock = false;
    let transactionStarted = false;
    try {
      const [lockRows] = await connection.execute(
        "SELECT GET_LOCK(?, 5) AS acquired",
        [lockName],
      );
      hasLock = Number(lockRows[0]?.acquired) === 1;
      if (!hasLock) {
        response.status(503).json({
          error: "Không thể đăng ký ca ngay lúc này. Vui lòng thử lại.",
        });
        return;
      }

      await connection.beginTransaction();
      transactionStarted = true;
      const [registeredShifts] = await connection.execute(
        `
        SELECT id, user_id AS userId
        FROM staff_shifts
        WHERE shift_date = ? AND start_time = ? AND end_time = ?
      `,
        [shiftDate, startTime, endTime],
      );
      if (registeredShifts.length >= 2) {
        response
          .status(409)
          .json({ error: "Ca này đã đủ 2 nhân viên đăng ký." });
        return;
      }
      if (
        registeredShifts.some(
          (shift) => String(shift.userId) === String(staff.id),
        )
      ) {
        response.status(409).json({ error: isAssigned ? `${staff.name} đã có ca này rồi.` : "Bạn đã đăng ký ca này rồi." });
        return;
      }

      const [result] = await connection.execute(
        `
        INSERT INTO staff_shifts (user_id, shift_date, start_time, end_time, note, is_approved)
        VALUES (?, ?, ?, ?, ?, ?)
      `,
        [staff.id, shiftDate, startTime, endTime, note, isAssigned ? 1 : 0],
      );
      const [rows] = await connection.execute(
        `
        SELECT staff_shifts.id, staff_shifts.user_id AS userId,
          users.name AS staffName,
          DATE_FORMAT(staff_shifts.shift_date, '%Y-%m-%d') AS shiftDate,
          TIME_FORMAT(staff_shifts.start_time, '%H:%i') AS startTime,
          TIME_FORMAT(staff_shifts.end_time, '%H:%i') AS endTime,
          staff_shifts.note, staff_shifts.is_approved AS isApproved,
          staff_shifts.is_completed AS isCompleted,
          staff_shifts.overtime_minutes AS overtimeMinutes,
          staff_shifts.completed_at AS completedAt,
          staff_shifts.created_at AS createdAt
        FROM staff_shifts
        JOIN users ON users.id = staff_shifts.user_id
        WHERE staff_shifts.id = ?
      `,
        [result.insertId],
      );
      const shift = rows[0];
      await connection.execute(
        `
        INSERT INTO staff_shift_history
          (shift_id, actor_id, actor_name, staff_id, staff_name, action, shift_date, start_time, end_time)
        VALUES (?, ?, ?, ?, ?, 'registered', ?, ?, ?)
      `,
        [
          result.insertId,
          request.user.id,
          request.user.name,
          staff.id,
          shift.staffName,
          shiftDate,
          startTime,
          endTime,
        ],
      );
      await connection.commit();
      transactionStarted = false;

      io.to("staff-shift:schedule").emit("staff-shift:created", shift);
      if (isAssigned) {
        tellShiftOwner(request.user, staff.id, `Bạn được xếp ca ${describeShift(shift)}`);
      } else {
        tellAdmins(request.user, `${shift.staffName} đăng ký ca ${describeShift(shift)}`);
      }
      io.to("staff-shift:schedule").emit("staff-shift:history-updated");
      response.status(201).json(shift);
    } catch (error) {
      if (transactionStarted) {
        await connection.rollback();
        transactionStarted = false;
      }
      throw error;
    } finally {
      try {
        if (transactionStarted) await connection.rollback();
        if (hasLock) {
          await connection.execute("SELECT RELEASE_LOCK(?)", [lockName]);
        }
      } finally {
        connection.release();
      }
    }
  }),
);

app.patch(
  "/api/staff-shifts/:shiftId/approval",
  requireAuth,
  requireAdmin,
  asyncRoute(async (request, response) => {
    const shiftId = Number(request.params.shiftId);
    if (!Number.isSafeInteger(shiftId) || shiftId < 1) {
      response.status(400).json({ error: "Ca làm không hợp lệ." });
      return;
    }

    const shift = await one(
      `
      SELECT staff_shifts.id AS id,
        staff_shifts.user_id AS userId,
        staff_shifts.is_approved AS isApproved,
        staff_shifts.check_in_at AS checkInAt,
        staff_shifts.check_out_at AS checkOutAt,
        users.name AS staffName,
        DATE_FORMAT(shift_date, '%Y-%m-%d') AS shiftDate,
        TIME_FORMAT(start_time, '%H:%i') AS startTime,
        TIME_FORMAT(end_time, '%H:%i') AS endTime
      FROM staff_shifts
      JOIN users ON users.id = staff_shifts.user_id
      WHERE staff_shifts.id = ?
    `,
      [shiftId],
    );
    if (!shift) {
      response.status(404).json({ error: "Không tìm thấy ca làm này." });
      return;
    }
    if (shift.isApproved) {
      response.json({ id: shiftId, isApproved: true });
      return;
    }
    if (shift.checkInAt || shift.checkOutAt) {
      response.status(409).json({
        error: "Không thể xác nhận lịch sau khi ca đã có dữ liệu chấm công.",
      });
      return;
    }

    const connection = await database.getConnection();
    let transactionStarted = false;
    try {
      await connection.beginTransaction();
      transactionStarted = true;
      const [result] = await connection.execute(
        `
        UPDATE staff_shifts
        SET is_approved = TRUE
        WHERE id = ? AND is_approved = FALSE
          AND check_in_at IS NULL AND check_out_at IS NULL
      `,
        [shiftId],
      );
      if (result.affectedRows !== 1) {
        await connection.rollback();
        transactionStarted = false;
        response
          .status(409)
          .json({ error: "Lịch ca vừa được cập nhật. Hãy tải lại trang." });
        return;
      }

      await connection.commit();
      transactionStarted = false;
    } catch (error) {
      if (transactionStarted) await connection.rollback();
      console.error("Staff shift approval transaction failed", {
        shiftId,
        userId: request.user.id,
        code: error.code,
        errno: error.errno,
        sqlMessage: error.sqlMessage,
        message: error.message,
      });
      throw error;
    } finally {
      connection.release();
    }

    try {
      await execute(
        `
        INSERT INTO staff_shift_history
          (shift_id, actor_id, actor_name, staff_id, staff_name, action, shift_date, start_time, end_time)
        VALUES (?, ?, ?, ?, ?, 'approved', ?, ?, ?)
      `,
        [
          shiftId,
          request.user.id,
          request.user.name,
          shift.userId,
          shift.staffName,
          shift.shiftDate,
          shift.startTime,
          shift.endTime,
        ],
      );
    } catch (historyError) {
      console.error("Staff shift approval history failed", {
        shiftId,
        userId: request.user.id,
        code: historyError.code,
        errno: historyError.errno,
        sqlMessage: historyError.sqlMessage,
        message: historyError.message,
      });
    }

    io.to("staff-shift:schedule").emit("staff-shift:approval-updated", { id: shiftId, isApproved: true });
    if (String(shift.userId) !== String(request.user.id)) {
      tellShiftOwner(request.user, shift.userId, `Ca ${describeShift(shift)} của bạn đã được duyệt`);
    }
    io.to("staff-shift:schedule").emit("staff-shift:history-updated");
    response.json({ id: shiftId, isApproved: true });
  }),
);

app.post(
  "/api/staff-shifts/:shiftId/check-in",
  requireAuth,
  requireStaffOrAdmin,
  asyncRoute(async (request, response) => {
    const shiftId = Number(request.params.shiftId);
    if (!Number.isSafeInteger(shiftId) || shiftId < 1) {
      response.status(400).json({ error: "Ca làm không hợp lệ." });
      return;
    }
    const shift = await getStaffAttendance(shiftId);
    if (!shift) {
      response.status(404).json({ error: "Không tìm thấy ca làm này." });
      return;
    }
    if (String(shift.userId) !== String(request.user.id)) {
      response
        .status(403)
        .json({ error: "Bạn chỉ có thể chấm công cho ca của mình." });
      return;
    }
    if (!shift.isApproved) {
      response
        .status(409)
        .json({ error: "Lịch ca cần được quản lý xác nhận trước." });
      return;
    }
    if (shift.shiftDate !== vietnamDate()) {
      response
        .status(400)
        .json({ error: "Chỉ có thể check-in trong ngày của ca." });
      return;
    }
    if (`${shift.shiftDate}T${shift.startTime}` > vietnamDateTime()) {
      response
        .status(400)
        .json({ error: "Chỉ có thể check-in từ giờ bắt đầu ca." });
      return;
    }
    if (`${shift.shiftDate}T${shift.endTime}` <= vietnamDateTime()) {
      response
        .status(400)
        .json({ error: "Ca làm đã kết thúc, không thể check-in." });
      return;
    }
    if (shift.checkInAt) {
      response.status(409).json({ error: "Ca này đã được check-in." });
      return;
    }

    const result = await execute(
      `
      UPDATE staff_shifts
      SET check_in_at = UTC_TIMESTAMP(3)
      WHERE id = ? AND check_in_at IS NULL
    `,
      [shiftId],
    );
    if (result.affectedRows !== 1) {
      response
        .status(409)
        .json({ error: "Ca này vừa được check-in ở nơi khác." });
      return;
    }
    const updatedShift = await getStaffAttendance(shiftId);
    io.to("staff-shift:schedule").emit("staff-shift:attendance-updated", updatedShift);
    response.json(updatedShift);
  }),
);

app.post(
  "/api/staff-shifts/:shiftId/check-out",
  requireAuth,
  requireStaffOrAdmin,
  asyncRoute(async (request, response) => {
    const shiftId = Number(request.params.shiftId);
    if (!Number.isSafeInteger(shiftId) || shiftId < 1) {
      response.status(400).json({ error: "Ca làm không hợp lệ." });
      return;
    }
    const shift = await getStaffAttendance(shiftId);
    if (!shift) {
      response.status(404).json({ error: "Không tìm thấy ca làm này." });
      return;
    }
    if (String(shift.userId) !== String(request.user.id)) {
      response
        .status(403)
        .json({ error: "Bạn chỉ có thể chấm công cho ca của mình." });
      return;
    }
    if (!shift.isApproved) {
      response
        .status(409)
        .json({ error: "Lịch ca cần được quản lý xác nhận trước." });
      return;
    }
    if (!shift.checkInAt) {
      response.status(409).json({ error: "Cần check-in trước khi check-out." });
      return;
    }
    if (shift.checkOutAt) {
      response.status(409).json({ error: "Ca này đã được check-out." });
      return;
    }
    if (shift.shiftDate !== vietnamDate()) {
      response
        .status(400)
        .json({ error: "Chỉ có thể check-out trong ngày của ca." });
      return;
    }

    const result = await execute(
      `
      UPDATE staff_shifts
      SET check_out_at = UTC_TIMESTAMP(3)
      WHERE id = ? AND check_in_at IS NOT NULL AND check_out_at IS NULL
        AND check_in_at < UTC_TIMESTAMP(3)
    `,
      [shiftId],
    );
    if (result.affectedRows !== 1) {
      response.status(409).json({ error: "Không thể check-out ca này." });
      return;
    }
    const updatedShift = await getStaffAttendance(shiftId);
    io.to("staff-shift:schedule").emit("staff-shift:attendance-updated", updatedShift);
    response.json(updatedShift);
  }),
);

/** Đọc cặp giờ vào, giờ ra của một ca; sai thì báo lỗi cho người dùng. */
function readHours(shift, { checkInAt, checkOutAt } = {}) {
  const [checkIn, checkOut] = [new Date(checkInAt ?? NaN), new Date(checkOutAt ?? NaN)];
  if (!Number.isFinite(checkIn.getTime()) || !Number.isFinite(checkOut.getTime())) throw userError(400, "Bạn nhập đủ giờ vào và giờ ra nhé.");
  if (vietnamDate(checkIn) !== shift.shiftDate || vietnamDate(checkOut) !== shift.shiftDate || checkOut <= checkIn || checkOut > new Date()) {
    throw userError(400, "Giờ làm phải trong ngày của ca, giờ ra sau giờ vào và không ở tương lai.");
  }
  return [toUtcSqlDateTime(checkIn), toUtcSqlDateTime(checkOut)];
}

/** Nhân viên tự khai giờ làm của ca mình, ví dụ khi quên bấm giờ. Chỉ là lời khai: quản trị viên xác nhận thì mới vào bảng lương. */
app.put(
  "/api/staff-shifts/:shiftId/claim",
  chatWriteLimiter,
  requireAuth,
  requireStaffOrAdmin,
  asyncRoute(async (request, response) => {
    const shiftId = Number(request.params.shiftId);
    const shift = Number.isSafeInteger(shiftId) ? await getStaffAttendance(shiftId) : null;
    if (!shift) throw userError(404, "Không tìm thấy ca làm này.");
    if (String(shift.userId) !== String(request.user.id)) throw userError(403, "Bạn chỉ khai được giờ cho ca của mình.");
    if (shift.isCompleted) throw userError(409, "Ca này đã được xác nhận công. Cần sửa thì bạn báo quản trị viên.");
    const [claimIn, claimOut] = readHours(shift, request.body);
    const note = typeof request.body?.note === "string" ? request.body.note.trim() : "";
    if (note.length > 200) throw userError(400, "Lời nhắn tối đa 200 ký tự.");
    await execute("UPDATE staff_shifts SET claimed_in_at = ?, claimed_out_at = ?, claim_note = ? WHERE id = ? AND is_completed = 0", [claimIn, claimOut, note, shiftId]);
    const updatedShift = await getStaffAttendance(shiftId);
    io.to("staff-shift:schedule").emit("staff-shift:attendance-updated", updatedShift);
    tellAdmins(request.user, `${request.user.name} khai giờ làm ca ${describeShift(shift)}`);
    response.json(updatedShift);
  }),
);

app.patch(
  "/api/staff-shifts/:shiftId/attendance",
  requireAuth,
  requireAdmin,
  asyncRoute(async (request, response) => {
    const shiftId = Number(request.params.shiftId);
    const checkInValue = request.body?.checkInAt;
    const checkOutValue = request.body?.checkOutAt;
    if (!Number.isSafeInteger(shiftId) || shiftId < 1) {
      response.status(400).json({ error: "Ca làm không hợp lệ." });
      return;
    }
    if (
      !(
        (checkInValue === null && checkOutValue === null) ||
        (typeof checkInValue === "string" && typeof checkOutValue === "string")
      )
    ) {
      response.status(400).json({
        error: "Cần nhập cả thời điểm check-in và check-out, hoặc xóa cả hai.",
      });
      return;
    }
    const shift = await getStaffAttendance(shiftId);
    if (!shift) {
      response.status(404).json({ error: "Không tìm thấy ca làm này." });
      return;
    }

    let checkIn = null;
    let checkOut = null;
    if (checkInValue !== null) {
      checkIn = new Date(checkInValue);
      checkOut = new Date(checkOutValue);
      const now = new Date();
      if (
        !Number.isFinite(checkIn.getTime()) ||
        !Number.isFinite(checkOut.getTime())
      ) {
        response
          .status(400)
          .json({ error: "Thời gian chấm công không hợp lệ." });
        return;
      }
      if (
        vietnamDate(checkIn) !== shift.shiftDate ||
        vietnamDate(checkOut) !== shift.shiftDate ||
        checkOut <= checkIn ||
        checkOut > now ||
        checkIn > now ||
        checkOut.getTime() - checkIn.getTime() > 24 * 60 * 60 * 1000
      ) {
        response.status(400).json({
          error:
            "Giờ chấm công phải cùng ngày ca, checkout sau check-in và không ở tương lai.",
        });
        return;
      }
    }

    await execute(
      `
      UPDATE staff_shifts
      SET check_in_at = ?, check_out_at = ?,
        is_full_shift = FALSE,
        is_completed = IF(? IS NULL OR ? IS NULL, FALSE, is_completed),
        overtime_minutes = IF(? IS NULL OR ? IS NULL, 0, overtime_minutes),
        completed_at = IF(? IS NULL OR ? IS NULL, NULL, completed_at)
      WHERE id = ?
    `,
      [
        checkIn ? toUtcSqlDateTime(checkIn) : null,
        checkOut ? toUtcSqlDateTime(checkOut) : null,
        checkIn ? toUtcSqlDateTime(checkIn) : null,
        checkOut ? toUtcSqlDateTime(checkOut) : null,
        checkIn ? toUtcSqlDateTime(checkIn) : null,
        checkOut ? toUtcSqlDateTime(checkOut) : null,
        checkIn ? toUtcSqlDateTime(checkIn) : null,
        checkOut ? toUtcSqlDateTime(checkOut) : null,
        shiftId,
      ],
    );
    const updatedShift = await getStaffAttendance(shiftId);
    io.to("staff-shift:schedule").emit("staff-shift:attendance-updated", updatedShift);
    response.json(updatedShift);
  }),
);

app.patch(
  "/api/staff-shifts/:shiftId/completion",
  requireAuth,
  requireAdmin,
  asyncRoute(async (request, response) => {
    const shiftId = Number(request.params.shiftId);
    const completed = request.body?.completed;
    if (
      !Number.isSafeInteger(shiftId) ||
      shiftId < 1 ||
      typeof completed !== "boolean"
    ) {
      response
        .status(400)
        .json({ error: "Thông tin xác nhận ca không hợp lệ." });
      return;
    }
    const shift = await one(
      `
      SELECT check_in_at AS checkInAt, check_out_at AS checkOutAt, claimed_in_at AS claimedInAt, claimed_out_at AS claimedOutAt,
        DATE_FORMAT(shift_date, '%Y-%m-%d') AS shiftDate, TIME_FORMAT(end_time, '%H:%i') AS endTime, is_full_shift AS isFullShift
      FROM staff_shifts
      WHERE id = ?
    `,
      [shiftId],
    );
    if (!shift) {
      response.status(404).json({ error: "Không tìm thấy ca làm này." });
      return;
    }
    // Ca không chấm công, quản trị viên xác nhận là đã đi làm: tính đủ ca. Xác nhận luôn cả lịch nếu lịch chưa duyệt.
    const isFullShift = completed && (request.body?.source === "full-shift" || Boolean(shift.isFullShift));
    if (completed) {
      // Xác nhận theo giờ nhân viên khai: lấy giờ khai làm giờ công.
      const usesClaim = request.body?.source === "claim";
      if (isFullShift) {
        if (shift.checkInAt || shift.checkOutAt) throw userError(409, "Ca này đã có giờ chấm công. Bạn xem giờ rồi xác nhận theo giờ đó nhé.");
        if (`${shift.shiftDate}T${shift.endTime}` > vietnamDateTime()) throw userError(409, "Ca chưa kết thúc nên chưa tính đủ ca được.");
      } else if (usesClaim) {
        if (!shift.claimedInAt || !shift.claimedOutAt) throw userError(409, "Ca này chưa có giờ nhân viên khai.");
        await execute("UPDATE staff_shifts SET check_in_at = claimed_in_at, check_out_at = claimed_out_at WHERE id = ? AND is_completed = 0", [shiftId]);
      } else if (!shift.checkInAt || !shift.checkOutAt) {
        response.status(409).json({
          error: "Cần có check-in và check-out trước khi xác nhận ca.",
        });
        return;
      }
    }
    const result = await execute(
      `
      UPDATE staff_shifts
      SET is_completed = ?,
        completed_at = IF(?, CURRENT_TIMESTAMP, NULL),
        is_full_shift = ?, is_approved = is_approved OR ?
      WHERE id = ?
    `,
      [completed, completed, isFullShift, isFullShift, shiftId],
    );
    if (result.affectedRows !== 1) {
      const existingShift = await one(
        "SELECT id FROM staff_shifts WHERE id = ?",
        [shiftId],
      );
      if (!existingShift) {
        response.status(404).json({ error: "Không tìm thấy ca làm này." });
        return;
      }
    }
    const updatedShift = await getStaffAttendance(shiftId);
    io.to("staff-shift:schedule").emit("staff-shift:attendance-updated", updatedShift);
    if (completed && String(updatedShift.userId) !== String(request.user.id)) {
      tellShiftOwner(request.user, updatedShift.userId, `Giờ làm ca ${describeShift(updatedShift)} của bạn đã được xác nhận`);
    }
    response.json(updatedShift);
  }),
);

app.delete(
  "/api/staff-shifts/:shiftId",
  requireAuth,
  requireStaffOrAdmin,
  asyncRoute(async (request, response) => {
    const shiftId = Number(request.params.shiftId);
    if (!Number.isSafeInteger(shiftId) || shiftId < 1) {
      response.status(400).json({ error: "Ca làm không hợp lệ." });
      return;
    }

    const shift = await one(
      `
      SELECT staff_shifts.id, staff_shifts.user_id AS userId,
        users.name AS staffName,
        DATE_FORMAT(shift_date, '%Y-%m-%d') AS shiftDate,
        TIME_FORMAT(start_time, '%H:%i') AS startTime,
        TIME_FORMAT(end_time, '%H:%i') AS endTime,
        is_completed AS isCompleted,
        check_in_at AS checkInAt, check_out_at AS checkOutAt
      FROM staff_shifts
      JOIN users ON users.id = staff_shifts.user_id
      WHERE staff_shifts.id = ?
    `,
      [shiftId],
    );
    if (!shift) {
      response.status(404).json({ error: "Không tìm thấy ca làm này." });
      return;
    }
    if (shift.isCompleted) {
      response.status(409).json({
        error:
          "Không thể hủy ca đã xác nhận hoàn thành. Hãy bỏ xác nhận trước.",
      });
      return;
    }
    if (shift.checkInAt || shift.checkOutAt) {
      response.status(409).json({
        error: "Không thể hủy ca đã có dữ liệu chấm công.",
      });
      return;
    }
    if (
      request.user.role !== "admin" &&
      String(shift.userId) !== String(request.user.id)
    ) {
      response
        .status(403)
        .json({ error: "Bạn chỉ có thể hủy ca do mình đăng ký." });
      return;
    }
    if (
      request.user.role !== "admin" &&
      `${shift.shiftDate}T${shift.startTime}` <= vietnamDateTime()
    ) {
      response.status(409).json({
        error:
          "Ca đã bắt đầu nên không thể tự hủy. Vui lòng liên hệ quản trị viên.",
      });
      return;
    }

    const connection = await database.getConnection();
    try {
      await connection.beginTransaction();
      const [result] = await connection.execute(
        "DELETE FROM staff_shifts WHERE id = ?",
        [shiftId],
      );
      if (result.affectedRows !== 1) {
        await connection.rollback();
        response.status(404).json({ error: "Ca làm này đã được hủy." });
        return;
      }
      await connection.execute(
        `
        INSERT INTO staff_shift_history
          (shift_id, actor_id, actor_name, staff_id, staff_name, action, shift_date, start_time, end_time)
        VALUES (?, ?, ?, ?, ?, 'cancelled', ?, ?, ?)
      `,
        [
          shiftId,
          request.user.id,
          request.user.name,
          shift.userId,
          shift.staffName,
          shift.shiftDate,
          shift.startTime,
          shift.endTime,
        ],
      );
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }

    if (String(shift.userId) !== String(request.user.id)) {
      tellShiftOwner(request.user, shift.userId, `Quản trị viên huỷ ca ${describeShift(shift)} của bạn`);
    } else {
      tellAdmins(request.user, `${shift.staffName} huỷ ca ${describeShift(shift)}`);
    }
    io.to("staff-shift:schedule").emit("staff-shift:deleted", { id: shiftId });
    io.to("staff-shift:schedule").emit("staff-shift:history-updated");
    response.status(204).end();
  }),
);

app.get(
  "/api/posts",
  requireAuth,
  asyncRoute(async (_request, response) => {
    const posts = await many(`
    SELECT id
    FROM posts
    ORDER BY id DESC
    LIMIT 50
  `);
    response.json(await Promise.all(posts.map((post) => getPostById(post.id))));
  }),
);

app.post(
  "/api/posts",
  chatWriteLimiter,
  requireAuth,
  asyncRoute(async (request, response) => {
    const content =
      typeof request.body?.content === "string"
        ? request.body.content.trim()
        : "";
    if (content.length < 1 || content.length > 2000) {
      response.status(400).json({ error: "Bài viết tối đa 2.000 ký tự." });
      return;
    }
    const result = await execute(
      "INSERT INTO posts (user_id, content) VALUES (?, ?)",
      [request.user.id, content],
    );
    const post = await getPostById(result.insertId);
    io.to("chat").emit("chat:post-created", post);
    response.status(201).json(post);
  }),
);

app.post(
  "/api/posts/:postId/comments",
  chatWriteLimiter,
  requireAuth,
  asyncRoute(async (request, response) => {
    const postId = Number(request.params.postId);
    const post = Number.isSafeInteger(postId)
      ? await one("SELECT id FROM posts WHERE id = ?", [postId])
      : null;
    if (!post) {
      response.status(404).json({ error: "Không tìm thấy bài viết." });
      return;
    }

    const message =
      typeof request.body?.message === "string"
        ? request.body.message.trim()
        : "";
    if (message.length < 1 || message.length > 600) {
      response.status(400).json({ error: "Bình luận tối đa 600 ký tự." });
      return;
    }

    const result = await execute(
      `
      INSERT INTO comments (name, message, user_id, post_id)
      VALUES (?, ?, ?, ?)
    `,
      [request.user.name, message, request.user.id, postId],
    );
    const comment = await one(
      `
      SELECT comments.id, comments.message, comments.created_at AS createdAt,
        users.id AS userId, users.name AS authorName, users.role AS authorRole
      FROM comments
      JOIN users ON users.id = comments.user_id
      WHERE comments.id = ?
    `,
      [result.insertId],
    );
    const publicComment = {
      id: comment.id,
      message: comment.message,
      createdAt: comment.createdAt,
      author: {
        id: comment.userId,
        name: comment.authorName,
        role: comment.authorRole,
      },
    };
    io.to("chat").emit("chat:comment-created", {
      postId,
      comment: publicComment,
    });
    response.status(201).json(publicComment);
  }),
);

app.delete(
  "/api/posts/:postId",
  requireAuth,
  asyncRoute(async (request, response) => {
    const postId = Number(request.params.postId);
    const post = Number.isSafeInteger(postId)
      ? await one("SELECT user_id AS userId FROM posts WHERE id = ?", [postId])
      : null;
    if (!post) {
      response.status(404).json({ error: "Không tìm thấy bài viết." });
      return;
    }
    if (request.user.role !== "admin" && post.userId !== request.user.id) {
      response
        .status(403)
        .json({ error: "Bạn không có quyền xóa bài viết này." });
      return;
    }
    await execute("DELETE FROM posts WHERE id = ?", [postId]);
    io.to("chat").emit("chat:post-deleted", { postId });
    response.status(204).end();
  }),
);

app.get(
  "/api/admin/website/health",
  requireAuth,
  requireAdmin,
  asyncRoute(async (_request, response) => {
    const databaseCheckStartedAt = Date.now();
    let databaseStatus = "ok";
    try {
      await one("SELECT 1 AS result");
    } catch (error) {
      databaseStatus = "unavailable";
      console.error("Website health database check failed:", error);
    }

    response.setHeader("Cache-Control", "no-store");
    response.json({
      status: databaseStatus === "ok" ? "healthy" : "degraded",
      checkedAt: new Date().toISOString(),
      api: {
        status: "ok",
        uptimeSeconds: Math.floor(process.uptime()),
      },
      database: {
        status: databaseStatus,
        responseTimeMs: Date.now() - databaseCheckStartedAt,
      },
    });
  }),
);

app.get(
  "/api/admin/website/seo",
  requireAuth,
  requireAdmin,
  asyncRoute(async (_request, response) => {
    const items = await getPublicMenu();
    const urls = sitemapEntries(items);
    const missing = items.filter((item) => !hasStory(item)).length;
    response.setHeader("Cache-Control", "no-store");
    response.json({
      siteUrl: SITE_URL,
      indexableUrlCount: urls.length,
      checks: [
        {
          id: "content",
          label: "Nội dung có sẵn trong HTML",
          status: pages ? "ok" : "warning",
          detail: pages
            ? "Máy chủ gửi sẵn chữ, tiêu đề, mô tả và dữ liệu có cấu trúc của từng trang."
            : "Đang chạy bản phát triển nên nội dung chỉ hiện sau khi tải JavaScript.",
        },
        {
          id: "sitemap",
          label: "Sitemap XML",
          status: "ok",
          detail: `Tự cập nhật theo menu và bài viết, hiện có ${urls.length} địa chỉ.`,
          href: "/sitemap.xml",
        },
        {
          id: "robots",
          label: "Robots.txt",
          status: "ok",
          detail: "Cho phép đọc các trang công khai, chặn trang quản trị.",
          href: "/robots.txt",
        },
        {
          id: "menu-introductions",
          label: "Phần giới thiệu của từng món",
          status: missing ? "warning" : "ok",
          detail: missing
            ? `${missing} món chưa có phần giới thiệu nên trang riêng của món chưa mời Google lập chỉ mục. Viết vài câu về món trong mục Quản lý menu là trang tự được thêm vào sitemap.`
            : "Món nào cũng có phần giới thiệu.",
        },
      ],
    });
  }),
);

app.get(
  "/api/admin/analytics/page-views",
  requireAuth,
  requireAdmin,
  asyncRoute(async (request, response) => {
    const days =
      request.query.days === undefined ? 30 : Number(request.query.days);
    if (![7, 30, 90].includes(days)) {
      response
        .status(400)
        .json({ error: "Khoảng thời gian cần là 7, 30 hoặc 90 ngày." });
      return;
    }

    const endDate = vietnamDate();
    const startDate = shiftVietnamDate(endDate, -(days - 1));
    const [dailyRows, pageRows] = await Promise.all([
      many(
        `
        SELECT DATE_FORMAT(view_date, '%Y-%m-%d') AS viewDate, SUM(views) AS views
        FROM site_page_views
        WHERE view_date BETWEEN ? AND ?
        GROUP BY view_date
        ORDER BY view_date
      `,
        [startDate, endDate],
      ),
      many(
        `
        SELECT path, SUM(views) AS views
        FROM site_page_views
        WHERE view_date BETWEEN ? AND ?
        GROUP BY path
        ORDER BY views DESC, path
        LIMIT 10
      `,
        [startDate, endDate],
      ),
    ]);

    const visitors = await visitorReport(startDate, endDate, Array.from({ length: days }, (_, index) => shiftVietnamDate(startDate, index)));
    const viewsByDate = new Map(
      dailyRows.map(({ viewDate, views }) => [viewDate, Number(views)]),
    );
    const dailyViews = Array.from({ length: days }, (_, index) => {
      const viewDate = shiftVietnamDate(startDate, index);
      return { date: viewDate, views: viewsByDate.get(viewDate) ?? 0 };
    });

    response.setHeader("Cache-Control", "no-store");
    response.json({
      days,
      startDate,
      endDate,
      totalViews: dailyViews.reduce((total, item) => total + item.views, 0),
      todayViews: viewsByDate.get(endDate) ?? 0,
      dailyViews,
      visitors,
      popularPages: pageRows.map(({ path, views }) => ({
        path,
        views: Number(views),
      })),
    });
  }),
);

app.post(
  "/api/admin/staff",
  requireAuth,
  requireAdmin,
  registrationLimiter,
  asyncRoute(async (request, response) => {
    const name =
      typeof request.body?.name === "string" ? request.body.name.trim() : "";
    const email =
      typeof request.body?.email === "string"
        ? request.body.email.trim().toLowerCase()
        : "";
    const password =
      typeof request.body?.password === "string" ? request.body.password : "";

    if (name.length < 2 || name.length > 60) {
      response.status(400).json({ error: "Tên cần có từ 2 đến 60 ký tự." });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      response.status(400).json({ error: "Vui lòng nhập email hợp lệ." });
      return;
    }
    if (password.length < 10 || password.length > 128) {
      response
        .status(400)
        .json({ error: "Mật khẩu cần có từ 10 đến 128 ký tự." });
      return;
    }

    const passwordHash = await hashPassword(password);
    let result;
    try {
      result = await execute(
        `
        INSERT INTO users (name, email, role, password_hash)
        VALUES (?, ?, 'staff', ?)
      `,
        [name, email, passwordHash],
      );
    } catch (error) {
      if (error.code === "ER_DUP_ENTRY") {
        response.status(409).json({ error: "Email này đã được đăng ký." });
        return;
      }
      throw error;
    }

    response.setHeader("Cache-Control", "no-store");
    const staff = await one(
      `
      SELECT id, name, email, role, created_at AS createdAt
      FROM users
      WHERE id = ?
    `,
      [result.insertId],
    );
    response.status(201).json(staff);
  }),
);

app.delete(
  "/api/admin/comments/:commentId",
  requireAuth,
  requireAdmin,
  asyncRoute(async (request, response) => {
    const commentId = Number(request.params.commentId);
    const comment = Number.isSafeInteger(commentId)
      ? await one("SELECT id, post_id AS postId FROM comments WHERE id = ?", [
          commentId,
        ])
      : null;
    if (!comment) {
      response.status(404).json({ error: "Không tìm thấy bình luận." });
      return;
    }
    await execute("DELETE FROM comments WHERE id = ?", [commentId]);
    if (comment.postId !== null) {
      io.to("chat").emit("chat:comment-deleted", {
        postId: comment.postId,
        commentId,
      });
    }
    response.status(204).end();
  }),
);

function parseTrustProxy(value) {
  const normalized = String(value).trim();
  if (normalized === "true") return true;
  if (normalized === "false" || normalized === "") return false;
  if (/^\d+$/.test(normalized)) return Number(normalized);
  return normalized.split(",").map((entry) => entry.trim());
}

app.get(
  "/healthz",
  asyncRoute(async (_request, response) => {
    await one("SELECT 1 AS ready");
    response.setHeader("Cache-Control", "no-store");
    // deploy: máy chủ đang dùng script cập nhật nào (deploy/startup.sh, SCRIPT_VERSION).
    response.json({ ok: true, commit: currentCommit(), running: RUNNING_COMMIT, deploy: Number(process.env.DEPLOY_SCRIPT) || 1 });
  }),
);

app.use("/api", (_request, response) => {
  response.status(404).json({ error: "Không tìm thấy API này." });
});

if (pages) app.use(pages.router);

app.use((error, _request, response, _next) => {
  if (error instanceof SyntaxError && "body" in error) {
    response.status(400).json({ error: "Nội dung JSON không hợp lệ." });
    return;
  }

  if (error.userMessage) {
    response.status(error.status).json({ error: error.userMessage, ...error.data });
    return;
  }

  if (error.status === 413) {
    response.status(413).json({ error: "Nội dung gửi lên vượt quá giới hạn." });
    return;
  }

  // Địa chỉ viết sai mã (%E0%A4…) và các lỗi khác do phía gửi.
  if (error.status >= 400 && error.status < 500) {
    response.status(error.status).json({ error: "Yêu cầu không hợp lệ." });
    return;
  }

  console.error(error);
  response.status(500).json({ error: "Máy chủ gặp lỗi khi xử lý yêu cầu." });
});

const stopReminders = startOrderReminders({ announceOrder });
const stopPlanClock = startPlanClock();
const stopShopSheetClock = startShopSheetClock();
const host = process.env.HOST?.trim() || undefined;
const server = httpServer.listen({ port, host }, () => {
  console.log(`Cafe 448 đang chạy tại http://localhost:${port}`);
});

function shutdown() {
  stopReminders();
  stopPlanClock();
  stopShopSheetClock();
  io.close(() => {
    server.close(async () => {
      await closeDatabase();
      process.exit(0);
    });
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
