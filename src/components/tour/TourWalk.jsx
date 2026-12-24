import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { fetchApi } from "../../api.js";
import { useAuth } from "../../context/AuthContext.jsx";
import { useOrder } from "../../context/OrderContext.jsx";
import { useSite } from "../../context/SiteContext.jsx";
import { loadStationPopup, useShowStation } from "../../hooks/stationPopup.js";
import { FLOORS } from "../../tour/floors.js";
import { greet, robotReply } from "../../tour/robotTalk.js";
import { useMenu } from "../../hooks/useMenu.js";
import Icon from "../common/Icon.jsx";

const KEYS = {
  KeyW: [0, 1], ArrowUp: [0, 1],
  KeyS: [0, -1], ArrowDown: [0, -1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

/** Đi bằng phím. Đang gõ chữ cho robot thì phím là chữ, không phải bước chân. */
function useWalkKeys(tour, actions) {
  const latest = useRef(actions);
  latest.current = actions;
  useEffect(() => {
    const held = new Set();
    const steer = () => {
      const sum = [...held].reduce(([x, y], code) => [x + KEYS[code][0], y + KEYS[code][1]], [0, 0]);
      tour.steer(Math.sign(sum[0]), Math.sign(sum[1]));
    };
    const press = (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (document.querySelector(".page-under[inert]")) return; // màn hình gọi món đang nằm trên
      if (event.key === "Escape") {
        latest.current.escape();
        return;
      }
      if (event.target.closest?.("input, textarea")) return;
      if (KEYS[event.code]) {
        event.preventDefault();
        held.add(event.code);
        steer();
      } else if (event.code === "KeyE") {
        event.preventDefault();
        latest.current.use();
      }
    };
    const lift = (event) => held.delete(event.code) && steer();
    const drop = () => {
      held.clear();
      steer();
    };
    document.addEventListener("keydown", press);
    document.addEventListener("keyup", lift);
    window.addEventListener("blur", drop);
    return () => {
      document.removeEventListener("keydown", press);
      document.removeEventListener("keyup", lift);
      window.removeEventListener("blur", drop);
      tour.steer(0, 0);
    };
  }, [tour]);
}

/** Cần điều khiển cho màn hình cảm ứng. */
function Joystick({ onSteer }) {
  const [knob, setKnob] = useState([0, 0]);
  const base = useRef(null);
  function aim(event) {
    const box = base.current.getBoundingClientRect();
    const reach = box.width / 2;
    const x = (event.clientX - box.left - reach) / reach;
    const y = (event.clientY - box.top - reach) / reach;
    const far = Math.max(1, Math.hypot(x, y));
    setKnob([x / far, y / far]);
    onSteer(x / far, -y / far);
  }
  function release() {
    setKnob([0, 0]);
    onSteer(0, 0);
  }
  return (
    <div
      className="tour-stick"
      ref={base}
      aria-hidden="true"
      onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); aim(event); }}
      onPointerMove={(event) => event.currentTarget.hasPointerCapture(event.pointerId) && aim(event)}
      onPointerUp={release}
      onPointerCancel={release}
    >
      <span style={{ translate: `${knob[0] * 34}px ${knob[1] * 34}px` }} />
    </div>
  );
}

/** Tên và món hay gọi của người đang đăng nhập, để robot chào và nhớ món quen. */
function useMe() {
  const { user } = useAuth();
  const [favourites, setFavourites] = useState(null); // null: đang tải
  const id = user?.id;
  useEffect(() => {
    setFavourites(null);
    if (!id) return undefined;
    let isActive = true;
    fetchApi("/profile").then((profile) => isActive && setFavourites(profile.favourites.map(({ name }) => name))).catch(() => isActive && setFavourites([]));
    return () => { isActive = false; };
  }, [id]);
  return user ? { name: user.name, favourites } : null;
}

/** Khung trò chuyện với robot. Trả lời ngay trên máy khách, từ menu và thông tin thật của quán. */
function RobotChat({ tour, onClose }) {
  const { menu, loading } = useMenu();
  const { isOpenNow } = useSite();
  const { addToOrder } = useOrder();
  const me = useMe();
  const location = useLocation();
  const showStation = useShowStation(location);
  const box = useRef(null);
  const [lines, setLines] = useState([{ from: "robot", ...greet(me) }]);
  const [draft, setDraft] = useState("");
  const [question, setQuestion] = useState(null); // câu đang chờ trả lời
  const list = useRef(null);
  const last = lines.at(-1);

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: "smooth" });
  }, [lines, question]);
  // Màn hình gọi món tải trước, để bấm "Gợi ý món" là mở ngay.
  useEffect(() => { loadStationPopup(); }, []);

  function ask(text, label = text) {
    setLines((current) => [...current.slice(-20), { from: "me", text: label }]);
    setQuestion(text);
  }
  const isReady = !loading && (!me || Boolean(me.favourites));
  // Khách hỏi ngay khi menu chưa tải xong thì chờ menu về rồi mới trả lời, không thì robot chẳng nhận ra món nào.
  // Đã có menu thì trả lời ngay trước khi vẽ, để dòng "Chờ mình" không nháy lên.
  useLayoutEffect(() => {
    if (question === null || !isReady) return;
    const about = lines.findLast((line) => line.about)?.about;
    const reply = robotReply(question, { menu, isOpenNow, me, last: about, turn: lines.length });
    if (reply.action?.lead && !tour.lead(reply.action.lead)) reply.text = "Lối đó đang bị đồ đạc chắn, mình chưa đi qua được.";
    if (reply.action && "follow" in reply.action) tour.follow(reply.action.follow);
    if (reply.action?.menu) showStation(box.current);
    setLines((current) => [...current.slice(-20), { from: "robot", ...reply }]);
    setQuestion(null);
  }, [question, isReady]);
  function add(item, count = 1) {
    addToOrder(item, false, count);
    const what = count > 1 ? `${count} phần ${item.name}` : item.name;
    setLines((current) => [...current.slice(-20), { from: "me", text: `Thêm ${what}` }, {
      from: "robot", about: item.name, text: `Đã thêm ${what} vào giỏ. Bạn mở giỏ hàng để gửi đơn nhé.`, chips: [{ label: "Gọi kèm gì?", say: "Gọi kèm gì cho hợp?" }, { label: "Gợi ý món", say: "Gợi ý món" }, { label: "Dẫn mình ra ban công", say: "Dẫn mình ra ban công" }],
    }]);
  }

  return (
    <section className="tour-chat" ref={box} tabIndex={-1} aria-label="Trò chuyện với robot">
      <header>
        <strong><Icon name="robot" /> Robot Cafe 448</strong>
        <button type="button" aria-label="Đóng trò chuyện" onClick={onClose}><Icon name="close" /></button>
      </header>
      <ol ref={list} aria-live="polite">
        {lines.map((line, index) => <li key={index} className={`is-${line.from}`}>{line.text}</li>)}
        {question !== null && <li className="is-robot">Chờ mình một chút…</li>}
      </ol>
      <div className="tour-chips">
        {last.chips?.map((chip) => (chip.link ? (
          <Link key={chip.label} to={chip.link} state={chip.link === "/login" ? { from: "/space#tham-quan-3d" } : undefined}>{chip.label}</Link>
        ) : (
          <button key={chip.label} type="button" className={chip.add ? "is-add" : ""} onClick={() => (chip.add ? add(chip.add, chip.count) : ask(chip.say, chip.label))}>{chip.label}</button>
        )))}
      </div>
      <form onSubmit={(event) => { event.preventDefault(); if (draft.trim()) ask(draft.trim()); setDraft(""); }}>
        <input value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={160} placeholder="Hỏi món, cách pha, chỗ ngồi…" aria-label="Câu hỏi cho robot" enterKeyHint="send" />
        <button type="submit" aria-label="Gửi"><Icon name="send" /></button>
      </form>
    </section>
  );
}

/** Mọi thứ hiện khi khách đang đi dạo: nơi đang đứng, cầu thang, cần điều khiển và robot. */
export default function TourWalk({ tour, walk, chatOpen, onChat }) {
  const { floor, up, down, robot, nearRobot } = walk;
  const arrived = robot === "here" || robot === "leading";
  const talk = () => {
    tour.callRobot();
    onChat(true);
  };
  useWalkKeys(tour, {
    escape: () => (chatOpen ? onChat(false) : tour.endWalk()),
    use: () => {
      if (up) tour.takeStairs(1);
      else if (down) tour.takeStairs(-1);
      else talk();
    },
  });
  return (
    <>
      <div className="tour-here" role="status">
        <strong>{FLOORS[floor - 1].label}</strong>
        <span>{FLOORS[floor - 1].note}</span>
      </div>
      {!chatOpen && (
        <>
          <Joystick onSteer={(x, y) => tour.steer(x, y)} />
          <div className="tour-prompts">
            {up && <button type="button" onClick={() => tour.takeStairs(1)}><Icon name="up" /> Lên tầng {floor + 1}{!down && <kbd>E</kbd>}</button>}
            {down && <button type="button" onClick={() => tour.takeStairs(-1)}><Icon name="down" /> Xuống tầng {floor - 1}{!up && <kbd>E</kbd>}</button>}
            <button type="button" className="is-main" onClick={talk}>
              <Icon name="robot" /> {robot === "coming" ? "Robot đang tới…" : arrived && nearRobot ? "Nói chuyện" : "Gọi robot"}{!up && !down && <kbd>E</kbd>}
            </button>
          </div>
          <p className="tour-keys">Đi bằng phím W A S D hoặc mũi tên, hoặc bấm xuống sàn. Giữ chuột phải rồi kéo để xoay góc nhìn.</p>
        </>
      )}
      {chatOpen && <RobotChat tour={tour} onClose={() => onChat(false)} />}
    </>
  );
}
