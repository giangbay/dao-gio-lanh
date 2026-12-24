export const PLATFORMS = { web: "Website", facebook: "Facebook", tiktok: "TikTok", youtube: "YouTube", x: "X" };
export const POST_STATUSES = { idea: "Ý tưởng", draft: "Nháp", review: "Chờ duyệt", scheduled: "Hẹn ngày", published: "Đã đăng" };
export const TOPICS = {
  cafe: "Quán", drink: "Đồ uống", menu: "Menu", space: "Không gian", event: "Sự kiện", cooking: "Công thức", life: "Đời sống", other: "Khác",
};
/** Trạng thái bài của đội nội dung: [nhãn, màu]. */
export const REVIEW_STATES = {
  pending: ["Chờ bạn duyệt", "is-warning"],
  changes: ["Đội đang sửa", "is-warning"],
  approved: ["Đã duyệt, đội đang hoàn thiện", "is-info"],
  scheduled: ["Đã lên lịch", "is-info"],
  published: ["Đã đăng", ""],
  auto: ["Tự đăng (chưa duyệt)", "is-warning"],
  writing: ["Đội đang viết", "is-muted"],
};
/** Màu của từng trạng thái trong Lịch nội dung, khớp 5 trạng thái của file Google Sheets. */
export const PLAN_TONES = {
  "Ý tưởng": "plan-idea", "Đang viết nháp": "plan-writing", "Chờ duyệt": "plan-waiting", "Đã duyệt": "plan-approved", "Đã đăng": "plan-published",
};
export const POST_TONES = { idea: "is-muted", draft: "is-muted", review: "is-warning", scheduled: "is-info", published: "" };

/** Hôm nay theo giờ Việt Nam, dạng 2026-12-22. */
export const today = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
export const formatCount = (value) => Number(value || 0).toLocaleString("vi-VN");
