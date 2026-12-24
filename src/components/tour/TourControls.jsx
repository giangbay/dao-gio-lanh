import { useEffect, useState } from "react";
import { FLOORS, SIDES, WALL_MODES } from "../../tour/floors.js";
import { DEEPEST, STOPS } from "../../tour/journey.js";
import { untilNewYear } from "../../tour/season.js";
import Icon from "../common/Icon.jsx";

/** Đang ở góc nào của chuyến tham quan. Cuộn hay chụm là đi; hai mũi tên và các vạch để sang thẳng một góc. */
export function JourneyBar({ tour, view, isSmall }) {
  const { travelling, festive, focus } = view;
  // Bấm vào bảng tầng thì đang nhìn cả một tầng từ trên, chưa đứng ở góc nào.
  const isFloor = Boolean(focus) && !travelling;
  const stop = isFloor ? -1 : view.stop;
  const isLast = stop === DEEPEST;
  const { label, note, plain } = STOPS[stop] ?? { label: `Tầng ${focus}`, note: isSmall ? "Chụm hai ngón để xem từng góc" : "Cuộn tiếp để xem từng góc" };
  const text = isLast && festive ? untilNewYear() : stop === 0 && isSmall ? "Chụm hai ngón để vào quán" : (!festive && plain) || note;
  return (
    <div className={`tour-journey${travelling ? " is-moving" : ""}`} role="group" aria-label="Các góc của quán">
      <button type="button" aria-label="Lùi lại góc trước" disabled={stop === 0} onClick={() => tour.step(-1)}><Icon name="chevron" /></button>
      <div>
        <p key={isFloor ? `tang-${focus}` : stop} role="status"><b>{isLast && !festive ? "Lên đèn" : label}</b><span>{text}</span></p>
        <ol>
          {STOPS.map(({ id, label: name }, index) => (
            <li key={id}><button type="button" title={name} aria-label={name} aria-current={index === stop ? "step" : undefined} data-past={index < stop || undefined} onClick={() => tour.goTo(index)} /></li>
          ))}
        </ol>
      </div>
      <button type="button" aria-label="Sang góc kế tiếp" disabled={isLast} onClick={() => tour.step(1)}><Icon name="chevron" /></button>
    </div>
  );
}

/** Bảng tầng: bấm tên để vào xem một tầng, bấm mắt để ẩn hay hiện tầng đó. Tầng chưa vào được thì chỉ ghi tên, để mờ. isShort: chỉ ghi số tầng, không có mắt. */
export function FloorPanel({ tour, view, isShort = false, onPick }) {
  const open = FLOORS.filter(({ closed }) => !closed);
  const whole = !view.focus && !view.side && open.every(({ id }) => view.shown[id - 1]);
  const pick = (action) => () => {
    action();
    onPick?.();
  };
  return (
    <div className={`tour-floors${isShort ? " is-short" : ""}`} role="group" aria-label="Tầng">
      <button type="button" className="tour-whole" aria-pressed={whole} onClick={pick(() => tour.showAll())}>{isShort ? "Cả nhà" : "Cả căn nhà"}</button>
      {!isShort && FLOORS.filter(({ closed }) => closed).reverse().map(({ id, label }) => <p key={id} className="tour-ghost">{label}</p>)}
      {[...open].reverse().map(({ id, label }) => {
        const shown = view.shown[id - 1];
        return (
          <div key={id} className={shown ? "" : "is-hidden"}>
            <button type="button" aria-pressed={view.focus === id} aria-label={isShort ? label : undefined} onClick={pick(() => tour.showFloor(id))}>{isShort ? `T${id}` : label}</button>
            {!isShort && (
              <button type="button" aria-pressed={shown} aria-label={`${shown ? "Ẩn" : "Hiện"} ${label.toLowerCase()}`} onClick={() => tour.toggleFloor(id)}>
                <Icon name={shown ? "eye" : "eyeOff"} />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Năm mặt của căn nhà. */
function SideGroup({ tour, view }) {
  return (
    <div role="group" aria-label="Nhìn từ phía">
      <span>Nhìn từ</span>
      {SIDES.map(({ id, label }) => (
        <button key={id} type="button" aria-pressed={view.side === id} onClick={() => tour.showSide(id)}>{label}</button>
      ))}
    </div>
  );
}

/** Cách hiện tường và mái. */
function WallGroup({ tour, view }) {
  return (
    <div role="group" aria-label="Tường và mái">
      <span>Tường</span>
      {WALL_MODES.map(({ id, label }) => (
        <button key={id} type="button" aria-pressed={view.walls === id} onClick={() => tour.setWalls(id)}>{label}</button>
      ))}
    </div>
  );
}

/** Xem lại màn chào, tự xoay, phóng to, thu nhỏ. */
export function ZoomGroup({ tour, view, canTurn }) {
  return (
    <span className="tour-zoom">
      {canTurn && <button type="button" aria-label="Xem lại màn chào" onClick={() => tour.greet()}><Icon name="robot" /></button>}
      {canTurn && <button type="button" aria-label="Tự động xoay" aria-pressed={view.auto} onClick={() => tour.setAuto(!view.auto)}><Icon name="turn" /></button>}
      <button type="button" aria-label="Phóng to" onClick={() => tour.zoom(0.8)}><Icon name="plus" /></button>
      <button type="button" aria-label="Thu nhỏ" onClick={() => tour.zoom(1.25)}><Icon name="minus" /></button>
    </span>
  );
}

export function ViewBar({ tour, view }) {
  return (
    <div className="tour-viewbar">
      <SideGroup tour={tour} view={view} />
      <WallGroup tour={tour} view={view} />
    </div>
  );
}

const TRAYS = [["floor", "floors", "Tầng"], ["side", "cube", "Góc nhìn"], ["wall", "wall", "Tường"]];

/**
 * Điện thoại: mọi nút nằm trong một thanh mỏng ở đáy, phần còn lại của màn hình dành trọn cho mô hình.
 * Mỗi lần chỉ mở một ngăn; chạm vào mô hình hoặc chọn xong tầng là ngăn tự đóng.
 */
export function TourBar({ tour, view, onWalk, onRobot, onEdit }) {
  const [tray, setTray] = useState("");
  const close = () => setTray("");
  useEffect(() => {
    const onDown = (event) => { if (event.target.closest?.(".tour-canvas")) setTray(""); };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, []);
  return (
    <div className="tour-dock">
      {tray && (
        <div className="tour-tray" id="tour-tray" key={tray}>
          {tray === "floor" && <FloorPanel tour={tour} view={view} onPick={close} />}
          {tray === "side" && <><SideGroup tour={tour} view={view} /><ZoomGroup tour={tour} view={view} canTurn /></>}
          {tray === "wall" && <WallGroup tour={tour} view={view} />}
        </div>
      )}
      <div className="tour-bar" role="group" aria-label="Điều khiển mô hình 3D">
        {TRAYS.map(([id, icon, label]) => (
          <button key={id} type="button" aria-expanded={tray === id} aria-controls="tour-tray" onClick={() => setTray(tray === id ? "" : id)}><Icon name={icon} />{label}</button>
        ))}
        <button type="button" onClick={onWalk}><Icon name="walk" />Đi dạo</button>
        <button type="button" onClick={onRobot}><Icon name="robot" />Robot</button>
        <button type="button" onClick={onEdit}><Icon name="sofa" />Xếp đồ</button>
      </div>
    </div>
  );
}

/** Bảng sắp xếp đồ: việc chung cho cả nhà, và món đang chọn. */
export function FurniturePanel({ tour, items }) {
  const { toggleLock, rotate, changeFloor, remove, restore, reset, toggleLockAll } = tour.furniture;
  const { selected } = items;
  const open = FLOORS.filter(({ closed }) => !closed).length;
  return (
    <div className="tour-panel" role="group" aria-label="Sắp xếp đồ">
      {selected ? (
        <>
          <b>{selected.name} · tầng {selected.floor + 1}{selected.locked ? " · đã khoá" : ""}</b>
          <div>
            <button type="button" aria-pressed={selected.locked} onClick={() => toggleLock()}>{selected.locked ? "Mở khoá" : "Khoá"}</button>
            <button type="button" disabled={selected.locked || selected.hung} onClick={() => rotate()}>Xoay</button>
            <button type="button" disabled={selected.locked || selected.floor >= open - 1} onClick={() => changeFloor(1)}>Lên tầng</button>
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
          <p><span>Giữ chuột phải rồi kéo để xoay góc nhìn. </span>Bố trí chỉ lưu trên máy này, người khác không thấy.</p>
        </>
      )}
    </div>
  );
}
