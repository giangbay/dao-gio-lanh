// Bài viết, duyệt bài, ảnh và video, góp ý, số liệu. Bản công khai và bản trong trang quản trị.
import { createHash, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import express from "express";
import { requireAdmin, requireAuth } from "../auth.js";
import { adminPosts, articleLibrary, contentOverview, postCards, postDetail, readArticle, saveMetric, savePost } from "../content/posts.js";
import { addPlan, approvePlan, connectSheet, movePlan, planBoard, setApproval, setGoal, syncPlan, updatePlan } from "../content/plan.js";
import { decide, describeDraft, reviewFeed, reviewList } from "../content/reviews.js";
import { listItems, removeItem } from "../content/store.js";
import { addSample, chooseForm, receiveNumbers, removeSample, trendBoard } from "../content/trends.js";
import { feedbackImage, feedbackStatus, listFeedback, markFeedbackRead, submitFeedback } from "../services/feedback.js";
import { asyncRoute, rateLimit, userError } from "../lib/http.js";
import { blogViews } from "../services/blogViews.js";
import { listMedia, receiveMedia } from "../services/media.js";
import { opsStatus } from "../services/ops.js";
import { CONTENT_DIR } from "../lib/paths.js";

const noStore = (_request, response, next) => {
  response.setHeader("Cache-Control", "no-store");
  next();
};
/** Hàm lưu trả { value } hoặc { status, error }. */
const sendResult = (response, { value, status = 400, error }) =>
  error ? response.status(status).json({ error }) : response.json(value);

function reviewTokenDigest() {
  try {
    return (
      process.env.REVIEW_TOKEN_SHA256 || readFileSync(resolve(CONTENT_DIR, "ops/review-token.sha256"), "utf8")
    ).trim();
  } catch {
    return "";
  }
}

// Đội nội dung không đăng nhập được, nên đọc góp ý bằng khoá riêng. Repo chỉ giữ mã băm của khoá.
function requireReviewToken(request, response, next) {
  const token = typeof request.query.t === "string" ? request.query.t : "";
  const expected = reviewTokenDigest();
  const actual = createHash("sha256").update(token).digest("hex");
  const accepted =
    /^[0-9a-f]{64}$/.test(expected) && token.length >= 32 &&
    timingSafeEqual(Buffer.from(actual), Buffer.from(expected));
  response.setHeader("X-Robots-Tag", "noindex");
  if (accepted) next();
  else response.status(403).json({ error: "Khoá không đúng." });
}

const reviewFeedLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, skipSuccessfulRequests: true });
const feedbackLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  skipFailedRequests: true, // gõ thiếu một ô không bị tính là một lần gửi
  message: { error: "Bạn gửi hơi nhiều rồi. Vui lòng thử lại sau ít phút, hoặc gọi thẳng cho quán." },
});

function createAdminRouter() {
  const router = express.Router();
  router.use(noStore, requireAuth, requireAdmin);

  // Ảnh và video đi thẳng xuống đĩa nên phải đứng trước bộ đọc JSON.
  router.get("/media", (_request, response) => response.json(listMedia()));
  router.post("/media", asyncRoute(async (request, response) => {
    response.status(201).json(await receiveMedia(request));
  }));

  router.use(express.json({ limit: "700kb" }));
  router.get("/overview", (_request, response) => response.json({
    ...contentOverview(),
    unreadFeedback: listFeedback().filter((entry) => !entry.read).length,
  }));
  router.get("/ops", (_request, response) => response.json(opsStatus()));

  router.get("/reviews", (_request, response) => response.json(reviewList()));
  router.post("/reviews/decide", asyncRoute(async (request, response) => {
    sendResult(response, await decide(request.body, request.user.name));
  }));

  // Lịch nội dung. Mỗi lần sửa đều ghi luôn vào file Google Sheets rồi trả lại cả lịch.
  const board = async (response, extra) => response.json({ ...(await planBoard({ describe: describeDraft })), ...extra });
  router.get("/plan", asyncRoute(async (_request, response) => board(response)));
  router.post("/plan", asyncRoute(async (request, response) => board(response, { added: await addPlan(request.body) })));
  router.post("/plan/approve", asyncRoute(async (request, response) => board(response, { approved: await approvePlan(request.body?.codes, request.body?.undo === true) })));
  router.post("/plan/move", asyncRoute(async (request, response) => {
    await movePlan(String(request.body?.code), String(request.body?.date));
    await board(response);
  }));
  router.post("/plan/approval", asyncRoute(async (request, response) => { await setApproval(request.body?.on); await board(response); }));
  router.post("/plan/goal", asyncRoute(async (request, response) => { await setGoal(request.body); await board(response); }));
  router.post("/plan/sync", asyncRoute(async (_request, response) => { await syncPlan(); await board(response); }));
  router.post("/plan/sheet", asyncRoute(async (request, response) => { await connectSheet(request.body?.url); await board(response); }));
  router.patch("/plan/:code", asyncRoute(async (request, response) => {
    await updatePlan(request.params.code, request.body);
    await board(response);
  }));

  router.get("/trends", (_request, response) => response.json(trendBoard()));
  router.put("/trends/form", asyncRoute(async (request, response) => { await chooseForm(request.body); response.json(trendBoard()); }));
  router.post("/trends/samples", asyncRoute(async (request, response) => { await addSample(request.body); response.json(trendBoard()); }));
  router.delete("/trends/samples/:id", asyncRoute(async (request, response) => { await removeSample(request.params.id); response.json(trendBoard()); }));

  router.get("/library", asyncRoute(async (_request, response) => {
    response.json({ articles: articleLibrary(), views: await blogViews(30) });
  }));
  router.get("/library/read", (request, response) => {
    const article = readArticle({ slug: String(request.query.slug ?? ""), id: String(request.query.id ?? "") });
    if (!article) throw userError(404, "Không tìm thấy bài này. Có thể đội vừa đổi tên bài.");
    response.json(article);
  });

  router.get("/posts", (_request, response) => response.json(adminPosts()));
  router.post("/posts", asyncRoute(async (request, response) => {
    sendResult(response, await savePost(request.body));
  }));
  router.delete("/posts/:id", asyncRoute(async (request, response) => {
    if (!(await removeItem("post", request.params.id))) throw userError(404, "Không tìm thấy bài.");
    response.status(204).end();
  }));

  router.get("/metrics", (_request, response) => response.json(listItems("metric")));
  router.post("/metrics", asyncRoute(async (request, response) => {
    sendResult(response, await saveMetric(request.body));
  }));
  router.delete("/metrics/:id", asyncRoute(async (request, response) => {
    if (!(await removeItem("metric", request.params.id))) throw userError(404, "Không tìm thấy dòng số liệu.");
    response.status(204).end();
  }));

  router.get("/feedback", (_request, response) => response.json({ items: listFeedback(), ...feedbackStatus() }));
  router.get("/feedback/:id/:file", (request, response, next) => {
    const image = feedbackImage(request.params.id, request.params.file);
    if (!image) return next(userError(404, "Không tìm thấy ảnh."));
    response.sendFile(image.name, { root: image.directory });
  });
  router.post("/feedback/:id/read", asyncRoute(async (request, response) => {
    if (!(await markFeedbackRead(request.params.id))) throw userError(404, "Không tìm thấy góp ý.");
    response.json({ ok: true });
  }));
  return router;
}

/** Gắn trước bộ đọc JSON chung (giới hạn 32 KB) vì bài viết và góp ý kèm ảnh lớn hơn. */
export function createContentRouter() {
  const router = express.Router();

  router.get("/api/blog", (_request, response) => {
    response.setHeader("Cache-Control", "no-cache");
    response.json(postCards());
  });
  router.get("/api/blog/:slug", (request, response) => {
    response.setHeader("Cache-Control", "no-cache");
    const detail = postDetail(request.params.slug);
    if (detail) response.json(detail);
    else response.status(404).json({ error: "Không tìm thấy bài viết." });
  });

  router.get(["/doi-noi-dung/duyet.json", "/api/review/feed"], noStore, reviewFeedLimiter, requireReviewToken,
    (_request, response) => response.json(reviewFeed()));
  router.post("/doi-noi-dung/so-lieu", noStore, reviewFeedLimiter, requireReviewToken, express.json({ limit: "200kb" }),
    asyncRoute(async (request, response) => response.json(await receiveNumbers(request.body))));

  router.post("/api/feedback", feedbackLimiter, express.json({ limit: "9mb" }), asyncRoute(async (request, response) => {
    const { errors } = await submitFeedback(request.body);
    if (errors) response.status(400).json({ error: "Bạn xem lại vài ô nhé.", errors });
    else response.json({ ok: true });
  }));

  router.use("/api/admin/cms", createAdminRouter());
  return router;
}
