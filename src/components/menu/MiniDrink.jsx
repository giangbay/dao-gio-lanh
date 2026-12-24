import { Link } from "react-router-dom";
import { formatPrice } from "../../utils/format.js";
import { getMenuItemPath } from "../../menuSlug.js";
import { AddButton } from "./DrinkCard.jsx";
import { DrinkPhoto } from "../common/StockPhoto.jsx";

/** Thẻ món nhỏ: ảnh, tên, giá. hint là chữ nhỏ phía trên tên, ví dụ "Món trước". */
export default function MiniDrink({ item, hint, canAdd = false, className = "" }) {
  return (
    <div className={`mini-drink ${className}`}>
      <span className="mini-photo" data-morph><DrinkPhoto item={item} sizes="72px" alt="" /></span>
      <span className="mini-copy">
        {hint && <small>{hint}</small>}
        <Link to={getMenuItemPath(item)}>{item.name}</Link>
        <b>{formatPrice(item.price)}</b>
      </span>
      {canAdd && <AddButton item={item} />}
    </div>
  );
}
