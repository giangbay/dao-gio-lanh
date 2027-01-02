// Bảng mở chồng lên trang (xem kỹ món, tờ đơn trên điện thoại) có một bước riêng trong lịch sử trình duyệt,
// để nút Back của điện thoại đóng bảng thay vì rời cả trang.
const MARK = "bangDangMo";

export const isLayerOpen = (history) => Boolean(history.state?.[MARK]);

export function createBackLayer(history) {
  // back() chạy sau: từ lúc gọi tới lúc trình duyệt báo lại thì bước của bảng vẫn còn đó.
  let isLeaving = false;
  const leave = () => {
    isLeaving = true;
    history.back();
  };
  return {
    /** Gọi mỗi khi bảng mở hay đóng, để lịch sử khớp với màn hình. */
    sync(isOpen) {
      // Giữ nguyên state đang có: bộ định tuyến thấy vẫn là trang cũ nên không dựng lại hay cuộn trang.
      if (isOpen && !isLayerOpen(history)) history.pushState({ ...history.state, [MARK]: true }, "");
      if (!isOpen && isLayerOpen(history) && !isLeaving) leave();
    },
    /** Trình duyệt vừa lùi hoặc tiến. Trả về true khi người dùng bấm Back để đóng bảng. */
    onPop(isOpen) {
      const wasLeaving = isLeaving;
      isLeaving = false;
      return isOpen && !isLayerOpen(history) && !wasLeaving;
    },
  };
}
