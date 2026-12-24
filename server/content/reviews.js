// Duyệt bài của đội nội dung. Đội viết bài với status: review và ngày đăng dự kiến; chủ quán góp ý, duyệt hoặc
// yêu cầu sửa. Bài đã duyệt lên web khi đội đổi sang status: scheduled và ngày đăng cách ngày duyệt ít nhất 7 ngày.
// Đến ngày đăng mà chưa có quyết định thì bài tự đăng.
import { now, vietnamDate } from "../lib/clock.js";
import { repoPosts } from "./repoPosts.js";
import { getItem, putItem } from "./store.js";
import { oneOf, text } from "./text.js";

const DAY = 86_400_000;
const addDays = (date, days) => new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);

export function reviewState(post, today = vietnamDate()) {
  const review = getItem("review", post.slug);
  const needsFix = review?.decision === "changes" && post.rev <= review.rev;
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

export function reviewList() {
  const today = vietnamDate();
  return repoPosts().map((post) => {
    const { review, ...state } = reviewState(post, today);
    const { draft, ...details } = post;
    return {
      ...details,
      ...state,
      comments: review?.comments ?? [],
      approvedOn: review?.decision === "approved" ? review.approvedOn : "",
    };
  });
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
  return { value: reviewList().find((entry) => entry.slug === slug) };
}

/** Bản cho đội nội dung đọc bằng khoá riêng. Giữ nguyên định dạng của máy chủ cũ. */
export function reviewFeed() {
  return {
    today: vietnamDate(),
    rule: "Bài chỉ lên web khi đã duyệt, status: scheduled, và ngày đăng cách ngày duyệt ít nhất 7 ngày.",
    posts: reviewList()
      .filter((post) => post.status || post.comments.length > 0)
      .map(({ slug, title, date, tag, status, rev, state, live, publishOn, deadline, comments, approvedOn }) => ({
        slug, title, date, tag, status, rev, state, live, publishOn, deadline,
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
