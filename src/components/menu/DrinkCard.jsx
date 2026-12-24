import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useOrder } from "../../context/OrderContext.jsx";
import { formatPrice } from "../../utils/format.js";
import { getMenuItemPath } from "../../menuSlug.js";
import { productTone } from "../../data/productGuides.js";
import CardPhotos from "./CardPhotos.jsx";
import FanPhotos from "./FanPhotos.jsx";
import Icon from "../common/Icon.jsx";

/** Nút thêm món: bấm là vào giỏ ngay, dấu cộng đổi thành dấu tích trong chốc lát. */
export function AddButton({ item, children }) {
  const { addToOrder } = useOrder();
  const [justAdded, setJustAdded] = useState(false);
  const timer = useRef(0);
  const isSoldOut = item.status === "soldout";
  useEffect(() => () => window.clearTimeout(timer.current), []);

  function add() {
    addToOrder(item);
    setJustAdded(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setJustAdded(false), 1400);
  }

  return (
    <button
      className={`add-drink${children ? " button" : ""}${justAdded ? " is-added" : ""}`}
      type="button"
      disabled={isSoldOut}
      aria-label={children ? undefined : `Thêm ${item.name} vào giỏ`}
      onClick={add}
    >
      <Icon name={justAdded ? "check" : "plus"} />
      {children && (isSoldOut ? "Tạm hết" : justAdded ? "Đã thêm vào giỏ" : children)}
    </button>
  );
}

/** isFan: bộ ảnh xoè nhẹ thay cho một ảnh lướt ngang. */
export default function DrinkCard({ item, headingLevel: Heading = "h3", note, order = 0, isFan = false, ...photo }) {
  return (
    <article className={`drink${isFan ? " is-fan" : ""}${item.status === "soldout" ? " is-soldout" : ""}`} data-reveal style={{ "--order": order % 4, "--tone": isFan ? productTone(item) : undefined }}>
      <div className="drink-photo" data-morph={isFan ? undefined : ""}>
        {isFan ? <FanPhotos item={item} loading={photo.loading} /> : <CardPhotos item={item} {...photo} />}
        {item.status === "soldout" && <span className="drink-flag">Tạm hết</span>}
        {item.status !== "soldout" && Boolean(item.bestSeller) && <span className="drink-flag is-best">Bán chạy</span>}
      </div>
      <div className="drink-copy">
        <Heading><Link to={getMenuItemPath(item)}>{item.name} <Icon name="chevron" /></Link></Heading>
        {note ? <p>{note}</p> : item.englishName && <p lang="en">{item.englishName}</p>}
        <strong>{formatPrice(item.price)}</strong>
      </div>
      <AddButton item={item} />
    </article>
  );
}
