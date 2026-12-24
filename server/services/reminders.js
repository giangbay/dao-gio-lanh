// Đơn đặt trên web mà vài phút (mặc định 3, chỉnh ở /admin/object) chưa ai nhận thì nhắc lại một lần.
import { execute, many } from "../database.js";
import { pushToWorkers } from "./push.js";
import { readObjectParams } from "../routes/object.js";

const FORGET_AFTER_MINUTES = 60;

export function startOrderReminders({ announceOrder }) {
  async function check() {
    // Đọc mỗi lượt để đổi ở trang tham số là có hiệu lực ngay; ép về số nguyên vì được ghép vào câu SQL.
    const wait = Math.min(15, Math.max(1, Math.round(Number((await readObjectParams()).reminderMinutes) || 3)));
    const waiting = await many(
      `SELECT id FROM orders
       WHERE channel = 'web' AND status = 'pending' AND reminded_at IS NULL
         AND created_at <= DATE_SUB(NOW(), INTERVAL ${wait} MINUTE)
         AND created_at > DATE_SUB(NOW(), INTERVAL ${FORGET_AFTER_MINUTES} MINUTE)`,
    );
    for (const { id } of waiting) {
      // Bản mới chạy thử song song với bản đang chạy: chỉ bên ghi được dấu này mới nhắc.
      const { affectedRows } = await execute("UPDATE orders SET reminded_at = UTC_TIMESTAMP() WHERE id = ? AND reminded_at IS NULL", [id]);
      if (affectedRows !== 1) continue;
      announceOrder(Number(id), "waiting");
      await pushToWorkers({
        title: `Đơn #${id} chưa ai nhận`, body: `Khách đã chờ hơn ${wait} phút.`, url: `/orders#don-${id}`, tag: `don-${id}`,
      });
    }
  }
  const timer = setInterval(
    () => check().catch((error) => console.error("Không kiểm tra được đơn chờ lâu.", error.message)),
    Number(process.env.ORDER_REMINDER_POLL_MS) || 20_000,
  );
  timer.unref();
  return () => clearInterval(timer);
}
