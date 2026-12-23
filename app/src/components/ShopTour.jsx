import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { TOUR_VIEWS } from "../tour/floors.js";
import Icon from "./Icon.jsx";
import { TourMenu, TourSelection } from "./TourMenu.jsx";

// Máy chủ chỉ dựng phần chữ và ảnh tĩnh, nên bản dựng của máy chủ không kéo theo three.
const loadTour = import.meta.env.SSR ? null : () => import("../tour/tour.js");
const MODEL_LABEL = "Mô hình 3D căn nhà bốn tầng của Cafe 448";
const PLAIN = { auto: false, wall: false, roof: false, editing: false };
const NO_ITEMS = { selected: null, removed: 0, allLocked: false };
const isNarrow = () => window.innerWidth < 640;

/** Khoá phần còn lại của trang khi mô hình phủ kín màn hình. Trả về hàm mở lại. */
function isolate(element) {
  const locked = [];
  for (let node = element; node.parentElement && node !== document.body; node = node.parentElement) {
    for (const sibling of node.parentElement.children) {
      if (sibling === node || sibling.inert) continue;
      sibling.inert = true;
      locked.push(sibling);
    }
  }
  return () => locked.forEach((sibling) => { sibling.inert = false; });
}

/** Mục "Tham quan quán 3D". Phần 3D khá nặng nên chỉ tải khi khách bấm. */
export default function ShopTour() {
  const [status, setStatus] = useState("idle"); // idle, loading, running, failed
  const [viewId, setViewId] = useState("all");
  const [full, setFull] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [options, setOptions] = useState(PLAIN);
  const [items, setItems] = useState(NO_ITEMS);
  const [toast, setToast] = useState({ text: "", on: false });
  const stage = useRef(null);
  const canvasBox = useRef(null);
  const tour = useRef(null);
  // Lần mở đang có hiệu lực. Rời trang hay mở lại thì lần cũ tải xong cũng bị bỏ.
  const visit = useRef(null);
  const wanted = useRef("all");
  const toastTimer = useRef(0);

  function close() {
    visit.current = null;
    tour.current?.destroy();
    tour.current = null;
  }
  useEffect(() => () => {
    close();
    window.clearTimeout(toastTimer.current);
  }, []);

  function say(text) {
    window.clearTimeout(toastTimer.current);
    setToast({ text, on: true });
    // Giữ chữ lại trong lúc mờ dần, không thì còn trơ một ô trống.
    toastTimer.current = window.setTimeout(() => setToast({ text, on: false }), 2600);
  }

  async function open() {
    if (visit.current) return;
    const mine = {};
    visit.current = mine;
    setStatus("loading");
    const fail = () => {
      if (visit.current !== mine) return;
      close();
      setFull(false);
      setStatus("failed");
    };
    try {
      const { startTour } = await loadTour();
      if (visit.current !== mine) return;
      const opened = await startTour({
        container: canvasBox.current, viewId: wanted.current, label: MODEL_LABEL, onLost: fail, onSay: say, onFurniture: setItems,
      });
      if (visit.current !== mine) {
        opened.destroy();
        return;
      }
      tour.current = opened;
      opened.show(wanted.current);
      setStatus("running");
      canvasBox.current.focus({ preventScroll: true });
    } catch (error) {
      console.error("Không mở được mô hình 3D.", error);
      fail();
    }
  }

  function choose(id) {
    wanted.current = id;
    setViewId(id);
    if (tour.current) tour.current.show(id);
    else open();
  }

  function setOption(name, value) {
    setOptions((current) => ({ ...current, [name]: value }));
    const setters = { auto: "setAuto", wall: "setWall", roof: "setRoof", editing: "setEditing" };
    tour.current[setters[name]](value);
    if (name === "editing" && value) {
      say("Bấm vào đồ vật để chọn, kéo để dời");
      if (isNarrow()) setMenuOpen(false);
    }
  }

  // Toàn màn hình: phủ kín cửa sổ, có menu và phím tắt như ứng dụng. Đóng lại thì khung trong trang trở về như cũ.
  useEffect(() => {
    const model = tour.current;
    if (!full || !model) return undefined;
    model.setFull(true);
    const release = isolate(stage.current);
    canvasBox.current.focus({ preventScroll: true });
    return () => {
      release();
      setMenuOpen(false);
      setOptions(PLAIN);
      if (tour.current !== model) return;
      model.setFull(false);
      model.setAuto(false);
      model.setWall(false);
      model.setRoof(false);
      model.setEditing(false);
    };
  }, [full]);

  useEffect(() => {
    if (!full) return undefined;
    const press = (event) => {
      const model = tour.current;
      if (!model || event.ctrlKey || event.metaKey || event.altKey) return;
      const actions = {
        Escape: () => (menuOpen ? setMenuOpen(false) : setFull(false)),
        ArrowLeft: () => model.turn(-0.12),
        ArrowRight: () => model.turn(0.12),
        ArrowUp: () => model.tilt(-0.08),
        ArrowDown: () => model.tilt(0.08),
        "+": () => model.zoom(0.9),
        "=": () => model.zoom(0.9),
        "-": () => model.zoom(1.1),
        ...(options.editing && { r: () => model.furniture.rotate(), Delete: () => model.furniture.remove(), Backspace: () => model.furniture.remove() }),
      };
      const action = actions[event.key.length === 1 ? event.key.toLowerCase() : event.key];
      if (!action) return;
      event.preventDefault();
      action();
    };
    document.addEventListener("keydown", press);
    return () => document.removeEventListener("keydown", press);
  }, [full, menuOpen, options.editing]);

  const running = status === "running";
  return (
    <section className="tour" id="tham-quan-3d" data-section-label="Tham quan 3D" aria-labelledby="tour-heading">
      <div className="container">
        <header className="tour-head">
          <h2 id="tour-heading">Tham quan quán 3D</h2>
          <p>Xoay căn nhà, ghé từng tầng trước khi tới. Khách ngồi ở tầng 1 và tầng 2. Tầng 3 và tầng 4 là khu riêng của quán.</p>
        </header>

        <div className="tour-slot">
          <div className={`tour-stage is-${status}${full ? " is-full" : ""}`} ref={stage} {...(full && { role: "dialog", "aria-modal": true, "aria-label": MODEL_LABEL })}>
            <div className="tour-canvas" ref={canvasBox} tabIndex={-1} onPointerDown={() => menuOpen && isNarrow() && setMenuOpen(false)} />
            {!running && (
              <div className="tour-cover">
                <img
                  src="/minh-hoa/tham-quan-3d.webp"
                  width="1600"
                  height="730"
                  alt={`${MODEL_LABEL}, nhìn từ phía phố`}
                  loading="lazy"
                  decoding="async"
                />
                {status === "failed" ? (
                  <p className="tour-message" role="alert">Máy này chưa mở được hình 3D. Bạn xem ảnh thật của quán ở bên dưới nhé.</p>
                ) : (
                  <button className="button tour-open" type="button" onClick={open} disabled={status === "loading"}>
                    <Icon name="play" /> {status === "loading" ? "Đang mở…" : "Xem 3D"}
                  </button>
                )}
              </div>
            )}
            {running && !full && (
              <>
                <button className="tour-expand" type="button" onClick={() => setFull(true)}><Icon name="expand" /> Toàn màn hình</button>
                <div className="tour-tools">
                  <button type="button" aria-label="Xoay sang trái" onClick={() => tour.current?.turn(-0.4)}><Icon name="chevron" className="is-left" /></button>
                  <button type="button" aria-label="Xoay sang phải" onClick={() => tour.current?.turn(0.4)}><Icon name="chevron" /></button>
                  <button type="button" aria-label="Phóng to" onClick={() => tour.current?.zoom(0.78)}><Icon name="plus" /></button>
                  <button type="button" aria-label="Thu nhỏ" onClick={() => tour.current?.zoom(1.28)}><Icon name="minus" /></button>
                </div>
              </>
            )}
            {running && full && (
              <>
                <div className="tour-title">
                  <strong>Cafe 448</strong>
                  {!menuOpen && !options.editing && <span>Kéo để xoay, mở menu để chọn tầng và sắp xếp đồ</span>}
                </div>
                <div className="tour-corner">
                  <button type="button" aria-label={menuOpen ? "Đóng menu" : "Mở menu"} aria-expanded={menuOpen} aria-controls="tour-menu" onClick={() => setMenuOpen(!menuOpen)}><Icon name="more" /></button>
                  <button type="button" aria-label="Thoát toàn màn hình" onClick={() => setFull(false)}><Icon name="close" /></button>
                </div>
                {menuOpen && <TourMenu tour={tour.current} viewId={viewId} onView={choose} options={options} onOption={setOption} items={items} />}
                {options.editing && items.selected && <TourSelection tour={tour.current} selected={items.selected} />}
              </>
            )}
            <div className={`tour-toast${toast.on ? " is-on" : ""}`} role="status">{toast.text}</div>
          </div>
        </div>

        <div className="tour-floors" role="group" aria-label="Chọn tầng để xem">
          {TOUR_VIEWS.map(({ id, label }) => (
            <button key={id} type="button" aria-pressed={viewId === id} onClick={() => choose(id)} disabled={status === "failed"}>{label}</button>
          ))}
        </div>

        <div className="tour-foot">
          <div>
            <p className="tour-note" aria-live="polite">{TOUR_VIEWS.find(({ id }) => id === viewId).note}</p>
            <p className="tour-hint">{running ? "Kéo để xoay, bấm vào cửa để mở. " : ""}Mô hình 3D minh hoạ, đồ đạc ngoài thực tế có thể khác đôi chút.</p>
          </div>
          <Link className="button" to="/menu"><Icon name="cup" /> Xem menu, đặt món</Link>
        </div>
      </div>
    </section>
  );
}
