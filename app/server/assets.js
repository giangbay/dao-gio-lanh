// Kho tệp /assets (kiểu dáng, mã chạy trên trình duyệt) nằm trong thư mục dữ liệu, ngoài mã nguồn.
// Khi cập nhật, tệp trong app/build bị thay trước, còn website cũ chạy thêm tới lúc khởi động lại. Nhờ kho này trang của bản cũ
// vẫn tải được tệp của nó, và khách đang mở dở trang cũ không gặp lỗi sau khi bản mới chạy.
import { copyFileSync, mkdirSync, readdirSync, renameSync, rmSync, statSync, utimesSync } from "node:fs";
import { join } from "node:path";

export const KEEP_MS = 3 * 86_400_000;
const REFRESH_MS = 12 * 3_600_000;

/** Ghi lại là các tệp này còn dùng, rồi dọn tệp đã lâu không bản nào dùng. */
function refresh(store, names, now) {
  for (const name of names) utimesSync(join(store, name), now / 1000, now / 1000);
  for (const name of readdirSync(store)) {
    if (now - statSync(join(store, name)).mtimeMs > KEEP_MS) rmSync(join(store, name), { force: true });
  }
}

/** Chép tệp của bản đang chạy vào kho. Trả về đường dẫn kho, hoặc null nếu ổ đĩa không cho ghi: lúc đó web vẫn dùng app/build như cũ. */
export function keepAssets(from, store, now = Date.now()) {
  try {
    mkdirSync(store, { recursive: true });
    const names = readdirSync(from);
    for (const name of names) {
      // Tên tệp có mã theo nội dung nên trùng tên, trùng cỡ là cùng một tệp. Chép qua tên tạm để không ai đọc phải tệp dở.
      if (statSync(join(store, name), { throwIfNoEntry: false })?.size === statSync(join(from, name)).size) continue;
      const draft = join(store, `.${name}.${process.pid}`);
      copyFileSync(join(from, name), draft);
      renameSync(draft, join(store, name));
    }
    refresh(store, names, now);
    // Website chạy nhiều ngày liền thì vẫn báo là tệp của mình còn dùng, để bản chạy thử không dọn mất.
    setInterval(() => {
      try {
        refresh(store, names, Date.now());
      } catch (error) {
        console.warn("Không làm mới được kho tệp /assets:", error.message);
      }
    }, REFRESH_MS).unref();
    return store;
  } catch (error) {
    console.warn("Không lập được kho tệp /assets, dùng thẳng bản dựng:", error.message);
    return null;
  }
}
