// Duyệt bài của đội nội dung. Đội viết bài với status: review và ngày đăng dự kiến; chủ quán góp ý, duyệt hoặc
// yêu cầu sửa. Bài đã duyệt lên web khi đội đổi sang status: scheduled và ngày đăng cách ngày duyệt ít nhất 7 ngày.
// Đến ngày đăng mà chưa có quyết định thì bài tự đăng.
// Riêng bài có mã trong Lịch nội dung (plan.js): ngày đăng và trạng thái theo lịch hay theo file Google Sheets.
import { STOCK_PHOTOS, stockSrc } from "../../src/data/stockPhotos.js";
import { now, vietnamDate } from "../lib/clock.js";
import { APPROVED, isPlanLive, needsApproval, planRow, releaseTime, SLOTS, updatePlan, WAITING, WRITING } from "./plan.js";
import { repoPosts } from "./repoPosts.js";
import { socialOf } from "./social.js";
import { getItem, putItem } from "./store.js";
import { oneOf, text } from "./text.js";
import { teamFormula } from "./trends.js";

const DAY = 86_400_000;
const addDays = (date, days) => new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);

export function reviewState(post, today = vietnamDate()) {
  const review = getItem("review", post.slug);
  const needsFix = review?.decision === "changes" && post.rev <= review.rev;
  if (post.plan) {
    const row = planRow(post.plan);
    const live = isPlanLive(row);
    const state = live ? "published" : row?.status === APPROVED ? "scheduled" : needsFix ? "changes" : row?.status === WAITING ? "pending" : "writing";
    // Ngày đăng và tiêu đề theo lịch, để chủ quán sửa ở lịch hay ở file là bài đổi theo.
    return { state, live, title: row?.title || post.title, publishOn: row?.date || post.date, time: row ? releaseTime(row) : SLOTS[0], deadline: "", review };
  }
  if (!post.status) {
    const live = post.date <= today;
    return { state: needsFix ? "changes" : live ? "published" : "scheduled", live, publishOn: post.date, deadline: "", review };
  }
  const deadline = addDays(post.date, -7);
  if (review?.decision === "approved") {
    // Duyệt sau ngày đăng: bài đã tự đăng rồi, giữ nguyên trên web.
    if (review.approvedOn >= post.date) return { state: "published", live: true, publishOn: post.date, deadline, review };
    const earliest = addDays(review.approvedOn, 7);
    const publishOn = post.date > earliest ? post.date : earliest;
    if (post.status !== "scheduled") return { state: "approved", live: false, publishOn, deadline, review };
    const live = today >= publishOn;
    return { state: live ? "published" : "scheduled", live, publishOn, deadline, review };
  }
  if (!needsFix && today >= post.date) return { state: "auto", live: true, publishOn: post.date, deadline, review };
  return { state: needsFix ? "changes" : "pending", live: false, publishOn: post.date, deadline, review };
}

/** Mọi điều cần biết về một bài của đội: nội dung, ảnh, bài mạng xã hội, trao đổi, trạng thái. */
function reviewEntry(post, today = vietnamDate()) {
  const { review, ...state } = reviewState(post, today);
  const { draft, ...details } = post;
  return {
    ...details,
    ...state,
    approval: !post.plan || needsApproval(),
    social: socialOf(post.plan),
    comments: review?.comments ?? [],
    approvedOn: review?.decision === "approved" ? review.approvedOn : "",
  };
}

export function reviewList() {
  const today = vietnamDate();
  return repoPosts().map((post) => reviewEntry(post, today));
}

export function reviewOne(slug) {
  const post = repoPosts().find((entry) => entry.slug === slug);
  return post ? reviewEntry(post) : null;
}

/** Vài dòng về bản nháp để hiện trên thẻ của Lịch nội dung. */
export function describeDraft(post) {
  if (!post) return null;
  const { state, review } = reviewState(post);
  const { slug, title, minutes, rev } = post;
  const cover = post.cover || (STOCK_PHOTOS[`bia-${slug}`] ? stockSrc(`bia-${slug}`, 480) : "");
  const social = socialOf(post.plan);
  const channel = (name) => (social?.[name] ? { sent: social.sent[name] !== null, time: social.sent[name] || "" } : null);
  return {
    slug, title, minutes, rev, cover, state, comments: review?.comments?.length ?? 0,
    google: channel("google"), facebook: channel("facebook"),
  };
}

export async function decide(body, user) {
  const slug = text(body?.slug, 120);
  const action = oneOf(body?.action, ["comment", "approve", "changes"], "");
  const comment = text(body?.text, 4000);
  const post = repoPosts().find((entry) => entry.slug === slug);
  if (!post) return { error: "Không tìm thấy bài." };
  if (!action) return { error: "Thao tác không hợp lệ." };
  if (action !== "approve" && !comment) return { error: "Hãy ghi góp ý." };

  const old = getItem("review", slug) ?? { slug, decision: null, rev: 0, approvedOn: "", comments: [] };
  const next = {
    ...old,
    comments: [...(old.comments ?? []), { at: now(), user, rev: post.rev, kind: action, text: comment }].slice(-200),
  };
  if (action === "approve") Object.assign(next, { decision: "approved", rev: post.rev, approvedOn: vietnamDate() });
  if (action === "changes") Object.assign(next, { decision: "changes", rev: post.rev, approvedOn: "" });
  await putItem("review", slug, next);
  if (post.plan && planRow(post.plan) && action !== "comment") {
    await updatePlan(post.plan, { status: action === "approve" ? APPROVED : WRITING });
  }
  return { value: reviewOne(slug) };
}

/** Bản cho đội nội dung đọc bằng khoá riêng. Giữ nguyên định dạng của máy chủ cũ. */
export function reviewFeed() {
  return {
    today: vietnamDate(),
    approval: needsApproval(),
    rule: (needsApproval()
      ? "Bài có ma (Lịch nội dung) chỉ lên web vào ngày trong lịch, sau khi chủ quán duyệt. "
      : "Bài có ma (Lịch nội dung) tự lên web vào ngày trong lịch, không cần duyệt; dòng ghi Đang viết nháp hoặc Ý tưởng thì được giữ lại. ") +
      `Mỗi ngày tối đa ba bài, xếp theo mã, lên lần lượt lúc ${SLOTS.join(", ")}. ` +
      "Bài không có ma: đã duyệt, status: scheduled, và ngày đăng cách ngày duyệt ít nhất 7 ngày.",
    congThuc: teamFormula(),
    posts: reviewList()
      .filter((post) => post.status || post.comments.length > 0)
      .map(({ slug, plan, title, date, tag, status, rev, state, live, publishOn, time, deadline, comments, approvedOn }) => ({
        slug, ...(plan && { ma: plan }), title, date, tag, status, rev, state, live, publishOn, ...(time && { gioLen: time }), deadline,
        comments: comments.map((comment) => ({
          at: new Date(comment.at + 7 * 3_600_000).toISOString().slice(0, 16).replace("T", " "),
          rev: comment.rev,
          kind: comment.kind,
          text: comment.text,
        })),
        approvedOn,
      })),
  };
}
