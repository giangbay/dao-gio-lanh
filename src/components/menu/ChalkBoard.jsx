import "@fontsource/mali/vietnamese-500.css";
import "@fontsource/mali/latin-500.css";
import { Link } from "react-router-dom";
import { AddButton } from "./DrinkCard.jsx";
import ChalkDrawing from "./ChalkDrawings.jsx";
import { TOPPING_NOTE } from "../../data/cafe.js";
import { getMenuItemPath } from "../../menuSlug.js";
import { formatPrice } from "../../utils/format.js";

/** 22000 viết trên bảng là "22k". Giá lẻ thì ghi đủ. */
export const chalkPrice = (price) => (price % 1000 === 0 ? `${price / 1000}k` : formatPrice(price));

/** Cả menu trên một tấm bảng phấn: tên món, chấm chấm, giá. isFresh: vừa bấm sang bảng thì từng dòng hiện ra như đang viết. */
export default function ChalkBoard({ groups, isFresh = false }) {
  let line = 0;
  return (
    <section className={`chalk${isFresh ? " is-fresh" : ""}`} aria-labelledby="bang-phan">
      <div className="chalk-slate">
        <header>
          <h2 id="bang-phan">Menu</h2>
          <p>Giá tính theo nghìn đồng. {TOPPING_NOTE}.</p>
        </header>
        <div className="chalk-columns">
          {groups.map((group) => (
            <section className="chalk-group" data-group={group.value} key={group.value} aria-labelledby={`phan-${group.slug}`}>
              <h3 id={`phan-${group.slug}`} style={{ "--line": line++ }}>
                <Link to={group.path}>{group.label}</Link>
                <small lang="en">{group.englishLabel}</small>
                <ChalkDrawing category={group.value} />
              </h3>
              <ul>
                {group.items.map((item) => (
                  <li key={item.id} className={item.status === "soldout" ? "is-soldout" : undefined} style={{ "--line": line++ }}>
                    <span className="chalk-name">
                      <Link to={getMenuItemPath(item)}>{item.name}</Link>
                      {item.englishName && <small lang="en">{item.englishName}</small>}
                    </span>
                    <span className="chalk-dots" aria-hidden="true" />
                    <b>
                      <span aria-hidden="true">{item.status === "soldout" ? "hết" : chalkPrice(item.price)}</span>
                      <span className="visually-hidden">{item.status === "soldout" ? "Tạm hết" : formatPrice(item.price)}</span>
                    </b>
                    <AddButton item={item} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <p className="chalk-note" style={{ "--line": line }}>Cần dặn gì, bạn ghi trong đơn nhé!</p>
        </div>
      </div>
      <div className="chalk-ledge" aria-hidden="true"><i /><i /><i /></div>
    </section>
  );
}
