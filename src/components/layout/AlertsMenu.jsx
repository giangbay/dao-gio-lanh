import { useCallback, useEffect, useRef, useState } from "react";
import { useStaffOrders } from "../../context/StaffOrdersContext.jsx";
import { disablePush, enablePush, getPushState, refreshPush, testPush } from "../../utils/push.js";
import Icon from "../common/Icon.jsx";

const EXPLAIN = {
  on: "Máy này nhận được đơn mới cả khi khoá màn hình.",
  off: "Bật để không lỡ đơn khi khoá màn hình hoặc đang mở việc khác.",
  denied: "Trình duyệt đang chặn thông báo của cafe448.com. Bạn mở cài đặt trang web của trình duyệt, cho phép Thông báo rồi tải lại trang.",
  unsupported: "Trình duyệt này không nhận được thông báo. Bạn dùng Chrome, Edge hoặc Safari bản mới nhé.",
};

function InstallSteps() {
  return (
    <>
      <p>iPhone và iPad chỉ báo được khi trang này nằm trên màn hình chính:</p>
      <ol>
        <li>Bấm nút Chia sẻ của Safari.</li>
        <li>Chọn Thêm vào MH chính.</li>
        <li>Mở 448 Quản lý từ màn hình chính, đăng nhập, rồi bấm lại chuông này.</li>
      </ol>
    </>
  );
}

const CHANGED = "cafe448:doi-thong-bao";

/** Thông báo về máy đang dùng. Chuông và lời nhắc ở bảng đơn cùng dùng, bật ở một chỗ thì chỗ kia đổi theo. */
export function usePush() {
  const [state, setState] = useState("checking");
  const [note, setNote] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  useEffect(() => {
    const read = () => getPushState().then(setState, () => setState("unsupported"));
    read();
    window.addEventListener(CHANGED, read);
    return () => window.removeEventListener(CHANGED, read);
  }, []);

  const run = useCallback(async (work) => {
    setNote("");
    setIsBusy(true);
    try {
      await work();
    } catch (error) {
      setNote(error.message || "Chưa bật được. Bạn thử lại nhé.");
    } finally {
      setIsBusy(false);
    }
  }, []);
  return {
    state, note, isBusy,
    enable: () => run(async () => {
      await enablePush();
      window.dispatchEvent(new Event(CHANGED));
    }),
    disable: () => run(async () => {
      await disablePush();
      window.dispatchEvent(new Event(CHANGED));
    }),
    test: () => run(async () => {
      await testPush();
      setNote("Đã gửi. Vài giây nữa máy này sẽ báo.");
    }),
  };
}

/** Chuông ở đầu trang: tiếng chuông khi đang mở trang và thông báo về máy. */
export default function AlertsMenu() {
  const { soundOn, toggleSound } = useStaffOrders();
  const push = usePush();
  const [isOpen, setIsOpen] = useState(false);
  const ref = useRef(null);
  const isSilent = !soundOn && push.state !== "on";
  useEffect(() => {
    refreshPush().catch(() => {});
  }, []);

  useEffect(() => {
    if (!isOpen) return undefined;
    const close = (event) => {
      if (event.type === "keydown" ? event.key === "Escape" : !ref.current?.contains(event.target)) setIsOpen(false);
    };
    document.addEventListener("click", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", close);
    };
  }, [isOpen]);

  return (
    <div className="account alerts" ref={ref}>
      <button className="icon-button" type="button" aria-expanded={isOpen} aria-label="Báo đơn mới" title="Báo đơn mới" onClick={() => setIsOpen((open) => !open)}>
        <Icon name={isSilent ? "mute" : "bell"} />
        {push.state === "off" && <i aria-hidden="true" />}
      </button>
      {isOpen && (
        <div className="account-panel alerts-panel">
          <h2>Báo đơn mới</h2>
          <div className="alerts-row">
            <button type="button" role="switch" aria-checked={soundOn} aria-labelledby="chuong-trong-trang" onClick={toggleSound}><span /></button>
            <span><strong id="chuong-trong-trang">Chuông khi đang mở trang</strong><small>Kêu trên máy này khi khách đặt đơn trên web.</small></span>
          </div>
          <div className="alerts-row">
            {["on", "off"].includes(push.state) && (
              <button type="button" role="switch" aria-checked={push.state === "on"} aria-labelledby="bao-ve-may" disabled={push.isBusy} onClick={push.state === "on" ? push.disable : push.enable}><span /></button>
            )}
            <div>
              <strong id="bao-ve-may">Thông báo về máy này</strong>
              {push.state === "install" ? <InstallSteps /> : <small>{EXPLAIN[push.state]}</small>}
              {push.state === "on" && <button className="text-link" type="button" disabled={push.isBusy} onClick={push.test}>Gửi thử một thông báo</button>}
              {push.note && <p role="status">{push.note}</p>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const DISMISSED = "cafe448:khong-nhac-thong-bao";

/** Lời nhắc bật thông báo ở bảng đơn. Bấm "Để sau" thì thôi nhắc trên máy này. */
export function PushInvite() {
  const push = usePush();
  const [isHidden, setIsHidden] = useState(() => window.localStorage.getItem(DISMISSED) === "1");
  if (isHidden || !["off", "install"].includes(push.state)) return null;

  function dismiss() {
    window.localStorage.setItem(DISMISSED, "1");
    setIsHidden(true);
  }
  return (
    <aside className="push-invite" aria-label="Bật thông báo đơn mới">
      <Icon name="bell" />
      <div>
        <strong>Đừng để lỡ đơn khi khoá màn hình</strong>
        {push.state === "install" ? <InstallSteps /> : <p>Bật thông báo để máy này báo ngay khi khách đặt đơn.</p>}
        {push.note && <p role="status">{push.note}</p>}
      </div>
      <span>
        {push.state === "off" && <button className="button button-small" type="button" disabled={push.isBusy} onClick={push.enable}>{push.isBusy ? "Đang bật…" : "Bật thông báo"}</button>}
        <button className="slot-cancel is-quiet" type="button" onClick={dismiss}>Để sau</button>
      </span>
    </aside>
  );
}
