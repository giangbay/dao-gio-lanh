import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { HOURS_LABEL } from "../../data/cafe.js";
import { FLOORS } from "../../tour/floors.js";
import { introLines } from "../../tour/intro.js";
import Icon from "../common/Icon.jsx";
import { FloorPanel, FurniturePanel, JourneyBar, TourBar, ViewBar, ZoomGroup } from "./TourControls.jsx";

// Máy chủ chỉ dựng phần chữ và ảnh tĩnh, nên bản dựng của máy chủ không kéo theo three.
const loadTour = import.meta.env.SSR ? null : () => import("../../tour/tour.js");
// Phần đi dạo và lời robot khá nhiều chữ, chỉ tải khi khách bấm Đi dạo hoặc Gọi robot.
const TourWalk = lazy(() => import("./TourWalk.jsx"));
const MODEL_LABEL = "Mô hình 3D căn nhà bốn tầng của Cafe 448";
const FIRST_VIEW = { mode: "look", open: false, focus: null, side: null, auto: false, shown: [true, true, false, false], walls: "auto", stop: 0, travelling: false, festive: true };
const NO_ITEMS = { selected: null, removed: 0, allLocked: false };
const NO_WALK = { floor: 1, up: false, down: false, robot: "away", following: false, nearRobot: false };
const LINES = introLines(HOURS_LABEL.replace(" – ", " đến "));
const GREETED = "cafe448:robot-da-chao"; // mỗi lần mở trình duyệt chỉ chào một lần
const hasGreeted = () => {
  try {
    return window.sessionStorage.getItem(GREETED) === "1";
  } catch {
    return false;
  }
};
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
 * Mục "Tham quan quán 3D". Cuộn gần tới thì tải, cuộn tới thì khung nở kín màn hình, cửa mở, robot ra chào rồi căn nhà mở ra.
 * Khách đang ở trong 3D (engaged) thì ngón tay và con lăn điều khiển mô hình; bấm Thoát thì trả lại việc cuộn trang.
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
  const [engaged, setEngaged] = useState(true);
  const [isFull, setIsFull] = useState(false); // khung 3D đang kín màn hình
  const [line, setLine] = useState(-1); // robot đang chào tới câu nào
  const inside = useRef(true); // như engaged, cho phần lắng nghe cuộn đọc ngay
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
  function engage(value) {
    inside.current = value;
    setEngaged(value);
    tour.current?.setEngaged(value);
  }
  function enterTour() {
    tour.current.enter({ greets: !hasGreeted() });
    tour.current.setEngaged(inside.current);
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
        container: canvasBox.current, label: MODEL_LABEL, onLost: fail, onSay: say, onFurniture: setItems, onChange: setView, onWalk: setWalk, onRobotAt: placeBubble, onIntro: setLine,
      });
      if (visit.current !== mine) {
        opened.destroy();
        return;
      }
      tour.current = opened;
      setStatus("running");
      if (isIn.current) enterTour();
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
      setIsFull(top <= 1 && bottom >= screen.height - 1);
      // Đã cuộn qua hẳn phía dưới thì coi như thoát, để lúc quay lên không bị giữ lại ở đây.
      if (inside.current && bottom < screen.height * 0.7) engage(false);
      // Vào khi khung chiếm phần lớn màn hình, ra khi đã cuộn ngược lên hẳn; hai mốc cách xa nhau để không giật qua lại.
      // Không tự kéo khung vào giữa khi khách dừng tay: trang chỉ dịch khi khách cuộn hoặc bấm nút.
      const next = isIn.current ? top < screen.height * 0.72 : top < screen.height * 0.38 && bottom > screen.height * 0.3;
      if (next === isIn.current) return;
      isIn.current = next;
      setEntered(next);
      if (next) tour.current && enterTour();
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
      close();
    };
  }, []);

  /** Đưa khung vào đúng giữa màn hình trước khi khách đi dạo hay sắp xếp đồ. */
  function centre() {
    const main = track.current.closest(".app-main");
    const top = main.scrollTop + track.current.getBoundingClientRect().top - main.getBoundingClientRect().top;
    if (main.scrollTop < top || main.scrollTop > top + track.current.offsetHeight - stage.current.offsetHeight) main.scrollTo({ top, behavior: "smooth" });
  }
  function exit() {
    if (mode === "intro") tour.current.skipIntro();
    engage(false);
    const main = track.current.closest(".app-main");
    main.scrollTo({ top: main.scrollTop + track.current.getBoundingClientRect().bottom - main.getBoundingClientRect().top - 70, behavior: "smooth" });
  }
  function comeBack() {
    centre();
    engage(true);
  }
  const running = status === "running";
  const { mode } = view;
  const isInside = view.travelling && view.stop > 0;
  const isGreeting = mode === "intro";
  const callRobot = () => {
    centre();
    tour.current.callRobot();
    setChatOpen(true);
  };

  useEffect(() => {
    if (mode !== "walk") setChatOpen(false);
    if (mode !== "intro") return undefined;
    return () => {
      try {
        window.sessionStorage.setItem(GREETED, "1");
      } catch {
        // Không nhớ được thì lần sau robot chào lại, không sao.
      }
    };
  }, [mode]);

  // Nút và khung trò chuyện che mất phần đáy: đẩy hình lên cho dễ thấy.
  useEffect(() => {
    if (!running || !entered) return;
    const bar = stage.current.querySelector(".tour-viewbar, .tour-dock, .tour-intro");
    if (bar) tour.current.setCovered(stage.current.clientHeight - bar.offsetTop);
    else if (isNarrow()) tour.current.setCovered(chatOpen ? stage.current.clientHeight * 0.4 : 90);
    else tour.current.setCovered(40, chatOpen ? 380 : 0);
  }, [running, entered, engaged, chatOpen, mode, isSmall, isInside]);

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

  const startWalk = () => { centre(); tour.current.startWalk(); };
  const startEdit = () => { centre(); tour.current.setEditing(true); };
  const controls = running && entered && engaged;
  useEffect(() => {
    if (!controls || mode !== "look") return undefined;
    say(window.matchMedia("(hover: hover)").matches ? "Cuộn để đi qua từng góc quán, kéo để ngó quanh" : "Chụm hai ngón để đi tới, một ngón để ngó quanh");
    const press = (event) => {
      if (document.querySelector("dialog[open]") || event.target.closest?.("input, textarea")) return;
      if (event.key === "Escape") exit();
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (step) tour.current.step(step);
    };
    document.addEventListener("keydown", press);
    return () => document.removeEventListener("keydown", press);
  }, [controls, mode]);
  return (
    <section className="tour" id="tham-quan-3d" data-section-label="Tham quan 3D" aria-labelledby="tour-heading">
      <header className="container tour-head">
        <h2 id="tour-heading">Tham quan quán 3D</h2>
        <p>Cuộn xuống là cửa mở, robot ra đón. Cuộn tiếp để đi qua từng góc quán, từ ngoài phố lên tới ban công, hoặc tự đi dạo và hỏi robot về món.</p>
      </header>

      <div className="tour-track" ref={track}>
        <div className={`tour-stage is-${status} is-${mode}${entered ? " is-entered" : ""}${chatOpen ? " is-talking" : ""}${isSmall ? " is-small" : ""}${controls && isFull ? " is-engaged" : ""}`} ref={stage}>
          <div className="tour-canvas" ref={canvasBox} />
          <div className="tour-cover" aria-hidden={running}>
            <img src="/minh-hoa/tham-quan-3d.webp" width="1600" height="800" alt={`${MODEL_LABEL}, nhìn từ phía phố`} loading="lazy" decoding="async" />
            {status === "failed" && <p className="tour-message" role="alert">Máy này chưa mở được hình 3D. Bạn xem ảnh thật của quán ở bên dưới nhé.</p>}
            {(status === "idle" || status === "loading") && (
              <button className="button tour-open" type="button" onClick={open} disabled={status === "loading"}>
                <Icon name="play" /> {status === "loading" ? "Đang mở…" : "Xem 3D"}
              </button>
            )}
          </div>

          {controls && (mode === "look" || isGreeting) && <button type="button" className="tour-exit" onClick={exit}><Icon name="close" /> Thoát</button>}
          {running && entered && !engaged && <button type="button" className="tour-back" onClick={comeBack}><Icon name="cube" /> Vào lại 3D</button>}
          {controls && isGreeting && (
            <div className="tour-intro" role="group" aria-label="Robot chào khách">
              {line >= 0 && <p key={line} role="status"><Icon name="robot" /><span>{LINES[line]}</span></p>}
              <div>
                <span aria-hidden="true">{LINES.map((text, index) => <i key={text} data-on={index <= line || undefined} />)}</span>
                <button type="button" onClick={() => tour.current.skipIntro()}>Bỏ qua</button>
                {line >= 0 && <button type="button" className="is-main" onClick={() => tour.current.nextLine()}>{line === LINES.length - 1 ? "Bắt đầu xem" : "Tiếp"}</button>}
              </div>
            </div>
          )}
          {controls && mode === "look" && <JourneyBar tour={tour.current} view={view} isSmall={isSmall} />}
          {controls && mode === "look" && isSmall && <TourBar tour={tour.current} view={view} onWalk={startWalk} onRobot={callRobot} onEdit={startEdit} />}
          {controls && (isSmall ? mode === "edit" : mode === "look" || mode === "edit") && <FloorPanel tour={tour.current} view={view} isShort={isSmall} />}
          {/* Đang đi trong quán thì cất thanh chọn mặt nhà và tường, để dành chỗ cho cảnh. */}
          {controls && mode === "look" && !isSmall && !isInside && <ViewBar tour={tour.current} view={view} />}
          {controls && mode === "edit" && <FurniturePanel tour={tour.current} items={items} />}
          {controls && mode === "walk" && <Suspense fallback={null}><TourWalk tour={tour.current} walk={walk} chatOpen={chatOpen} onChat={setChatOpen} /></Suspense>}
          {controls && !isGreeting && !(isSmall && mode === "look") && (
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
