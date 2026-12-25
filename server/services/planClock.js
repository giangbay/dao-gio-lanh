// Mỗi phút: nối lịch nội dung với file Google Sheets, đưa bài đã duyệt lên web khi tới giờ,
// và từ 18:00 nhắc chủ quán nếu bài ngày mai chưa duyệt (mỗi ngày một lần).
import { syncPlan, unapprovedTomorrow } from "../content/plan.js";
import { execute } from "../database.js";
import { vietnamDate, vietnamMinutes } from "../lib/clock.js";
import { pushToAdmins } from "./push.js";
import { setSetting } from "./settings.js";

const REMIND_MINUTE = 18 * 60;
const MARK = "plan-reminded";

async function remind() {
  if (vietnamMinutes() < REMIND_MINUTE) return;
  const [waiting] = unapprovedTomorrow();
  if (!waiting) return;
  const today = vietnamDate();
  await execute("INSERT IGNORE INTO settings (name, value) VALUES (?, '\"\"')", [MARK]);
  // Bản mới chạy thử song song với bản đang chạy: chỉ bên ghi được dấu này mới nhắc.
  const { affectedRows } = await execute(
    "UPDATE settings SET value = ? WHERE name = ? AND JSON_UNQUOTE(value) <> ?", [JSON.stringify(today), MARK, today],
  );
  if (affectedRows !== 1) return;
  const reached = await pushToAdmins({
    title: "Bài ngày mai chưa duyệt", body: waiting.title, url: `/admin/posts?bai=${waiting.code}`, tag: "lich-noi-dung",
  });
  if (reached === 0) await setSetting(MARK, ""); // chưa máy nào bật thông báo: lát nữa thử lại
}

export function startPlanClock() {
  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      await syncPlan();
      await remind();
    } catch (error) {
      console.error("Lịch nội dung gặp lỗi.", error.message);
    } finally {
      busy = false;
    }
  };
  // Không chạy ngay lúc khởi động: bản mới được chạy thử vài giây bên cạnh bản đang chạy,
  // hai bên cùng ghi vào file một lúc thì dòng mới bị ghi hai lần.
  const timer = setInterval(tick, Number(process.env.PLAN_POLL_MS) || 60_000);
  timer.unref();
  return () => clearInterval(timer);
}
