import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import Icon from "../../components/common/Icon.jsx";
import { drinkOf } from "../../components/menu/Toon.jsx";
import Vessel, { Doll } from "../../components/menu/Vessel.jsx";
import { formatPrice } from "../../utils/format.js";
import { getMenuItemPath, slugifyMenuName } from "../../menuSlug.js";
import { dayLabel, todaysPick } from "../../utils/today.js";

function Cubby({ group, order }) {
  const onSale = group.items.filter((item) => item.status === "active");
  const pick = onSale.length > 0 && todaysPick(onSale);
  return (
    <li className={`cubby is-${group.value}`} style={{ "--order": order }}>
      <Vessel kind={group.value} drink={drinkOf(pick ? slugifyMenuName(pick.name) : "", group.value)} />
      <div className="cubby-label">
        <h3><Link to={group.path}>{group.label}</Link></h3>
        <p>{group.items.length} món, <span>từ {formatPrice(Math.min(...group.items.map((item) => item.price)))}</span></p>
        {pick && <Link className="cubby-pick" to={getMenuItemPath(pick)}><small>Hôm nay thử</small>{pick.name}</Link>}
      </div>
    </li>
  );
}

/** Kệ ra khỏi màn hình thì nước đứng yên, máy khách đỡ tốn pin. */
function useIsOnScreen(ref) {
  const [isOnScreen, setIsOnScreen] = useState(false);
  useEffect(() => {
    const watcher = new IntersectionObserver(([entry]) => setIsOnScreen(entry.isIntersecting));
    watcher.observe(ref.current);
    return () => watcher.disconnect();
  }, [ref]);
  return isOnScreen;
}

/** "Hôm nay uống gì?": cái kệ ô trắng sau quầy bar của quán. Năm ô là năm nhóm món, ô cuối là con lật đật đỏ. */
export default function DrinkShelf({ groups, total }) {
  const shelf = useRef(null);
  const isOnScreen = useIsOnScreen(shelf);
  return (
    <div className="shelf-wall">
      <header className="block-head shelf-head">
        <h2 id="home-groups" tabIndex={-1}>Hôm nay uống gì?</h2>
        <p suppressHydrationWarning>{dayLabel()}. Mỗi ngày kệ rót sẵn một món gợi ý cho từng nhóm.</p>
      </header>
      <ul className="cubbies" ref={shelf} data-live={isOnScreen || undefined}>
        {groups.map((group, index) => <Cubby key={group.value} group={group} order={index} />)}
        <li className="cubby is-doll" style={{ "--order": groups.length }}>
          <Doll />
          <div className="cubby-label">
            <h3><Link to="/menu">Xem cả {total} món</Link></h3>
            <p>Giá, ảnh và công thức từng món</p>
            <span className="cubby-pick" aria-hidden="true">Mở menu <Icon name="chevron" /></span>
          </div>
        </li>
      </ul>
    </div>
  );
}
