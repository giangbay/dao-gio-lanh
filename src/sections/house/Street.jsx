import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ADDRESS, CLOSES, MAPS_URL, OPENS, PHONE, PHONE_TEL } from "../../data/cafe.js";
import { AddButton } from "../../components/menu/DrinkCard.jsx";
import Icon from "../../components/common/Icon.jsx";
import { DrinkPhoto } from "../../components/common/StockPhoto.jsx";
import { useSite } from "../../context/SiteContext.jsx";
import { formatPrice } from "../../utils/format.js";
import { getMenuItemPath } from "../../menuSlug.js";
import { glideTo } from "../../hooks/scroll.js";
import Facade from "./Facade.jsx";

const isCalm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const wait = (time) => new Promise((resolve) => { setTimeout(resolve, time); });

/** Bảng đứng trên vỉa hè: ba món bấm dấu cộng là vào giỏ. */
function SidewalkBoard({ drinks }) {
  if (drinks.length === 0) return null;
  return (
    <aside className="sidewalk-board" aria-label="Đặt nhanh">
      <p>Đặt trước, ghé là có</p>
      <ul>
        {drinks.map((item) => (
          <li key={item.id}>
            <DrinkPhoto item={item} sizes="56px" alt="" />
            <span><Link to={getMenuItemPath(item)}>{item.name}</Link><b>{formatPrice(item.price)}</b></span>
            <AddButton item={item} />
          </li>
        ))}
      </ul>
      <Link className="sidewalk-more" to="/menu?xem=bang-phan">Xem cả bảng giá</Link>
    </aside>
  );
}

/** Vỉa hè trước quán. Cuộn xuống thì cửa kính mở dần; bấm vào cửa thì mở hẳn rồi đi vào tầng 1. */
export default function Street({ drinks }) {
  const { isKnown, isOpenNow } = useSite();
  const streetRef = useRef(null);
  const [phase, setPhase] = useState("");

  useEffect(() => {
    const street = streetRef.current;
    const main = street.closest(".app-main");
    let frame = 0;
    const read = () => {
      frame = 0;
      street.style.setProperty("--go", Math.min(1, Math.max(0, main.scrollTop / (street.offsetHeight * 0.55))).toFixed(3));
    };
    const ask = () => { frame ||= requestAnimationFrame(read); };
    main.addEventListener("scroll", ask, { passive: true });
    read();
    return () => {
      cancelAnimationFrame(frame);
      main.removeEventListener("scroll", ask);
    };
  }, []);

  async function enter() {
    const main = streetRef.current.closest(".app-main");
    const inside = main.querySelector("#menu");
    const target = () => main.scrollTop + inside.getBoundingClientRect().top - main.getBoundingClientRect().top;
    if (phase) return;
    if (!isCalm()) {
      setPhase("opening");
      await wait(520);
      setPhase("through");
      await wait(560);
    }
    main.scrollTo({ top: target(), behavior: "instant" });
    setPhase(isCalm() ? "" : "inside");
    inside.querySelector("h2")?.focus({ preventScroll: true });
    await wait(620);
    setPhase("");
  }

  return (
    <section className="street" id="trang-chu" ref={streetRef} data-phase={phase || undefined} data-floor="Vỉa hè">
      <div className="street-row" aria-hidden="true" />
      <div className="container">
        <div className="street-copy">
          <h1>Cafe 448, {"hai\u00a0tầng"} {"cà\u00a0phê"} trên phố {"Tây\u00a0Sơn"}</h1>
          <p>Cà phê, nước ép, sinh tố và trà. Đặt trước trên web rồi ghé lấy, hoặc ngồi lại ở quầy bar tầng 1, sofa tầng 2.</p>
          <div className="hero-448-actions">
            <button type="button" className="button" onClick={enter}><Icon name="door" /> Đẩy cửa vào quán</button>
            <Link className="button button-outline" to="/menu"><Icon name="cup" /> Xem menu, đặt món</Link>
          </div>
          <p className="street-where">
            <a href={MAPS_URL} target="_blank" rel="noopener noreferrer"><Icon name="pin" /> {ADDRESS}</a>
            <a href={`tel:${PHONE_TEL}`} aria-label={`Gọi quán ${PHONE}`}><Icon name="phone" /> {PHONE}</a>
            {isKnown && <span className={`open-now${isOpenNow ? " is-open" : ""}`}>{isOpenNow ? `Đang mở cửa, tới ${CLOSES}` : `Đang nghỉ, mở lại lúc ${OPENS}`}</span>}
          </p>
        </div>
        <SidewalkBoard drinks={drinks} />
        <Facade isKnown={isKnown} isOpenNow={isOpenNow} onEnter={enter} />
      </div>
      <div className="street-cover" aria-hidden="true" />
    </section>
  );
}

/** Dùng chung cho thanh tầng: trượt êm tới một phòng. */
export function walkTo(main, room) {
  const top = main.scrollTop + room.getBoundingClientRect().top - main.getBoundingClientRect().top;
  if (isCalm()) main.scrollTo({ top, behavior: "instant" });
  else glideTo(main, top, 900);
}
