import { useState } from "react";
import { Link } from "react-router-dom";
import Icon from "../../components/common/Icon.jsx";
import Vessel, { Doll } from "../../components/menu/Vessel.jsx";
import { formatPrice } from "../../utils/format.js";
import { getMenuItemPath } from "../../menuSlug.js";
import { SHELF_PHOTOS } from "../../data/shelfPhotos.js";
import { dayLabel, dayNumber, todaysPick } from "../../utils/today.js";

function Cubby({ group, order }) {
  const [turn, setTurn] = useState(0);
  const onSale = group.items.filter((item) => item.status === "active");
  const pick = onSale.length > 0 && todaysPick(onSale);
  const pour = (event) => event.pointerType === "mouse" && setTurn((current) => current + 1);
  return (
    <li className={`cubby is-${group.value}`} style={{ "--order": order }} onPointerEnter={pour}>
      <Vessel kind={group.value} photos={SHELF_PHOTOS[group.value]} start={dayNumber()} turn={turn} />
      <div className="cubby-label">
        <h3><Link to={group.path}>{group.label}</Link></h3>
        <p>{group.items.length} món, từ {formatPrice(Math.min(...group.items.map((item) => item.price)))}</p>
        {pick && <Link className="cubby-pick" to={getMenuItemPath(pick)}><small>Hôm nay thử</small>{pick.name}</Link>}
      </div>
    </li>
  );
}

/** "Hôm nay uống gì?": cái kệ ô trắng sau quầy bar của quán. Năm ô là năm nhóm món, ô cuối là con lật đật đỏ. */
export default function DrinkShelf({ groups, total }) {
  return (
    <div className="shelf-wall">
      <header className="block-head shelf-head">
        <h2 id="home-groups" tabIndex={-1}>Hôm nay uống gì?</h2>
        <p suppressHydrationWarning>{dayLabel()}. Mỗi ngày kệ đổi ảnh và đổi món gợi ý.</p>
      </header>
      <ul className="cubbies">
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
