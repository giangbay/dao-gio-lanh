// Nút Back khi đang mở một bảng (xem kỹ món, tờ đơn): chỉ đóng bảng đó, không rời màn hình gọi món.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createBackLayer, isLayerOpen } from "../src/utils/backLayer.js";

/** Lịch sử trang giả: back() báo lại sau, giống trình duyệt thật. */
function visit() {
  const entries = [{ page: "/menu" }, { page: "/dat-mon", key: "k1" }];
  let at = 1;
  let waiting = 0;
  const history = {
    get state() { return entries[at]; },
    pushState(state) { entries.splice(at + 1, Infinity, state); at += 1; },
    back() { waiting -= 1; },
  };
  let isOpen = false;
  const layer = createBackLayer(history);
  const settle = (steps) => {
    at += steps;
    if (layer.onPop(isOpen)) isOpen = false;
    layer.sync(isOpen);
  };
  return {
    history,
    open() { isOpen = true; layer.sync(isOpen); },
    close() { isOpen = false; layer.sync(isOpen); },
    /** Trình duyệt thực hiện các lần back() mà mã vừa gọi. */
    flush() { while (waiting < 0) { waiting += 1; settle(-1); } },
    press(steps) { settle(steps); this.flush(); },
    get isOpen() { return isOpen; },
    get page() { return entries[at].page; },
    get at() { return at; },
  };
}

test("đang mở bảng mà bấm Back thì chỉ đóng bảng; bấm lần nữa mới về trang trước", () => {
  const tab = visit();
  tab.open();
  assert.equal(isLayerOpen(tab.history), true);
  assert.equal(tab.history.state.key, "k1", "giữ nguyên dữ liệu của trang để bộ định tuyến không coi là trang mới");
  tab.press(-1);
  assert.deepEqual([tab.isOpen, tab.page], [false, "/dat-mon"]);
  tab.press(-1);
  assert.equal(tab.page, "/menu");
});

test("đóng bảng bằng nút thì không để lại bước thừa: Back lần kế về thẳng trang trước", () => {
  const tab = visit();
  for (let i = 0; i < 3; i += 1) {
    tab.open();
    tab.close();
    tab.flush();
  }
  assert.deepEqual([tab.isOpen, tab.at, isLayerOpen(tab.history)], [false, 1, false]);
  tab.press(-1);
  assert.equal(tab.page, "/menu");
});

test("đóng rồi mở bảng khác ngay, trước khi trình duyệt kịp lùi, thì bảng mới không bị đóng theo", () => {
  const tab = visit();
  tab.open();
  tab.close();
  tab.open();
  tab.flush();
  assert.deepEqual([tab.isOpen, isLayerOpen(tab.history)], [true, true]);
  tab.press(-1);
  assert.deepEqual([tab.isOpen, tab.page], [false, "/dat-mon"]);
});

test("bấm Tiến vào bước của bảng đã đóng thì tự lùi lại", () => {
  const tab = visit();
  tab.open();
  tab.press(-1);
  tab.press(1);
  assert.deepEqual([tab.isOpen, tab.at], [false, 1]);
});

test("tải lại trang lúc bảng đang mở: bảng không còn, nên lùi bỏ bước thừa, và chỉ lùi một lần", () => {
  const tab = visit();
  tab.open();
  let backs = 0;
  const reloaded = createBackLayer({ state: tab.history.state, back() { backs += 1; } });
  reloaded.sync(false);
  reloaded.sync(false); // StrictMode chạy hiệu ứng hai lần
  assert.equal(backs, 1);
});
