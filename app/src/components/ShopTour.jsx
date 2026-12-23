import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { FLOORS } from "../tour/floors.js";
import Icon from "./Icon.jsx";
import { FloorPanel, FurniturePanel, TourBar, ViewBar, ZoomGroup } from "./TourControls.jsx";

// Máy chủ chỉ dựng phần chữ và ảnh tĩnh, nên bản dựng của máy chủ không kéo theo three.
const loadTour = import.meta.env.SSR ? null : () => import("../tour/tour.js");
// Phần đi dạo và lời robot khá nhiều chữ, chỉ tải khi khách bấm Đi dạo hoặc Gọi robot.
const TourWalk = lazy(() => import("./TourWalk.jsx"));
const MODEL_LABEL = "Mô hình 3D căn nhà bốn tầng của Cafe 448";
const FIRST_VIEW = { mode: "look", open: false, focus: null, side: null, auto: false, shown: [true, true, true, true], walls: "auto" };
const NO_ITEMS = { selected: null, removed: 0, allLocked: false };
const NO_WALK = { floor: 1, up: false, down: false, robot: "away", following: false, nearRobot: false };
const isNarrow = () => window.innerWidth <= 760;
// Điện thoại cầm dọc hay cầm ngang đều dùng thanh nút gọn (cùng mốc với styles/tour.css).
const SMALL = "(max-width: 760px), (max-height: 480px)";

function useSmallScreen() {
  const [isSmall, setIsSmall] = useState(false);
  useEffect(() => {
    const query = window.matchMedia(SMALL);
    const read = () => setIsSmall(query.matches);
    read();
    query.addEventListener("change", read);
    return () => query.removeEventListener("change", read);
  }, []);
  return isSmall;
}

/**
 * Mục "Tham quan quán 3D". Cuộn gần tới thì tải, cuộn tới thì khung nở kín màn hình, máy quay tự tiến vào và nhà tự mở ra.
 * Khách bật tiết kiệm dữ liệu thì phải bấm mới tải.
 */
export default function ShopTour() {
  const [status, setStatus] = useState("idle"); // idle, loading, running, failed
  const [entered, setEntered] = useState(false);
  const [view, setView] = useState(FIRST_VIEW);
  const [items, setItems] = useState(NO_ITEMS);
  const [walk, setWalk] = useState(NO_WALK);
  const [chatOpen, setChatOpen] = useState(false);
  const [toast, setToast] = useState({ text: "", on: false });
  const [isHeld, setIsHeld] = useState(false); // ngón tay đang xoay hoặc phóng mô hình
  const holdTimer = useRef(0);
  const isSmall = useSmallScreen();
  const track = useRef(null);
  const stage = useRef(null);
  const canvasBox = useRef(null);
  const bubble = useRef(null);
  const tour = useRef(null);
  // Lần mở đang có hiệu lực. Rời trang thì lần cũ tải xong cũng bị bỏ.
  const visit = useRef(null);
  const isIn = useRef(false);
  const toastTimer = useRef(0);

  function close() {
    visit.current = null;
    tour.current?.destroy();
    tour.current = null;
  }
  function say(text) {
    window.clearTimeout(toastTimer.current);
    setToast({ text, on: true });
    // Giữ chữ lại trong lúc mờ dần, không thì còn trơ một ô trống.
    toastTimer.current = window.setTimeout(() => setToast({ text, on: false }), 2600);
  }
  function placeBubble(x, y, visible) {
    if (!bubble.current) return;
    bubble.current.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
    bubble.current.style.opacity = visible ? 1 : 0;
  }

  async function open() {
    if (visit.current) return;
    const mine = {};
    visit.current = mine;
    setStatus("loading");
    const fail = () => {
      if (visit.current !== mine) return;
      close();
      visit.current = mine; // hỏng thì thôi, không tự thử lại mỗi lần cuộn
      setStatus("failed");
    };
    try {
      const { startTour } = await loadTour();
      if (visit.current !== mine) return;
      const opened = await startTour({
        container: canvasBox.current, label: MODEL_LABEL, onLost: fail, onSay: say, onFurniture: setItems, onChange: setView, onWalk: setWalk, onRobotAt: placeBubble,
      });
      if (visit.current !== mine) {
        opened.destroy();
        return;
      }
      tour.current = opened;
      setStatus("running");
      if (isIn.current) opened.enter();
    } catch (error) {
      console.error("Không mở được mô hình 3D.", error);
      fail();
    }
  }

  useEffect(() => {
    const main = track.current.closest(".app-main");
    const savesData = navigator.connection?.saveData;
    let frame = 0;
    function check() {
      frame = 0;
      if (!track.current) return; // vừa rời trang, khung đã gỡ mà lần kiểm tra này còn chờ
      const screen = main.getBoundingClientRect();
      const box = track.current.getBoundingClientRect();
      const top = box.top - screen.top;
      const bottom = box.bottom - screen.top;
      if (!savesData && top < screen.height * 1.1 && bottom > 0) open();
      // Vào khi khung chiếm phần lớn màn hình, ra khi đã cuộn ngược lên hẳn; hai mốc cách xa nhau để không giật qua lại.
      const next = isIn.current ? top < screen.height * 0.72 : top < screen.height * 0.38 && bottom > screen.height * 0.3;
      if (next === isIn.current) return;
      isIn.current = next;
      setEntered(next);
      if (next) tour.current?.enter();
      else {
        tour.current?.leave();
        setChatOpen(false);
      }
    }
    const later = () => { frame ||= requestAnimationFrame(check); };
    check();
    main.addEventListener("scroll", later, { passive: true });
    window.addEventListener("resize", later);
    return () => {
      cancelAnimationFrame(frame);
      main.removeEventListener("scroll", later);
      window.removeEventListener("resize", later);
      window.clearTimeout(toastTimer.current);
      window.clearTimeout(holdTimer.current);
      close();
    };
  }, []);

  /** Đưa khung vào đúng giữa màn hình trước khi khách đi dạo hay sắp xếp đồ. */
  function centre() {
    const main = track.current.closest(".app-main");
    const top = main.scrollTop + track.current.getBoundingClientRect().top - main.getBoundingClientRect().top;
    if (main.scrollTop < top || main.scrollTop > top + track.current.offsetHeight - stage.current.offsetHeight) main.scrollTo({ top, behavior: "smooth" });
  }
  const running = status === "running";
  const { mode } = view;
  const callRobot = () => {
    centre();
    tour.current.callRobot();
    setChatOpen(true);
  };

  useEffect(() => {
    if (mode !== "walk") setChatOpen(false);
  }, [mode]);

  // Nút và khung trò chuyện che mất phần đáy: đẩy hình lên cho dễ thấy.
  useEffect(() => {
    if (!running || !entered) return;
    const bar = stage.current.querySelector(".tour-viewbar, .tour-dock");
    if (bar) tour.current.setCovered(stage.current.clientHeight - bar.offsetTop);
    else if (isNarrow()) tour.current.setCovered(chatOpen ? stage.current.clientHeight * 0.4 : 90);
    else tour.current.setCovered(40, chatOpen ? 380 : 0);
  }, [running, entered, chatOpen, mode, isSmall]);

  useEffect(() => {
    if (mode !== "edit") return undefined;
    const press = (event) => {
      if (event.target.closest?.("input, textarea")) return;
      const { furniture, setEditing } = tour.current;
      const action = { Escape: () => setEditing(false), r: () => furniture.rotate(), Delete: () => furniture.remove(), Backspace: () => furniture.remove() }[event.key.length === 1 ? event.key.toLowerCase() : event.key];
      if (!action || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      action();
    };
    document.addEventListener("keydown", press);
    return () => document.removeEventListener("keydown", press);
  }, [mode]);

  /** Ngón tay đang xoay hoặc phóng thì cất hết nút đi, nhấc tay ra một lúc nút mới hiện lại. */
  const hold = {
    onPointerMove: (event) => {
      if (event.pointerType === "mouse" || !event.buttons) return;
      window.clearTimeout(holdTimer.current);
      setIsHeld(true);
    },
    onPointerUp: () => release(),
    onPointerCancel: () => release(),
  };
  function release() {
    window.clearTimeout(holdTimer.current);
    holdTimer.current = window.setTimeout(() => setIsHeld(false), 500);
  }

  const startWalk = () => { centre(); tour.current.startWalk(); };
  const startEdit = () => { centre(); tour.current.setEditing(true); };
  const controls = running && entered;
  useEffect(() => {
    if (controls && window.matchMedia("(hover: hover)").matches) say("Giữ chuột phải rồi kéo để xoay góc nhìn");
  }, [controls]);
  return (
    <section className="tour" id="tham-quan-3d" data-section-label="Tham quan 3D" aria-labelledby="tour-heading">
      <header className="container tour-head">
        <h2 id="tour-heading">Tham quan quán 3D</h2>
        <p>Cuộn xuống là căn nhà tự mở ra. Xem từng tầng, nhìn từ năm phía, đi dạo trong quán hoặc gọi robot ra hỏi món.</p>
      </header>

      <div className="tour-track" ref={track}>
        <div className={`tour-stage is-${status} is-${mode}${entered ? " is-entered" : ""}${chatOpen ? " is-talking" : ""}${isSmall ? " is-small" : ""}${isHeld ? " is-held" : ""}`} ref={stage}>
          <div className="tour-canvas" ref={canvasBox} {...hold} />
          <div className="tour-cover" aria-hidden={running}>
            <img src="/minh-hoa/tham-quan-3d.webp" width="1600" height="800" alt={`${MODEL_LABEL}, nhìn từ phía phố`} loading="lazy" decoding="async" />
            {status === "failed" && <p className="tour-message" role="alert">Máy này chưa mở được hình 3D. Bạn xem ảnh thật của quán ở bên dưới nhé.</p>}
            {(status === "idle" || status === "loading") && (
              <button className="button tour-open" type="button" onClick={open} disabled={status === "loading"}>
                <Icon name="play" /> {status === "loading" ? "Đang mở…" : "Xem 3D"}
              </button>
            )}
          </div>

          {controls && mode === "look" && isSmall && <TourBar tour={tour.current} view={view} onWalk={startWalk} onRobot={callRobot} onEdit={startEdit} />}
          {controls && (isSmall ? mode === "edit" : mode !== "walk") && <FloorPanel tour={tour.current} view={view} isShort={isSmall} />}
          {controls && mode === "look" && !isSmall && <ViewBar tour={tour.current} view={view} />}
          {controls && mode === "edit" && <FurniturePanel tour={tour.current} items={items} />}
          {controls && mode === "walk" && <Suspense fallback={null}><TourWalk tour={tour.current} walk={walk} chatOpen={chatOpen} onChat={setChatOpen} /></Suspense>}
          {controls && !(isSmall && mode === "look") && (
            <div className="tour-actions">
              {mode === "look" && (
                <>
                  <button type="button" className="is-main" onClick={startWalk}><Icon name="walk" /> Đi dạo</button>
                  <button type="button" onClick={callRobot}><Icon name="robot" /> Gọi robot</button>
                  <button type="button" onClick={startEdit}><Icon name="sofa" /> Sắp xếp đồ</button>
                </>
              )}
              {mode === "walk" && <button type="button" onClick={() => tour.current.endWalk()}><Icon name="close" /> Thôi đi dạo</button>}
              {mode === "edit" && <button type="button" className="is-main" onClick={() => tour.current.setEditing(false)}><Icon name="check" /> Xong</button>}
              {!isSmall && <ZoomGroup tour={tour.current} view={view} canTurn={mode === "look"} />}
            </div>
          )}
          <div className="tour-bubble" ref={bubble} aria-hidden="true">{walk.robot === "coming" ? "Mình tới đây!" : walk.robot === "leading" ? "Theo mình nhé!" : "Chào bạn!"}</div>
          <div className={`tour-toast${toast.on ? " is-on" : ""}`} role="status">{toast.text}</div>
        </div>
      </div>

      <div className="container tour-foot">
        <dl>
          {FLOORS.map(({ id, label, note }) => <div key={id}><dt>{label}</dt><dd>{note}</dd></div>)}
        </dl>
        <div>
          <Link className="button" to="/menu"><Icon name="cup" /> Xem menu, đặt món</Link>
          <p>Mô hình 3D minh hoạ, đồ đạc ngoài thực tế có thể khác đôi chút.</p>
        </div>
      </div>
    </section>
  );
}
