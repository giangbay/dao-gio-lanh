import { FLOORS, SIDES, WALL_MODES } from "../tour/floors.js";
import Icon from "./Icon.jsx";

/** Bảng tầng: bấm tên để vào xem một tầng, bấm mắt để ẩn hay hiện tầng đó. */
export function FloorPanel({ tour, view }) {
  const whole = !view.focus && !view.side && view.shown.every(Boolean);
  return (
    <div className="tour-floors" role="group" aria-label="Tầng">
      <button type="button" className="tour-whole" aria-pressed={whole} onClick={() => tour.showAll()}>Cả căn nhà</button>
      {[...FLOORS].reverse().map(({ id, label }) => {
        const shown = view.shown[id - 1];
        return (
          <div key={id} className={shown ? "" : "is-hidden"}>
            <button type="button" aria-pressed={view.focus === id} onClick={() => tour.showFloor(id)}>{label}</button>
            <button type="button" aria-pressed={shown} aria-label={`${shown ? "Ẩn" : "Hiện"} ${label.toLowerCase()}`} onClick={() => tour.toggleFloor(id)}>
              <Icon name={shown ? "eye" : "eyeOff"} />
            </button>
          </div>
        );
      })}
    </div>
  );
}

/** Năm mặt của căn nhà và cách hiện tường. */
export function ViewBar({ tour, view }) {
  return (
    <div className="tour-viewbar">
      <div role="group" aria-label="Nhìn từ phía">
        <span>Nhìn từ</span>
        {SIDES.map(({ id, label }) => (
          <button key={id} type="button" aria-pressed={view.side === id} onClick={() => tour.showSide(id)}>{label}</button>
        ))}
      </div>
      <div role="group" aria-label="Tường và mái">
        <span>Tường</span>
        {WALL_MODES.map(({ id, label }) => (
          <button key={id} type="button" aria-pressed={view.walls === id} onClick={() => tour.setWalls(id)}>{label}</button>
        ))}
      </div>
    </div>
  );
}

/** Bảng sắp xếp đồ: việc chung cho cả nhà, và món đang chọn. */
export function FurniturePanel({ tour, items }) {
  const { toggleLock, rotate, changeFloor, remove, restore, reset, toggleLockAll } = tour.furniture;
  const { selected } = items;
  return (
    <div className="tour-panel" role="group" aria-label="Sắp xếp đồ">
      {selected ? (
        <>
          <b>{selected.name} · tầng {selected.floor + 1}{selected.locked ? " · đã khoá" : ""}</b>
          <div>
            <button type="button" aria-pressed={selected.locked} onClick={() => toggleLock()}>{selected.locked ? "Mở khoá" : "Khoá"}</button>
            <button type="button" disabled={selected.locked || selected.hung} onClick={() => rotate()}>Xoay</button>
            <button type="button" disabled={selected.locked || selected.floor === 3} onClick={() => changeFloor(1)}>Lên tầng</button>
            <button type="button" disabled={selected.locked || selected.floor === 0} onClick={() => changeFloor(-1)}>Xuống tầng</button>
            <button type="button" className="is-delete" disabled={selected.locked} onClick={() => remove()}>Xoá</button>
          </div>
        </>
      ) : (
        <>
          <b>Bấm vào món đồ để chọn, kéo để dời</b>
          <div>
            <button type="button" aria-pressed={items.allLocked} onClick={() => toggleLockAll()}>{items.allLocked ? "Mở khoá tất cả" : "Khoá tất cả"}</button>
            <button type="button" disabled={!items.removed} onClick={() => restore()}>Khôi phục đồ đã xoá{items.removed ? ` (${items.removed})` : ""}</button>
            <button type="button" onClick={() => reset()}>Đặt lại bố trí</button>
          </div>
          <p>Giữ chuột phải rồi kéo để xoay góc nhìn. Bố trí chỉ lưu trên máy này, người khác không thấy.</p>
        </>
      )}
    </div>
  );
}
