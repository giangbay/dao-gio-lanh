// Đơn đặt trên web mà 3 phút chưa ai nhận thì nhắc lại một lần.
import { execute, many } from "./database.js";
import { pushToWorkers } from "./push.js";

const WAIT_MINUTES = 3;
const FORGET_AFTER_MINUTES = 60;

export function startOrderReminders({ announceOrder }) {
  async function check() {
    const waiting = await many(
      `SELECT id FROM orders
       WHERE channel = 'web' AND status = 'pending' AND reminded_at IS NULL
         AND created_at <= DATE_SUB(NOW(), INTERVAL ${WAIT_MINUTES} MINUTE)
         AND created_at > DATE_SUB(NOW(), INTERVAL ${FORGET_AFTER_MINUTES} MINUTE)`,
    );
    for (const { id } of waiting) {
      // Bản mới chạy thử song song với bản đang chạy: chỉ bên ghi được dấu này mới nhắc.
      const { affectedRows } = await execute("UPDATE orders SET reminded_at = UTC_TIMESTAMP() WHERE id = ? AND reminded_at IS NULL", [id]);
      if (affectedRows !== 1) continue;
      announceOrder(Number(id), "waiting");
      await pushToWorkers({
        title: `Đơn #${id} chưa ai nhận`, body: `Khách đã chờ hơn ${WAIT_MINUTES} phút.`, url: `/orders#don-${id}`, tag: `don-${id}`,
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
