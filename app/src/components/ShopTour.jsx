import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { TOUR_VIEWS } from "../tour/floors.js";
import Icon from "./Icon.jsx";

// Máy chủ chỉ dựng phần chữ và ảnh tĩnh, nên bản dựng của máy chủ không kéo theo three.
const loadTour = import.meta.env.SSR ? null : () => import("../tour/tour.js");
const MODEL_LABEL = "Mô hình 3D căn nhà bốn tầng của Cafe 448";

/** Mục "Tham quan quán 3D". Phần 3D khá nặng nên chỉ tải khi khách bấm. */
export default function ShopTour() {
  const [status, setStatus] = useState("idle"); // idle, loading, running, failed
  const [viewId, setViewId] = useState("all");
  const stage = useRef(null);
  const tour = useRef(null);
  // Lần mở đang có hiệu lực. Rời trang hay mở lại thì lần cũ tải xong cũng bị bỏ.
  const visit = useRef(null);
  const wanted = useRef("all");

  function close() {
    visit.current = null;
    tour.current?.destroy();
    tour.current = null;
  }
  useEffect(() => close, []);

  async function open() {
    if (visit.current) return;
    const mine = {};
    visit.current = mine;
    setStatus("loading");
    const fail = () => {
      if (visit.current !== mine) return;
      close();
      setStatus("failed");
    };
    try {
      const { startTour } = await loadTour();
      if (visit.current !== mine) return;
      const opened = await startTour({ container: stage.current, viewId: wanted.current, label: MODEL_LABEL, onLost: fail });
      if (visit.current !== mine) {
        opened.destroy();
        return;
      }
      tour.current = opened;
      opened.show(wanted.current);
      setStatus("running");
      stage.current.focus({ preventScroll: true });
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

  const running = status === "running";
  return (
    <section className="tour" id="tham-quan-3d" data-section-label="Tham quan 3D" aria-labelledby="tour-heading">
      <div className="container">
        <header className="tour-head">
          <h2 id="tour-heading">Tham quan quán 3D</h2>
          <p>Xoay căn nhà, ghé từng tầng trước khi tới. Khách ngồi ở tầng 1 và tầng 2. Tầng 3 và tầng 4 là khu riêng của quán.</p>
        </header>

        <div className={`tour-stage is-${status}`}>
          <div className="tour-canvas" ref={stage} tabIndex={-1} />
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
          {running && (
            <div className="tour-tools">
              <button type="button" aria-label="Xoay sang trái" onClick={() => tour.current?.turn(-0.4)}><Icon name="chevron" className="is-left" /></button>
              <button type="button" aria-label="Xoay sang phải" onClick={() => tour.current?.turn(0.4)}><Icon name="chevron" /></button>
              <button type="button" aria-label="Phóng to" onClick={() => tour.current?.zoom(0.78)}><Icon name="plus" /></button>
              <button type="button" aria-label="Thu nhỏ" onClick={() => tour.current?.zoom(1.28)}><Icon name="minus" /></button>
            </div>
          )}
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
