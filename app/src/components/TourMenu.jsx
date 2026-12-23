import { useRef } from "react";
import { TOUR_VIEWS } from "../tour/floors.js";
import Icon from "./Icon.jsx";

/** Nút giữ được: giữ chuột hay ngón tay thì lặp lại liên tục, bấm phím thì chạy một lần. */
function HoldButton({ onStep, label, children }) {
  const timer = useRef(0);
  const stop = () => window.clearInterval(timer.current);
  const start = (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    stop();
    onStep();
    timer.current = window.setInterval(onStep, 90);
  };
  return (
    <button
      type="button"
      aria-label={label}
      onPointerDown={start}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(event) => event.preventDefault()}
      onClick={(event) => event.detail === 0 && onStep()}
    >
      {children}
    </button>
  );
}

/** Menu của bản toàn màn hình: tầng, điều hướng, hiển thị và sắp xếp đồ. */
export function TourMenu({ tour, viewId, onView, options, onOption, items }) {
  const toggle = (name, on, off) => (
    <button type="button" aria-pressed={options[name]} onClick={() => onOption(name, !options[name])}>{options[name] ? off : on}</button>
  );
  return (
    <nav className="tour-menu" id="tour-menu" aria-label="Menu điều khiển mô hình">
      <h3>Tầng</h3>
      <div className="tour-menu-grid">
        {TOUR_VIEWS.map(({ id, label }) => (
          <button key={id} type="button" aria-pressed={viewId === id} onClick={() => onView(id)}>{label}</button>
        ))}
      </div>

      <h3>Điều hướng</h3>
      <div className="tour-menu-pad">
        <span />
        <HoldButton label="Nhìn từ trên xuống" onStep={() => tour.tilt(-0.08)}><Icon name="up" /></HoldButton>
        <span />
        <HoldButton label="Xoay sang trái" onStep={() => tour.turn(-0.12)}><Icon name="chevron" className="is-left" /></HoldButton>
        <button type="button" aria-label="Tự động xoay" aria-pressed={options.auto} onClick={() => onOption("auto", !options.auto)}><Icon name="turn" /></button>
        <HoldButton label="Xoay sang phải" onStep={() => tour.turn(0.12)}><Icon name="chevron" /></HoldButton>
        <HoldButton label="Phóng to" onStep={() => tour.zoom(0.9)}><Icon name="plus" /></HoldButton>
        <HoldButton label="Nhìn ngang" onStep={() => tour.tilt(0.08)}><Icon name="down" /></HoldButton>
        <HoldButton label="Thu nhỏ" onStep={() => tour.zoom(1.1)}><Icon name="minus" /></HoldButton>
      </div>

      <h3>Hiển thị</h3>
      <div className="tour-menu-grid">
        {toggle("wall", "Hiện tường trái", "Ẩn tường trái")}
        {toggle("roof", "Hiện mái", "Ẩn mái")}
      </div>

      <h3>Sắp xếp đồ</h3>
      <div className="tour-menu-list">
        {toggle("editing", "Bật chế độ sắp xếp", "Tắt chế độ sắp xếp")}
        {options.editing && (
          <>
            <button type="button" aria-pressed={items.allLocked} onClick={() => tour.furniture.toggleLockAll()}>{items.allLocked ? "Mở khoá tất cả" : "Khoá tất cả"}</button>
            <button type="button" disabled={!items.removed} onClick={() => tour.furniture.restore()}>Khôi phục đồ đã xoá{items.removed ? ` (${items.removed})` : ""}</button>
            <button type="button" onClick={() => tour.furniture.reset()}>Đặt lại bố trí</button>
          </>
        )}
      </div>
      <p>Bố trí bạn sắp xếp chỉ lưu trên máy này, người khác không thấy.</p>
    </nav>
  );
}

/** Bảng của món đồ đang chọn. */
export function TourSelection({ tour, selected }) {
  const { name, floor, locked, hung } = selected;
  const { toggleLock, rotate, changeFloor, remove } = tour.furniture;
  return (
    <div className="tour-selection" role="group" aria-label={`Sắp xếp: ${name}`}>
      <b>{name} · tầng {floor + 1}{locked ? " · đã khoá" : ""}</b>
      <div>
        <button type="button" aria-pressed={locked} onClick={() => toggleLock()}>{locked ? "Mở khoá" : "Khoá"}</button>
        <button type="button" disabled={locked || hung} onClick={() => rotate()}>Xoay</button>
        <button type="button" disabled={locked || floor === 3} onClick={() => changeFloor(1)}>Lên tầng</button>
        <button type="button" disabled={locked || floor === 0} onClick={() => changeFloor(-1)}>Xuống tầng</button>
        <button type="button" className="is-delete" disabled={locked} onClick={() => remove()}>Xoá</button>
      </div>
    </div>
  );
}
