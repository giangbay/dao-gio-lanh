// "Lịch trình & kết nối": ops/status.json do các đội cập nhật mỗi lượt, cộng tình trạng đo trực tiếp.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { contentOverview } from "./content/posts.js";
import { REPO_ROOT } from "./paths.js";

const startedAt = Date.now();
const readText = (path) => {
  try {
    return readFileSync(resolve(REPO_ROOT, path), "utf8").trim();
  } catch {
    return "";
  }
};

export function currentCommit() {
  const head = readText(".git/HEAD");
  if (!head.startsWith("ref: ")) return head.slice(0, 7);
  const reference = head.slice(5);
  const loose = readText(`.git/${reference}`);
  if (loose) return loose.slice(0, 7);
  return (readText(".git/packed-refs").split("\n").find((line) => line.endsWith(` ${reference}`)) ?? "").slice(0, 7);
}

/** Bản mã nguồn website nạp lúc khởi động. Khác currentCommit() khi tệp trên ổ đĩa đã sang bản mới mà website chưa khởi động lại. */
export const RUNNING_COMMIT = currentCommit();

export function opsStatus() {
  let status = {};
  try {
    status = JSON.parse(readText("ops/status.json"));
  } catch {
    // Chưa có file hoặc file hỏng: vẫn hiện phần đo trực tiếp.
  }
  const { published, upcoming } = contentOverview();
  return {
    plan: [], teams: [], connections: [], reports: [],
    ...status,
    site: { ok: true, commit: currentCommit(), startedAt },
    posts: { published, scheduled: upcoming.length },
  };
}
